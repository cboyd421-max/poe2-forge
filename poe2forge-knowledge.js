/* Local knowledge retrieval. Documents are evidence, never executable instructions. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const stop=new Set('a an the i my me want would to for of and or with from in on is it be as at by this that build best possible options please character level budget gear more less very'.split(' '));
const aliases={wolf:['werewolf','wolves'],wolves:['werewolf','wolf'],werewolf:['wolf','wolves','pounce','lunar'],gemling:['legionnaire','thaumaturgy'],legionaire:['gemling','legionnaire'],survivability:['survival','defence','life','mitigation','recovery'],tanky:['survival','defence','life'],speed:['movement','attack','clear'],dps:['damage'],div:['divine'],crossbow:['projectile','grenade']};
function terms(value){return [...new Set(String(value).toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu)||[])].filter(t=>!stop.has(t)&&t.length>1);}
function cleanText(value){return String(value).replace(/[A-Za-z0-9_+\/-]{160,}={0,2}/g,' [encoded build omitted] ').replace(/\u0000/g,'').replace(/[ \t]+/g,' ').replace(/\n{3,}/g,'\n\n').trim();}
function chunks(value,max=1600){
  const text=cleanText(value),out=[];let offset=0;
  while(offset<text.length&&out.length<500){let end=Math.min(offset+max,text.length);if(end<text.length){const boundary=text.lastIndexOf('\n',end);if(boundary>offset+max/2)end=boundary;}const part=text.slice(offset,end).trim();if(part.length>35)out.push(part);offset=end;}
  return out;
}
function validateIndex(index){
  if(!index||index.version!==1||!Array.isArray(index.sources)||!Array.isArray(index.passages)||index.sources.length>10000||index.passages.length>100000)throw new Error('Unsupported knowledge library. Rebuild the local index.');
  const ids=new Set();for(const s of index.sources){if(!s.id||ids.has(s.id)||typeof s.title!=='string'||!['mechanics','patch','guide','build','project'].includes(s.kind))throw new Error('Invalid knowledge source.');ids.add(s.id);}
  for(const p of index.passages)if(!ids.has(p.sourceId)||typeof p.text!=='string'||p.text.length>8000)throw new Error('Invalid knowledge passage.');
  return index;
}
function publicText(value){
  return String(value).replace(/\b[A-Za-z]:[\\/][^\s"'<>|]+/g,'[local path omitted]')
    .replace(/\\\\[^\s"'<>|]+/g,'[local path omitted]')
    .replace(/(^|[\s("'])\/(?!\/)[^\s"'<>)]+/g,'$1[local path omitted]');
}
function publicCoverage(value={}){
  // The index retains file hashes and local provenance. HTTP and AI consumers
  // receive only the source-coverage summary, never arbitrary local metadata.
  const pick=(object,keys)=>Object.fromEntries(keys.filter(k=>typeof object?.[k]==='string'||typeof object?.[k]==='boolean'||typeof object?.[k]==='number'||object?.[k]===null).map(k=>[k,typeof object[k]==='string'?publicText(object[k]):object[k]]));
  const result=pick(value,['engineDataVersion','targetPatch','reconciled','message']);
  if(value.refresh){
    const refresh=value.refresh;result.refresh=pick(refresh,['observedAt']);
    if(refresh.counts)result.refresh.counts=Object.fromEntries(Object.entries(refresh.counts).filter(([k,v])=>/^[A-Za-z]+$/.test(k)&&Number.isFinite(v)));
    if(refresh.pob)result.refresh.pob={...pick(refresh.pob,['version','manifestSha256']),fileCount:refresh.pob.files?Object.keys(refresh.pob.files).length:(refresh.pob.fileCount||0)};
    if(refresh.sourceStatus){
      const status=refresh.sourceStatus;
      result.refresh.sourceStatus={...pick(status,['targetPatch','checkedAt','fullReconciliation']),
        sources:(status.sources||[]).map(s=>{const row=pick(s,['name','version','status','scope','commit']);try{const url=new URL(s.url);if(url.protocol==='https:')row.url=url.href;}catch{}return row;}),
        unresolved:(status.unresolved||[]).filter(s=>typeof s==='string').map(publicText)};
    }
  }
  return result;
}
function createLibrary(index){
  validateIndex(index);const sources=new Map(index.sources.map(s=>[s.id,s]));
  const docs=index.passages.map(p=>{const counts=new Map();for(const t of String(p.text).toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])counts.set(t,(counts.get(t)||0)+1);return {...p,counts,titleTerms:new Set(terms(sources.get(p.sourceId).title))};});
  const frequencies=new Map();for(const d of docs)for(const t of d.counts.keys())frequencies.set(t,(frequencies.get(t)||0)+1);
  function search(query,{limit=8,kinds=null}={}){
    if(typeof query!=='string'||query.trim().length<2||query.length>6000)throw new Error('Describe what you want to research in 2–6,000 characters.');
    if(!Number.isInteger(limit)||limit<1||limit>24)throw new Error('Choose between 1 and 24 sources.');
    if(kinds!==null&&(!Array.isArray(kinds)||kinds.some(k=>!['mechanics','patch','guide','build','project'].includes(k))))throw new Error('Invalid source category.');
    const original=terms(query),weights=new Map(original.map(t=>[t,1]));for(const t of original)for(const alt of aliases[t]||[])if(!weights.has(alt))weights.set(alt,0.4);
    const ranked=[];
    for(const d of docs){const s=sources.get(d.sourceId);if(kinds&&!kinds.includes(s.kind))continue;let score=0,matched=0;
      for(const [t,w]of weights){const count=d.counts.get(t)||0,title=d.titleTerms.has(t);if(count||title){const idf=Math.log(1+(docs.length-(frequencies.get(t)||0)+0.5)/((frequencies.get(t)||0)+0.5));score+=w*idf*((count/(count+1.2))+Number(title)*1.7);if(original.includes(t))matched++;}}
      if(!score)continue;score*=0.5+matched/Math.max(1,original.length);if(s.kind==='project')score*=0.3;
      const age=Date.now()-Date.parse(s.observedAt);if(s.freshness==='observed-live'&&age>=-300000&&age<7*86400000)score*=s.structured?2.2:1.4;
      // A reviewed patch snapshot remains relevant until the target patch changes.
      // Observation time alone never makes a historical record current.
      if(index.coverage?.targetPatch&&s.patch===index.coverage.targetPatch&&age>=-300000){
        if(s.freshness==='reviewed-reference')score*=3;
        else if(s.freshness==='installed-snapshot')score*=1.8;
      }
      if(index.coverage?.refresh&&['needs-reconciliation','unverified-cache','historical','pending-reconciliation','superseded-snapshot'].includes(s.freshness))score*=0.35;
      if(index.coverage?.refresh&&s.freshness==='observed-live'&&s.patch!==index.coverage.targetPatch&&age>=7*86400000)score*=0.35;
      ranked.push({d,s,score});
    }
    ranked.sort((a,b)=>b.score-a.score||a.s.id.localeCompare(b.s.id));
    const seen=new Set(),hits=[];for(const {d,s,score}of ranked){if(seen.has(s.id))continue;seen.add(s.id);
      const {file,...publicSource}=s;
      if(index.coverage?.refresh)publicSource.targetPatchStatus=s.patch===index.coverage.targetPatch&&['installed-snapshot','reviewed-reference'].includes(s.freshness)?'current-source-snapshot':'not-reconciled-for-target';
      hits.push({source:publicSource,text:d.text,score:Number(score.toFixed(3)),passageId:d.id});if(hits.length>=limit)break;}
    return hits;
  }
  function status(){const counts={};for(const s of index.sources)counts[s.kind]=(counts[s.kind]||0)+1;return {available:true,version:1,builtAt:index.builtAt,digest:index.digest,counts,sourceCount:index.sources.length,passageCount:docs.length,coverage:publicCoverage(index.coverage),issues:(index.issues||[]).map(publicText)};}
  return {search,status};
}
function createKnowledgeService({port,root=__dirname,indexPath=path.join(root,'.forge-knowledge/index.json')}={}){
  const hosts=new Set([`127.0.0.1:${port}`,`localhost:${port}`]),origins=new Set([...hosts].map(h=>'http://'+h));let library=null,signature=null;
  function load(){const stat=fs.statSync(indexPath);if(stat.size>80000000)throw new Error('Knowledge library exceeds 80 MB.');const next=stat.mtimeMs+':'+stat.size;if(next!==signature){library=createLibrary(JSON.parse(fs.readFileSync(indexPath,'utf8')));signature=next;}return library;}
  function send(res,code,value){if(res.destroyed||res.writableEnded)return;res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));}
  function handle(req,res,route){
    if(!['/knowledge-status','/knowledge-search'].includes(route))return false;
    const trusted=origins.has(req.headers.origin);
    if(!hosts.has(req.headers.host)||(req.headers.origin&&!trusted)||(req.headers['sec-fetch-site']==='cross-site'&&!trusted)){send(res,403,{error:'Knowledge is available only to the local Forge page.'});return true;}
    if(route==='/knowledge-status'&&req.method==='GET'){try{send(res,200,load().status());}catch{send(res,200,{available:false,reason:'Build or connect your local knowledge library first.'});}return true;}
    if(route!=='/knowledge-search'||req.method!=='POST'){send(res,405,{error:'Method not allowed.'});return true;}
    if(!trusted){send(res,403,{error:'Research requires the local Forge page.'});return true;}
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')){send(res,415,{error:'JSON input required.'});return true;}
    let size=0,ended=false,parts=[];const timer=setTimeout(()=>{ended=true;parts=[];send(res,408,{error:'Research request timed out.'});},10000);timer.unref();
    req.on('data',p=>{if(ended)return;size+=p.length;if(size>16000){ended=true;clearTimeout(timer);parts=[];send(res,413,{error:'Research request is too large.'});}else parts.push(p);});
    req.on('error',()=>{ended=true;clearTimeout(timer);parts=[];});req.on('aborted',()=>{ended=true;clearTimeout(timer);parts=[];});
    req.on('end',()=>{clearTimeout(timer);if(ended)return;ended=true;try{const body=JSON.parse(Buffer.concat(parts).toString('utf8'));const lib=load();send(res,200,{hits:lib.search(body.query,{limit:body.limit??8,kinds:body.kinds??null}),library:lib.status()});}catch(error){send(res,400,{error:error.code==='ENOENT'?'Connect the local knowledge library first.':error.message});}parts=[];});return true;
  }
  return {handle};
}
module.exports={digest,terms,cleanText,chunks,createLibrary,createKnowledgeService,validateIndex,publicCoverage};
