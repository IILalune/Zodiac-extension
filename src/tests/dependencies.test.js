const assert = require("node:assert/strict");
const { model } = require("../model");
const { asset, pattern } = require("../dependencies");
const failures = [];
let count = 0;
function check(id, body, targets, others = {}) {
  const fixtures = { ...others, [id]: body };
  for (const t of targets) fixtures[t] ??= "";
  const g = model(
    Object.entries(fixtures).map(([id, body]) => ({
      id,
      body,
      asset: asset(id),
    })),
  );
  const actual = g.edges.filter((e) => e.source === id);
  count++;
  try {
    assert.deepEqual(
      actual.map((e) => e.target).sort(),
      targets.slice().sort(),
    );
    for (const file of Object.keys(fixtures))
      assert(
        pattern.slice(6, -1).split(",").includes(file.split(".").at(-1)),
        file,
      );
  } catch (e) {
    failures.push([id, e.message]);
  }
}
check(
  "src/game.cpp",
  '#include <render.hpp>\nshader("shaders/sky.vert", "shaders/sky.frag"); // "test.json"',
  ["inc/render.hpp", "shaders/sky.vert", "shaders/sky.frag"],
  { "test.json": "" },
);
check(
  "main.py",
  'from database import connect\nfrom .tools import util\nimport lib.store as store, common\nopen("config/settings.yaml")',
  [
    "database.py",
    "tools/util.py",
    "lib/store.py",
    "common/__init__.py",
    "config/settings.yaml",
  ],
);
check(
  "app/api/service.py",
  "from .. import models\nfrom ..db import (\n session,\n query\n)",
  ["app/models.py", "app/db/__init__.py", "app/db/query.py"],
);
check(
  "scripts/a.py",
  '# import falsemod\n"""\nimport falsemod\n"""\ns = "import falsemod"\nopen("settings.json")',
  [],
  { "falsemod.py": "", "a/settings.json": "", "b/settings.json": "" },
);
check(
  "web/entry.tsx",
  'import {a} from "./api";\nexport * from "./models";\nconst a=require("../assets/data.json");\nconst mod=import("./lazy");\nimport "./global.css"; import React from "react";',
  [
    "web/api.ts",
    "web/models/index.ts",
    "assets/data.json",
    "web/lazy.tsx",
    "web/global.css",
  ],
  { "react.js": "" },
);
check(
  "app.mjs",
  'import "./lib.mjs";export { Foo } from "./foo.js";\n// import "./absent.js";',
  ["lib.mjs", "foo.ts"],
  { "absent.js": "" },
);
check(
  "src/main.rs",
  'mod db;\nuse crate::api::Thing;\nconst X:&str=include_str!("../cfg.toml");',
  ["src/db.rs", "src/api/mod.rs", "cfg.toml"],
);
check("src/db/mod.rs", "pub mod util; use super::other::X;", [
  "src/db/util.rs",
  "src/other.rs",
]);
check(
  "cmd/app/main.go",
  'package main\nimport (\n "fmt"\n svc "example.org/app/services"\n)',
  ["services/a.go", "services/b.go"],
  {
    "go.mod": "module example.org/app",
    "services/a_test.go": "",
    "services/other.txt": "",
  },
);
check(
  "org/App.java",
  "package org; import lib.Data; import static lib.Util.run; class App { Local item; }",
  ["lib/Data.java", "lib/Util.java", "org/Local.java"],
  {
    "org/Local.java": "package org; class Local{}",
    "lib/Data.java": "package lib; public class Data {}",
    "lib/Util.java": "package lib; class Util{}",
  },
);
check("Main.kt", "import com.test.*\nfun main(){ Worker() }", ["Worker.kt"], {
  "Worker.kt": "package com.test\nclass Worker",
  "Other.kt": "package com.test\nclass Other",
});
check(
  "Game.cs",
  "using My.Game;\nnamespace Engine;\nclass Game { Actor a; }",
  ["Model.cs"],
  {
    "Model.cs": "namespace My.Game { public class Actor {} }",
    "Other.cs": "namespace My.Game; class Other{}",
  },
);
check(
  "Sources/App/main.swift",
  "import Core\nlet v = View()",
  ["Sources/Core/Data.swift", "Sources/App/View.swift"],
  { "Sources/App/View.swift": "struct View {}" },
);
check(
  "public/index.html",
  '<script type="module" src="./app.js?v=3"></script><link href="styles.css" rel="stylesheet"><img src=icon.png><!-- <script src="old.js"></script> -->',
  ["public/app.js", "public/styles.css", "public/icon.png"],
  { "public/old.js": "" },
);
check(
  "styles/a.css",
  '@import "base.css"; @import url("theme.css");body{background:url(../texture.png)}',
  ["styles/theme.css", "styles/base.css", "texture.png"],
);
check("shader/sky.glsl", '#include "shared.glsl"', ["shader/shared.glsl"]);
check("gpu/compute.metal", '#include <metal_stdlib>\n#include "Uniforms.h"', [
  "gpu/Uniforms.h",
]);
check("pkg/load.rb", 'require_relative "util"', ["pkg/util.rb"]);
check("pkg/load.lua", 'local pkg=require("lib.db")', ["lib/db.lua"]);
check("run.sh", "source ./env.sh", ["env.sh"]);
check("index.php", '<?php require_once __DIR__ . "/lib/foo.php";', [
  "lib/foo.php",
]);
check("index.vue", '<script setup>import X from "./X.vue";</script>', [
  "X.vue",
]);
check("docs/start.md", "[[Notes.txt]] [src](../main.cpp)", [
  "docs/Notes.txt",
  "main.cpp",
]);
check("Notes.txt", "[[main.py]]", ["main.py"]);
check(
  "main.js",
  '// require("./no")\n/* import "./no"; */\nconst example=\'import "./no"\';\nimport("https://example.com/no.js");',
  [],
  { "no.js": "" },
);
check("cmd/main.go", 'import "example.com/me/project/lib"', ["lib/util.go"]);
check("src/a.js", 'import{x}from "./foo"; export{y}from "./bar";', [
  "src/foo.js",
  "src/bar.js",
]);
check(
  "Sources/App/UI/Main.swift",
  "let service = Service()",
  ["Sources/App/Network/Service.swift"],
  { "Sources/App/Network/Service.swift": "final class Service {}" },
);
check("a.go", "//go:embed index.html", ["index.html"]);
check("src/index.ts", 'import thing from "@/lib/thing"', ["src/lib/thing.ts"]);
check(
  "foo.c",
  '// #include "a.h"\n/* #include "b.h" */\nconst char *s="nope.h";',
  [],
  { "a.h": "", "b.h": "", "nope.h": "" },
);
check("src/app.py", "from . import database\nimport os", ["src/database.py"], {
  "other/database.py": "",
});
check(
  "src/Main.cs",
  "using UI; class Main { View item; }",
  ["View.cs", "View.Partial.cs"],
  {
    "View.cs": "namespace UI; partial class View{}",
    "View.Partial.cs": "namespace UI; partial class View{}",
  },
);
if (failures.length) {
  console.error(failures);
  process.exitCode = 1;
} else console.log(count + " dependency fixtures passed");
const fs = require("node:fs");
const root = "examples/Orbit-Lab/";
const project = model(
  fs
    .readdirSync(root, { recursive: true })
    .filter((p) => fs.statSync(root + p).isFile())
    .map((p) => ({
      id: "Orbit-Lab/" + p,
      body: fs.readFileSync(root + p, "utf8"),
    })),
);
assert.equal(project.nodes.length, 13);
assert.equal(project.edges.length, 13);
assert.equal(project.ambiguous, 0);
assert.deepEqual(
  project.edges
    .filter((e) => e.target.endsWith("/scene.json"))
    .map((e) => e.source)
    .sort(),
  ["Orbit-Lab/tools/report.py", "Orbit-Lab/web/main.js"],
);
