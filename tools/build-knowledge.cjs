/* Explicit, read-only source import. Private documents stay in a gitignored local index. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {digest,chunks,cleanText,validateIndex}=require('../poe2forge-knowledge');
const {createRequire}=require('node:module');
const {extractOfficialPatch}=require('./forum-patch.cjs');
function strings(value){if(typeof value==='string')return [value];if(Array.isArray(value))return value.flatMap(strings);if(value&&typeof value==='object')return Object.entries(value).flatMap(([k,v])=>/^(?:id|code|pobcode|encoded|icon|image|nodes|hash)$/i.test(k)?[]:strings(v));return [];}
function htmlText(text){return cleanText(text.replace(/<(script|style|svg|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|amp|lt|gt|quot|#39);/g,m=>({'&nbsp;':' ','&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"}[m])));}
function buildIndex(config){
  if(!config.engine||!path.isAbsolute(config.engine))throw new Error('Set an absolute engine source directory.');
  const engine=config.engine,sources=[],passages=[],issues=[];
  let htmlParser;const parseOfficial=(html,title)=>{htmlParser||=createRequire(path.join(engine,'package.json'))('node-html-parser').parse;return extractOfficialPatch(html,htmlParser,title);};
  const skillFile=path.join(engine,'data/skill-records.json'),corrections=fs.existsSync(skillFile)?JSON.parse(fs.readFileSync(skillFile,'utf8')).user_verified_corrections||{}:{};
  function evidenceNotes(name){const c=corrections[name.replace(/ \((?:structured live observation|live observation|cached page)\)$/,'')];return c?['Historical user correction: the captured line '+JSON.stringify(c.scraped_line)+' was reported in game as '+JSON.stringify(c.live_line)+'. Current-patch confirmation remains outstanding.']:[];}
  const dataVersion=fs.readFileSync(path.join(engine,'src/data/game-version.js'),'utf8').match(/GAME_DATA_VERSION\s*=\s*'([^']+)'/)?.[1]||'unknown';
  function add(file,title,kind,text,extra={}){
    const raw=fs.readFileSync(file),id=digest(path.relative(engine,file).replace(/\\/g,'/')+'\n'+title).slice(0,20),parts=chunks(text,extra.structured?6000:1600);
    if(!parts.length)return;
    const source={id,title,kind,file,sha256:digest(raw),patch:extra.patch||null,freshness:extra.freshness||'historical',numericAuthority:kind==='mechanics'?'requires-validation':'none',evidenceNotes:evidenceNotes(title),...extra};
    sources.push(source);parts.forEach((text,i)=>passages.push({id:id+':'+i,sourceId:id,text}));
  }
  const readJson=file=>JSON.parse(fs.readFileSync(file,'utf8'));
  for(const name of ['skill-records.json','jewel-records.json','gem-supplement.json','unique-supplement.json','runes.json','item-level-requirements.json','skill-quest-acquisition.json','unique-acquisition.json','ascendancy-trials.json','extracted-atoms.json']){
    const file=path.join(engine,'data',name);if(!fs.existsSync(file)){issues.push('Missing optional dataset: '+name);continue;}const data=readJson(file),records=data.records||data.items||data.skills||data.runes||data.entries||data.atoms_by_entity;
    if(records&&typeof records==='object')for(const [key,record] of Object.entries(records)){const r=record?.record||record;const title=r?.name||record?.name||key;const correction=data.user_verified_corrections?.[key];add(file,title,'mechanics',title+'\n'+JSON.stringify(r,null,2)+(correction?'\nHistorical user-verified correction (recheck against current patch):\n'+JSON.stringify(correction):''),{patch:record?.game_version||data.game_version||dataVersion,url:record?.url||null,freshness:'needs-reconciliation'});}
    else add(file,name,'mechanics',JSON.stringify(data,null,2),{patch:data.game_version||dataVersion,freshness:'needs-reconciliation'});
  }
  const gemling=path.join(engine,'data/poe2db-gemling.json');if(fs.existsSync(gemling)){const data=readJson(gemling);for(const [name,effects]of Object.entries(data.gems||{}))add(gemling,'Advanced Thaumaturgy — '+name,'mechanics',name+'\n'+strings(effects).join('\n'),{patch:data._meta?.patch_version||dataVersion,url:'https://poe2db.tw/us/Advanced_Thaumaturgy',freshness:'needs-reconciliation'});}
  const cache=path.join(engine,'data/poe2db_cache');if(fs.existsSync(cache))for(const name of fs.readdirSync(cache).filter(n=>/^[\w'-]+\.html$/.test(n)).sort()){
    const file=path.join(cache,name);if(fs.statSync(file).size>5000000){issues.push('Oversize cached page skipped: '+name);continue;}
    const html=fs.readFileSync(file,'utf8'),title=name.slice(0,-5).replace(/_/g,' ');
    // Prefer the detail panel to global navigation and unrelated page tables.
    const start=html.search(/class=["'][^"']*newItemPopup/);const content=start>=0?html.slice(Math.max(0,html.lastIndexOf('<',start)),start+24000):html;
    add(file,title+' (cached page)','mechanics',title+'\n'+htmlText(content).slice(0,14000),{url:'https://poe2db.tw/us/'+encodeURIComponent(name.slice(0,-5)),freshness:'unverified-cache',patch:null});
  }
  for(const dirName of ['corpus','shakedown']){const dir=path.join(engine,'tests/fixtures',dirName);if(!fs.existsSync(dir))continue;for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.build')).sort()){
    const file=path.join(dir,name),data=readJson(file),text=strings(data).join('\n');add(file,name.slice(0,-6).replace(/-/g,' '),'build',text,{format:'.build',freshness:'historical',patch:data.game_version||null});}}
  if(config.memories&&fs.existsSync(config.memories))for(const name of fs.readdirSync(config.memories).filter(n=>n.endsWith('.md')).sort()){const file=path.join(config.memories,name);add(file,'Project memory — '+name,'project',fs.readFileSync(file,'utf8'));}
  for(const entry of config.documents||[]){if(!['patch','guide','project'].includes(entry.kind)||!path.isAbsolute(entry.path))throw new Error('Invalid explicit document source.');if(!fs.existsSync(entry.path)){issues.push('Missing document: '+entry.title);continue;}add(entry.path,entry.title,entry.kind,fs.readFileSync(entry.path,'utf8'),{patch:entry.patch||null,url:entry.url||null,freshness:entry.kind==='patch'?'pending-reconciliation':'historical'});}
  for(const entry of config.liveSources||[]){const file=entry.path,raw=fs.readFileSync(file,'utf8'),observation=entry.format==='record'?JSON.parse(raw):null;
    const url=new URL(entry.url),official=entry.kind==='patch'&&url.protocol==='https:'&&url.hostname==='www.pathofexile.com'&&/^\/forum\/view-thread\/\d+$/.test(url.pathname)?parseOfficial(raw,entry.title.replace(/ \(live observation\)$/,'')):null;
    const text=official?official.text:observation?JSON.stringify({record:observation.record,comparison:observation.comparison,limits:observation.limits},null,2):htmlText(raw).slice(0,50000);
    add(file,entry.title,entry.kind||'mechanics',text,{url:entry.url,patch:entry.patch||null,freshness:'observed-live',observedAt:entry.observedAt,structured:entry.format==='record',numericAuthority:'requires-validation',...(official?{authority:'GGG first staff post',postId:official.postId,postedAt:official.postedAt}: {})});}
  const index={version:1,builtAt:new Date().toISOString(),coverage:{engineDataVersion:dataVersion,targetPatch:config.targetPatch||null,reconciled:false,message:'Historical datasets are indexed, not silently upgraded. Live observations do not establish full patch or calculation coverage.'},sources,passages,issues};
  index.digest=digest(JSON.stringify({sources,passages,coverage:index.coverage}));validateIndex(index);return index;
}
if(require.main===module){try{const configPath=process.argv[2],output=process.argv[3]||path.resolve(__dirname,'../.forge-knowledge/index.json');if(!configPath)throw new Error('Usage: node tools/build-knowledge.cjs <local-source-config.json> [output]');const index=buildIndex(JSON.parse(fs.readFileSync(configPath,'utf8')));fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(index));console.log(JSON.stringify({sources:index.sources.length,passages:index.passages.length,coverage:index.coverage,issues:index.issues,digest:index.digest},null,2));}catch(error){console.error(error.message);process.exitCode=1;}}
module.exports={buildIndex,htmlText};
