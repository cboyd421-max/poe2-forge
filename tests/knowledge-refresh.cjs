'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {parseNamedBlocks,parseUniqueBlocks,installedRecords,refreshIndex}=require('../tools/refresh-knowledge.cjs');
const {createLibrary,digest}=require('../poe2forge-knowledge');
const hash=bytes=>crypto.createHash('sha1').update(bytes).digest('hex');
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-refresh-test-'));
  t.after(()=>{assert.equal(path.dirname(dir),path.resolve(os.tmpdir()));assert.ok(path.basename(dir).startsWith('forge-refresh-test-'));fs.rmSync(dir,{recursive:true,force:true});});
  const files={
    'GameVersions.lua':'treeVersionList = { "0_5", "1_0" }',
    'Data/Skills/sup_dex.lua':'skills["Rakiata"] = {\n\tname = "Rakiata\'s Flow",\n\tdescription = "Supports damaging hits.",\n\tstats = { \"resistance_inversion\", },\n}\nos.execute("THIS MUST NEVER EXECUTE")\n',
    'Data/Bases/crossbow.lua':'itemBases["Crossbow1"] = {\n\tname = "Example Crossbow",\n\treq = { level = 12, },\n}\n',
    'Data/Uniques/crossbow.lua':'return {\n[[\nThe Last Lament\nDesolate Crossbow\nVariant: Historical\nVariant: Current\n{variant:1}Sacrifice 300 Life\n{variant:2}Sacrifice 300 Life\n]],\n}',
  };
  const write=(file,data)=>{const p=path.join(dir,file);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,data);return p;};
  Object.entries(files).forEach(([file,text])=>write(file,text));
  write('manifest.xml','<PoBVersion><Version number="0.25.0"/>'+Object.entries(files).map(([name,text])=>'<File name="'+name+'" sha1="'+hash(text)+'"/>').join('')+'</PoBVersion>');
  const source={id:'old',file:'C:/private/old.json',title:"Rakiata's Flow",kind:'mechanics',patch:'0.5.4b',freshness:'needs-reconciliation',numericAuthority:'requires-validation'};
  const base={version:1,sources:[source],passages:[{id:'old:0',sourceId:'old',text:"Rakiata's Flow inverts elemental resistance on every damaging hit."}],coverage:{engineDataVersion:'0.5.4b',targetPatch:'0.5.5b',reconciled:false},issues:[]};
  const config={targetPatch:'1.0.0',observedAt:'2026-01-01T00:00:00Z',pob:{root:dir,version:'0.25.0',patch:'1.0.0',sha:'a'.repeat(40)},entityNotes:{"Rakiata's Flow":['GGG 1.0 requires empowered attacks or spells. This installed definition still lacks the condition.']}};
  return {dir,files,write,base,config};
}
test('Installed import reads inert skill/base/unique records and verifies manifest hashes',t=>{
  const f=fixture(t),snapshot=installedRecords(f.config.pob);
  assert.equal(snapshot.records.length,3);assert.equal(snapshot.records[0].name,"Rakiata's Flow");
  assert.ok(snapshot.records.every(r=>!r.text.includes('THIS MUST NEVER EXECUTE')));
  assert.ok(snapshot.records.find(r=>r.name==='The Last Lament').text.includes('Variant: Historical'));
  assert.equal(snapshot.files['Data/Skills/sup_dex.lua'].sha256,digest(f.files['Data/Skills/sup_dex.lua']));
  assert.throws(()=>installedRecords({...f.config.pob,version:'0.23.1'}),/version differs/);
  f.write('Data/Skills/sup_dex.lua',f.files['Data/Skills/sup_dex.lua']+'tampered');
  assert.throws(()=>installedRecords(f.config.pob),/does not match its manifest/);
});
test('Refresh preserves old evidence, labels native limits and is idempotent',t=>{
  const f=fixture(t),before=JSON.stringify(f.base),next=refreshIndex(f.base,f.config),again=refreshIndex(next,f.config);
  assert.equal(JSON.stringify(f.base),before);assert.deepEqual(next.sources[0],f.base.sources[0]);assert.deepEqual(next.passages[0],f.base.passages[0]);
  assert.equal(next.coverage.engineDataVersion,'0.5.4b');assert.equal(next.coverage.targetPatch,'1.0.0');assert.equal(next.coverage.reconciled,false);
  assert.deepEqual(next.coverage.refresh.counts,{pobSkills:1,pobBases:1,pobUniques:1,references:0});
  assert.equal(again.sources.length,next.sources.length);assert.equal(again.passages.length,next.passages.length);assert.equal(again.digest,next.digest);
  const hit=createLibrary(next).search("Rakiata's Flow")[0];
  assert.equal(hit.source.freshness,'installed-snapshot');assert.equal(hit.source.numericAuthority,'pob-definition-requires-validation');assert.ok(hit.source.evidenceNotes.some(s=>s.includes('empowered')));assert.ok(!Object.hasOwn(hit.source,'file'));
});
test('Windows CRLF manifest permits only a recorded line-ending normalization',t=>{
  const f=fixture(t),name='Data/Skills/sup_dex.lua',manifest=path.join(f.dir,'manifest.xml');
  fs.writeFileSync(manifest,fs.readFileSync(manifest,'utf8').replace(hash(f.files[name]),hash(f.files[name].replace(/\n/g,'\r\n'))));
  const snapshot=installedRecords(f.config.pob);assert.equal(snapshot.files[name].manifestMatch,'crlf-normalized');assert.equal(snapshot.files[name].sha1,hash(f.files[name]));
});
test('Duplicate native declarations remain separate evidence instead of silently replacing one another',t=>{
  const f=fixture(t),file='Data/Skills/sup_dex.lua',next=f.files[file]+f.files[file].replace('Supports damaging hits.','A different native declaration.');
  f.write(file,next);const manifest=path.join(f.dir,'manifest.xml');fs.writeFileSync(manifest,fs.readFileSync(manifest,'utf8').replace(hash(f.files[file]),hash(next)));
  const index=refreshIndex(f.base,f.config),sources=index.sources.filter(s=>s.sourceType==='pob'&&s.title.startsWith('Rakiata'));
  assert.equal(sources.length,2);assert.deepEqual(sources.map(s=>s.definitionIndex),[0,1]);assert.ok(sources.every(s=>s.definitionCount===2&&s.evidenceNotes.some(n=>n.includes('multiple declarations'))));
});
test('Current patch evidence stays preferred after seven days but does not silently follow a target change',t=>{
  const f=fixture(t),ref=f.write('patch.json',JSON.stringify({name:"Rakiata's Flow",change:'Inversion now requires empowered attacks or spells.'}));
  f.config.references=[{path:ref,title:"Rakiata's Flow 1.0 requirement",kind:'patch',url:'https://pathofexile2.com/community/post/683',patch:'1.0.0',sourceType:'ggg',authority:'GGG patch summary'}];
  const index=refreshIndex(f.base,f.config),lib=createLibrary(index),hits=lib.search("Rakiata's Flow");
  assert.equal(hits[0].source.freshness,'reviewed-reference');assert.ok(hits[0].text.includes('empowered'));assert.equal(hits.at(-1).source.id,'old');
  const changed=structuredClone(index);changed.coverage.targetPatch='1.1.0';
  const next=createLibrary(changed).search("Rakiata's Flow");assert.ok(next.find(h=>h.source.freshness==='reviewed-reference').score<hits[0].score);
  assert.throws(()=>refreshIndex(f.base,{...f.config,targetPatch:'1.1.0'}),/snapshot patch must match/);
});
test('Explicit references reject false patch labels and unsafe source URLs',t=>{
  const f=fixture(t),ref=f.write('ref.json',JSON.stringify({summary:'Focused current facts, with full reconciliation still outstanding.'}));
  const entry={path:ref,title:'Current source',kind:'mechanics',url:'https://poe2db.tw/us/Rakiatas_Flow',patch:'0.5.5'};
  assert.throws(()=>refreshIndex(f.base,{...f.config,references:[entry]}),/different target patch/);
  assert.throws(()=>refreshIndex(f.base,{...f.config,references:[{...entry,patch:'1.0.0',url:'file:///private'}]}),/HTTPS/);
  assert.throws(()=>refreshIndex(f.base,{...f.config,observedAt:new Date(Date.now()+86400000).toISOString()}),/future observation/);
});
test('A historical supported PoB tree family cannot label current definitions as an older patch',t=>{
  const f=fixture(t);assert.throws(()=>installedRecords({...f.config.pob,patch:'0.5.5'}),/not the latest/);
});
test('CLI refuses to replace the preserved input index even through a relative output path',t=>{
  const f=fixture(t),baseFile=f.write('historical.json',JSON.stringify(f.base)),before=fs.readFileSync(baseFile);
  const configFile=f.write('config.json',JSON.stringify({...f.config,baseIndex:baseFile}));
  const result=spawnSync(process.execPath,[path.resolve(__dirname,'../tools/refresh-knowledge.cjs'),configFile,'historical.json'],{cwd:f.dir,encoding:'utf8',windowsHide:true});
  assert.equal(result.status,1);assert.match(result.stderr,/differ from the preserved historical index/);assert.deepEqual(fs.readFileSync(baseFile),before);
});
