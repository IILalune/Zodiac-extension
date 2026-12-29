const { familyTree } = require("./family");
const path = require("node:path").posix;
const { lex } = require("./dependencies");
function family(id) {
  const ext = path.extname(id).slice(1).toLowerCase();
  if (/^(c|cpp|cxx|cc|h|hh|hpp|hxx|ipp|inl|cu|cuh)$/.test(ext)) return "cpp";
  if (/^(py|pyi)$/.test(ext)) return "py";
  if (/^[cm]?[jt]sx?$/.test(ext)) return "js";
  if (/^(java|kt|kts)$/.test(ext)) return "jvm";
  if (/^(swift|cs|php)$/.test(ext)) return ext;
}
function parameters(s, lang) {
  const parts = [];
  let level = 0,
    start = 0;
  for (let i = 0; i <= s.length; i++) {
    if (i === s.length || (!level && s[i] === ",")) {
      let p = s.slice(start, i).split("=")[0].trim();
      start = i + 1;
      if (!p || p === "void" || (lang === "py" && /^(self|cls)$/.test(p)))
        continue;
      if (
        ["py", "js", "swift"].includes(lang) ||
        (p.includes(":") && !p.includes("::"))
      )
        p = p.split(":").slice(1).join(":") || "?";
      else if (
        /\s|[&*]/.test(p) &&
        !/^(?:unsigned|signed|long|short|const) \w+$/.test(p)
      )
        p = p.replace(/\b\w+$/, "");
      parts.push(p.replace(/\s/g, ""));
    } else if ("(<[{".includes(s[i])) level++;
    else if (")>]}".includes(s[i])) level = Math.max(0, level - 1);
  }
  return parts;
}
function method(name, args, line, flags, lang) {
  return {
    name,
    line,
    signature: name + "(" + args.trim().replace(/\s+/g, " ") + ")",
    params: parameters(args, lang),
    explicit: /\boverride\b|@Override/.test(flags),
    virtual: /\b(virtual|abstract|override)\b/.test(flags),
    static: /\bstatic\b|@staticmethod/.test(flags),
    private: /\bprivate\b/.test(flags),
  };
}
function parse(f, lang) {
  const code = lex(f.body, lang).code;
  const classes = [],
    functions = [];
  const make = (name, line, bases = [], kind = "class") => {
    const c = {
      id: f.id,
      name,
      line,
      bases,
      kind,
      lang,
      methods: [],
      children: [],
    };
    classes.push(c);
    return c;
  };
  if (lang === "py") {
    let owner,
      indent = -1,
      decorators = "";
    const lines = code.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const s = lines[i].trim();
      if (!s) continue;
      const depth = lines[i].search(/\S/);
      if (owner && depth <= indent) owner = null;
      if (s.startsWith("@")) {
        decorators += " " + s;
        continue;
      }
      const type = s.match(/^class\s+(\w+)\s*(?:\(([^)]*)\))?/);
      if (type) {
        owner = make(
          type[1],
          i,
          (type[2] || "")
            .split(",")
            .map((v) => v.trim().split("[")[0].split(".").pop())
            .filter((v) => v && v !== "object" && !v.includes("=")),
        );
        indent = depth;
      } else {
        const fn = s.match(/^(?:async\s+)?def\s+(\w+)\s*\((.*)/);
        if (fn) {
          let args = fn[2];
          for (
            let j = i + 1;
            j < Math.min(lines.length, i + 20) && !args.includes(")");
            j++
          )
            args += " " + lines[j].trim();
          const m = method(fn[1], args.split(")")[0], i, decorators, lang);
          if (owner && (owner.depth ??= depth) === depth) owner.methods.push(m);
          else if (!depth) functions.push(m);
        }
      }
      decorators = "";
    }
    return { classes, functions };
  }
  const tokens = [],
    pairs = new Map(),
    stack = [];
  let line = 0;
  for (const m of code.matchAll(/[\w$]+|::|=>|\n|[^\s]/g)) {
    const t = m[0];
    if (t === "\n") {
      line++;
      continue;
    }
    const i = tokens.length;
    if (t === "(" || t === "{") stack.push(i);
    if (t === ")" || t === "}") {
      const open = stack.pop();
      if (open !== undefined) pairs.set(open, i);
    }
    tokens.push({ t, line, pos: m.index });
  }
  const at = (i) => tokens[i]?.t || "";
  const section = (a, b) =>
    code.slice(tokens[a]?.pos, tokens[b]?.pos ?? code.length);
  const ownerAt = new Map();
  for (let i = 0; i < tokens.length; i++) {
    if (
      !/^(class|struct|interface|protocol|actor|record)$/.test(at(i)) ||
      !/^[$A-Za-z_]/.test(at(i + 1)) ||
      at(i - 1) === "enum" ||
      at(i - 1) === "<"
    )
      continue;
    let j = i + 2;
    while (j < tokens.length && j < i + 180 && !/^[{;}]$/.test(at(j))) j++;
    if (at(j) !== "{") continue;
    // Skip nested type arguments and constructor calls before splitting bases.
    let header = "";
    const closing = [];
    for (let k = i + 2; k < j; k++) {
      const t = at(k);
      if (t === "(") closing.push(")");
      else if (t === "<" && closing.at(-1) !== ")") closing.push(">");
      else if (t === closing.at(-1)) closing.pop();
      else if (!closing.length) header += section(k, k + 1);
    }
    const names = header
      .split(/\b(?:extends|implements)\b|(?<!:):(?!:)/)
      .slice(1)
      .flatMap((s) => s.split(","))
      .map((s) =>
        s
          .replace(/\b(public|private|protected|virtual)\b/g, "")
          .trim()
          .split(/\s/)[0]
          .split(/::|\./)
          .pop(),
      )
      .filter(Boolean);
    ownerAt.set(j, make(at(i + 1), tokens[i].line, names, at(i)));
  }
  const scopes = [];
  let boundary = 0;
  const skip = new Set(
    "if else switch while for return catch throw new sizeof alignof static_assert decltype noexcept requires super this base defined".split(
      " ",
    ),
  );
  for (let i = 0; i < tokens.length; i++) {
    const t = at(i);
    if (t === "{") {
      scopes.push(ownerAt.get(i) || null);
      boundary = i + 1;
      continue;
    }
    if (t === "}") {
      scopes.pop();
      boundary = i + 1;
      continue;
    }
    if (t === ";") {
      boundary = i + 1;
      continue;
    }
    if (
      lang === "cpp" &&
      scopes.at(-1) &&
      t === ":" &&
      /^(public|private|protected)$/.test(at(i - 1))
    )
      scopes.at(-1).visibility = at(i - 1);
    if (t !== "(" || !pairs.has(i)) continue;
    const end = pairs.get(i),
      name = at(i - 1),
      owner = scopes.at(-1);
    if (
      !/^[a-zA-Z_$][\w$]*$/.test(name) ||
      skip.has(name) ||
      [".", "@", "~"].includes(at(i - 2))
    )
      continue;
    const prefix = section(Math.max(boundary, i - 60), i - 1);
    const scoped = lang === "cpp" && at(i - 2) === "::" && at(i - 3);
    if (
      !owner &&
      !scoped &&
      !/\b(function|fun|func)\b/.test(prefix) &&
      !(lang === "cpp" && prefix.trim())
    )
      continue;
    if (
      /\b(return|new|throw|delete|case)\b/.test(prefix) ||
      /(^|[^=])=($|[^=>])/.test(prefix)
    )
      continue;
    let j = end + 1;
    while (
      j < tokens.length &&
      j < end + 35 &&
      !["{", ";", "}", "=>", "="].includes(at(j)) &&
      tokens[j].line <= tokens[end].line + 2
    )
      j++;
    if (
      !["{", ";", "=>", "="].includes(at(j)) &&
      (!owner || !["js", "swift"].includes(lang))
    )
      continue;
    if (!owner && at(j) === ";" && lang !== "cpp") continue;
    const flags = prefix + " " + section(end + 1, j);
    if (
      !owner &&
      lang === "cpp" &&
      at(j) === ";" &&
      (!prefix.trim() || scopes.length)
    )
      continue;
    const m = method(
      name,
      section(i + 1, end),
      tokens[i - 1].line,
      flags,
      lang,
    );
    if (lang === "cpp" && /\bconst\b/.test(section(end + 1, j))) {
      m.signature += " const";
      m.const = true;
    }
    if (owner && lang === "cpp")
      m.private =
        (owner.visibility ||
          (owner.kind === "class" ? "private" : "public")) === "private";
    if (scoped) {
      let c = classes.find((c) => c.name === scoped);
      if (!c) c = make(scoped, m.line, [], "implementation");
      c.methods.push(m);
    } else if (owner) owner.methods.push(m);
    else functions.push(m);
    i = end;
    if (at(j) === "{" && pairs.has(j)) {
      i = pairs.get(j);
      boundary = i + 1;
    }
  }
  return { classes, functions };
}
function outlines(files, edges, cache = new Map()) {
  const live = new Set(files.map((f) => f.id));
  for (const key of cache.keys()) if (!live.has(key)) cache.delete(key);
  const entries = new Map(),
    types = new Map(),
    imports = new Map(),
    parents = new Map(),
    descendants = new Map(),
    inheritance = [];
  function register(map, key, val) {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(val);
  }
  for (const edge of edges) register(imports, edge.source, edge.target);
  for (const f of files) {
    const lang = family(f.id);
    if (
      !lang ||
      f.body.length > 650000 ||
      (!f.body.includes("(") &&
        !/(class|interface|struct|protocol)\s/.test(f.body))
    )
      continue;
    const saved = cache.get(f.id);
    const parsed = saved?.body === f.body ? saved.parsed : parse(f, lang);
    if (!saved || saved.body !== f.body)
      cache.set(f.id, { body: f.body, parsed });
    const entry = {
      functions: parsed.functions,
      classes: parsed.classes.map((c) => ({ ...c, children: [] })),
    };
    entries.set(f.id, entry);
    for (const c of entry.classes)
      if (c.kind !== "implementation") register(types, lang + ":" + c.name, c);
  }
  function resolve(c, name) {
    const all = types.get(c.lang + ":" + name) || [];
    if (all.length <= 1) return all[0];
    const local = all.filter(
      (t) => t.id === c.id || imports.get(c.id)?.includes(t.id),
    );
    return local.length === 1 ? local[0] : null;
  }
  const location = (c) => ({ name: c.name, id: c.id, line: c.line });
  for (const entry of entries.values())
    for (const c of entry.classes) {
      if (c.kind === "implementation") continue;
      for (const base of c.bases) {
        const parent = resolve(c, base);
        if (!parent || parent === c) continue;
        register(parents, c, parent);
        register(descendants, parent, c);
        parent.children.push(location(c));
        if (parent.id !== c.id && !imports.get(c.id)?.includes(parent.id)) {
          inheritance.push({
            source: c.id,
            target: parent.id,
            type: "inherits",
          });
          register(imports, c.id, parent.id);
        }
      }
    }
  const same = (a, b) =>
    a.name === b.name &&
    a.const === b.const &&
    a.params.length === b.params.length &&
    a.params.every(
      (p, i) => p === "?" || b.params[i] === "?" || p === b.params[i],
    );
  function describe(c) {
    const decl = c.kind === "implementation" ? resolve(c, c.name) || c : c;
    const bases = decl.bases.map((name) => resolve(decl, name) || { name });
    const ancestors = [],
      visited = new Set([decl]);
    const queue = bases.slice();
    for (let i = 0; i < queue.length && i < 128; i++) {
      const p = queue[i];
      if (!p?.id || visited.has(p)) continue;
      visited.add(p);
      ancestors.push(p);
      for (const name of p.bases) queue.push(resolve(p, name));
    }
    const methods = c.methods.map((m) => {
      const header = decl.methods.find((d) => same(d, m));
      const explicit = m.explicit || header?.explicit;
      let origin;
      if (
        !m.static &&
        m.name !== c.name &&
        m.name !== "constructor" &&
        m.name !== "__init__"
      ) {
        for (const a of ancestors) {
          const candidates = a.methods.filter(
            (b) =>
              !b.static &&
              (!b.private || (a.lang === "cpp" && b.virtual)) &&
              same(m, b),
          );
          if (candidates.length !== 1) continue;
          const base = candidates[0];
          if (
            ["cpp", "cs"].includes(c.lang) &&
            !base.virtual &&
            !explicit &&
            a.kind !== "interface"
          )
            continue;
          origin = {
            ...location(a),
            line: base.line,
            signature: base.signature,
            contract: a.kind === "interface" || a.kind === "protocol",
          };
          break;
        }
      }
      return { ...m, explicit: !!explicit, origin };
    });
    const inherited = [];
    const own = decl.methods.concat(c === decl ? [] : c.methods);
    for (const a of ancestors)
      for (const m of a.methods) {
        if (
          m.private ||
          m.static ||
          m.name === a.name ||
          ["constructor", "__init__"].includes(m.name) ||
          own.some((d) => same(d, m))
        )
          continue;
        if (inherited.length < 80) {
          inherited.push({
            ...location(a),
            line: m.line,
            signature: m.signature,
          });
          own.push(m);
        }
      }
    return {
      name: c.name,
      kind: c.kind,
      line: c.line,
      bases: bases.map(location),
      children: decl.children,
      tree: familyTree(decl, parents, descendants),
      methods,
      inherited,
    };
  }
  return {
    inheritance,
    get(id) {
      const e = entries.get(id);
      return {
        classes: e?.classes.map(describe) || [],
        functions: e?.functions || [],
      };
    },
  };
}
module.exports = { outlines };
