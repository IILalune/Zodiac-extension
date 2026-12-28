// Work with declaration objects, not names. Distinct classes can share a name
// or a source file, and multiple inheritance makes a strict tree insufficient.
function familyTree(focus, parents, children) {
  const up = new Map(),
    down = new Map();
  function distances(index, out) {
    const queue = [focus];
    out.set(focus, 0);
    for (let i = 0; i < queue.length; i++) {
      const c = queue[i];
      for (const next of index.get(c) || []) {
        if (out.has(next)) continue;
        out.set(next, out.get(c) + 1);
        queue.push(next);
      }
    }
  }
  distances(parents, up);
  distances(children, down);
  const component = new Set([focus]);
  for (const c of component) {
    for (const n of parents.get(c) || []) component.add(n);
    for (const n of children.get(c) || []) component.add(n);
  }
  const siblings = new Set();
  for (const base of parents.get(focus) || [])
    for (const n of children.get(base) || []) siblings.add(n);
  const relation = (c) => {
    if (c === focus) return ["current", 0];
    if (up.has(c)) return ["ancestor", up.get(c)];
    if (down.has(c)) return ["descendant", down.get(c)];
    return [siblings.has(c) ? "sibling" : "branch", 0];
  };
  const keys = new Map([...component].map((c, i) => [c, i]));
  const rows = [],
    seen = new Set();
  const roots = [...component].filter((c) => !parents.get(c)?.length);
  const visit = (root) => {
    const stack = [{ c: root, depth: 0 }];
    while (stack.length) {
      const { c, depth } = stack.pop();
      const [role, distance] = relation(c);
      const repeat = seen.has(c);
      rows.push({
        key: keys.get(c),
        id: c.id,
        line: c.line,
        name: c.name,
        kind: c.kind,
        role,
        distance,
        depth,
        repeat,
      });
      if (repeat) continue;
      seen.add(c);
      const kids = children.get(c) || [];
      for (let i = kids.length - 1; i >= 0; i--)
        stack.push({ c: kids[i], depth: depth + 1 });
    }
  };
  for (const root of roots) visit(root);
  for (const c of component) if (!seen.has(c)) visit(c);
  return rows;
}
module.exports = { familyTree };
