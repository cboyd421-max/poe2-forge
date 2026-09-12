/* Shared request, plan and comparison contracts. AI prose never supplies calculated metrics. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ForgeAdvisorCore=api;})(typeof globalThis!=='undefined'?globalThis:this,()=>{
  'use strict';
  const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
  const text={type:'string',maxLength:2500},short={type:'string',maxLength:160},list=(items,max=20)=>({type:'array',items,maxItems:max});
  const citation=list({type:'string',maxLength:80},12);
  const gemSchema=object({name:short,level:{type:'integer',minimum:1,maximum:40},quality:{type:'integer',minimum:0,maximum:100}});
  const slots=['Weapon 1','Weapon 2','Helmet','Body Armour','Gloves','Boots','Belt','Amulet','Ring 1','Ring 2','Flask 1','Flask 2','Charm 1','Charm 2','Charm 3'];
  const optionSchema=object({name:short,focus:{type:'string',enum:['value','balanced','damage','survival','speed']},rationale:text,tradeoffs:list(text,12),sources:citation,
    gear:list(object({slot:{type:'string',enum:slots},target:text,itemText:{type:['string','null'],maxLength:30000},sources:citation}),15),
    skills:list(object({name:short,gems:list(gemSchema,7),sources:citation}),16),
    treeNodeIds:{type:['array','null'],items:{type:'integer',minimum:0,maximum:4294967295},maxItems:180},
    progression:list(text,12),unknowns:list(text,20)});
  const planSchema=object({summary:text,feasibility:{type:'string',enum:['needs-evidence','plausible','incompatible']},questions:list(text,6),sources:citation,alternatives:list(optionSchema,4)});
  function validateSchema(value,schema,where='plan'){
    const types=Array.isArray(schema.type)?schema.type:[schema.type];const kind=value===null?'null':Array.isArray(value)?'array':typeof value;
    if(!types.includes(kind)&&!(kind==='number'&&Number.isInteger(value)&&types.includes('integer')))throw new Error(where+': invalid value type.');
    if(value===null)return;
    if(schema.enum&&!schema.enum.includes(value))throw new Error(where+': unknown option.');
    if(kind==='number'&&(!Number.isFinite(value)||value<schema.minimum||value>schema.maximum))throw new Error(where+': value outside the supported range.');
    if(kind==='string'&&value.length>schema.maxLength)throw new Error(where+': text is too long.');
    if(kind==='array'){if(value.length>schema.maxItems)throw new Error(where+': too many entries.');value.forEach((v,i)=>validateSchema(v,schema.items,where+'['+i+']'));}
    if(kind==='object'){for(const key of schema.required)if(!Object.hasOwn(value,key))throw new Error(where+': missing '+key+'.');for(const key of Object.keys(value)){if(!Object.hasOwn(schema.properties,key))throw new Error(where+': unexpected '+key+'.');validateSchema(value[key],schema.properties[key],where+'.'+key);}}
  }
  function validatePlan(plan,sourceIds){validateSchema(plan,planSchema);const allowed=new Set(sourceIds);function walk(value){if(!value||typeof value!=='object')return;if(value.sources){if(value.sources.some(id=>!allowed.has(id)))throw new Error('The AI cited an unknown source. Research again.');}Object.values(value).forEach(v=>Array.isArray(v)?v.forEach(walk):walk(v));}walk(plan);if(plan.alternatives.length&&!plan.sources.length)throw new Error('The AI proposed builds without citing evidence.');for(const a of plan.alternatives){if(!a.sources.length||[...a.gear,...a.skills].some(v=>!v.sources.length))throw new Error('The AI omitted evidence for a proposed build, item or skill group.');if(new Set(a.gear.map(g=>g.slot)).size!==a.gear.length)throw new Error('The AI supplied duplicate equipment slots.');if(a.treeNodeIds&&new Set(a.treeNodeIds).size!==a.treeNodeIds.length)throw new Error('The AI supplied duplicate tree nodes.');}return plan;}
  function checkSkills(option,catalog,characterLevel){
    const issues=[],known=Object.values(catalog?.gems||{}),add=text=>{if(!issues.includes(text))issues.push(text);};
    if(!Number.isInteger(characterLevel)||characterLevel<1||characterLevel>100)add('Set the intended character level before checking gems.');
    for(const group of option.skills||[]){
      if(!group.gems?.length)add(group.name+': no gems were supplied.');
      for(const gem of group.gems||[]){
        const matches=known.filter(g=>g.name===gem.name);
        if(!matches.length){add(gem.name+' is not in the captured PoB2 gem catalog. Choose a supported gem.');continue;}
        if(new Set(matches.map(g=>g.skillId)).size!==1){add(gem.name+' identifies multiple skills. Choose an unambiguous gem.');continue;}
        if(!Number.isInteger(gem.level)||gem.level<1||gem.level>40){add(gem.name+': supply a supported base gem level.');continue;}
        const requirements=matches.map(g=>g.levelRequirements?.[gem.level]);
        if(requirements.some(r=>!Number.isInteger(r)||r<0||r>100)||new Set(requirements).size!==1){add(gem.name+' level '+gem.level+': the character-level requirement is not established in this catalog.');continue;}
        const required=requirements[0];
        if(Number.isInteger(characterLevel)&&required>characterLevel){
          const compatible=Object.entries(matches[0].levelRequirements).filter(([level,req])=>Number(level)<=matches[0].naturalMaxLevel&&req<=characterLevel).map(([level])=>Number(level));
          const maximum=compatible.length?Math.max(...compatible):null;
          add(gem.name+' level '+gem.level+' requires character level '+required+'; the requested character is level '+characterLevel+'.'+(maximum?' Highest normal base gem level supported by this table: '+maximum+'.':''));
        }
      }
    }
    return {valid:issues.length===0,issues,scope:'Gem identity and base level requirements only. Native PoB2 must still check attributes, support compatibility and the complete build.'};
  }
  function planningConstraints(catalog,characterLevel){
    const grouped=new Map();for(const gem of Object.values(catalog?.gems||{})){if(!grouped.has(gem.name))grouped.set(gem.name,[]);grouped.get(gem.name).push(gem);}
    const rows=[];
    if(Number.isInteger(characterLevel)&&characterLevel>=1&&characterLevel<=100)for(const [name,matches] of grouped){
      if(new Set(matches.map(g=>g.skillId)).size!==1)continue;
      const levels=Object.keys(matches[0].levelRequirements||{}).map(Number).filter(level=>matches.every(g=>Number.isInteger(g.naturalMaxLevel)&&level>=1&&level<=g.naturalMaxLevel&&Number.isInteger(g.levelRequirements?.[level])&&g.levelRequirements[level]>=0&&g.levelRequirements[level]<=characterLevel));
      if(levels.length)rows.push([name,levels.sort((a,b)=>a-b)]);
    }
    return {intendedCharacterLevel:characterLevel??null,gemLevels:Object.fromEntries(rows),utilityGroups:'Preserve intentional socketed utility groups even when their skills are never cast. Uncast is not disabled. Gemling global support-colour counts and per-skill connected-support bonuses are different. Check complete native groups and allocated nodes; never infer socket colours from armour colours or assume uncast skills add DPS.',supportSelection:'When the user reports successful gameplay with a reference build, preserve its complete skills, supports and mechanical dependencies as the baseline and attribute that gameplay evidence to the user. Explain why the package works and focus adaptation on patch, class, ascendancy, level, passive-tree and equipment differences. Separate calculator coverage from gameplay evidence: do not discard a demonstrated interaction solely because the calculator cannot model it. Propose substitutions as explicit alternatives with their tradeoffs. Evaluate compatible Lineage Supports alongside ordinary supports when the supplied evidence covers them. Compare individual changes and multiple Lineage supports equipped together across the skill rotation, including secondary attacks, buffs, freeze and clear interactions. Main-skill DPS alone cannot rank a whole-build package. Use current in-game currency-exchange quotes for Lineage supports when requested; trade-site seller status does not establish exchange availability. Keep unknown quotes unpriced and unsupported native effects unresolved, without rejecting mechanically promising options. Optimize the complete build for damage, speed, survival and value; support colours are a constraint, not the sole objective. Replace an existing support within the actual socket limit. Check support category exclusions, gem item requirements, attributes, reservation, weapon sets and changed Gemling bonuses. A zero requirement in the engine level table does not prove that a Lineage gem item has no character-level requirement. Compare native results under matched enemy resistance, exposure, curse and buff conditions; separate conditional gains and explain rejected expensive or marginal options. Never claim universal optimality, uptime or a current price from a gem name or historical guide.',scope:'Reference constraints, not an imported character or a complete build. The listed numbers are normal BASE gem levels allowed by the captured PoB2 character-level requirement tables. Equipment bonuses to effective gem levels are separate. Excluded gems or levels are not established for this request. Attributes, support compatibility, acquisition, corruption and complete-build legality remain unverified.',evidenceRule:'Every alternative, equipment target and skill group must have at least one relevant source ID from the supplied sources. Omit an unsupported entry and explain the missing evidence in unknowns instead of supplying an empty sources array. Do not treat these level constraints as evidence for damage, interactions, prices or availability.'};
  }
  function parseBrief(request,context={}){
    if(typeof request!=='string'||request.trim().length<5||request.length>6000)throw new Error('Describe your build in 5–6,000 characters.');
    const levelMatches=[...request.matchAll(/\b(?:level|lvl|lv)\s*[-:]?\s*(\d{1,3})\b/gi)].map(m=>Number(m[1]));
    const level=levelMatches[0]??context.level??null,issues=[];
    if(level!==null&&(!Number.isInteger(level)||level<1||level>100))throw new Error('Character level must be between 1 and 100.');
    if(new Set(levelMatches).size>1)issues.push('The request includes more than one level; distinguish the current build from progression.');
    const amounts=[...request.matchAll(/\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k|thousand)?\s*(div(?:ine)?s?|divine orbs?|ex(?:alted)?s?|chaos)\b/gi)].map(m=>({amount:Number(m[1].replace(/,/g,''))*(m[2]?1000:1),currency:/^div/i.test(m[3])?'divine':/^ex/i.test(m[3])?'exalted':'chaos'}));
    if(amounts.some(a=>!Number.isFinite(a.amount)||a.amount<=0||a.amount>1e9))throw new Error('Use a positive, finite gear budget.');
    if(amounts.length>1)issues.push('Several currency amounts appear in the request; confirm the spending ceiling below.');
    let ascendancy=context.ascendancy||null,className=context.className||null;
    const classes={'gemling legionnaire':'Mercenary','witchhunter':'Mercenary','tactician':'Mercenary','deadeye':'Ranger','pathfinder':'Ranger','titan':'Warrior','warbringer':'Warrior','invoker':'Monk','acolyte of chayula':'Monk','lich':'Witch','infernalist':'Witch','blood mage':'Witch','stormweaver':'Sorceress','chronomancer':'Sorceress','amazon':'Huntress','ritualist':'Huntress','shaman':'Druid','oracle':'Druid'};
    const normalized=request.toLowerCase().replace(/legionaire/g,'legionnaire').replace(/\bgemling\b(?!\s+legionnaire)/g,'gemling legionnaire');
    const found=Object.keys(classes).filter(c=>new RegExp('\\b'+c+'\\b').test(normalized));if(found.length===1){ascendancy=found[0].replace(/\b\w/g,c=>c.toUpperCase());className=classes[found[0]];}else if(found.length>1)issues.push('Multiple ascendancies appear; choose the character to plan.');
    if(context.level&&level&&context.level!==level)issues.push('Imported character is level '+context.level+'; request is level '+level+'. It will not be silently leveled.');
    if(context.ascendancy&&ascendancy&&context.ascendancy.toLowerCase()!==ascendancy.toLowerCase())issues.push('Requested ascendancy differs from the imported character.');
    const priorities=[];for(const [key,re]of Object.entries({damage:/damage|dps|boss/i,survival:/surviv|tanky|defen|tough/i,speed:/speed|fast|clear|mapping/i,value:/budget|cheap|value|spend|trade.?off/i}))if(re.test(request))priorities.push(key);
    const budget=amounts.length===1?amounts[0]:context.budget||null;
    return {request:request.trim(),level,className,ascendancy,archetype:/\b(?:werewolf|wolf)\b/i.test(request)?'Werewolf':null,league:context.league||null,budget,priorities:priorities.length?priorities:['balanced'],issues,spendingRule:'ceiling',unresolvedRequest:request.trim()};
  }
  function compareCandidates(candidates,{budget,currency='divine',league,contextHash,engineIdentity,now=Date.now(),tolerance=0.05}={}){
    if(!Number.isFinite(budget)||budget<=0||!league||!contextHash||!engineIdentity)throw new Error('Set the budget, league and common calculation context.');
    if(!Array.isArray(candidates)||candidates.length>12||new Set(candidates.map(c=>c.id)).size!==candidates.length)throw new Error('Use up to 12 distinct candidates.');
    if(!Number.isFinite(tolerance)||tolerance<0||tolerance>0.25)throw new Error('Choose a similarity tolerance from 0 to 25%.');
    const accepted=[],excluded=[];
    for(const c of candidates){const reasons=[...(c.comparisonIssues||[])];
      if(c.contextHash!==contextHash||c.engineIdentity!==engineIdentity)reasons.push('Calculation conditions or engine differ.');
      if(!c.calculated||c.validation?.valid!==true)reasons.push('Needs a calculated, validated build.');
      if(!Number.isFinite(c.stats?.CombinedDPS)||c.stats.CombinedDPS<=0||!Number.isFinite(c.stats?.TotalEHP)||c.stats.TotalEHP<=0)reasons.push('Comparable damage or effective hit pool is missing.');
      const p=c.price;
      if(!p||p.complete!==true||!Number.isFinite(p.amount)||p.amount<0||p.currency!==currency||p.league!==league||p.codeHash!==c.codeHash)reasons.push('Full gear price is missing, in another currency/league, or belongs to another build.');
      if(p){const date=Date.parse(p.observedAt);if(!Number.isFinite(date)||date>now+300000||now-date>86400000)reasons.push('Price observation must be within the last 24 hours.');if(!['user-observed','owned'].includes(p.source))reasons.push('Price source is not established.');}
      if(p?.amount>budget)reasons.push('Above the spending ceiling.');
      if(reasons.length)excluded.push({id:c.id,reasons});else accepted.push({...c,cost:p.amount});
    }
    const dominates=(a,b)=>a.cost<=b.cost&&a.stats.CombinedDPS>=b.stats.CombinedDPS&&a.stats.TotalEHP>=b.stats.TotalEHP&&(a.cost<b.cost||a.stats.CombinedDPS>b.stats.CombinedDPS||a.stats.TotalEHP>b.stats.TotalEHP);
    const frontier=accepted.filter(c=>!accepted.some(other=>other!==c&&dominates(other,c))).sort((a,b)=>a.cost-b.cost);
    const near=[];for(const expensive of accepted)for(const cheaper of accepted)if(cheaper.cost<expensive.cost&&cheaper.stats.CombinedDPS>=expensive.stats.CombinedDPS*(1-tolerance)&&cheaper.stats.TotalEHP>=expensive.stats.TotalEHP*(1-tolerance))near.push({cheaper:cheaper.id,expensive:expensive.id,saving:expensive.cost-cheaper.cost,dpsChange:cheaper.stats.CombinedDPS/expensive.stats.CombinedDPS-1,ehpChange:cheaper.stats.TotalEHP/expensive.stats.TotalEHP-1});
    const upgrades=[];for(let i=1;i<frontier.length;i++){const a=frontier[i-1],b=frontier[i];upgrades.push({from:a.id,to:b.id,extraCost:b.cost-a.cost,dpsChange:b.stats.CombinedDPS/a.stats.CombinedDPS-1,ehpChange:b.stats.TotalEHP/a.stats.TotalEHP-1});}
    return {accepted,excluded,frontier:frontier.map(c=>c.id),near,upgrades,scope:'Compared candidates only. DPS and effective hit pool do not measure every defence, sustain property or practical clear speed.'};
  }
  function starterXml(brief,catalog){
    const classId=catalog.classes.findIndex(c=>c.name===brief.className),klass=catalog.classes[classId],asc=klass?.ascendancies.find(a=>a.name===brief.ascendancy);
    if(classId<0||!asc||!Number.isInteger(brief.level)||brief.level<1||brief.level>100)throw new Error('Choose a supported character and target level before preparing a new build.');
    const version=catalog.pobTreeVersions?.[0];if(!version)throw new Error('The passive-tree version is missing.');
    const x=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    return `<PathOfBuilding2><Build targetVersion="0_1" characterLevelAutoMode="false" level="${brief.level}" className="${x(klass.name)}" ascendClassName="${x(asc.name)}" mainSocketGroup="1"/><Tree activeSpec="1"><Spec title="New build" treeVersion="${x(version)}" classId="${classId}" classInternalId="${classId}" ascendancyInternalId="${x(asc.id)}" nodes=""><Sockets/></Spec></Tree><Items activeItemSet="1"><ItemSet id="1" useSecondWeaponSet="false"/></Items><Skills activeSkillSet="1"><SkillSet id="1"/></Skills><Config activeConfigSet="1"><ConfigSet id="1"><Input name="enemyIsBoss" string="Boss"/><Input name="enemyLevel" number="${brief.level}"/></ConfigSet></Config><Notes>Created from an idea in Forge. Gear, passives and skills require complete inputs and native validation. No imported character was used.</Notes></PathOfBuilding2>`;
  }
  function readComparisonBundle(raw){
    if(typeof raw!=='string'||raw.length>6000000)throw new Error('Choose a comparison file smaller than 6 MB.');
    const b=JSON.parse(raw);if(b.format!=='forge-comparison'||b.version!==1||!Array.isArray(b.candidates)||!b.candidates.length||b.candidates.length>8)throw new Error('Use a Forge comparison file with one to eight candidates.');
    return {title:typeof b.title==='string'?b.title.slice(0,160):'Saved comparison',candidates:b.candidates.map(c=>{
      if(typeof c.name!=='string'||!c.name.trim()||typeof c.code!=='string'||c.code.length>1500000||!/^[-_a-zA-Z0-9=\s]+$/.test(c.code))throw new Error('Each candidate needs a name and complete PoB2 code.');
      let costObservation=null;const p=c.costObservation;
      if(p){if(!['changed-items','full-build'].includes(p.scope)||typeof p.league!=='string'||!p.league||!Number.isFinite(Date.parse(p.observedAt))||Date.parse(p.observedAt)>Date.now()+300000||!Array.isArray(p.amounts)||!p.amounts.length||p.amounts.length>3||new Set(p.amounts.map(a=>a.currency)).size!==p.amounts.length||p.amounts.some(a=>!['divine','chaos','exalted'].includes(a.currency)||!Number.isFinite(a.amount)||a.amount<0))throw new Error('The cost observation needs a scope, league, date and explicit currency amounts.');costObservation={scope:p.scope,league:p.league.slice(0,100),observedAt:p.observedAt,amounts:p.amounts.map(a=>({amount:a.amount,currency:a.currency}))};}
      return {name:c.name.slice(0,100),code:c.code.replace(/\s/g,''),costObservation,note:typeof c.note==='string'?c.note.slice(0,1500):''};
    })}; // Imported metrics and validation claims are deliberately discarded.
  }
  function decisionComparison(candidate,baseline){
    const reasons=[];if(!candidate.result||candidate.validation?.valid!==true)reasons.push('Needs a fresh validated calculation.');
    if(baseline&&candidate.id!==baseline.id){if(!baseline.result||baseline.validation?.valid!==true)reasons.push('Calculate the reference first.');if(candidate.configHash!==baseline.configHash||candidate.engineIdentity!==baseline.engineIdentity)reasons.push('Character or calculation settings differ from the reference.');if(candidate.result?.skill!==baseline.result?.skill)reasons.push('Selected damage skills differ; DPS changes are not comparable.');}
    const deltas={};if(!reasons.length&&baseline)for(const metric of ['CombinedDPS','Life','EnergyShield','PhysicalMaximumHitTaken','Speed','MovementSpeedMod']){const a=candidate.result.stats[metric],b=baseline.result.stats[metric];if(Number.isFinite(a)&&Number.isFinite(b)&&b>0)deltas[metric]=a/b-1;}
    return {reasons,deltas};
  }
  return {planSchema,validatePlan,validateSchema,checkSkills,planningConstraints,parseBrief,compareCandidates,slots,starterXml,readComparisonBundle,decisionComparison};
});
