'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require.resolve('../POE2Forge_v17.html'),'utf8');
const source=html.match(/<script id="forge-build-review-script">([\s\S]*?)<\/script>/)[1];
const ctx={module:{exports:{}}};vm.runInNewContext(source,ctx);const review=ctx.module.exports;
const catalog=require('../poe2forge-planner-data.json'),data=catalog.treeView;
test('Map provenance matches the planner; Templar and Druid share the official root',()=>{
  assert.equal(data.source.sha256,catalog.sources.tree.sha256);assert.equal(data.version,'1.0.0 preview');
  assert.deepEqual(data.nodes[61525].classes,['Templar','Druid']);assert.deepEqual(data.nodes[50986].classes,['Duelist','Mercenary']);
  assert.equal(data.nodes[61525].type,'start');assert(data.nodes[61525].adjacent.includes(13855));
});
test('Unknown tree versions and unknown nodes never silently become a different allocation',()=>{
  let selection=review.treeSelection([61525,13855,999999],data,'1_0');assert.equal(selection.nodes.length,2);assert.equal(selection.missing[0],999999);
  for(const version of ['0_4','0_5','1_1']){selection=review.treeSelection([61525],data,version);assert.equal(selection.supported,false);assert.equal(selection.nodes.length,0);assert.equal(selection.missing[0],61525);}
});
test('Alternate-root advice distinguishes the class, setup socket and removal evidence',()=>{
  const text=review.startAdvice([data.nodes[61525]],'Mercenary');assert.match(text,/Templar variant/);assert.match(text,/ordinary allocated jewel socket/);assert.match(text,/not in-game/);assert.match(text,/another Ruby is unnecessary/);
  assert.doesNotMatch(review.startAdvice([data.nodes[61525]],'Druid'),/Templar variant/);
});
test('Review renders untrusted text inertly and uses the chosen saved candidate',()=>{
  assert.equal(review.esc('<img src="x" onerror=alert(1)>'), '&lt;img src=&quot;x&quot; onerror=alert(1)&gt;');
  const advisor=fs.readFileSync(require.resolve('../poe2forge-advisor.js'),'utf8');
  assert.match(advisor,/source=await inspect\(c.code\);await ForgeBuildReview.open\(\{xml:source.xml/);
  assert.doesNotMatch(source,/localStorage\.setItem|setCurrentBuild\(/);
  assert.match(source,/known\?\.support/);assert.match(source,/activeSkillSet/);assert.match(source,/activeItemSet/);
});
