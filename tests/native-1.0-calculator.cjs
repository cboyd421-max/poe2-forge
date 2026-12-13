/* Opt-in 1.0 smoke and coverage controls. Synthetic builds only. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),pob=process.env.FORGE_NATIVE_POB,python=process.env.FORGE_NATIVE_PYTHON;
if(!pob||!python)throw Error('Set FORGE_NATIVE_POB and FORGE_NATIVE_PYTHON.');
const gem=(name,id,skill,enabled=true)=>`<Gem nameSpec="${name}" gemId="Metadata/Items/Gems/${id}" skillId="${skill}" level="1" quality="0" enabled="${enabled}"/>`;
const spark=gem('Spark','SkillGemSpark','SparkPlayer');
const shred=gem('Shred','SkillGemWolfShred','WolfShredPlayer');
const rakiata=enabled=>gem("Rakiata's Flow",'SkillGemRakiatasFlowSupport','SupportRakiatasFlowPlayer',enabled);
const uul=gem("Uul-Netol's Embrace",'SkillGemUulNetolsEmbraceSupport','SupportUulNetolsEmbracePlayer');
const garukhan=gem("Garukhan's Resolve",'SkillGemGarukhansResolveSupport','SupportGarukhansResolvePlayer');
const xml=gems=>`<PathOfBuilding2><Build targetVersion="0_1" characterLevelAutoMode="false" className="Sorceress" ascendClassName="None" level="65" mainSocketGroup="1"/><Tree activeSpec="1"><Spec treeVersion="1_0" classId="7" classInternalId="7" ascendClassId="0" nodes=""/></Tree><Items activeItemSet="1"><ItemSet id="1"/></Items><Skills activeSkillSet="1"><SkillSet id="1"><Skill label="Control" enabled="true" mainActiveSkill="1">${gems}</Skill></SkillSet></Skills><Config/></PathOfBuilding2>`;
const cases=[['plain-spark',spark],['rakiata-unverified',spark+rakiata(true)],['disabled-rakiata',spark+rakiata(false)],['uul-unverified',spark+uul],['garukhan-unverified',shred+garukhan]],results=[];
for(const [name,gems] of cases){
  const run=spawnSync(python,['-I',path.join(root,'tools/pob2/worker.py'),pob],{input:JSON.stringify({xml:xml(gems),skillGroup:1}),encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:2e6});
  if(run.error||run.status)throw Error(name+': '+(run.error?.message||run.stderr||run.stdout));
  const result=JSON.parse(run.stdout);
  assert.ok(Number.isFinite(result.stats.Life),name);
  results.push({name,version:result.version,skill:result.skill,stats:result.stats,validation:result.validation});
  console.log(JSON.stringify({name,version:result.version,dps:result.stats.TotalDPS,coverage:result.validation.patchCoverage.issues.map(x=>x.name),valid:result.validation.valid}));
}
assert.equal(results[0].validation.valid,true);
assert.ok(results[0].stats.TotalDPS>0);
assert.equal(results[0].validation.patchCoverage.issues.length,0);
assert.ok(results[1].validation.patchCoverage.issues.some(x=>x.name==="Rakiata's Flow"));
assert.equal(results[1].validation.valid,false);
assert.equal(results[2].validation.patchCoverage.issues.length,0,'Disabled support must not block a build');
assert.ok(results[3].validation.patchCoverage.issues.some(x=>x.name==="Uul-Netol's Embrace"));
assert.ok(results[4].validation.patchCoverage.issues.some(x=>x.name==="Garukhan's Resolve"));
if(process.env.FORGE_NATIVE_RECEIPT)fs.writeFileSync(process.env.FORGE_NATIVE_RECEIPT,JSON.stringify({at:new Date().toISOString(),status:'PASS',controls:results.length,results},null,2));
console.log('PASS: '+results.length+' native 1.0 calculation controls');
