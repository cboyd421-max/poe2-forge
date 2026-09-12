'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {compareRecords,reconcile}=require('../tools/reconcile-knowledge.cjs');
const {buildIndex}=require('../tools/build-knowledge.cjs');
const {createLibrary,digest}=require('../poe2forge-knowledge');
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'forge-reconcile-test-'));
  t.after(()=>{assert.ok(path.resolve(root).startsWith(path.resolve(os.tmpdir())+path.sep));assert.ok(path.basename(root).startsWith('forge-reconcile-test-'));fs.rmSync(root,{recursive:true,force:true});});
  const write=(name,value)=>{const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,typeof value==='string'?value:JSON.stringify(value));return file;};
  write('src/data/game-version.js',"export const GAME_DATA_VERSION='old-version';");
  const record={name:'Pounce',description:'Shapeshift into a werewolf, marking a unique target and summoning wolves.',requirements:{level:1,attributes:{str:4}},explicit_mods:['Summons -1 Wolves if Marked target is Unique']};
  const correction={scraped_line:record.explicit_mods[0],live_line:'Summon +1 wolf if marked target is unique',source:'Private personal name should not enter structured excerpts'};
  const baseline={game_version:'old-version',records:{Pounce:{record}},user_verified_corrections:{Pounce:correction}};
  const baselineFile=write('data/skill-records.json',baseline),observedAt=new Date().toISOString();
  const page=(name,content=name)=>({path:write('captures/'+name+'.html',content),title:name+' (live observation)',kind:'mechanics',url:'https://poe2db.tw/us/'+name,observedAt});
  const config={engine:root,targetPatch:'new-version',liveSources:[page('Pounce'),page('Shred'),page('Werewolf')]};
  const parser=text=>{if(text==='Werewolf')throw new Error('No skill popup');return text==='Pounce'?record:{name:'Shred',description:'A werewolf attack with its claws.'};};
  return {root,write,baseline,baselineFile,record,correction,config,parser,page};
}
test('Record comparison distinguishes additions, changed values and harmless object-key order',()=>{
  assert.equal(compareRecords(null,{name:'Shred'}).status,'new-coverage');
  assert.equal(compareRecords({requirements:{level:1,str:4}},{requirements:{str:4,level:1}}).status,'matches-captured-fields');
  assert.deepEqual(compareRecords({name:'Pounce',cost:4},{name:'Pounce',cost:5}).changedFields,['cost']);
  assert.deepEqual(compareRecords({name:'Pounce',removed:1},{name:'Pounce'}).changedFields,['removed']);
});
test('Reconciliation preserves original records, correction provenance and limited scope',async t=>{
  const f=fixture(t),before=fs.readFileSync(f.baselineFile),outputDir=path.join(f.root,'output');
  const report=await reconcile(f.config,{parser:f.parser,outputDir});
  assert.deepEqual(fs.readFileSync(f.baselineFile),before);assert.equal(report.baselineHash,digest(before));
  assert.equal(report.baselineVersion,'old-version');assert.equal(report.fullReconciliation,false);
  assert.deepEqual(report.observations.map(o=>o.comparison.status),['matches-captured-fields','new-coverage']);
  assert.deepEqual(report.observations[0].knownHistoricalCorrection,f.correction);
  assert.ok(report.observations[0].limits.some(l=>l.includes('range maximum')));
  assert.deepEqual(report.skipped.map(s=>s.title),['Werewolf (live observation)']);
  assert.ok(!fs.existsSync(path.join(outputDir,'Werewolf.json')));
  assert.equal(JSON.parse(fs.readFileSync(path.join(outputDir,'Shred.json'))).name,'Shred');
});
test('Wrong page identity, unrecorded observation time and changing baselines fail validation',async t=>{
  const f=fixture(t),first=f.config.liveSources[0];
  const config=source=>({...f.config,liveSources:[source]});
  await assert.rejects(reconcile(config({...first,url:'https://evil.example/us/Pounce'}),{parser:f.parser}),/explicit PoE2DB/);
  await assert.rejects(reconcile(config({...first,url:'http://poe2db.tw/us/Pounce'}),{parser:f.parser}),/explicit PoE2DB/);
  await assert.rejects(reconcile(config({...first,observedAt:null}),{parser:f.parser}),/observation time/);
  await assert.rejects(reconcile(config({...first,url:'https://poe2db.tw/us/Shred'}),{parser:f.parser}),/does not match/);
  await assert.rejects(reconcile(config(first),{parser:text=>{fs.writeFileSync(f.baselineFile,JSON.stringify({...f.baseline,game_version:'changed'}));return f.parser(text);}}),/changed during/);
});
test('Index keeps atoms, complete structured records and correction warnings in every related hit',async t=>{
  const f=fixture(t),outputDir=path.join(f.root,'output'),report=await reconcile(f.config,{parser:f.parser,outputDir});
  f.write('data/extracted-atoms.json',{atoms_by_entity:{Pounce:[{stat:'attack_time',value:0.2,evidence:'Pounce has additional attack time.'}]}});
  f.write('data/poe2db_cache/Pounce.html','<div class="newItemPopup">Pounce summons wolves for a marked unique target. The cached tooltip contains the disputed number.</div>');
  f.config.liveSources.push(...report.observations.map(o=>({path:path.join(outputDir,o.name+'.json'),title:o.name+' (structured live observation)',kind:'mechanics',format:'record',url:o.url,observedAt:o.observedAt})));
  const index=buildIndex(f.config),lib=createLibrary(index);
  assert.equal(index.coverage.engineDataVersion,'old-version');assert.equal(index.coverage.reconciled,false);
  assert.ok(index.passages.some(p=>p.text.includes('attack_time')));
  const hits=lib.search('Pounce unique target wolves',{limit:24});
  for(const hit of hits.filter(h=>h.source.title.startsWith('Pounce'))){assert.ok(hit.source.evidenceNotes.some(n=>n.includes('+1 wolf')));assert.ok(!Object.hasOwn(hit.source,'file'));}
  const observed=hits.find(h=>h.source.structured&&h.source.title.startsWith('Pounce'));
  assert.ok(observed);assert.ok(observed.text.includes('explicit_mods'));assert.ok(observed.text.includes('range maximum'));
  assert.ok(!observed.text.includes('Private personal name'));
  assert.equal(lib.search('Shred werewolf')[0].source.title,'Shred (structured live observation)');
});
test('Fresh structured evidence is preferred without making old or future observations authoritative',()=>{
  const now=Date.now(),source=(id,age)=>({id,title:'Shred',kind:'mechanics',structured:true,freshness:'observed-live',observedAt:new Date(now-age).toISOString(),numericAuthority:'requires-validation'});
  const sources=[source('a-old',8*86400000),source('b-future',86400000*-1),source('z-recent',1000)];
  const lib=createLibrary({version:1,sources,passages:sources.map(s=>({id:s.id+':0',sourceId:s.id,text:'Shred is a werewolf attack.'})),coverage:{reconciled:false}});
  const hits=lib.search('Shred');assert.equal(hits[0].source.id,'z-recent');assert.equal(hits[1].score,hits[2].score);
  assert.ok(hits.every(h=>h.source.numericAuthority==='requires-validation'));assert.equal(lib.status().coverage.reconciled,false);
});
