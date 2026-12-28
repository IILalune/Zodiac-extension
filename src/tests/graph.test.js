const { model, front, render } = require("../model"),
  assert = require("node:assert/strict"),
  fs = require("fs");
const run = (body, ...headers) =>
  model([
    { id: "src/code.cpp", body },
    ...headers.map((id) => ({ id, body: "" })),
  ]);
const g = run(
  '#include <code.h>\n#include <code.h>\n/*\n#include "unused.h"\n*/',
  "include/code.h",
  "unused.h",
);
assert.deepEqual(g.edges, [
  { source: "src/code.cpp", target: "include/code.h", type: "include" },
]);
assert.equal(
  run('#include "code.h"', "src/code.h", "other/code.h").edges[0].target,
  "src/code.h",
);
assert.equal(
  run("#include <code.h>", "src/code.h", "other/code.h").ambiguous,
  1,
);
assert.equal(
  run('# include "../lib/header.h"', "lib/header.h").edges.length,
  1,
);
assert.equal(run("#include <vector>").edges.length, 0);
const demo = model(
  fs
    .readdirSync("examples/Notebook")
    .filter((id) => !id.startsWith("."))
    .map((id) => ({ id, body: fs.readFileSync("examples/Notebook/" + id, "utf8") })),
);
for (const [a, b] of [
  ["Overview.md", "Design.md"],
  ["Overview.md", "?/Next steps"],
  ["Overview.md", "tag/#engineering"],
  ["code.cpp", "code.h"],
  ["code.cpp", "Overview.md"],
  ["Design.md", "code.h"],
  ["Design.md", "tag/#api"],
])
  assert(
    demo.edges.some((e) => e.source === a && e.target === b),
    a + " -> " + b,
  );
assert.equal(front("---\ntags: [bad\n---\n").error, true);
const f = front("---\n# keep\na: 1\n---\nHello");
f.doc.set("a", true);
assert(f.doc.toString().includes("# keep"));
assert.equal(f.body, "Hello");
const html = render("![[Overview]] \n\n<script> ==mark== %%hide%% `[[code]]`", {
  link: (t, l, e) => (e ? "EMBED" : "LINK"),
});
assert(
  html.includes("EMBED") &&
    html.includes("<mark>mark</mark>") &&
    !html.includes("<script>") &&
    !html.includes("hide") &&
    !html.includes("LINK"),
  html,
);
const tasks = [];
assert(
  render("- [ ] complete", { tasks, offset: 5 }).includes('data-task="0"'),
);
assert.deepEqual(tasks, [{ line: 5, column: 3 }]);
const txt = model([
  { id: "Draft.txt", body: "---\ntags: [writing]\n---\nHello [[Draft.md]]" },
  { id: "Draft.md", body: "[[Draft.txt]]" },
]);
assert.equal(txt.by.get("Draft.txt").fm.body, "Hello [[Draft.md]]");
assert(
  txt.edges.some((e) => e.source === "Draft.txt" && e.target === "Draft.md"),
);
assert(
  txt.edges.some((e) => e.source === "Draft.md" && e.target === "Draft.txt"),
);
