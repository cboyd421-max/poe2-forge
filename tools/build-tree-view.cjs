// Build a review-only geometry map from the same pinned GGG export as the planner.
// Usage: node tools/build-tree-view.cjs path/to/data.json
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const catalog=require('../poe2forge-planner-data.json');
const raw=fs.readFileSync(process.argv[2]);
if(crypto.createHash('sha256').update(raw).digest('hex')!==catalog.sources.tree.sha256)throw Error('Tree does not match the pinned planner source');
const tree=JSON.parse(raw),nodes={};
for(const [id,n] of Object.entries(tree.nodes)){
  if(!Number.isFinite(n.x)||!Number.isFinite(n.y))continue;
  const roots=n.classStartIndex===undefined?[]:Array.isArray(n.classStartIndex)?n.classStartIndex:[n.classStartIndex];
  const asc=tree.classes.flatMap(c=>c.ascendancies).find(a=>a.id===n.ascendancyId);
  nodes[id]={id:Number(id),name:(n.isAscendancyStart?(asc?.name||n.name):n.name)||n.id||`Passive ${id}`,x:n.x,y:n.y,stats:n.stats||[],type:n.isAscendancyStart?'ascendancy-start':roots.length?'start':n.isKeystone?'keystone':n.isNotable?'notable':n.isJewelSocket?'socket':'small',ascendancy:n.ascendancyId||null,classes:roots.map(i=>tree.classes[i]?.name).filter(Boolean),adjacent:[...new Set([...(n.in||[]),...(n.out||[])].map(Number).filter(Number.isFinite))],decoration:Boolean(n.isMastery)};
}
const data={version:catalog.version,pobTreeVersions:catalog.pobTreeVersions,source:catalog.sources.tree,nodes};
data.edges=require('./tree-geometry.cjs').buildEdges(tree,data);
catalog.treeView=data;
fs.writeFileSync(path.resolve(__dirname,'../poe2forge-planner-data.json'),JSON.stringify(catalog)+'\n');
console.log('Built tree geometry for '+Object.keys(nodes).length+' nodes');
