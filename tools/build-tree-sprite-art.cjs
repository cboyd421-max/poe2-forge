// PoB 1.0 ships generated Lua data and WebP sprite sheets, rather than DDS arrays.
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {parseLuaTable} = require('./lua-data-table.cjs');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function buildSpriteArt({root, source, gggSource, python}) {
  const catalogFile = path.join(root, 'poe2forge-planner-data.json');
  const catalog = JSON.parse(fs.readFileSync(catalogFile));
  const raw = fs.readFileSync(gggSource), view = catalog.treeView;
  if (hash(raw) !== catalog.sources.tree.sha256 || !view || view.source.sha256 !== hash(raw)) throw Error('Generate the pinned geometry first');
  const ggg = JSON.parse(raw), nativeRaw = fs.readFileSync(path.join(source, 'tree.lua'));
  const native = parseLuaTable(nativeRaw.toString('utf8'));
  if (!native.spriteCoords || !native.nodes || !native.classes || !native.nodeOverlay) throw Error('Missing native sprite mapping');
  const sprites = Object.create(null), textures = Object.create(null), crops = new Map(), byName = new Map();
  for (const [file, entries] of Object.entries(native.spriteCoords)) {
    if (!/^[\w.-]+\.webp$/.test(file)) throw Error('Unsafe sprite sheet path');
    const bytes = fs.readFileSync(path.join(source, file)); textures[file] = hash(bytes);
    for (const [name, rect] of Object.entries(entries)) {
      if (!['x','y','w','h'].every(k => Number.isSafeInteger(rect[k])) || Math.min(rect.x, rect.y) < 0 || Math.min(rect.w, rect.h) <= 0) throw Error('Invalid sprite rectangle');
      const key = `${file}:${rect.x}:${rect.y}:${rect.w}:${rect.h}`;
      const output = 'tree-' + hash(Buffer.from(key + ':' + textures[file])).slice(0,16) + '.webp';
      if (!crops.has(key)) crops.set(key, {input:file, output, x:rect.x, y:rect.y, w:rect.w, h:rect.h});
      byName.set(name.toLowerCase(), {name, key});
    }
  }
  if (byName.size < 400) throw Error('Incomplete sprite atlas');
  const icons = path.join(root, 'icons'); fs.mkdirSync(icons, {recursive:true});
  const scratch = fs.mkdtempSync(path.join(root, '.tree-art-'));
  try {
    const job = path.join(scratch, 'sprites.json');
    fs.writeFileSync(job, JSON.stringify({source:path.resolve(source), target:icons, sprites:[...crops.values()]}));
    execFileSync(python, [path.join(__dirname, 'crop-tree-sprites.py'), job], {windowsHide:true});
  } finally {
    if (path.dirname(scratch) === path.resolve(root) && path.basename(scratch).startsWith('.tree-art-')) fs.rmSync(scratch, {recursive:true, force:true});
  }
  const entries = new Map();
  for (const [key, crop] of crops) entries.set(key, {file:'icons/' + crop.output, width:crop.w, height:crop.h, sha256:hash(fs.readFileSync(path.join(icons, crop.output)))});
  for (const {name,key} of byName.values()) {
    sprites[name] = entries.get(key);
    // Attribute/jewel selection in the existing viewer uses the previous DDS names.
    if (/\.png$/i.test(name)) sprites[name.replace(/\.png$/i, '.dds')] = entries.get(key);
  }
  function alias(name) {
    if (!name) return null;
    const match = byName.get(name.toLowerCase()) || byName.get(name.replace(/\.dds$/i, '.png').toLowerCase());
    if (match) sprites[name] = entries.get(match.key);
    return name;
  }
  const classes = Object.values(native.classes), classArt = {};
  for (const cls of classes) for (const entry of [cls, ...Object.values(cls.ascendancies || {})]) {
    if (entry.background?.image) classArt[entry.name] = alias(entry.background.image);
    for (const [size, notable] of [['Small',false], ['Large',true]]) {
      const example = Object.values(native.nodes).find(n => n.ascendancyName === entry.name && !!n.isNotable === notable && n.nodeOverlay);
      if (!example) continue;
      for (const [state, key] of [['Allocated','alloc'], ['CanAllocate','path'], ['Normal','unalloc']]) {
        const original = alias(example.nodeOverlay[key]);
        if (original && sprites[original]) sprites[entry.name + 'Frame' + size + state] = sprites[original];
      }
    }
  }
  for (const [id, node] of Object.entries(view.nodes)) {
    const original = ggg.nodes[id] || ggg.skillOverrides?.[id], local = native.nodes[id];
    node.group = original?.group;
    node.decoration = Boolean(original?.isMastery);
    node.icon = alias((node.decoration ? original?.activeEffectImage : original?.icon) || local?.icon || null);
  }
  view.edges = require('./tree-geometry.cjs').buildEdges(ggg, view);
  view.art = {source:{name:'GGG artwork distributed with Path of Building Community (PoE2)', format:'sprite-atlas', treeSha256:hash(nativeRaw), textures}, sprites, overlays:native.nodeOverlay, classArt};
  view.art.missingNodeIcons = Object.values(view.nodes).filter(n => n.icon && !sprites[n.icon]).map(n => n.id);
  fs.writeFileSync(catalogFile, JSON.stringify(catalog) + '\n');
  return {textures:crops.size, bytes:[...entries.values()].reduce((sum,s) => sum + fs.statSync(path.join(root,s.file)).size,0), missingIcons:view.art.missingNodeIcons.length, edges:view.edges.length};
}
module.exports = {buildSpriteArt};
