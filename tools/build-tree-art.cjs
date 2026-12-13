// Convert installed PoB2 artwork into browser assets. Never executes Lua.
// node tools/build-tree-art.cjs <PoB2 TreeData/version> <GGG data.json> <python>
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),zlib=require('node:zlib'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),[source,gggSource,python]=process.argv.slice(2);
if (!source || !gggSource || !python) throw Error('Expected PoB2 tree directory, pinned GGG data.json, and Python executable');
if (!fs.existsSync(path.join(source,'tree.json'))) {
  const {buildSpriteArt}=require('./build-tree-sprite-art.cjs');
  console.log(JSON.stringify(buildSpriteArt({root,source,gggSource,python})));
  return;
}
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'poe2forge-planner-data.json'))),raw=fs.readFileSync(gggSource);
if(hash(raw)!==catalog.sources.tree.sha256)throw Error('GGG geometry source changed');
const ggg=JSON.parse(raw),nativeRaw=fs.readFileSync(path.join(source,'tree.json')),native=JSON.parse(nativeRaw),view=catalog.treeView;
if(!view||view.source.sha256!==hash(raw))throw Error('Generate the pinned geometry first');
const lookup=new Map();for(const [file,entries]of Object.entries(native.ddsCoords))for(const [name,layer]of Object.entries(entries))lookup.set(name.toLowerCase(),{file,layer});
const requested=new Set(['Background2','BGTree','BGTreeActive','AscendancyMiddle','Ruby','Emerald','Sapphire','Diamond','Time-Lost Ruby','Time-Lost Emerald','Time-Lost Sapphire','Time-Lost Diamond']);
for(const overlay of Object.values(native.nodeOverlay))for(const value of Object.values(overlay))if(typeof value==='string')requested.add(value);
for(const cls of native.classes)for(const entry of [cls,...cls.ascendancies]){
  if(entry.background?.image)requested.add(entry.background.image);
  for(const size of ['Small','Large'])for(const state of ['Allocated','CanAllocate','Normal'])requested.add(entry.name+'Frame'+size+state);
}
for(const [id,node]of Object.entries(view.nodes)){
  const original=ggg.nodes[id]||ggg.skillOverrides[id];
  node.group=original?.group;
  node.decoration=Boolean(original?.isMastery);
  node.icon=(node.decoration?original?.activeEffectImage:original?.icon)?.replace(/\.png$/i,'.dds')||native.nodes[id]?.icon||null;
  if(node.icon)requested.add(node.icon);
}
for(const name of lookup.keys())if(/attribut|strength|dexterity|intelligence/.test(name)&&/passive/.test(name))requested.add(name);
const sprites={},sources={},files=new Map(),buffers=new Map(),temp=fs.mkdtempSync(path.join(os.tmpdir(),'forge-tree-art-'));
fs.mkdirSync(path.join(root,'icons'),{recursive:true});
try{
  for(const name of requested){
    const loc=lookup.get(name.toLowerCase())||lookup.get(name.toLowerCase().replace(/\.dds$/,''));if(!loc)continue;
    const key=loc.file+':'+loc.layer;
    if(files.has(key)){sprites[name]=files.get(key);continue;}
    if(!buffers.has(loc.file)){
      const input=fs.readFileSync(path.join(source,loc.file));sources[loc.file]=hash(input);buffers.set(loc.file,zlib.zstdDecompressSync(input));
    }
    const dds=buffers.get(loc.file),height=dds.readUInt32LE(12),width=dds.readUInt32LE(16),mips=dds.readUInt32LE(28),format=dds.readUInt32LE(128),layers=dds.readUInt32LE(140);
    if(dds.toString('ascii',0,4)!=='DDS '||![71,72,98,99].includes(format)||loc.layer<1||loc.layer>layers)throw Error('Unsupported DDS array: '+loc.file);
    const block=format<90?8:16;let stride=0;
    for(let m=0;m<mips;m++)stride+=Math.max(1,Math.ceil(Math.max(1,width>>m)/4))*Math.max(1,Math.ceil(Math.max(1,height>>m)/4))*block;
    if(148+stride*layers!==dds.length)throw Error('Unexpected texture-array layout: '+loc.file);
    const header=Buffer.from(dds.subarray(0,148));header.writeUInt32LE(1,140);header.writeUInt32LE(stride,20);
    const extracted=Buffer.concat([header,dds.subarray(148+(loc.layer-1)*stride,148+loc.layer*stride)]),id=hash(Buffer.from(key)).slice(0,16),output='icons/tree-'+id+'.webp',scratch=path.join(temp,id+'.dds');
    const prior=Object.values(view.art?.sprites||{}).find(s=>s.file===output),cached=prior&&view.art?.source.textures[loc.file]===sources[loc.file]&&fs.existsSync(path.join(root,output))&&hash(fs.readFileSync(path.join(root,output)))===prior.sha256;
    if(!cached){fs.writeFileSync(scratch,extracted);execFileSync(python,[path.join(__dirname,'convert-tree-texture.py'),scratch,path.join(root,output)],{windowsHide:true});}
    const sprite={file:output,width,height,sha256:hash(fs.readFileSync(path.join(root,output)))};files.set(key,sprite);sprites[name]=sprite;
  }
}finally{
  if(path.dirname(temp)===path.resolve(os.tmpdir())&&path.basename(temp).startsWith('forge-tree-art-'))fs.rmSync(temp,{recursive:true,force:true});
}
view.edges=ggg.edges.filter(e=>view.nodes[e.from]&&view.nodes[e.to]&&!view.nodes[e.from].decoration&&!view.nodes[e.to].decoration).map(e=>({from:e.from,to:e.to,...(e.orbit?{cx:e.orbitX,cy:e.orbitY}:{} )}));
view.art={source:{name:'GGG artwork distributed with Path of Building Community (PoE2)',treeSha256:hash(nativeRaw),textures:sources},sprites,overlays:native.nodeOverlay,classArt:Object.fromEntries(native.classes.flatMap(c=>[c,...c.ascendancies].filter(x=>x.background).map(x=>[x.name,x.background.image])))};
const missing=Object.values(view.nodes).filter(n=>n.icon&&!sprites[n.icon]);
view.art.missingNodeIcons=missing.map(n=>n.id);
fs.writeFileSync(path.join(root,'poe2forge-planner-data.json'),JSON.stringify(catalog)+'\n');
console.log(JSON.stringify({textures:files.size,bytes:[...files.values()].reduce((sum,s)=>sum+fs.statSync(path.join(root,s.file)).size,0),missingIcons:missing.length,edges:view.edges.length}));
