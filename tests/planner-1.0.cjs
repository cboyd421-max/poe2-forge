'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const catalog=require('../poe2forge-planner-data.json');
const planner=vm.runInNewContext(fs.readFileSync(require.resolve('../poe2forge-planner.js'),'utf8')+'; ForgePlanner', {TextEncoder});
const {buildEdges}=require('../tools/tree-geometry.cjs');

test('Planner is pinned to the 1.0 preview and current PoB data, not relabeled 0.5 IDs',()=>{
  assert.deepEqual(catalog.pobTreeVersions,['1_0']);
  assert.equal(catalog.sources.tree.sha,'73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18');
  assert.equal(catalog.sources.tree.sha256,'765bcfa6f95d7361d8f0dbd820a38b32fe0a02ecf616bfbac75eba4b8e0f5966');
  assert.equal(catalog.sources.gems.sha,'9a094f80853e72e5ca4a71530363dd5ea478dcb0');
  assert(catalog.classes.find(c=>c.name==='Duelist').ascendancies.some(a=>a.name==='Master at Arms'));
  assert(catalog.classes.find(c=>c.name==='Shadow').ascendancies.some(a=>a.name==='Infiltrator'));
  assert.equal(Object.keys(catalog.gems).length,970);
  assert.equal(catalog.sources.gemRequirements.matched,970);
  assert.equal(catalog.sources.gemRequirements.gemsSha256,catalog.sources.gems.sha256);
});
test('Third weapon equipment has exact upstream IDs; unverified extra charm positions are absent',()=>{
  assert.deepEqual(catalog.inventorySlots['Weapon 1 Set 3'],{id:'Weapon3',slot_x:0});
  assert.deepEqual(catalog.inventorySlots['Weapon 2 Set 3'],{id:'Offhand3',slot_x:0});
  for(const n of [4,5,6])assert.equal(catalog.inventorySlots['Charm '+n],undefined);
  assert.equal(catalog.sources.inventorySlots.sha,catalog.sources.gems.sha);
});
test('Existing .build guides retain known and unknown fields through validation and serialization',()=>{
  const guide={name:'Historical guide',passives:[{id:'strength89',weapon_set:2,level_interval:[0,100]}],inventory_slots:[{inventory_id:'Weapon3',additional_text:'Reference only'}],future:{preserve:true}};
  assert.deepEqual(JSON.parse(planner.serialize(planner.parse(JSON.stringify(guide)).build)),guide);
  assert.throws(()=>planner.validate({name:'Unverified passive scope',passives:[{id:'strength89',weapon_set:3}]}),/0, 1, or 2/);
});
test('Tree edges derive from real adjacency, preserve same-orbit arcs and exclude decorations',()=>{
  const tree={groups:{7:{x:0,y:0}},nodes:{1:{x:10,y:0,group:7,orbit:1,out:['2','3']},2:{x:0,y:10,group:7,orbit:1,in:['1']},3:{x:0,y:0,out:['1']}}};
  const view={nodes:{1:{},2:{},3:{decoration:true}}};
  assert.deepEqual(buildEdges(tree,view),[{from:1,to:2,cx:0,cy:0}]);
  assert(catalog.treeView.nodes[37]);
  assert(catalog.treeView.nodes[1718]);
  assert(catalog.treeView.nodes[49874]);
  assert(!catalog.treeView.nodes[9]);
});
