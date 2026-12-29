const assert = require("node:assert/strict");
const { model } = require("../model");
const { annotations, hidden } = require("../annotations");
const files = [
  {
    id: "notes/Index.md",
    body: "---\ntags: [Project, project, work/design]\n---\n[[Start]] [[.sync/data.json]] [[Hidden]] [[.Draft]] [[../.trash/Archived]]\n#PROJECT #work/design #42 #weekly \n`#code [[NotHere]]`\n\n```cpp\n#ignore [[Start]]\n```\n%% #secret [[No]] %%",
  },
  { id: "Start.md", body: "[[Index]] #weekly" },
  { id: ".Draft.md", body: "[[Index]]" },
  { id: "notes/.sync/data.json", body: '{"ref":"Start.md"}' },
  { id: ".trash/Archived.md", body: "#archive [[Index]]" },
  { id: "notes/.nested/Hidden.md", body: "[[Index]] #hide" },
  {
    id: "main.cpp",
    body: '#include "x.h"\n[[nodiscard]] int f();\nconst char* p="// #wrong [[Start]]";\n// #Project [[Index]]\n/* #work/design [[Start]] */',
  },
  { id: "x.h", body: "#pragma once\n#define FLAG 42" },
  { id: "worker.py", body: 's = "#wrong [[Start]]"\n# #project [[Index]]' },
  { id: "web.html", body: "<!-- #project [[Index]] -->" },
  {
    id: "style.css",
    body: "body { color: #fff; } /* #work/design [[Start]] */",
  },
];
const db = model(files);
assert.equal(db.by.size, 7);
assert(!db.nodes.some((n) => n.kind === "missing" || hidden(n.id)));
assert.deepEqual(
  db.nodes
    .filter((n) => n.kind === "tag")
    .map((n) => n.id)
    .sort(),
  ["tag/#project", "tag/#weekly", "tag/#work/design"],
);
assert.equal(db.edges.filter((e) => e.target === "tag/#project").length, 4);
assert.equal(
  db.edges.filter((e) => e.source === "main.cpp" && e.type === "include")
    .length,
  1,
);
assert.equal(
  db.edges.filter((e) => e.source === "main.cpp" && e.type === "wiki").length,
  2,
);
assert.equal(
  db.edges.filter((e) => e.source === "worker.py" && e.type === "wiki").length,
  1,
);
const all = model(files, { includeHidden: true });
assert.equal(all.by.size, files.length);
assert(
  all.edges.some(
    (e) => e.source === "notes/.sync/data.json" && e.target === "Start.md",
  ),
);
assert.equal(
  model([{ id: "a.md", body: "[[Hidden]]" }], {
    excluded: [".private/Hidden.md"],
  }).edges.length,
  0,
);
assert(!hidden("../normal.md"));
assert(hidden("a/.data/file.md"));
assert.equal(
  annotations("a.ts", 'const s="[[A]]"; // [[B]]').indexOf("[[B]]"),
  20,
);
console.log("Vault and comment tests passed");

const markup = "<p>Text</p><!-- #tag [[Note]] --><p>More</p><!-- [[Two]] -->";
const extracted = annotations("doc.html", markup);
for (const token of ["#tag", "[[Note]]", "[[Two]]"])
  assert.equal(extracted.indexOf(token), markup.indexOf(token));
assert.equal(extracted.trimEnd().endsWith("[[Two]]"), true);
assert.equal(annotations("x.js", "// keep -->").trim(), "keep -->");
