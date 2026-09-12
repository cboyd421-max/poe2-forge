/* Compare captured live skill pages with historical records; never relabel the original dataset. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{isDeepStrictEqual}=require('node:util');
const {digest}=require('../poe2forge-knowledge');
function compareRecords(before,after){if(!before)return {status:'new-coverage',changedFields:Object.keys(after)};const fields=[...new Set([...Object.keys(before),...Object.keys(after)])];const changedFields=fields.filter(k=>!isDeepStrictEqual(before[k],after[k]));return {status:changedFields.length?'changed':'matches-captured-fields',changedFields};}
async function reconcile(config,{parser,outputDir}={}){
  const engine=config.engine,parserFile=path.join(engine,'src/ingest/poe2db.js');
  const parseSkill=parser||(await import(pathToFileURL(parserFile).href)).parseSkill;
  const baselineFile=path.join(engine,'data/skill-records.json'),baseline=JSON.parse(fs.readFileSync(baselineFile,'utf8'));
  const report={version:1,createdAt:new Date().toISOString(),targetPatch:config.targetPatch,baselineVersion:baseline.game_version,baselineHash:digest(fs.readFileSync(baselineFile)),parserHash:fs.existsSync(parserFile)?digest(fs.readFileSync(parserFile)):null,fullReconciliation:false,observations:[],skipped:[]};
  for(const source of config.liveSources||[]){
    if(source.kind!=='mechanics'||source.format==='record')continue;
    const url=new URL(source.url);if(url.protocol!=='https:'||url.hostname!=='poe2db.tw'||!url.pathname.startsWith('/us/'))throw new Error('Live skill sources must be explicit PoE2DB detail pages.');
    if(!Number.isFinite(Date.parse(source.observedAt)))throw new Error('Each captured source needs its observation time.');
    const raw=fs.readFileSync(source.path,'utf8');let record;
    try{record=parseSkill(raw);}catch(error){report.skipped.push({title:source.title,reason:'Not a skill-detail popup; retain the source as reference only.'});continue;}
    if(!record?.name)throw new Error('A captured skill page has no name.');
    const slug=value=>decodeURIComponent(value).toLowerCase().replace(/[^a-z0-9]/g,'');
    if(slug(url.pathname.slice(4))!==slug(record.name))throw new Error('The captured skill name does not match its source URL.');
    const before=baseline.records?.[record.name]?.record||null,comparison=compareRecords(before,record);
    const observation={name:record.name,url:source.url,observedAt:source.observedAt,sourceHash:digest(raw),comparison,record,knownHistoricalCorrection:baseline.user_verified_corrections?.[record.name]||null,
      limits:['Captured PoE2DB fields only; level ranges are not full per-level tables.','A ranged cost amount is the range maximum, not the cost at the requested character level.','No global data stamp change or installed-engine equivalence is implied.']};
    report.observations.push(observation);
    if(outputDir){fs.mkdirSync(outputDir,{recursive:true});const file=path.join(outputDir,record.name.replace(/[^a-z0-9]+/gi,'-')+'.json');fs.writeFileSync(file,JSON.stringify(observation,null,2));}
  }
  if(digest(fs.readFileSync(baselineFile))!==report.baselineHash)throw new Error('The source dataset changed during reconciliation. Repeat against a stable snapshot.');
  return report;
}
if(require.main===module)(async()=>{
  const configPath=process.argv[2];if(!configPath)throw new Error('Usage: node tools/reconcile-knowledge.cjs <local-source-config.json>');
  const config=JSON.parse(fs.readFileSync(configPath,'utf8')),dir=path.resolve(__dirname,'../.forge-knowledge/observations'),report=await reconcile(config,{outputDir:dir});
  fs.writeFileSync(path.resolve(dir,'../reconciliation.json'),JSON.stringify(report,null,2));
  for(const observation of report.observations){const title=observation.name+' (structured live observation)',file=path.join(dir,observation.name.replace(/[^a-z0-9]+/gi,'-')+'.json');config.liveSources=config.liveSources.filter(s=>s.title!==title);config.liveSources.push({path:file,title,kind:'mechanics',format:'record',url:observation.url,observedAt:observation.observedAt,patch:null});}
  fs.writeFileSync(configPath,JSON.stringify(config,null,2));
  console.log(JSON.stringify({baselineVersion:report.baselineVersion,targetPatch:report.targetPatch,observations:report.observations.map(o=>({name:o.name,...o.comparison})),referenceOnly:report.skipped.map(s=>s.title),fullReconciliation:false},null,2));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={compareRecords,reconcile};
