/* Opt-in native controls; synthetic inputs contain no private character data. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),catalog=require('../poe2forge-planner-data.json');
const pob=process.env.FORGE_NATIVE_POB,python=process.env.FORGE_NATIVE_PYTHON;
if(!pob||!python)throw Error('Set FORGE_NATIVE_POB and FORGE_NATIVE_PYTHON.');
const nodes='59779,42350,61438,28510,10247,28370,63526,48635,21755,54127';
const shred=Object.values(catalog.gems).find(g=>g.name==='Shred');
const item=(id,text)=>`<Item id="${id}">${text}</Item>`;
const rare=id=>item(id,'Rarity: RARE\nControl Jewel\nSapphire\nImplicits: 0\n15% increased Elemental Damage');
const voices=count=>item(1,`Rarity: UNIQUE\nVoices\nSapphire\nLimited to: 1\nImplicits: 0\nAllocates ${count} Sinister Jewel sockets\nCorrupted`);
const sinister=[62152,26178,23960];
const xml=(count,{invalidUnique=false,locked=false,unmodeled=false}={})=>`<PathOfBuilding2><Build targetVersion="0_1" characterLevelAutoMode="false" className="Mercenary" ascendClassName="Gemling Legionnaire" level="65" mainSocketGroup="1"/><Tree activeSpec="1"><Spec treeVersion="0_5" classId="9" ascendClassId="3" nodes="${nodes}${locked?',479':''}"><Sockets><Socket nodeId="54127" itemId="1"/>${sinister.slice(0,count).map((id,i)=>`<Socket nodeId="${id}" itemId="${i+2}"/>`).join('')}</Sockets></Spec></Tree><Items activeItemSet="1">${count?voices(count):rare(1)}${Array.from({length:count},(_,i)=>invalidUnique&&i===0?item(2,'Rarity: UNIQUE\nSplit Personality\nRuby\nImplicits: 0\nCan Allocate Passive Skills from the Templar\'s starting point\nCorrupted'):rare(i+2)).join('')}${unmodeled?item(7,'Rarity: RARE\nUnknown Jewel\nSapphire\nImplicits: 0\nUnmodeled fixture modifier'):''}<ItemSet id="1"/></Items><Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" mainActiveSkill="1"><Gem nameSpec="Shred" skillId="${shred.skillId}" level="1" quality="0" enabled="true"/></Skill></SkillSet></Skills><Config/></PathOfBuilding2>`;
const cases=[['no-voices',xml(0)],['voices-two',xml(2)],['voices-three',xml(3)],['unique-in-sinister',xml(2,{invalidUnique:true})],['locked-oracle-node',xml(0,{locked:true})],['stored-unallocated-jewel',xml(0,{unmodeled:true}).replace('</Sockets>','<Socket nodeId="62152" itemId="7"/></Sockets>')]];
const results=[];
for(const [name,document] of cases){
 const run=spawnSync(python,['-I',path.join(root,'tools/pob2/worker.py'),pob],{input:JSON.stringify({xml:document}),encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:3e6});
 if(run.error||run.status)throw Error(name+': '+(run.error?.message||run.stderr||run.stdout));
 const r=JSON.parse(run.stdout);results.push({name,validation:r.validation});console.log(JSON.stringify(results.at(-1)));
}
for(const [i,count] of [[0,0],[1,2],[2,3]]){
 const v=results[i].validation;assert.equal(v.valid,true,results[i].name);assert.equal(v.passivePoints,10);assert.equal(v.jewels.length,count?count+1:1);assert.equal(v.jewels.filter(j=>j.sinister).length,count);
}
assert.ok(results[3].validation.issues.some(x=>/did not retain requested jewel 2 in socket 62152/.test(x)));
assert.ok(results[4].validation.issues.some(x=>/Hidden Forms requires Oracle/.test(x)));
assert.equal(results[5].validation.valid,true,'Stored jewels in unallocated sockets do not invalidate the active build');
if(process.env.FORGE_NATIVE_RECEIPT)fs.writeFileSync(process.env.FORGE_NATIVE_RECEIPT,JSON.stringify({at:new Date().toISOString(),status:'PASS',controls:results.length,results},null,2));
console.log('PASS: '+results.length+' native jewel and passive controls');
