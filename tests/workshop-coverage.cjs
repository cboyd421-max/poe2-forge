'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function harness(){
  const elements=new Map(),window={};
  const source=fs.readFileSync(path.join(__dirname,'../poe2forge-workshop.js'),'utf8').replace('  init();','  window.testHooks={nativeResult,resultWarnings,renderStats,setState:value=>{state=value;}};');
  vm.runInNewContext(source,{window,document:{getElementById:id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);}},Date,console});
  return {...window.testHooks,elements};
}
const input={stats:{TotalDPS:12.8,Life:100},skill:'Spark',skillGroup:1,validation:{valid:false,issues:["Rakiata's Flow: 1.0 requires Empowered hits."],patchCoverage:{issues:[{name:"Rakiata's Flow"}]}}};
const engine={version:'0.25.0',identity:'fixture'};
test('Native coverage survives stored results and appears beside Workshop estimates',()=>{
  const h=harness(),result=h.nativeResult(input,engine);
  assert.equal(result.validation.valid,false);assert.notEqual(result.validation,input.validation);
  h.setState({baselineResult:result,candidateResult:result});h.renderStats();
  const note=h.elements.get('workshop-stats-note').textContent;
  assert.match(note,/Informational PoB estimates/);assert.match(note,/Rakiata's Flow/);assert.match(note,/Empowered/);
  assert.equal((note.match(/Rakiata's Flow/g)||[]).length,1);
});
test('A saved legacy native result requires a fresh audit; passing controls remain clear',()=>{
  const h=harness();assert.match(h.resultWarnings({native:true})[0],/Recalculate/);
  assert.equal(h.resultWarnings({native:true,validation:{valid:true,issues:[]}}).length,0);
});
test('Warning text is inert, while malformed metrics remain rejected',()=>{
  const h=harness(),result=h.nativeResult({...input,validation:{valid:false,issues:['<img src=x onerror=alert(1)>']}},engine);
  h.setState({baselineResult:result,candidateResult:result});h.renderStats();
  assert.match(h.elements.get('workshop-stats-note').textContent,/<img/);
  assert.equal(h.elements.get('workshop-stats-note').innerHTML,undefined);
  assert.throws(()=>h.nativeResult({...input,stats:{TotalDPS:Infinity}},engine),/invalid results/);
});
