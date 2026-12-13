'use strict';
function buildEdges(tree, view) {
  const edges = [], seen = new Set();
  for (const [key, node] of Object.entries(tree.nodes)) {
    const from = Number(key);
    if (!view.nodes[from] || view.nodes[from].decoration) continue;
    for (const target of [...(node.out || []), ...(node.in || [])]) {
      const to = Number(target), other = tree.nodes[target];
      if (!view.nodes[to] || view.nodes[to].decoration || from === to) continue;
      const pair = [from, to].sort((a,b)=>a-b).join(':');
      if (seen.has(pair)) continue;
      seen.add(pair);
      const edge = {from, to}, group = tree.groups[node.group];
      if (group && node.group === other?.group && node.orbit > 0 && node.orbit === other.orbit) {
        const a = Math.hypot(node.x-group.x, node.y-group.y), b = Math.hypot(other.x-group.x, other.y-group.y);
        if (Number.isFinite(a) && Math.abs(a-b) < 1) Object.assign(edge, {cx:group.x, cy:group.y});
      }
      edges.push(edge);
    }
  }
  return edges;
}
module.exports = {buildEdges};
