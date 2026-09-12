// Extract only numeric gem requirements; never execute upstream Lua or modify PoB2.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const sha256=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function parseLevels(text){
  const records={};
  for(const [,id,body] of text.matchAll(/^skills\["([^"]+)"\] = \{\r?\n([\s\S]*?)^\}/gm)){
    const levels=body.match(/^\tlevels = \{\r?\n([\s\S]*?)^\t\},/m)?.[1];
    if(!levels)continue;
    const table={};
    for(const [,level,required] of levels.matchAll(/^\t\t\[(\d+)\] = \{[^\r\n]*?\blevelRequirement = (\d+)(?=[, }])/gm)){
      const n=Number(level),r=Number(required);if(n>=1&&n<=40&&r>=0&&r<=100)table[n]=r;
    }
    if(Object.keys(table).length)records[id]=table;
  }
  return records;
}
function build(pobRoot,catalog){
  const gemRaw=fs.readFileSync(path.join(pobRoot,'Data/Gems.lua')),native={};
  for(const [,id,body] of gemRaw.toString().matchAll(/^\t\["([^"]+)"\] = \{\r?\n([\s\S]*?)^\t\},/gm)){
    const field=k=>body.match(new RegExp('^\\t\\t'+k+' = "([^"]+)"','m'))?.[1];
    native[id]={name:field('name'),skillId:field('grantedEffectId'),naturalMaxLevel:Number(body.match(/^\t\tnaturalMaxLevel = (\d+)/m)?.[1])};
  }
  const files={},levels={};
  for(const file of fs.readdirSync(path.join(pobRoot,'Data/Skills')).filter(f=>/^\w+\.lua$/.test(f)).sort()){
    const bytes=fs.readFileSync(path.join(pobRoot,'Data/Skills',file));files[file]=sha256(bytes);
    const parsed=parseLevels(bytes.toString());
    for(const [id,table] of Object.entries(parsed)){if(levels[id]&&JSON.stringify(levels[id])!==JSON.stringify(table))throw new Error('Conflicting requirement tables: '+id);levels[id]=table;}
  }
  let matched=0;
  for(const [id,gem] of Object.entries(catalog.gems)){
    const source=native[id];
    if(!source||source.name!==gem.name||source.skillId!==gem.skillId)throw new Error('Installed gem mapping differs from the bundled catalog: '+id);
    delete gem.levelRequirements;delete gem.naturalMaxLevel;
    if(levels[gem.skillId]){gem.levelRequirements=levels[gem.skillId];matched++;}
    if(Number.isInteger(source.naturalMaxLevel)&&source.naturalMaxLevel>=1&&source.naturalMaxLevel<=40)gem.naturalMaxLevel=source.naturalMaxLevel;
  }
  if(!matched)throw new Error('No numeric gem requirements were found.');
  catalog.sources.gemRequirements={origin:'installed-pob2',manifestSha256:sha256(fs.readFileSync(path.join(pobRoot,'manifest.xml'))),gemsSha256:sha256(gemRaw),files,matched,total:Object.keys(catalog.gems).length,scope:'Base gem level requirements from the captured PoB2 data. Attributes, support compatibility, corruption and equipment bonuses require native build validation.'};
  return catalog;
}
if(require.main===module){
  const [pobRoot,catalogFile=path.resolve(__dirname,'../poe2forge-planner-data.json')]=process.argv.slice(2);
  if(!pobRoot)throw new Error('Expected the installed PoB2 directory.');
  const catalog=build(pobRoot,JSON.parse(fs.readFileSync(catalogFile,'utf8')));
  fs.writeFileSync(catalogFile,JSON.stringify(catalog)+'\n');console.log(JSON.stringify(catalog.sources.gemRequirements));
}
module.exports={parseLevels,build};
