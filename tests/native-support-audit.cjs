/* Opt-in integration controls using the installed PoB2 worker, not the live server. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),catalog=require('../poe2forge-planner-data.json');
const pob=process.env.FORGE_NATIVE_POB,python=process.env.FORGE_NATIVE_PYTHON;
if(!pob||!python)throw Error('Set FORGE_NATIVE_POB and FORGE_NATIVE_PYTHON for native integration controls.');
const gem=(name,enabled=true)=>{const [id,g]=Object.entries(catalog.gems).find(([,g])=>g.name===name)||[];assert.ok(id,name);return `<Gem nameSpec="${name}" gemId="${id}" skillId="${g.skillId}" level="1" quality="0" enabled="${enabled}"/>`;};
const group=(name,gems,enabled=true)=>`<Skill label="${name}" enabled="${enabled}" mainActiveSkill="1" includeInFullDPS="false">${gems}</Skill>`;
const main=group('Main Shred',gem('Shred'));
const utility=enabled=>group('Uncast colour utility',gem('Pounce')+gem('Rage I')+gem('Rapid Attacks II')+gem('Cold Attunement'),enabled);
const build=(skills,nodes='')=>`<PathOfBuilding2><Build targetVersion="0_1" characterLevelAutoMode="false" className="Mercenary" ascendClassName="Gemling Legionnaire" level="65" mainSocketGroup="1"/><Tree activeSpec="1"><Spec treeVersion="0_5" classId="9" ascendClassId="3" nodes="${nodes}"/></Tree><Items activeItemSet="1"><ItemSet id="1"/></Items><Skills activeSkillSet="1"><SkillSet id="1">${skills}</SkillSet></Skills><Config/></PathOfBuilding2>`;
const results=[];
for(const [name,xml] of [
  ['uncast-utility-counts',build(main+utility(true))],
  ['disabled-utility-does-not-count',build(main+utility(false))],
  ['incompatible-warcry-support',build(group('Shred',gem('Shred')+gem('Enraged Warcry I')))],
  ['gem-studded-tie',build(main+utility(true),'55536,3084,30996')],
  ['pounce-mark-active-gem',build(group('Pounce with mark',gem('Pounce')+gem('Freezing Mark')+gem('Charged Mark')))],
  ['herald-granted-skill-support',build(group('Herald of Ice',gem('Herald of Ice')+gem('Frozen Spite')))],
  ['charged-mark-without-mark',build(group('Shred with Charged Mark',gem('Shred')+gem('Charged Mark')))]
]){
 const run=spawnSync(python,['-I',path.join(root,'tools/pob2/worker.py'),pob],{input:JSON.stringify({xml}),encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:2e6});
 if(run.error||run.status!==0)throw Error(name+': '+(run.error?.message||run.stderr||run.stdout));
 const data=JSON.parse(run.stdout),audit=data.validation?.supportAudit;
 assert.ok(audit,name);results.push({name,audit,issues:data.validation.issues});
 console.log(JSON.stringify(results.at(-1)));
}
assert.deepEqual(results[0].audit.counts,{Red:1,Green:1,Blue:1});
assert.equal(results[0].audit.issues.length,0);
assert.deepEqual(results[1].audit.counts,{Red:0,Green:0,Blue:0});
assert.ok(results[2].audit.issues.some(v=>/Enraged Warcry.*not applied by PoB2/.test(v)));
assert.ok(results[3].audit.allocatedNodes.includes('Gem Studded'));
assert.equal(results[3].audit.mostNumerous.length,3);
assert.equal(results[3].audit.nativeMostNumerous.length,1);
assert.ok(results[3].audit.issues.some(v=>/tied support colours/.test(v)));
assert.equal(results[4].audit.groups[0].supports.length,1,'Freezing Mark is an active gem, not a support');
assert.equal(results[4].audit.counts.Green,1);
assert.equal(results[4].audit.groups[0].supports[0].status,'applies','Check Charged Mark support, not its granted skill display');
assert.equal(results[4].audit.issues.length,0);
assert.equal(results[5].audit.groups[0].supports[0].status,'applies','Check Frozen Spite support, not its Ice Fragments display');
assert.equal(results[5].audit.issues.length,0);
assert.ok(results[6].audit.issues.some(v=>/Charged Mark.*not applied by PoB2/.test(v)),'A granted skill must not hide an incompatible support');
if(process.env.FORGE_NATIVE_RECEIPT)fs.writeFileSync(process.env.FORGE_NATIVE_RECEIPT,JSON.stringify({at:new Date().toISOString(),status:'PASS',controls:results.length,results},null,2));
console.log('PASS: '+results.length+' native support controls');
