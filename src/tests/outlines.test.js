const { outlines } = require("../outlines");
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const files = fs.readdirSync("examples/Orbit-Classes").map((id) => ({
  id,
  body: fs.readFileSync("examples/Orbit-Classes/" + id, "utf8"),
}));
const demo = outlines(files, []);
const circle = demo.get("Circle.cpp").classes[0];
assert.deepEqual(
  circle.methods.map((m) => m.name),
  ["area", "scale", "diameter"],
);
assert.equal(circle.methods[0].origin.id, "Shape.h");
assert.equal(circle.methods[0].origin.line, 5);
assert.equal(circle.methods[0].explicit, true);
assert.equal(circle.methods[1].origin.name, "Shape");
assert.equal(circle.methods[2].origin, undefined);
assert.equal(demo.get("Shape.h").classes[0].children.length, 2);
function parse(id, body) {
  return outlines([{ id, body }], []).get(id).classes.at(-1);
}
const checks = [
  [
    "a.ts",
    "class Parent { run(n:number) {} } class Child extends Parent { override run(n:number) {} }",
  ],
  [
    "a.js",
    "class Parent { run(n) {} } class Child extends Parent { run(x) {} }",
  ],
  [
    "a.py",
    "class Parent:\n    def run(self,n): pass\nclass Child(Parent):\n    @override\n    def run(self,x): pass",
  ],
  [
    "a.cs",
    "class Parent { public virtual int run(int x) {return x;} } class Child : Parent { public override int run(int x) => x; }",
  ],
  [
    "a.java",
    "class Parent { public void run(int n){} } class Child extends Parent { @Override public void run(int n) {} }",
  ],
  [
    "a.kt",
    "open class Parent {open fun run(n:Int) {} } class Child : Parent() {override fun run(n:Int) {} }",
  ],
  [
    "a.swift",
    "class Parent { func run(n: Int) {} } class Child: Parent {override func run(n: Int) {} }",
  ],
  [
    "a.cpp",
    "class Parent {public: virtual void run(int n);}; class Child: public Parent {public: void run(int x) override;};",
  ],
];
for (const [id, body] of checks) {
  const c = parse(id, body);
  assert.equal(c.name, "Child", id);
  assert.equal(c.methods[0].origin?.name, "Parent", id + JSON.stringify(c));
  assert.equal(c.methods[0].explicit, id !== "a.js", id);
}
assert(
  !parse(
    "x.java",
    "class A{void foo(int x){}} class B extends A{void foo(String x){}}",
  ).methods[0].origin,
);
assert(
  !parse("x.hpp", "class A{void foo();}; class B:public A{void foo();};")
    .methods[0].origin,
);
assert(
  !parse("x.ts", "class A{static foo() {}} class B extends A{static foo() {}}")
    .methods[0].origin,
);
assert.equal(
  parse("x.ts", "interface A { run():void; } class B implements A { run(){} }")
    .methods[0].origin.contract,
  true,
);
const inherited = parse(
  "x.js",
  "class Top { go() {} } class Middle extends Top {} class Bottom extends Middle {go() {}}",
);
assert.equal(inherited.methods[0].origin.name, "Top");
assert.equal(
  parse("x.ts", "class A extends B{} class B extends A { foo(){} }").methods
    .length,
  1,
);
console.log("Class outlines, override matching and inheritance passed");
assert.equal(circle.inherited[0].signature, "visible() const");
assert.equal(circle.inherited[0].id, "Shape.h");
const cache = new Map();
for (let i = 0; i < 3; i++)
  assert.equal(
    outlines(files, [], cache).get("Shape.h").classes[0].children.length,
    2,
  );
const ambiguous = outlines(
  [
    { id: "first/Foo.h", body: "struct Foo { virtual void run(); };" },
    { id: "second/Foo.h", body: "struct Foo { virtual void run(); };" },
    { id: "Bar.h", body: "struct Bar: public Foo { void run() override; };" },
  ],
  [],
);
assert.equal(ambiguous.get("Bar.h").classes[0].methods[0].origin, undefined);

const nested = parse(
  "Child.h",
  "class Child : public ns::Base<List<Pair<A, B>>>, private Other<X> {};",
);
assert.deepEqual(
  nested.bases.map((b) => b.name),
  ["Base", "Other"],
);
