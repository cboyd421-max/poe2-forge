'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {TreeCanvas,zoomAt,connectionPath}=require('../ui/passive-tree-canvas.js');
const data=require('../poe2forge-planner-data.json').treeView;
test('A redraw is scheduled even though the renderer has a frame-art method',async()=>{
  let draws=0;const viewer={frame:TreeCanvas.prototype.frame,draw:()=>draws++};
  TreeCanvas.prototype.requestDraw.call(viewer);TreeCanvas.prototype.requestDraw.call(viewer);
  await new Promise(resolve=>queueMicrotask(resolve));assert.equal(draws,1);
  viewer.destroyed=true;TreeCanvas.prototype.requestDraw.call(viewer);await Promise.resolve();assert.equal(draws,1);
});
test('Zoom keeps the world point beneath the cursor fixed, including clamp boundaries',()=>{
  const size={width:960,height:720},pointer={x:181,y:509};
  for(const factor of [1.4,.2,1000,.000001]){
    const camera={x:-10650,y:-3724.53,scale:.27},next=zoomAt(camera,factor,pointer,size);
    for(const [axis,dimension]of [['x','width'],['y','height']])assert(Math.abs(camera[axis]+(pointer[axis]-size[dimension]/2)/camera.scale-next[axis]-(pointer[axis]-size[dimension]/2)/next.scale)<1e-8);
    assert(next.scale>=.012&&next.scale<=1.35);
  }
});
test('Connection preview finds a shortest connection without crossing decorative mastery art or mutating allocations',()=>{
  const nodes={1:{adjacent:[2,6]},2:{adjacent:[1,3]},3:{adjacent:[2,4]},4:{adjacent:[3]},5:{adjacent:[]},6:{decoration:true,adjacent:[1,4]}},allocated=new Set([1]);
  assert.deepEqual(connectionPath(4,allocated,nodes),[1,2,3,4]);assert.deepEqual(connectionPath(5,allocated,nodes),[]);assert.deepEqual(connectionPath(1,allocated,nodes),[]);assert.deepEqual([...allocated],[1]);
});
test('Every shipped tree sprite has a safe relative path and matches its recorded content hash',()=>{
  assert(data.art&&Object.keys(data.art.sprites).length>400);
  for(const s of Object.values(data.art.sprites)){
    assert.match(s.file,/^icons\/tree-[a-f0-9]+\.webp$/);
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..',s.file))).digest('hex'),s.sha256);
    assert(s.width>0&&s.height>0);
  }
  assert(data.art.sprites['Art/2DArt/SkillIcons/passives/DruidShapeshiftWolfNotable.dds']);
  assert(data.art.sprites[data.art.classArt['Gemling Legionnaire']]);
});
test('Arc geometry references real endpoints and excludes decorative pseudo-passives',()=>{
  assert(data.edges.some(e=>Number.isFinite(e.cx)&&Number.isFinite(e.cy)));
  for(const e of data.edges){assert(data.nodes[e.from]&&data.nodes[e.to]);assert(!data.nodes[e.from].decoration&&!data.nodes[e.to].decoration);}
});
test('Shipped embedded UI matches its editable sources exactly',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../POE2Forge_v17.html'),'utf8');
  for(const [id,file,tag]of [['forge-build-review-style','build-review.css','style'],['forge-build-review-script','build-review.js','script'],['forge-passive-tree-script','passive-tree-canvas.js','script']]){
    const embedded=html.match(new RegExp('<'+tag+' id="'+id+'">([\\s\\S]*?)</'+tag+'>'))[1];
    assert.equal(embedded.trim(),fs.readFileSync(path.join(__dirname,'../ui',file),'utf8').trim());
  }
});
