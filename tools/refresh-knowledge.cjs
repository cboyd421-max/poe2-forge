/* Refresh selected evidence without overwriting the historical optimizer datasets. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {digest,chunks,validateIndex}=require('../poe2forge-knowledge');
const sha1=bytes=>crypto.createHash('sha1').update(bytes).digest('hex');
const KINDS=new Set(['mechanics','patch','guide','build','project']);
const POB_LIMITS=[
  'Installed PoB definitions are calculator input, not independent confirmation of in-game mechanics.',
  'Lua text is indexed without execution. Stat expressions, conditional effects and per-level values require native validation.',
  'Item variants may include historical rolls; a definition does not establish current drop availability or price.',
];

function parseNamedBlocks(text,table){
  const escaped=table.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const pattern=new RegExp('^'+escaped+'\\["([^"\\r\\n]+)"\\] = \\{\\r?\\n([\\s\\S]*?)^\\}', 'gm');
  return [...text.matchAll(pattern)].map(match=>({id:match[1],name:match[2].match(/^\tname = "((?:\\.|[^"\\])*)"/m)?.[1],text:match[0],offset:match.index})).filter(r=>r.name);
}
function parseUniqueBlocks(text){
  return [...text.matchAll(/\[\[\r?\n([\s\S]*?)\]\]/g)].map((match,i)=>({id:String(i),name:match[1].split(/\r?\n/)[0].trim(),text:match[1],offset:match.index})).filter(r=>r.name);
}
function readManifest(root,expectedVersion){
  const file=path.join(root,'manifest.xml'),raw=fs.readFileSync(file),text=raw.toString('utf8');
  const version=text.match(/<Version\b[^>]*\bnumber="([^"]+)"/)?.[1];
  if(!expectedVersion||version!==expectedVersion)throw Error('Installed PoB version differs from the selected refresh version.');
  const files=new Map();
  for(const match of text.matchAll(/<File\b([^>]+)\/?\s*>/g)){
    const name=match[1].match(/\bname="([^"]+)"/)?.[1],hash=match[1].match(/\bsha1="([a-f0-9]{40})"/)?.[1];
    if(name&&hash)files.set(name,hash);
  }
  if(!files.size)throw Error('Installed PoB manifest has no verifiable files.');
  return {file,raw,version,files,sha256:digest(raw)};
}
function installedRecords(pob){
  if(!pob||!path.isAbsolute(pob.root)||!pob.patch)throw Error('Select an absolute PoB directory and its game-data patch.');
  if(pob.sha&&!/^[a-f0-9]{40}$/.test(pob.sha))throw Error('The PoB release commit must be pinned.');
  const manifest=readManifest(pob.root,pob.version),records=[],files={};
  const read=relative=>{
    const file=path.join(pob.root,...relative.split('/')),raw=fs.readFileSync(file),expected=manifest.files.get(relative);
    // PoB's Windows manifest hashes CRLF text; GitHub-installed files can use LF.
    // Preserve exact local hashes and accept only this explicit line-ending difference.
    const exact=sha1(raw)===expected,crlf=sha1(raw.toString('utf8').replace(/\r?\n/g,'\r\n'))===expected;
    if(!expected||(!exact&&!crlf))throw Error('Installed PoB file does not match its manifest: '+relative);
    files[relative]={manifestSha1:expected,manifestMatch:exact?'exact':'crlf-normalized',sha1:sha1(raw),sha256:digest(raw),bytes:raw.length};
    return {file,raw,text:raw.toString('utf8')};
  };
  const versions=read('GameVersions.lua');
  const family=pob.patch.split('.').slice(0,2).join('_');
  const list=versions.text.match(/\btreeVersionList\s*=\s*\{([^}]+)\}/)?.[1]||'';
  const families=[...list.matchAll(/"(\d+_\d+)"/g)].map(m=>m[1]);
  if(families.at(-1)!==family)throw Error('Requested patch is not the latest installed PoB tree family.');
  for(const [directory,parser] of [['Data/Skills',text=>parseNamedBlocks(text,'skills')],['Data/Bases',text=>parseNamedBlocks(text,'itemBases')],['Data/Uniques',parseUniqueBlocks]]){
    for(const name of fs.readdirSync(path.join(pob.root,directory)).filter(n=>/^[\w-]+\.lua$/.test(n)).sort()){
      const relative=directory+'/'+name,source=read(relative),parsed=parser(source.text);
      const totals=new Map(),ordinals=new Map();for(const r of parsed)totals.set(r.id,(totals.get(r.id)||0)+1);
      for(const record of parsed){
        const line=source.text.slice(0,record.offset).split('\n').length;
        const definitionIndex=ordinals.get(record.id)||0;ordinals.set(record.id,definitionIndex+1);
        records.push({...record,file:source.file,relative,line,definitionIndex,definitionCount:totals.get(record.id),sha256:files[relative].sha256});
      }
    }
  }
  if(!records.length)throw Error('No installed PoB skill or item definitions were found.');
  if(digest(fs.readFileSync(manifest.file))!==manifest.sha256)throw Error('PoB updated during refresh. Retry against a stable installation.');
  return {records,version:manifest.version,manifestSha256:manifest.sha256,files};
}
function refreshIndex(base,config){
  validateIndex(base);
  if(!/^\d+\.\d+\.\d+[a-z]?$/.test(config.targetPatch||''))throw Error('Set an explicit target game patch.');
  const now=config.observedAt||new Date().toISOString();
  if(!Number.isFinite(Date.parse(now))||Date.parse(now)>Date.now()+300000)throw Error('Invalid or future observation time.');
  const index=structuredClone(base),sourceMap=new Map(index.sources.map(s=>[s.id,s]));
  let passages=index.passages;
  const count={pobSkills:0,pobBases:0,pobUniques:0,references:0};
  function add({key,file,title,kind,text,...extra}){
    if(!KINDS.has(kind))throw Error('Invalid refreshed source category.');
    const id=digest('refresh-v1\n'+key).slice(0,20),parts=chunks(text,6000);
    if(!parts.length)throw Error('Empty refreshed source: '+title);
    sourceMap.set(id,{id,file,title,kind,...extra});
    passages=passages.filter(p=>p.sourceId!==id);
    parts.forEach((text,i)=>passages.push({id:id+':'+i,sourceId:id,text}));
  }
  let pobSnapshot=null;
  if(config.pob){
    if(config.pob.patch!==config.targetPatch)throw Error('PoB snapshot patch must match the refresh target.');
    pobSnapshot=installedRecords(config.pob);
    for(const [id,source]of sourceMap)if(source.sourceType==='pob'&&source.freshness==='installed-snapshot')sourceMap.set(id,{...source,freshness:'superseded-snapshot'});
    for(const record of pobSnapshot.records){
      const evidenceNotes=[...POB_LIMITS,...(config.entityNotes?.[record.name]||[])];
      if(record.definitionCount>1)evidenceNotes.push('This native ID has multiple declarations in the same file. Source order is retained; resolve the effective definition with the native engine.');
      const group=record.relative.startsWith('Data/Skills/')?'pobSkills':record.relative.startsWith('Data/Bases/')?'pobBases':'pobUniques';count[group]++;
      add({key:'pob/'+config.pob.version+'/'+record.relative+'/'+record.id+'/'+record.definitionIndex,file:record.file,title:record.name+' (PoB '+config.pob.version+(record.definitionCount>1?', declaration '+(record.definitionIndex+1):'')+')',kind:'mechanics',
        text:record.name+'\n'+evidenceNotes.join('\n')+'\n\n'+record.text,patch:config.pob.patch,freshness:'installed-snapshot',sourceType:'pob',observedAt:now,
        authority:'Installed Path of Building data',numericAuthority:'pob-definition-requires-validation',structured:true,evidenceNotes,sha256:record.sha256,
        ...(config.pob.sha?{url:'https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/'+config.pob.sha+'/src/'+record.relative+'#L'+record.line,releaseCommit:config.pob.sha}:{}),
        pobVersion:config.pob.version,manifestSha256:pobSnapshot.manifestSha256,sourceLine:record.line,definitionIndex:record.definitionIndex,definitionCount:record.definitionCount});
    }
  }
  for(const entry of config.references||[]){
    if(!path.isAbsolute(entry.path)||!KINDS.has(entry.kind)||!entry.title)throw Error('References need an absolute file path, title and valid category.');
    const url=new URL(entry.url);if(url.protocol!=='https:')throw Error('Evidence references need an HTTPS source URL.');
    const raw=fs.readFileSync(entry.path),parsed=JSON.parse(raw.toString('utf8'));
    if(entry.patch&&entry.patch!==config.targetPatch)throw Error('A refreshed reference cannot silently claim a different target patch.');
    add({key:'reference/'+url.href+'/'+entry.title,file:entry.path,title:entry.title,kind:entry.kind,text:JSON.stringify(parsed,null,2),
      url:url.href,patch:entry.patch||null,sha256:digest(raw),freshness:'reviewed-reference',sourceType:entry.sourceType||'reference',observedAt:now,structured:true,
      authority:entry.authority||'Source-linked reviewed summary',numericAuthority:'requires-validation',evidenceNotes:[entry.scope||'Focused evidence only; complete patch reconciliation remains outstanding.']});
    count.references++;
  }
  const sourceStatus=config.sourceStatusFile?JSON.parse(fs.readFileSync(config.sourceStatusFile,'utf8')):null;
  index.sources=[...sourceMap.values()];index.passages=passages;index.builtAt=now;
  index.coverage={...index.coverage,targetPatch:config.targetPatch,reconciled:false,
    message:'Current source snapshots are indexed alongside historical records. Full patch reconciliation and in-game calculation equivalence remain unverified.',
    refresh:{observedAt:now,counts:count,pob:pobSnapshot?{version:pobSnapshot.version,manifestSha256:pobSnapshot.manifestSha256,files:pobSnapshot.files}:null,sourceStatus}};
  index.digest=digest(JSON.stringify({sources:index.sources,passages,coverage:index.coverage}));
  validateIndex(index);return index;
}
function refreshFromConfig(config){
  if(!path.isAbsolute(config.baseIndex||''))throw Error('Set an absolute historical index path.');
  const raw=fs.readFileSync(config.baseIndex),base=JSON.parse(raw.toString('utf8')),index=refreshIndex(base,config);
  if(digest(fs.readFileSync(config.baseIndex))!==digest(raw))throw Error('Historical index changed during refresh. Retry against a stable copy.');
  index.coverage.refresh.historicalIndexSha256=digest(raw);
  index.digest=digest(JSON.stringify({sources:index.sources,passages:index.passages,coverage:index.coverage}));
  return index;
}
function assertDistinctOutput(config,output){
  const identity=file=>{
    let resolved=path.resolve(file);if(fs.existsSync(resolved))resolved=fs.realpathSync(resolved);
    return process.platform==='win32'?resolved.toLowerCase():resolved;
  };
  if(identity(config.baseIndex)===identity(output))throw Error('Refresh output must differ from the preserved historical index.');
}
if(require.main===module){try{
  const configFile=process.argv[2],output=process.argv[3]||path.resolve(__dirname,'../.forge-knowledge/index.json');
  if(!configFile)throw Error('Usage: node tools/refresh-knowledge.cjs <local-refresh-config.json> [output-index.json]');
  const config=JSON.parse(fs.readFileSync(configFile,'utf8'));assertDistinctOutput(config,output);
  const index=refreshFromConfig(config);
  fs.mkdirSync(path.dirname(output),{recursive:true});
  const temp=output+'.tmp';fs.writeFileSync(temp,JSON.stringify(index));fs.renameSync(temp,output);
  console.log(JSON.stringify({sourceCount:index.sources.length,passageCount:index.passages.length,counts:index.coverage.refresh.counts,targetPatch:index.coverage.targetPatch,reconciled:false,digest:index.digest},null,2));
}catch(error){console.error(error.message);process.exitCode=1;}}
module.exports={parseNamedBlocks,parseUniqueBlocks,readManifest,installedRecords,refreshIndex,refreshFromConfig,assertDistinctOutput};
