// Regenerate the bundled ID map from downloaded, pinned upstream inputs.
// Usage: node tools/build-planner-catalog.cjs tree.json Gems.lua sources.json InventorySlots.lua
// sources.json: {tree:{sha,message,date},gems:{sha,date}}. See README provenance.
// This script performs no network requests and executes no upstream Lua code.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const [treeFile, gemsFile, sourcesFile, inventoryFile] = process.argv.slice(2);
if (!treeFile || !gemsFile || !sourcesFile) throw new Error('Expected tree JSON, Gems.lua, and sources JSON paths');
const treeRaw = fs.readFileSync(treeFile), gemRaw = fs.readFileSync(gemsFile);
const upstream = JSON.parse(fs.readFileSync(sourcesFile,'utf8').replace(/^\uFEFF/,''));
const tree = JSON.parse(treeRaw);
for (const source of [upstream.tree,upstream.gems]) if (!/^[a-f0-9]{40}$/.test(source.sha)) throw new Error('Expected a pinned upstream commit');
const family = /^1\.0\.0(?: preview)?$/.test(upstream.tree.message) ? '1_0' : /^0\.5(?:\.|$)/.test(upstream.tree.message) ? '0_5' : null;
if (!family) throw new Error('Review PoB tree version compatibility before adopting a new series');
if (family === '1_0' && !inventoryFile) throw new Error('The 1.0 catalog requires its pinned inventory mapping');
const nodes = {};
for (const [hash,n] of Object.entries({...tree.nodes,...tree.skillOverrides})) {
  if (typeof n.id === 'string') nodes[hash] = [n.id,n.name || n.id,!!n.classStartIndex || n.classStartIndex === 0 || /Start$/.test(n.id)];
}
const classes = tree.classes.filter(c=>c?.name).map(c=>({name:c.name,overrides:c.overridePairs || {},ascendancies:c.ascendancies.filter(a=>a?.name).map(a=>({id:a.id,name:a.name,overrides:a.overridePairs || {}}))}));
const gems = {};
for (const [,id,body] of gemRaw.toString().matchAll(/^\t\["([^"]+)"\] = \{\r?\n([\s\S]*?)^\t\},/gm)) {
  const field = key=>body.match(new RegExp('^\\t\\t'+key+' = "([^"]+)"','m'))?.[1];
  if (!field('name') || !field('gameId')) throw new Error('Incomplete gem '+id);
  gems[id] = {id:field('gameId'),name:field('name'),support:/\bsupport = true/.test(body),meta:/\bmeta = true/.test(body),skillId:field('grantedEffectId')};
}
if (Object.keys(nodes).length < 3000 || Object.keys(gems).length < 500) throw new Error('Unexpected catalog shape');
const sha256 = b=>crypto.createHash('sha256').update(b).digest('hex');
const treeSource = {sha:upstream.tree.sha,message:upstream.tree.message,date:upstream.tree.date};
const gemSource = {sha:upstream.gems.sha,date:upstream.gems.date};
const data = {version:upstream.tree.message,pobTreeVersions:[family],sources:{tree:{...treeSource,url:`https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/${upstream.tree.sha}/data.json`,sha256:sha256(treeRaw)},gems:{...gemSource,url:`https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/${upstream.gems.sha}/src/Data/Gems.lua`,sha256:sha256(gemRaw)}},nodes,classes,gems};
if (inventoryFile) {
  const raw = fs.readFileSync(inventoryFile), inventorySlots = {};
  for (const [,name,id,x] of raw.toString().matchAll(/^\s*\["([^"]+)"\]\s*=\s*\{\s*id\s*=\s*"([^"]+)",\s*slot_x\s*=\s*(\d+)\s*\},?\s*$/gm)) inventorySlots[name] = {id,slot_x:Number(x)};
  if (Object.keys(inventorySlots).length < 15 || family === '1_0' && !inventorySlots['Weapon 1 Set 3']) throw new Error('Incomplete inventory mapping');
  data.inventorySlots = inventorySlots;
  data.sources.inventorySlots = {...gemSource,url:`https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/${upstream.gems.sha}/src/Data/InventorySlots.lua`,sha256:sha256(raw)};
}
fs.writeFileSync(path.resolve(__dirname,'../poe2forge-planner-data.json'),JSON.stringify(data)+'\n');
console.log(`Built ${data.version} map: ${Object.keys(nodes).length} passive IDs, ${Object.keys(gems).length} gem IDs`);
