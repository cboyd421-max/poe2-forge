const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const core=require('../poe2forge-advisor-core'),{createAdvisor}=require('../poe2forge-advisor-server');
const requestText='I want a werewolf build for my level 65 Gemling Legionaire. My budget is 6000 Div for gear. Compare damage, speed and survivability and where spending less offers little trade offs.';
test('Whole-build brief recognizes the acceptance request and uses a spending ceiling',()=>{const b=core.parseBrief(requestText);assert.equal(b.level,65);assert.equal(b.className,'Mercenary');assert.equal(b.ascendancy,'Gemling Legionnaire');assert.equal(b.archetype,'Werewolf');assert.deepEqual(b.budget,{amount:6000,currency:'divine'});assert.equal(b.spendingRule,'ceiling');assert.deepEqual(b.priorities,['damage','survival','speed','value']);assert.equal(b.unresolvedRequest,requestText);});
test('Brief keeps ambiguity and imported-character conflicts visible',()=>{const b=core.parseBrief('Level 65 Gemling, 6k div', {level:62,ascendancy:'Deadeye'});assert.equal(b.budget.amount,6000);assert.equal(b.issues.length,2);assert.equal(core.parseBrief('Level 65 now, level 90 later, 6,000 divines').issues.length,1);assert.equal(core.parseBrief('Spend 5 div or 50 exalted').budget,null);assert.throws(()=>core.parseBrief('level 999 Gemling'));assert.throws(()=>core.parseBrief('x'.repeat(6001)));});
function proposal(){return {summary:'Evidence is incomplete.',feasibility:'needs-evidence',questions:['Confirm remaining trial rewards.'],sources:['source1'],alternatives:[{name:'Wolf direction',focus:'balanced',rationale:'Investigate the werewolf interactions in the cited record.',tradeoffs:['Practical clear speed needs testing.'],sources:['source1'],gear:[],skills:[],treeNodeIds:null,progression:[],unknowns:['A complete current tree and equipment are missing.']}]};}
const catalog=require('../poe2forge-planner-data.json');
const skillOption=(name,level)=>({skills:[{name:'Skill group',gems:[{name,level,quality:0}]}]});
test('Live-response regressions flag invented gems and level-20 werewolf gems at character level 65',()=>{
  assert.match(core.checkSkills(skillOption('Persistence Ground I',1),catalog,65).issues.join(' '),/not in.*catalog/);
  assert.equal(core.checkSkills(skillOption('Purity of Ice',15),catalog,65).valid,true);
  for(const name of ['Pounce','Shred','Cross Slash','Lunar Assault','Lunar Blessing','Arctic Howl']){
    const high=core.checkSkills(skillOption(name,20),catalog,65);assert.equal(high.valid,false,name);assert.match(high.issues.join(' '),/requires character level 90/);assert.match(high.issues.join(' '),/base gem level.*15/);
    assert.equal(core.checkSkills(skillOption(name,15),catalog,65).valid,true,name);
  }
});
test('Gem checks enforce level boundaries without silently changing the proposal',()=>{
  const option=skillOption('Pounce',16),before=JSON.stringify(option);
  assert.equal(core.checkSkills(option,catalog,65).valid,false);assert.equal(core.checkSkills(option,catalog,66).valid,true);assert.equal(JSON.stringify(option),before);
  assert.equal(core.checkSkills(skillOption('Pounce',15),catalog,63).valid,false);assert.equal(core.checkSkills(skillOption('Pounce',15),catalog,64).valid,true);
  assert.equal(core.checkSkills(skillOption('Cooldown Recovery I',1),catalog,65).valid,true);
  assert.equal(core.checkSkills(skillOption('Cooldown Recovery I',20),catalog,65).valid,false);
});
test('Planning references supply only known normal base levels for the intended character',()=>{
  const reference=core.planningConstraints(catalog,65);assert.equal(reference.intendedCharacterLevel,65);assert.equal(Math.max(...reference.gemLevels.Pounce),15);assert.ok(!reference.gemLevels.Pounce.includes(20));assert.deepEqual(reference.gemLevels['Cooldown Recovery I'],[1]);assert.equal(reference.gemLevels['Persistence Ground I'],undefined);
  assert.match(reference.evidenceRule,/at least one relevant source ID/);assert.match(reference.scope,/not an imported character/);assert.ok(JSON.stringify(reference).length<40000);
  assert.deepEqual(core.planningConstraints(catalog,null).gemLevels,{});assert.equal(Math.max(...core.planningConstraints(catalog,66).gemLevels.Pounce),16);
  for(const [name,levels] of Object.entries(reference.gemLevels))for(const level of levels)assert.equal(core.checkSkills(skillOption(name,level),catalog,65).valid,true,name+' '+level);
});
test('Unknown requirements, ambiguous names and missing character level fail closed',()=>{
  const option=skillOption('Pounce',1),missing={gems:{a:{name:'Pounce',skillId:'a'}}};
  assert.match(core.checkSkills(option,missing,65).issues.join(' '),/not established/);
  assert.match(core.checkSkills(option,{gems:{...missing.gems,b:{name:'Pounce',skillId:'b'}}},65).issues.join(' '),/multiple skills/);
  assert.equal(core.checkSkills(option,catalog,null).valid,false);assert.equal(core.checkSkills(skillOption('pounce',1),catalog,65).valid,false);
  for(const level of [0,41,1.5,null])assert.equal(core.checkSkills(skillOption('Pounce',level),catalog,65).valid,false);
});
test('Requirement extraction reads numeric level tables and leaves code inert',()=>{
  const {parseLevels}=require('../tools/build-gem-requirements.cjs');
  const lua='skills["Example"] = {\n\tlevels = {\n\t\t[1] = { 15, levelRequirement = 0, cost = { Mana = 10, }, },\n\t\t[15] = { levelRequirement = 64, },\n\t\t[16] = { levelRequirement = os.execute("bad"), },\n\t\t[17] = { levelRequirement = -1, },\n\t},\n}\n';
  assert.deepEqual(parseLevels(lua),{Example:{1:0,15:64}});assert.deepEqual(parseLevels(lua.replace(/\n/g,'\r\n')),parseLevels(lua));
  assert.equal(catalog.sources.gemRequirements.matched,Object.keys(catalog.gems).length);assert.match(catalog.sources.gemRequirements.manifestSha256,/^[a-f0-9]{64}$/);
});
test('AI results reject invented metrics, foreign source IDs, malformed changes and extra properties',()=>{const p=proposal();core.validatePlan(p,['source1']);assert.throws(()=>core.validatePlan({...p,dps:123456},['source1']));assert.throws(()=>core.validatePlan(p,[]));const bad=proposal();bad.alternatives[0].treeNodeIds=[1,1];assert.throws(()=>core.validatePlan(bad,['source1']));const unsafe=proposal();unsafe.alternatives[0].gear=[{slot:'whatever',target:'bad',itemText:null,sources:[]}];assert.throws(()=>core.validatePlan(unsafe,['source1']));});
test('Proposed builds and their item or skill directions cannot omit citations',()=>{
  for(const change of [p=>p.sources=[],p=>p.alternatives[0].sources=[],p=>p.alternatives[0].gear=[{slot:'Amulet',target:'A life amulet',itemText:null,sources:[]}],p=>p.alternatives[0].skills=[{name:'Shred',gems:[{name:'Shred',level:1,quality:0}],sources:[]}]]){const p=proposal();change(p);assert.throws(()=>core.validatePlan(p,['source1']),/evidence/);}
  const empty=proposal();empty.sources=[];empty.alternatives=[];core.validatePlan(empty,[]);
});
const now=Date.parse('2026-09-11T12:00:00Z'),settings={budget:6000,currency:'divine',league:'Test league',contextHash:'config',engineIdentity:'engine',now};
function candidate(id,cost,dps,ehp){return {id,codeHash:id,contextHash:'config',engineIdentity:'engine',calculated:true,validation:{valid:true},stats:{CombinedDPS:dps,TotalEHP:ehp},price:{amount:cost,complete:true,currency:'divine',league:'Test league',observedAt:'2026-09-11T11:00:00Z',source:'user-observed',codeHash:id}};}
test('Budget frontier identifies cheaper near-equivalent builds and marginal gains',()=>{const a=candidate('value',1000,98000,9900),b=candidate('costly',5000,100000,10000),c=candidate('dominated',5500,97000,9000);const r=core.compareCandidates([a,b,c],settings);assert.deepEqual(r.frontier,['value','costly']);assert.ok(r.near.some(n=>n.cheaper==='value'&&n.expensive==='costly'&&n.saving===4000));assert.equal(r.upgrades[0].extraCost,4000);assert.equal(r.accepted.length,3);});
test('Price and calculation mismatches never enter budget rankings',()=>{const cases=[c=>c.contextHash='different',c=>c.engineIdentity='different',c=>c.validation.valid=false,c=>c.stats.TotalEHP=undefined,c=>c.price.currency='chaos',c=>c.price.league='Other',c=>c.price.complete=false,c=>c.price.observedAt='2026-09-01',c=>c.price.observedAt='2026-09-12',c=>c.price.codeHash='old',c=>c.price.amount=6500,c=>c.price.amount=null,c=>c.price.source='AI estimate'];for(const mutate of cases){const c=candidate('bad',200,100,100);mutate(c);const r=core.compareCandidates([c],settings);assert.equal(r.accepted.length,0);assert.equal(r.excluded.length,1);}});
test('Missing, zero and invalid metrics, budgets and tolerances fail safely',()=>{assert.throws(()=>core.compareCandidates([],{...settings,budget:NaN}));assert.throws(()=>core.compareCandidates([],{...settings,tolerance:0.9}));assert.throws(()=>core.compareCandidates([candidate('same',1,1,1),candidate('same',1,1,1)],settings));assert.equal(core.compareCandidates([candidate('zero',0,0,10)],settings).accepted.length,0);});
test('OpenAI adapter keeps keys server-side, sends bounded source data, and verifies its response',async()=>{
  const captures=[],lib={status:()=>({available:true,coverage:{reconciled:false}}),search:()=>[{source:{id:'source1',title:'Pounce',kind:'mechanics',patch:'old',freshness:'needs-reconciliation',evidenceNotes:['A historical tooltip conflict remains unresolved.'],numericAuthority:'requires-validation'},text:'A werewolf skill.'}]};
  let service;const server=http.createServer((req,res)=>service.handle(req,res,new URL(req.url,'http://fixture').pathname)||res.writeHead(404).end());await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port,base='http://127.0.0.1:'+port;
  service=createAdvisor({port,root:require('node:path').resolve(__dirname,'..'),env:{},libraryLoader:()=>lib,fetchImpl:async(url,options)=>{captures.push({url,body:JSON.parse(options.body),headers:options.headers});return new Response(JSON.stringify({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(proposal())}]}]}),{status:200});}});
  const post=(route,body,origin=base)=>fetch(base+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
  try{
    assert.equal((await post('/advisor-plan',{request:requestText})).status,400);
    assert.equal((await post('/advisor-config',{key:'test-key-never-a-real-secret'},'https://evil.example')).status,403);
    const setup=await post('/advisor-config',{key:'test-key-never-a-real-secret',model:'test-model'});assert.equal(setup.status,200);assert.ok(!(await setup.text()).includes('test-key'));
    const body={request:requestText,context:{league:'Test league'}};const response=await post('/advisor-plan',body);const result=await response.json();assert.equal(response.status,200);assert.equal(result.calculated,false);assert.equal(result.brief.budget.amount,6000);assert.ok(result.requestHash);
    assert.equal(captures[0].url,'https://api.openai.com/v1/responses');assert.equal(captures[0].body.store,false);assert.equal(captures[0].body.text.format.strict,true);assert.equal(captures[0].body.max_output_tokens,9000);assert.ok(!JSON.stringify(captures[0].body).includes('test-key'));assert.equal(captures.length,1);
    const evidence=JSON.parse(captures[0].body.input).sources[0];assert.ok(evidence.evidenceNotes[0].includes('conflict'));assert.equal(evidence.numericAuthority,'requires-validation');
    const changed=await (await post('/advisor-plan',{...body,context:{league:'Test league',budget:{amount:2500,currency:'divine'}}})).json();assert.equal(changed.brief.budget.amount,2500);assert.ok(changed.brief.issues.some(i=>i.includes('overrides')));
    await post('/advisor-config',{clear:true});assert.equal((await (await fetch(base+'/advisor-status')).json()).configured,false);
  }finally{await new Promise(r=>server.close(r));}
});
test('Provider rejection, incomplete generation and invalid citations fail without exposing provider bodies',async()=>{
  const lib={status:()=>({coverage:{}}),search:()=>[{source:{id:'source1',title:'Reference',kind:'guide'},text:'Example'}]};
  for(const response of [new Response('private provider diagnostic',{status:401}),new Response(JSON.stringify({status:'incomplete',output:[]})),new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({...proposal(),sources:['fabricated']})}]}]}))]){
    const service=createAdvisor({root:require('node:path').resolve(__dirname,'..'),port:1,env:{OPENAI_API_KEY:'test-only-key'},libraryLoader:()=>lib,fetchImpl:async()=>response});
    await assert.rejects(service.plan({request:requestText},new AbortController().signal),error=>!error.message.includes('private provider diagnostic'));
  }
});
