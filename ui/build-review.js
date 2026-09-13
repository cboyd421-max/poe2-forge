/* Review the exact saved candidate. Opening this view never changes a build. */
(function(root){
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const plain=s=>String(s).replace(/\[([^\]|]+)\|([^\]]+)\]/g,'$2').replace(/\[([^\]]+)\]/g,'$1');
  function treeSelection(ids,data,version){
    if(!data.pobTreeVersions.includes(version))return {nodes:[],missing:ids,supported:false};
    return {nodes:[...new Set(ids)].map(id=>data.nodes[id]).filter(Boolean),missing:ids.filter(id=>!data.nodes[id]),supported:true};
  }
  function startAdvice(nodes,className){
    const alternate=nodes.filter(n=>n.type==='start'&&!n.classes.includes(className));
    if(alternate.some(n=>n.id===61525)&&className==='Mercenary')return 'Druid-side route: the Templar variant of Split Personality opens this shared starting point. You remain a Mercenary / Gemling. Use an ordinary allocated jewel socket for setup; the unique Ruby cannot go in a Sinister socket. This saved tree includes the alternate root. A saved root proves calculator representation, not in-game jewel-removal behaviour. If your character already retains this route after removal, another Ruby is unnecessary for that final state.';
    return alternate.length?'This build saves an alternate class starting point. Confirm the matching Split Personality variant or other access mechanic before copying the route in game.':'This saved tree uses its own class starting area.';
  }
  let treePromise,dialog,previousFocus,model,section='tree',treeCanvas;
  function parse(xml,catalog,data){
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    if(doc.querySelector('parsererror')||!doc.querySelector('PathOfBuilding2'))throw Error('A complete PoB2 build is required.');
    const build=doc.querySelector('Build'),tree=doc.querySelector('Tree'),spec=tree?.querySelectorAll(':scope > Spec')[Math.max(0,Number(tree.getAttribute('activeSpec')||1)-1)];
    const ids=(spec?.getAttribute('nodes')||'').split(',').filter(Boolean).map(Number),selection=treeSelection(ids,data,spec?.getAttribute('treeVersion'));
    const attrs=spec?.querySelector('AttributeOverride'),overrides={};
    for(const [key,label]of [['strNodes','Strength'],['dexNodes','Dexterity'],['intNodes','Intelligence']])for(const id of (attrs?.getAttribute(key)||'').split(',').filter(Boolean))overrides[id]=label;
    const skills=doc.querySelector('Skills'),sets=Array.from(skills?.querySelectorAll(':scope > SkillSet')||[]),set=sets.find(s=>s.getAttribute('id')===(skills?.getAttribute('activeSkillSet')||'1'))||(!sets.length?skills:null);
    const groups=Array.from(set?.querySelectorAll(':scope > Skill')||[]).map((s,i)=>({name:s.getAttribute('label')||'Skill group '+(i+1),enabled:s.getAttribute('enabled')!=='false',slot:s.getAttribute('slot')||'',gems:Array.from(s.querySelectorAll('Gem')).map(g=>{const known=catalog.gems[g.getAttribute('gemId')];return {name:g.getAttribute('nameSpec')||known?.name||'Unknown gem',support:known?.support,level:g.getAttribute('level'),quality:g.getAttribute('quality'),enabled:g.getAttribute('enabled')!=='false'};})}));
    const items=doc.querySelector('Items'),itemSets=Array.from(items?.querySelectorAll(':scope > ItemSet')||[]),itemSet=itemSets.find(s=>s.getAttribute('id')===(items?.getAttribute('activeItemSet')||'1'))||(!itemSets.length?items:null);
    const itemMap=Object.fromEntries(Array.from(items?.querySelectorAll(':scope > Item')||[]).map(i=>[i.getAttribute('id'),i.textContent.trim()]));
    const gear=Array.from(itemSet?.querySelectorAll('Slot')||[]).filter(s=>Number(s.getAttribute('itemId'))>0).map(s=>({slot:s.getAttribute('name'),text:itemMap[s.getAttribute('itemId')]||'Item missing'}));
    const jewelIcons={};
    for(const s of spec?.querySelectorAll('Socket')||[])if(Number(s.getAttribute('itemId'))>0){
      const text=itemMap[s.getAttribute('itemId')]||'Item missing';gear.push({slot:'Jewel socket '+s.getAttribute('nodeId'),text});
      const base=text.split(/\r?\n/).map(s=>s.trim()).find(s=>/^(Time-Lost )?(Ruby|Emerald|Sapphire|Diamond)$/.test(s));if(base)jewelIcons[s.getAttribute('nodeId')]=base;
    }
    return {selection,overrides,jewelIcons,groups,gear,notes:doc.querySelector('Notes')?.textContent||'',className:build?.getAttribute('className'),ascendancy:build?.getAttribute('ascendClassName'),level:build?.getAttribute('level'),version:spec?.getAttribute('treeVersion'),setName:set?.getAttribute('title')||'Active skill set'};
  }
  function ensureDialog(){
    if(dialog)return;
    dialog=document.createElement('dialog');dialog.id='forge-build-review';dialog.setAttribute('aria-labelledby','review-title');
    document.body.appendChild(dialog);
    dialog.addEventListener('close',()=>{treeCanvas?.destroy();treeCanvas=null;previousFocus?.focus();});
  }
  function statText(n){return model.overrides[n.id]?['Allocated attribute: +5 '+model.overrides[n.id]]:n.stats.map(plain);}
  function mapNodes(){
    const asc=section==='ascendancy';return model.selection.nodes.filter(n=>Boolean(n.ascendancy)===asc).sort((a,b)=>({start:0,'ascendancy-start':0,notable:1,keystone:1,socket:2,small:3}[a.type]??3)-({start:0,'ascendancy-start':0,notable:1,keystone:1,socket:2,small:3}[b.type]??3));
  }
  function renderSection(){
    treeCanvas?.destroy();treeCanvas=null;
    dialog.querySelectorAll('[data-section]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.section===section)));
    const body=dialog.querySelector('#review-body');body.classList.toggle('is-tree-section',section==='tree'||section==='ascendancy');
    if(section==='skills'){body.innerHTML='<p>'+esc(model.setName)+'. Gem levels and quality below are the saved base values; equipment and Ascendancy bonuses apply during calculation.</p><div class="review-skills">'+model.groups.map(g=>'<article><h3>'+esc(g.name)+(g.enabled?'':' · Disabled')+'</h3>'+(g.slot?'<p>'+esc(g.slot)+'</p>':'')+g.gems.map(g=>'<div class="review-gem '+(g.support?'support':'active')+'"><span>'+esc(g.name)+'</span><small>'+(g.support===true?'Support':g.support===false?'Active skill':'Unidentified gem')+' · Level '+esc(g.level)+' · Quality '+esc(g.quality)+(g.enabled?'':' · Disabled')+'</small></div>').join('')+'</article>').join('')+'</div>';return;}
    if(section==='gear'){body.innerHTML='<div class="review-skills">'+model.gear.map(g=>'<article><h3>'+esc(g.slot)+'</h3><pre>'+esc(g.text)+'</pre></article>').join('')+'</div>';return;}
    if(section==='progression'){const plan=model.notes.includes('LEVELING PLAN')?model.notes.split('LEVELING PLAN')[1].split('SPLIT PERSONALITY')[0]:'No leveling plan is saved in this build. Open Build notes for any existing guidance.';body.innerHTML='<pre class="review-notes">'+esc(plan)+'</pre>';return;}
    if(section==='notes'){body.innerHTML='<pre class="review-notes">'+esc(model.notes||'No saved notes.')+'</pre>';return;}
    if(!model.selection.supported){body.innerHTML='<p class="review-unmapped">Visual geometry is unavailable for this tree version. Export the complete code to the matching PoB2 version.</p>';return;}
    const nodes=mapNodes();
    body.innerHTML=(model.selection.missing.length?'<p class="review-unmapped">Unmapped node IDs: '+esc(model.selection.missing.join(', '))+'. They remain in the saved code.</p>':'')+'<div class="review-tree-workspace"></div>';
    treeCanvas=new ForgePassiveTree.TreeCanvas(body.querySelector('.review-tree-workspace'),{data:model.data,chosen:nodes,ascendancy:section==='ascendancy'?model.ascendancy:null,ascendancyId:section==='ascendancy'?nodes.find(n=>n.ascendancy)?.ascendancy:null,character:model.className,stats:statText,icon:n=>model.jewelIcons[n.id]||(model.overrides[n.id]?"Art/2DArt/SkillIcons/passives/plus"+model.overrides[n.id].toLowerCase()+".dds":n.icon),advice:section==='tree'?startAdvice(model.selection.nodes,model.className):'You remain '+model.ascendancy+'. Changing the starting area grants no other Ascendancy.'});
  }

  async function open(options){
    const catalog=await loadPlannerCatalog();
    if(!treePromise)treePromise=Promise.resolve(catalog.treeView);
    if(!catalog.treeView)throw Error('Tree map could not be loaded.');
    const data=await treePromise,parsed=parse(options.xml,catalog,data);ensureDialog();previousFocus=document.activeElement;model={...parsed,...options,data};section='tree';
    const validation=options.validation,counts=Number.isFinite(validation?.passivePoints)?' · '+validation.passivePoints+' normal / '+validation.ascendancyPoints+' Ascendancy points':'';
    dialog.innerHTML='<header><div><span>BUILD OVERVIEW</span><h2 id="review-title">'+esc(options.name||'Current build')+'</h2><p>Level '+esc(model.level)+' '+esc(model.ascendancy)+esc(counts)+'</p></div><button id="review-close" aria-label="Close build overview">✕</button></header><nav aria-label="Build sections">'+[['tree','Passive tree'],['skills','Skills & supports'],['ascendancy','Ascendancy'],['progression','Leveling plan'],['gear','Gear & jewels'],['notes','Build notes']].map(([id,label])=>'<button data-section="'+id+'">'+label+'</button>').join('')+'</nav><p class="review-validation">'+esc(validation?(validation.valid?'PoB2 input checks passed for this saved candidate.':'Input checks require attention: '+(validation.issues||[]).join(' ')):'This view shows the saved build. Calculate it to check node retention and requirements.')+'</p><main id="review-body"></main>';
    dialog.querySelector('#review-close').onclick=()=>dialog.close();dialog.querySelectorAll('[data-section]').forEach(b=>b.onclick=()=>{section=b.dataset.section;renderSection();});if(!dialog.open)dialog.showModal();renderSection();
  }
  async function openCurrent(){try{const exported=await encodePobCode(currentBuild);await open({xml:exported.xml||await decodePobCode(exported.code),name:'Current Optimizer build'});}catch(error){alert(error.message);}}
  const api={open,openCurrent,parse,treeSelection,startAdvice,esc};if(typeof module==='object')module.exports=api;else root.ForgeBuildReview=api;
})(typeof window==='object'?window:{});
