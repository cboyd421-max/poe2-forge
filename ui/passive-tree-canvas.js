/* GGG/PoB artwork, Forge interaction code. This viewer never edits allocations. */
(function (root) {
  'use strict';
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  const escapeText = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function zoomAt(camera, factor, pointer, size) {
    const scale = clamp(camera.scale * factor, .012, 1.35);
    return {scale, x: camera.x + (pointer.x - size.width / 2) * (1 / camera.scale - 1 / scale), y: camera.y + (pointer.y - size.height / 2) * (1 / camera.scale - 1 / scale)};
  }
  function connectionPath(id, allocated, nodes) {
    if (allocated.has(id)) return [];
    const queue = [id], parent = new Map([[id, null]]);
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      if (allocated.has(current)) {
        const path = []; for (let n = current; n !== null; n = parent.get(n)) path.push(n);
        return path;
      }
      for (const adjacent of nodes[current]?.adjacent || []) {
        if (!nodes[adjacent] || nodes[adjacent].decoration || parent.has(adjacent)) continue;
        parent.set(adjacent, current); queue.push(adjacent);
      }
    }
    return [];
  }
  class TreeCanvas {
    constructor(host, options) {
      this.host = host; this.options = options; this.data = options.data;
      this.nodes = Object.fromEntries(Object.values(this.data.nodes).filter(n => options.ascendancy ? n.ascendancy === options.ascendancyId : !n.ascendancy).map(n => [n.id, n]));
      this.allocated = new Set(options.chosen.map(n => n.id));
      this.edges = (this.data.edges || []).filter(e => this.nodes[e.from] && this.nodes[e.to]);
      this.images = new Map(); this.camera = {x:0,y:0,scale:.25}; this.hover = null; this.selected = null; this.path = new Set(); this.query = ''; this.allocatedOnly = true; this.pointers = new Map();
      this.host.innerHTML = '<div class="tree-stage"><canvas class="tree-canvas" tabindex="0" role="img" aria-label="Interactive passive tree. Scroll to zoom, drag to pan, arrow keys to move. Search and inspect nodes in the adjacent panel."></canvas><div class="tree-toolbar"><div><span class="tree-eyebrow">'+(options.ascendancy?'ASCENDANCY':'PASSIVE TREE')+'</span><strong>'+escapeText(options.ascendancy || 'Your allocated route')+'</strong></div><div class="tree-tools"><button data-view="build" title="Fit the allocated build (Home)">Fit build</button><button data-view="all">Whole tree</button><span class="tree-tool-separator"></span><button data-view="out" aria-label="Zoom out tree">−</button><output class="tree-zoom">25%</output><button data-view="in" aria-label="Zoom in tree">+</button></div></div><div class="tree-tooltip" hidden></div><canvas class="tree-minimap" width="180" height="115" aria-label="Tree navigation overview" title="Click to navigate the tree"></canvas><div class="tree-map-caption"><span class="tree-key"></span>Allocated <span class="tree-key unallocated"></span>Unallocated<span>Scroll to zoom · Drag to pan · Click to inspect</span></div><div class="tree-art-status" role="status"></div></div><aside class="tree-inspector"><label class="tree-search-label">Find a passive<input type="search" class="tree-search" placeholder="Name, effect or node number" autocomplete="off"></label><label class="tree-filter"><input type="checkbox" checked>Allocated only <span>'+options.chosen.filter(n=>n.type!=="start"&&n.type!=="ascendancy-start").length+' points</span></label><div class="tree-detail" aria-live="polite"></div><div class="tree-result-heading">ALLOCATED PASSIVES</div><div class="tree-results"></div><details class="tree-route-details"><summary>Starting point &amp; tree source</summary><p>'+escapeText(options.advice)+'</p><p>GGG '+escapeText(this.data.version)+' tree geometry. Original artwork from PoB2. Path previews show connections; they do not allocate points or establish access requirements.</p></details></aside>';
      this.canvas = host.querySelector('.tree-canvas'); this.ctx = this.canvas.getContext('2d'); this.stage = host.querySelector('.tree-stage'); this.tooltip = host.querySelector('.tree-tooltip'); this.mini = host.querySelector('.tree-minimap');
      this.search = host.querySelector('.tree-search'); this.search.oninput = () => {this.query = this.search.value.toLowerCase().trim(); this.renderResults(); this.requestDraw();};
      host.querySelector('.tree-filter input').onchange = e => {this.allocatedOnly = e.target.checked; this.renderResults(); this.requestDraw();};
      host.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {if (b.dataset.view === 'build' || b.dataset.view === 'all') this.fit(b.dataset.view === 'all'); else this.zoom(b.dataset.view === 'in' ? 1.4 : 1 / 1.4);});
      this.bindPointers(); this.renderResults();
      this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(this.stage);
      this.resize();
      const focus = options.chosen.find(n => n.type === 'notable') || options.chosen[0];
      if (focus) {this.camera = {x:focus.x,y:focus.y,scale:options.ascendancy ? .38 : .27}; this.select(focus, false);}
      else this.fit(true);
      this.requestDraw();
    }
    destroy() {this.destroyed = true; this.observer?.disconnect(); this.images.clear(); this.pointers.clear();}
    size() {return {width:this.width || 1,height:this.height || 1};}
    resize() {
      const rect = this.stage.getBoundingClientRect(); if (!rect.width || !rect.height) return;
      this.width = rect.width; this.height = rect.height; this.dpr = Math.min(devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(rect.width * this.dpr); this.canvas.height = Math.round(rect.height * this.dpr); this.requestDraw();
    }
    screen(n) {return {x:(n.x-this.camera.x)*this.camera.scale+this.width/2,y:(n.y-this.camera.y)*this.camera.scale+this.height/2};}
    world(p) {return {x:(p.x-this.width/2)/this.camera.scale+this.camera.x,y:(p.y-this.height/2)/this.camera.scale+this.camera.y};}
    point(e) {const rect=this.canvas.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top};}
    zoom(factor, pointer={x:this.width/2,y:this.height/2}) {this.camera=zoomAt(this.camera,factor,pointer,this.size());this.hideTooltip();this.requestDraw();}
    fit(all=false) {
      const nodes = all ? Object.values(this.nodes) : this.options.chosen; if (!nodes.length) return;
      const x=nodes.map(n=>n.x),y=nodes.map(n=>n.y),left=Math.min(...x),right=Math.max(...x),top=Math.min(...y),bottom=Math.max(...y);
      this.camera={x:(left+right)/2,y:(top+bottom)/2,scale:clamp(Math.min((this.width-180)/(right-left+450),(this.height-160)/(bottom-top+450)),.012,.65)};this.hideTooltip();this.requestDraw();
    }
    bindPointers() {
      this.canvas.addEventListener('wheel',e=>{e.preventDefault();this.zoom(Math.exp(-clamp(e.deltaY,-150,150)*.0025),this.point(e));},{passive:false});
      this.canvas.onpointerdown=e=>{
        if (e.button && e.button!==0) return;
        this.canvas.focus({preventScroll:true});this.pointers.set(e.pointerId,this.point(e));this.canvas.setPointerCapture(e.pointerId);
        this.drag={point:this.point(e),camera:{...this.camera},moved:false};this.hideTooltip();this.canvas.classList.add('is-dragging');
        if(this.pointers.size===2)this.pinch=this.pinchState();
      };
      this.canvas.onpointermove=e=>{
        const point=this.point(e);
        if(this.pointers.has(e.pointerId)){
          this.pointers.set(e.pointerId,point);
          if(this.pointers.size===2){const next=this.pinchState();if(this.pinch){this.zoom(next.distance/this.pinch.distance,next.mid);this.camera.x-=(next.mid.x-this.pinch.mid.x)/this.camera.scale;this.camera.y-=(next.mid.y-this.pinch.mid.y)/this.camera.scale;}this.pinch=next;if(this.drag)this.drag.moved=true;}
          else if(this.drag){const dx=point.x-this.drag.point.x,dy=point.y-this.drag.point.y;this.drag.moved ||= Math.hypot(dx,dy)>4;this.camera.x=this.drag.camera.x-dx/this.camera.scale;this.camera.y=this.drag.camera.y-dy/this.camera.scale;}
          this.requestDraw();return;
        }
        const node=this.hit(point); if(node?.id!==this.hover?.id){this.hover=node;this.path=new Set(node?connectionPath(node.id,this.allocated,this.nodes):[]);this.requestDraw();}
        if(node)this.showTooltip(node,point);else this.hideTooltip();
      };
      const release=e=>{const point=this.point(e),click=this.pointers.size===1&&this.drag&&!this.drag.moved;this.pointers.delete(e.pointerId);if(click){const node=this.hit(point);if(node)this.select(node,false);}this.drag=null;this.pinch=null;this.canvas.classList.remove('is-dragging');if(this.pointers.size===1){const [p]=this.pointers.values();this.drag={point:p,camera:{...this.camera},moved:true};}};
      this.canvas.onpointerup=release;this.canvas.onpointercancel=e=>{this.pointers.delete(e.pointerId);this.drag=null;this.pinch=null;this.canvas.classList.remove('is-dragging');};
      this.canvas.onpointerleave=()=>{if(!this.drag){this.hover=null;this.path.clear();this.hideTooltip();this.requestDraw();}};
      this.canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(e.key))e.preventDefault();if(e.key==='Home')this.fit();else if(e.key==='+'||e.key==='=')this.zoom(1.25);else if(e.key==='-')this.zoom(.8);else if(e.key.startsWith('Arrow')){const delta=100/this.camera.scale;this.camera.x+=e.key==='ArrowLeft'?-delta:e.key==='ArrowRight'?delta:0;this.camera.y+=e.key==='ArrowUp'?-delta:e.key==='ArrowDown'?delta:0;this.requestDraw();}};
      this.mini.onclick=e=>{if(!this.miniBounds)return;const r=this.mini.getBoundingClientRect(),b=this.miniBounds;this.camera.x=b.x+(e.clientX-r.left)/r.width*b.w;this.camera.y=b.y+(e.clientY-r.top)/r.height*b.h;this.requestDraw();};
    }
    pinchState(){const [a,b]=this.pointers.values();return {mid:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};}
    hit(point) {
      let best=null,distance=Infinity;
      for(const n of Object.values(this.nodes)){if(n.decoration)continue;const p=this.screen(n),d=Math.hypot(p.x-point.x,p.y-point.y),radius=Math.max(7,this.nodeSize(n)*this.camera.scale/2);if(d<radius&&d<distance){best=n;distance=d;}}
      return best;
    }
    nodeSize(n){return n.type==='start'?210:n.type==='ascendancy-start'?200:n.ascendancy?(n.type==='notable'?208:160):n.type==='keystone'?208:n.type==='notable'||n.type==='socket'?152:104;}
    name(n){return n.classes.length?n.classes.join(' / ')+' start':n.name.replace(/\[([^\]]+)\]/g,'$1');}
    matches(n){return (this.name(n)+' '+this.options.stats(n).join(' ')+' '+n.id).toLowerCase().includes(this.query);}
    select(node,move=true){
      this.selected=node;
      if(move){this.camera.x=node.x;this.camera.y=node.y;this.camera.scale=Math.max(this.camera.scale,.32);}
      const icon=this.sprite(this.icon(node)),type=node.type.replace(/-/g,' '),active=this.allocated.has(node.id);
      this.host.querySelector('.tree-detail').innerHTML='<div class="tree-detail-title">'+(icon?'<img src="'+escapeText(icon.file)+'" alt="">':'<span class="tree-root-emblem">✦</span>')+'<div><span>'+escapeText(type)+'</span><h3>'+escapeText(this.name(node))+'</h3><small class="'+(active?'is-allocated':'')+'">'+(active?'● Allocated':'○ Unallocated')+'</small></div></div><div class="tree-stat-lines">'+this.options.stats(node).flatMap(s=>s.split('•').map(s=>s.trim()).filter(Boolean)).map(s=>'<p>'+escapeText(s)+'</p>').join('')+'</div>'+(node.type==='start'?'<p class="tree-small">Starting location. Your character remains '+escapeText(this.options.character)+'.</p>':'')+'<p class="tree-small">Node '+node.id+' · Click inspects this saved build.</p>';
      this.renderResults();this.requestDraw();
    }
    renderResults(){
      let nodes=Object.values(this.nodes).filter(n=>!n.decoration&&(!this.allocatedOnly||this.allocated.has(n.id))&&this.matches(n));
      nodes.sort((a,b)=>((a.type==='notable'||a.type==='keystone')?0:1)-((b.type==='notable'||b.type==='keystone')?0:1)||this.name(a).localeCompare(this.name(b)));
      this.host.querySelector('.tree-result-heading').textContent=(this.query?'SEARCH RESULTS':this.allocatedOnly?'ALLOCATED PASSIVES':'ALL PASSIVES')+' · '+nodes.length;
      this.host.querySelector('.tree-results').innerHTML=nodes.slice(0,100).map(n=>{const icon=this.sprite(this.icon(n));return '<button data-tree-node="'+n.id+'" class="'+(this.selected?.id===n.id?'is-selected':'')+'">'+(icon?'<img loading="lazy" src="'+escapeText(icon.file)+'" alt="">':'<span>✦</span>')+'<span>'+escapeText(this.name(n))+'<small>'+escapeText(n.type==='small'?this.options.stats(n)[0]||'Passive':n.type.replace(/-/g,' '))+'</small></span>'+(this.allocated.has(n.id)?'<i aria-label="Allocated">●</i>':'')+'</button>';}).join('')||'<p class="tree-small">No matching passives. Try another effect or turn off Allocated only.</p>';
      this.host.querySelectorAll('[data-tree-node]').forEach(b=>b.onclick=()=>this.select(this.nodes[b.dataset.treeNode]));
    }
    sprite(name){const s=this.data.art?.sprites[name];return s&&/^icons\/tree-[a-f0-9]+\.webp$/.test(s.file)?s:null;}
    icon(node){return this.options.icon?.(node)||node.icon;}
    image(name){
      const sprite=this.sprite(name);if(!sprite)return null;
      if(!this.images.has(sprite.file)){const img=new Image();img.onload=()=>this.requestDraw();img.onerror=()=>{this.host.querySelector('.tree-art-status').textContent='Some tree artwork could not load.';};img.src=sprite.file;this.images.set(sprite.file,img);}
      const img=this.images.get(sprite.file);return img.complete&&img.naturalWidth?img:null;
    }
    artwork(ctx,name,x,y,width,height=width,alpha=1){const img=this.image(name);if(!img)return false;ctx.save();ctx.globalAlpha=alpha;ctx.drawImage(img,x-width/2,y-height/2,width,height);ctx.restore();return true;}
    frame(n,state){
      if(n.ascendancy){const key=this.options.ascendancy+'Frame'+(n.type==='notable'?'Large':'Small')+({alloc:'Allocated',path:'CanAllocate',unalloc:'Normal'}[state]);if(this.sprite(key))return key;}
      return this.data.art?.overlays[n.type==='keystone'?'Keystone':n.type==='notable'?'Notable':n.type==='socket'?'Socket':'Normal']?.[state];
    }
    requestDraw(){if(this.destroyed||this.pendingDraw)return;this.pendingDraw=true;queueMicrotask(()=>{this.pendingDraw=false;if(!this.destroyed)this.draw();});}
    draw(){
      if(!this.width||this.destroyed)return;
      const c=this.ctx,s=this.camera.scale;c.setTransform(this.dpr,0,0,this.dpr,0,0);c.clearRect(0,0,this.width,this.height);c.fillStyle='#0c0e0f';c.fillRect(0,0,this.width,this.height);
      const bg=this.image('Background2');if(bg){const pattern=c.createPattern(bg,'repeat');c.save();c.globalAlpha=.55;c.fillStyle=pattern;c.fillRect(0,0,this.width,this.height);c.restore();}
      if(this.options.ascendancy){const xs=this.options.chosen.map(n=>n.x),ys=this.options.chosen.map(n=>n.y),mid=this.screen({x:(Math.min(...xs)+Math.max(...xs))/2,y:(Math.min(...ys)+Math.max(...ys))/2});this.artwork(c,this.data.art?.classArt[this.options.ascendancy],mid.x,mid.y,1800*s,1800*s,.6);}
      const visible=n=>{const p=this.screen(n);return p.x>-180&&p.x<this.width+180&&p.y>-180&&p.y<this.height+180;};
      for(const e of this.edges){
        const a=this.nodes[e.from],b=this.nodes[e.to],p=this.screen(a),q=this.screen(b);if(Math.max(p.x,q.x)<-250||Math.min(p.x,q.x)>this.width+250||Math.max(p.y,q.y)<-250||Math.min(p.y,q.y)>this.height+250)continue;
        const active=this.allocated.has(a.id)&&this.allocated.has(b.id),path=this.path.has(a.id)&&this.path.has(b.id);
        c.beginPath();
        if(Number.isFinite(e.cx)&&Number.isFinite(e.cy)){
          const center=this.screen({x:e.cx,y:e.cy}),r=Math.hypot(p.x-center.x,p.y-center.y),a1=Math.atan2(p.y-center.y,p.x-center.x),a2=Math.atan2(q.y-center.y,q.x-center.x);let delta=(a2-a1+Math.PI*3)%(Math.PI*2)-Math.PI;
          if(Math.abs(r-Math.hypot(q.x-center.x,q.y-center.y))<2)c.arc(center.x,center.y,r,a1,a1+delta,delta<0);else{c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);}
        }else{c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);}
        c.strokeStyle=path?'#e7e5b0':active?'#d8ae5d':'#605440';c.lineWidth=clamp(s*(active?15:9),active?2:1,active?6:3);c.globalAlpha=path||active?1:.5;c.stroke();c.globalAlpha=1;
      }
      for(const n of Object.values(this.nodes)){
        if(!visible(n))continue;
        if(n.decoration){const p=this.screen(n);this.artwork(c,n.icon,p.x,p.y,380*s,380*s,.25);continue;}
        const p=this.screen(n),active=this.allocated.has(n.id),hover=this.hover?.id===n.id,selected=this.selected?.id===n.id,match=!!this.query&&this.matches(n),state=active||hover?'alloc':this.path.has(n.id)?'path':'unalloc',size=this.nodeSize(n)*s;
        if(n.type==='start'){
          const cls=n.classes.includes('Druid')?'Druid':n.classes[n.classes.length-1];
          c.save();c.beginPath();c.arc(p.x,p.y,size*.52,0,Math.PI*2);c.clip();this.artwork(c,this.data.art?.classArt[cls],p.x,p.y,size*1.8,size*1.8,.85);c.restore();
          c.beginPath();c.arc(p.x,p.y,size*.52,0,Math.PI*2);c.strokeStyle=active?'#e2bc76':'#715f43';c.lineWidth=2;c.stroke();
        }else{
          if(size>=7){
            this.artwork(c,this.icon(n),p.x,p.y,(n.type==='notable'?128:n.type==='keystone'?176:n.type==='socket'?128:64)*s,undefined,active||hover?1:.58);
            if(!this.artwork(c,this.frame(n,state),p.x,p.y,size,size)){c.beginPath();c.arc(p.x,p.y,Math.max(2,size/2),0,Math.PI*2);c.strokeStyle=active?'#d8bb7f':'#73664a';c.lineWidth=1.2;c.stroke();}
          }else{c.beginPath();c.arc(p.x,p.y,active?2.2:1.1,0,Math.PI*2);c.fillStyle=active?'#e9c77e':'#6b624f';c.fill();}
        }
        if(selected||hover||match){c.beginPath();c.arc(p.x,p.y,Math.max(8,size*.62),0,Math.PI*2);c.strokeStyle=match?'#8dcadd':selected?'#f3dfa6':'#e3cb93';c.lineWidth=selected?2:1;c.shadowBlur=match?12:8;c.shadowColor=c.strokeStyle;c.stroke();c.shadowBlur=0;}
        if(n.type==='start'||(n.type==='notable'&&active&&s>=.44)||selected||hover){
          c.font=(selected?'600 ':'')+'12px Georgia';c.textAlign='center';c.lineWidth=4;c.strokeStyle='#080a0b';c.fillStyle=selected?'#ffebbb':'#dac79e';const name=this.name(n),y=p.y+size*.65+15;c.strokeText(name,p.x,y);c.fillText(name,p.x,y);
        }
      }
      this.host.querySelector('.tree-zoom').textContent=Math.round(s*100)+'%';this.canvas.setAttribute('data-zoom',String(s));this.drawMini();
    }
    drawMini(){
      const ctx=this.mini.getContext('2d'),nodes=this.options.chosen.length?this.options.chosen:Object.values(this.nodes),xs=nodes.map(n=>n.x),ys=nodes.map(n=>n.y),left=Math.min(...xs)-1300,right=Math.max(...xs)+1300,top=Math.min(...ys)-1300,bottom=Math.max(...ys)+1300;
      const scale=Math.min(180/(right-left),115/(bottom-top)),w=180/scale,h=115/scale,x=(left+right-w)/2,y=(top+bottom-h)/2;this.miniBounds={x,y,w,h};ctx.clearRect(0,0,180,115);ctx.fillStyle='#0c0e10e8';ctx.fillRect(0,0,180,115);
      for(const e of this.edges){if(!this.allocated.has(e.from)||!this.allocated.has(e.to))continue;const a=this.nodes[e.from],b=this.nodes[e.to];ctx.beginPath();ctx.moveTo((a.x-x)*scale,(a.y-y)*scale);ctx.lineTo((b.x-x)*scale,(b.y-y)*scale);ctx.strokeStyle='#a68d54';ctx.lineWidth=1;ctx.stroke();}
      ctx.strokeStyle='#eee0ae';ctx.lineWidth=1;ctx.fillStyle='#eddda014';const vx=(this.camera.x-this.width/this.camera.scale/2-x)*scale,vy=(this.camera.y-this.height/this.camera.scale/2-y)*scale,vw=this.width/this.camera.scale*scale,vh=this.height/this.camera.scale*scale;ctx.fillRect(vx,vy,vw,vh);ctx.strokeRect(vx,vy,vw,vh);
    }
    showTooltip(n,p){
      this.tooltip.innerHTML='<strong>'+escapeText(this.name(n))+'</strong><span>'+escapeText(n.type.replace(/-/g,' '))+' · '+(this.allocated.has(n.id)?'Allocated':'Unallocated')+'</span>'+this.options.stats(n).map(s=>'<p>'+escapeText(s)+'</p>').join('')+(this.path.size?'<small>Connection preview · '+(this.path.size-1)+' additional nodes. Inspect before planning.</small>':'');
      this.tooltip.hidden=false;this.tooltip.style.left=clamp(p.x+22,12,this.width-334)+'px';this.tooltip.style.top=clamp(p.y+22,80,this.height-this.tooltip.offsetHeight-14)+'px';
    }
    hideTooltip(){this.tooltip.hidden=true;}
  }
  const api={TreeCanvas,zoomAt,connectionPath};if(typeof module==='object')module.exports=api;else root.ForgePassiveTree=api;
})(typeof window==='object'?window:{});
