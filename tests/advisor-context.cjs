'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {createAdvisor,boundedSources}=require('../poe2forge-advisor-server');
const {createLibrary,createKnowledgeService}=require('../poe2forge-knowledge');
function fixture(){
  const warnings=['1.0 requires Empowered hits. The installed definition still applies unconditional inversion.','Historical evidence does not establish current gameplay or full calculation coverage.'];
  const sources=Array.from({length:18},(_,i)=>({id:'source-'+i,title:'Rakiata Gemling source '+i,kind:'mechanics',file:'C:/private/source-'+i+'.lua',url:'https://example.com/skill/'+i,patch:'1.0.0',freshness:'installed-snapshot',numericAuthority:'pob-definition-requires-validation',evidenceNotes:warnings,pobVersion:'0.25.0',releaseCommit:'a'.repeat(40)}));
  const passages=sources.map(s=>({id:s.id+':0',sourceId:s.id,text:'Rakiata Gemling definition\n'+('conditional stat = "requires Empowered hit"\n'.repeat(110))+'\nFinal level and value data require validation.'}));
  const files=Object.fromEntries(Array.from({length:150},(_,i)=>['C:/private/manifest-file-'+i+'.lua',{sha256:'b'.repeat(64),bytes:5000}]));
  const index={version:1,builtAt:'2026-12-12',digest:'fixture',sources,passages,coverage:{engineDataVersion:'0.5.4b',targetPatch:'1.0.0',reconciled:false,privateRoot:'C:/private/root',refresh:{observedAt:'2026-12-12',pob:{version:'0.25.0',manifestSha256:'c'.repeat(64),root:'C:/private/PoB',files},sourceStatus:{targetPatch:'1.0.0',fullReconciliation:false,sources:[{name:'Wiki',status:'unavailable',scope:'Current content could not be retrieved.',file:'/home/private/wiki.html'}],unresolved:['Native validation unavailable at C:\\private\\fixture.xml']}}},issues:['Missing optional document at /home/private/notes.txt']};
  return {index,warnings};
}
test('Large source set reaches provider within input cap and retains every identity and limitation',async()=>{
  const {index,warnings}=fixture(),lib=createLibrary(index);let captured;
  const advisor=createAdvisor({root:path.resolve(__dirname,'..'),env:{OPENAI_API_KEY:'test-only-key'},libraryLoader:()=>lib,fetchImpl:async(url,options)=>{captured=JSON.parse(options.body);throw Error('captured test request');}});
  await assert.rejects(advisor.plan({request:'Build a level 65 Gemling with Rakiata for 500 divines',buildContext:{planningConstraints:'Preserve level, legal links, empowerment and conditional uptime.'}},new AbortController().signal),/captured test request/);
  assert.ok(captured.input.length<=100000);
  const context=JSON.parse(captured.input);assert.equal(context.sources.length,18);assert.ok(context.sources.some(s=>s.excerptTruncated));
  for(const s of context.sources){assert.deepEqual(s.evidenceNotes,warnings);assert.equal(s.patch,'1.0.0');assert.equal(s.numericAuthority,'pob-definition-requires-validation');assert.equal(s.releaseCommit,'a'.repeat(40));assert.ok(s.url.endsWith(s.id.split('-')[1]));assert.ok(s.text.includes('requires Empowered hit'));assert.ok(s.text.includes('Final level and value data'));}
  assert.equal(context.coverage.reconciled,false);assert.equal(context.coverage.refresh.pob.fileCount,150);assert.ok(!JSON.stringify(context.coverage).includes('private'));assert.ok(!Object.hasOwn(context.coverage.refresh.pob,'files'));
  assert.equal(Object.keys(index.coverage.refresh.pob.files).length,150,'Full provenance stays in the local index');
});
test('Serialized escaping is budgeted and fixed metadata is never silently truncated',()=>{
  const {index}=fixture(),hits=index.sources.map((source,i)=>({source,text:'Rakiata\n'+('\\\"\u0001\n'.repeat(1500))+'Tail metadata'}));
  const packed=boundedSources(hits,{brief:{request:'Rakiata'},coverage:index.coverage,gemNames:['Shred'],currentBuild:null});
  assert.ok(JSON.stringify(packed).length<=100000);assert.equal(packed.sources.length,18);assert.ok(packed.sources.every(s=>s.text.length>800&&s.excerptTruncated));
  assert.throws(()=>boundedSources(hits,{currentBuild:'x'.repeat(98000),coverage:index.coverage}),/Shorten the imported build context/);
});
test('Knowledge status exposes summarized coverage without local paths or manifest tables',async t=>{
  const {index}=fixture(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-status-test-')),indexPath=path.join(dir,'index.json');fs.writeFileSync(indexPath,JSON.stringify(index));
  let service;const server=http.createServer((req,res)=>service.handle(req,res,new URL(req.url,'http://fixture').pathname)||res.writeHead(404).end());
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const port=server.address().port;
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));assert.equal(path.dirname(dir),path.resolve(os.tmpdir()));assert.ok(path.basename(dir).startsWith('forge-status-test-'));fs.rmSync(dir,{recursive:true,force:true});});
  service=createKnowledgeService({port,indexPath});const response=await fetch('http://127.0.0.1:'+port+'/knowledge-status'),status=await response.json();
  assert.equal(response.status,200);const serialized=JSON.stringify(status);assert.ok(!serialized.includes('private'));assert.ok(!serialized.includes('manifest-file'));assert.equal(status.coverage.refresh.pob.fileCount,150);assert.equal(status.coverage.refresh.sourceStatus.sources[0].status,'unavailable');assert.equal(status.coverage.reconciled,false);
});
