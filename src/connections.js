// Count file neighbors across the filtered workspace, before local depth
// hides edges. A bidirectional pair contributes one neighbor to each file.
function connections(nodes, edges) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const index = new Map();
  function add(id, other, direction) {
    const neighbor = byId.get(other);
    if (
      !neighbor ||
      neighbor.kind === "missing" ||
      neighbor.kind === "tag" ||
      id === other
    )
      return;
    if (!index.has(id))
      index.set(id, {
        incoming: new Set(),
        outgoing: new Set(),
        files: new Set(),
      });
    const item = index.get(id);
    item[direction].add(other);
    item.files.add(other);
  }
  for (const { source, target } of edges) {
    add(source, target, "outgoing");
    add(target, source, "incoming");
  }
  return index;
}
// A leaf should not inherit the size of its hub. Discount the largest
// two-hop branch, so only reach distributed across branches adds weight.
function markdownReach(index) {
  const notes = new Map();
  for (const [id, stats] of index) {
    if (!/\.md$/i.test(id)) continue;
    notes.set(
      id,
      new Set([...stats.files].filter((file) => /\.md$/i.test(file))),
    );
  }
  for (const [id, direct] of notes) {
    if (direct.size < 2) continue;
    const branches = [];
    for (const next of direct) {
      const neighbors = notes.get(next);
      if (neighbors?.size > 1) branches.push(neighbors);
    }
    if (branches.length < 2) continue;
    const seen = new Set();
    let largest = 0;
    for (const branch of branches) {
      let count = 0;
      for (const target of branch) {
        if (target === id || direct.has(target)) continue;
        seen.add(target);
        count++;
      }
      largest = Math.max(largest, count);
    }
    const stats = index.get(id);
    stats.twoHop = seen.size;
    stats.bonus = (seen.size - largest) * 0.75;
  }
}
function radius(count) {
  return 1.85 + 0.88 * Math.log2(1 + count);
}
function markdownRadius(count) {
  // Leave single-link notes alone and taper the boost at 32 connections.
  return (
    radius(count) * (1 + 0.1 * Math.min(1, Math.log2(Math.max(1, count)) / 5))
  );
}
module.exports = { connections, markdownReach, radius, markdownRadius };
