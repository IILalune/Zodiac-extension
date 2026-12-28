const assert = require("node:assert/strict"),
  fs = require("node:fs");
const { outlines } = require("../outlines");
const { connections, radius } = require("../connections");
const files = fs.readdirSync("examples/Orbit-Lineage").map((id) => ({
  id,
  body: fs.readFileSync("examples/Orbit-Lineage/" + id, "utf8"),
}));
const o = outlines(files, []);
const tree = o.get("Circle.cpp").classes[0].tree;
assert.deepEqual(
  tree.map((t) => [t.name, t.role, t.distance]),
  [
    ["Shape", "ancestor", 1],
    ["Circle", "current", 0],
    ["Disk", "descendant", 1],
    ["Badge", "descendant", 2],
    ["Medal", "descendant", 3],
    ["Square", "sibling", 0],
  ],
);
assert.equal(o.get("Medal.h").classes[0].tree[0].distance, 4);
const diamond = outlines(
  [
    {
      id: "x.cpp",
      body: "struct Root {}; struct Left : Root {}; struct Right : Root {}; struct Diamond : Left, Right {};",
    },
  ],
  [],
);
const rows = diamond.get("x.cpp").classes.at(-1).tree;
assert.equal(rows.length, 5);
assert.equal(rows.filter((r) => r.repeat).length, 1);
assert.equal(rows.filter((r) => r.distance === 1).length, 2);
const nodes = ["A", "B", "C", "D"].map((id) => ({ id, kind: "code" }));
nodes.push({ id: "tag", kind: "tag" }, { id: "missing", kind: "missing" });
const edges = [
  ["A", "B"],
  ["B", "A"],
  ["A", "B"],
  ["A", "C"],
  ["D", "A"],
  ["A", "tag"],
  ["A", "missing"],
].map(([source, target]) => ({ source, target }));
const stats = connections(nodes, edges).get("A");
assert.deepEqual(
  [stats.incoming.size, stats.outgoing.size, stats.files.size],
  [2, 2, 3],
);
assert(
  radius(0) < radius(1) &&
    radius(1) < 3.5 &&
    radius(9) > radius(8) &&
    radius(300) > radius(200),
);
console.log(
  "Family tree, multiple inheritance, distinct two-way size and growth passed",
);
const { hierarchyLayout } = require("../hierarchy");
const layout = hierarchyLayout(rows);
assert.equal(layout.nodes.length, 4);
assert.equal(layout.edges.length, 4);
for (const [a, b] of layout.edges) assert(a.y < b.y);
const cycle = hierarchyLayout([
  { key: 1, depth: 0 },
  { key: 2, depth: 1 },
  { key: 1, depth: 2 },
]);
assert.equal(cycle.nodes.length, 2);
assert.equal(cycle.edges.length, 2);
const { markdownReach } = require("../connections");
const year = "2026.md";
const calendar = [{ id: year, kind: "note" }],
  calendarEdges = [];
const months = [];
for (let i = 1; i <= 12; i++) {
  const month = "Month-" + i + ".md";
  months.push(month);
  calendar.push({ id: month, kind: "note" });
  calendarEdges.push(
    { source: year, target: month },
    { target: year, source: month },
  );
  for (let j = 1; j <= new Date(2026, i, 0).getDate(); j++) {
    const day = i + "-" + j + ".md";
    calendar.push({ id: day, kind: "note" });
    calendarEdges.push({ source: day, target: month });
  }
}
const counts = connections(calendar, calendarEdges);
markdownReach(counts);
assert.equal(counts.get(year).files.size, 12);
assert.equal(counts.get(year).twoHop, 365);
assert.equal(counts.get(year).bonus, 250.5);
for (const id of months) assert(!counts.get(id).bonus);
assert(!counts.get("1-1.md").bonus);
const sizes = [...counts]
  .map(([id, c]) => [id, radius(c.files.size + (c.bonus || 0))])
  .sort((a, b) => b[1] - a[1]);
assert.equal(sizes[0][0], year);
assert(sizes[0][1] > sizes[1][1] * 1.25);
const shared = connections(
  ["x.md", "a.md", "b.md", "shared.md", "code.h", "extra.md"].map((id) => ({
    id,
  })),
  [
    ["x.md", "a.md"],
    ["x.md", "b.md"],
    ["a.md", "shared.md"],
    ["b.md", "shared.md"],
    ["b.md", "code.h"],
    ["x.md", "extra.md"],
    ["a.md", "extra.md"],
  ].map(([source, target]) => ({ source, target })),
);
markdownReach(shared);
assert.equal(shared.get("x.md").bonus, 0);
console.log("Calendar hub and largest month radii", sizes.slice(0, 2));
const { markdownRadius } = require("../connections");
assert.equal(markdownRadius(1), radius(1));
assert.equal(markdownRadius(32), radius(32) * 1.1);
assert.equal(markdownRadius(263), radius(263) * 1.1);
