'use strict';
const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
let html=fs.readFileSync(path.join(root,'POE2Forge_v17.html'),'utf8');
for(const [id,file,tag] of [['forge-build-review-style','ui/build-review.css','style'],['forge-build-review-script','ui/build-review.js','script']]){
  const expression=new RegExp('<'+tag+' id="'+id+'">[\\s\\S]*?</'+tag+'>');
  if(!expression.test(html))throw Error('Missing embed '+id);
  html=html.replace(expression,()=>'<'+tag+' id="'+id+'">\n'+fs.readFileSync(path.join(root,file),'utf8')+'</'+tag+'>');
}
const canvas='<script id="forge-passive-tree-script">\n'+fs.readFileSync(path.join(root,'ui/passive-tree-canvas.js'),'utf8')+'</script>';
html=html.includes('<script id="forge-passive-tree-script">')?html.replace(/<script id="forge-passive-tree-script">[\s\S]*?<\/script>/,()=>canvas):html.replace('<script id="forge-build-review-script">',()=>canvas+'\n<script id="forge-build-review-script">');
fs.writeFileSync(path.join(root,'POE2Forge_v17.html'),html);
console.log('Embedded build review UI');
