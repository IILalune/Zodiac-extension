const path = require("node:path").posix;
const ext = (id) => path.extname(id).slice(1).toLowerCase();
const shader =
  "glsl|vert|frag|geom|tesc|tese|comp|vs|fs|wgsl|metal|hlsl|fx|shader";
const native = new RegExp(
  "^(?:c|cc|cpp|cxx|h|hh|hpp|hxx|ipp|inl|tpp|cu|cuh|m|mm|" + shader + ")$",
);
const js = [
  "ts",
  "tsx",
  "mts",
  "cts",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "vue",
  "svelte",
  "json",
];
const config =
  "json|jsonc|toml|ini|cfg|conf|yaml|yml|xml|plist|csv|properties|sql|env";
const resource = new RegExp(
  "\\.(?:" +
    shader +
    "|" +
    config +
    "|png|jpe?g|gif|webp|svg|pdf|md|txt|css|html?|wasm|woff2?|ttf|ico|avif)$",
  "i",
);
const patterns = [
  ...new Set(
    (
      "md|MD|txt|TXT|c|C|cc|cpp|cxx|h|H|hh|hpp|hxx|ipp|inl|tpp|cu|cuh|m|mm|" +
      shader +
      "|" +
      js.join("|") +
      "|py|pyi|rs|go|mod|java|cs|swift|sh|bash|zsh|rb|php|lua|css|scss|sass|less|html|htm|kt|kts|" +
      config +
      "|png|jpg|jpeg|gif|webp|pdf|svg|wasm|woff|woff2|ttf|ico|avif"
    ).split("|"),
  ),
];
const pattern = "**/*.{" + patterns.join(",") + "}";
const asset = (id) =>
  /\.(png|jpe?g|gif|webp|pdf|svg|wasm|woff2?|ttf|ico|avif)$/i.test(id);
const strings = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g;
// Mask comments and string bodies without shifting offsets. Import matches
// inside a string are discarded, but a real import's path remains available.
function lex(text, lang) {
  const hash = /^(pyi?|rb|sh|bash|zsh)$/.test(lang);
  const comments = hash
    ? /"""[\s\S]*?"""|'''[\s\S]*?'''|#[^\n]*/
    : lang === "lua"
      ? /--\[\[[\s\S]*?\]\]|--[^\n]*/
      : /\/\/[^\n]*|\/\*[\s\S]*?\*\//;
  const re = new RegExp(comments.source + "|" + strings.source, "g");
  const mask = (s) => s.replace(/[^\n]/g, " ");
  const clean = text.replace(re, (s) =>
    /^["'`]/.test(s) && !/^("""|''')/.test(s) ? s : mask(s),
  );
  return { clean, code: clean.replace(strings, mask) };
}
function collection(map, key, value) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(value);
}
function swiftScope(dir) {
  return dir.match(/^(.*?\bSources\/[^/]+)(?:\/|$)/)?.[1] || dir;
}
function indexDependencies(files, by) {
  const suffix = new Map(),
    symbols = new Map(),
    packages = new Map(),
    goMods = [],
    dirs = new Map(),
    parsed = new Map();
  for (const f of files) {
    const { id, body } = f,
      lang = ext(id),
      dir = path.dirname(id);
    for (const [key, value] of [
      [id, id],
      [dir, dir],
    ]) {
      const map = key === id ? suffix : dirs;
      const parts = key.split("/");
      for (let i = 0; i < parts.length; i++) {
        const k = parts.slice(i).join("/");
        map.set(k, map.has(k) && map.get(k) !== value ? null : value);
      }
    }
    if (f.asset || f.fm) continue;
    if (path.basename(id) === "go.mod") {
      const mod = body.match(/^\s*module\s+["']?([^\s"']+)/m)?.[1];
      if (mod) goMods.push({ dir, mod });
    }
    if (lang === "go" && !id.endsWith("_test.go"))
      collection(packages, "go:" + dir, id);
    if (!/^(java|kt|kts|cs|swift)$/.test(lang)) continue;
    const info = lex(body, lang);
    parsed.set(id, info);
    const family = lang === "cs" ? "cs" : lang === "swift" ? "swift" : "jvm";
    const pkg =
      family === "swift"
        ? swiftScope(dir)
        : info.code.match(/\b(?:package|namespace)\s+([\w.]+)/)?.[1] || "";
    collection(packages, family + ":" + pkg, id);
    if (family === "swift") {
      const module =
        dir.match(/(?:^|\/)Sources\/([^/]+)/)?.[1] || path.basename(dir);
      collection(packages, "swift-module:" + module, id);
    }
    const declared = new Set();
    for (const m of info.code.matchAll(
      /\b(?:class|interface|struct|enum|protocol|actor|object|record(?:\s+struct|\s+class)?)\s+([\w$]+)/g,
    ))
      declared.add(m[1]);
    if (!declared.size) declared.add(path.basename(id, path.extname(id)));
    for (const key of declared)
      collection(symbols, family + ":" + pkg + ":" + key, id);
  }
  goMods.sort((a, b) => b.mod.length - a.mod.length);
  return function scan(f, link) {
    const { id, body } = f,
      lang = ext(id),
      dir = path.dirname(id);
    const emit = (target, type = "import") => {
      if (target === null || (target && by.has(target) && target !== id))
        link(target, type);
    };
    function choose(paths, { base = dir, fallback = false } = {}) {
      for (const p of paths) {
        const target = path.join(base, p);
        if (by.has(target)) return target;
      }
      if (fallback)
        for (const p of paths) {
          const k = path.normalize(p).replace(/^\//, "");
          if (suffix.has(k)) return suffix.get(k);
        }
    }
    function file(raw, type = "resource", fallback = true) {
      if (!raw || /^(?:[a-z][\w+.-]*:|\/\/|#)|\$\{|\{\{/i.test(raw)) return;
      let p = raw.split(/[?#]/)[0].replace(/\\+/g, "/");
      try {
        p = decodeURIComponent(p);
      } catch {}
      if (!p) return;
      return emit(
        choose([p.replace(/^\//, "")], {
          base: p.startsWith("/") ? "." : dir,
          fallback: fallback && !/^\.\.?\//.test(p),
        }),
        type,
      );
    }
    if (!body) return;
    const isHtml = /^(html?|vue|svelte)$/.test(lang);
    const content = isHtml ? body.replace(/<!--[\s\S]*?-->/g, " ") : body;
    const { code, clean } =
      parsed.get(id) ||
      lex(native.test(lang) ? content.replace(/\\\r?\n/g, "") : content, lang);
    function each(re, callback) {
      for (const m of clean.matchAll(re)) {
        const start = m.index + m[0].search(/\S/);
        if (code[start]?.trim()) callback(m);
      }
    }
    if (native.test(lang)) {
      each(
        /^[ \t]*#[ \t]*(?:include|import)[ \t]*(?:"([^"\n]+)"|<([^>\n]+)>)/gm,
        (m) => {
          const key = m[1] || m[2];
          emit(
            m[2] ? suffix.get(key) : choose([key], { fallback: true }),
            "include",
          );
        },
      );
    }
    if (js.includes(lang) && lang !== "json") {
      const module = (raw) => {
        if (/^(?:[a-z]+:|\/\/)/i.test(raw)) return;
        const p = raw
          .split(/[?#]/)[0]
          .replace(/^@\//, "src/")
          .replace(/^\//, "");
        if (!p) return;
        const paths = [p];
        if (/\.[cm]?js$/.test(p))
          paths.push(p.replace(/js$/, "ts"), p.replace(/js$/, "tsx"));
        if (!ext(p) || !patterns.includes(ext(p))) {
          for (const suffix of js) paths.push(p + "." + suffix);
          for (const suffix of js) paths.push(p + "/index." + suffix);
        }
        const relative = /^\.\.?\//.test(p);
        if (
          !relative &&
          !raw.startsWith("/") &&
          !raw.startsWith("@/") &&
          !by.has(p) &&
          !p.startsWith("src/")
        )
          return;
        emit(
          choose(paths, { base: relative ? dir : ".", fallback: !relative }),
        );
      };
      each(
        /\b(?:import|export)\b(?:[\w$*,\s{}]{1,4096}?\bfrom)?\s*["']([^"'\n]+)["']/g,
        (m) => module(m[1]),
      );
      each(
        /\b(?:import|require(?:\.resolve)?)\s*\(\s*["'`]([^"'`\n]+)["'`]\s*[,)]/g,
        (m) => module(m[1]),
      );
    }
    if (/^pyi?$/.test(lang)) {
      const py = (spec) => {
        const prefix = spec.match(/^\.+/)?.[0].length || 0;
        const stem = spec.slice(prefix).replaceAll(".", "/");
        const p = "../".repeat(Math.max(0, prefix - 1)) + stem;
        return choose(
          [
            p + ".py",
            p + ".pyi",
            path.join(p, "__init__.py"),
            path.join(p, "__init__.pyi"),
          ],
          { fallback: !prefix },
        );
      };
      const names = (s) =>
        s
          .split(",")
          .map((v) => v.trim().split(/\s+/)[0])
          .filter(Boolean);
      for (const m of code
        .replace(/\\\r?\n/g, " ")
        .matchAll(
          /(?:^|;)[ \t]*(?:from\s+([\w.]+)\s+)?import\s+(?:\(([^)]*)\)|([^;\n]+))/gm,
        )) {
        const base = m[1];
        if (base) emit(py(base));
        for (const name of names(m[2] || m[3]))
          if (name !== "*")
            emit(
              py(base ? base + (base.endsWith(".") ? "" : ".") + name : name),
            );
      }
    }
    if (lang === "rs") {
      const sub = /^(lib|main|mod)\.rs$/.test(path.basename(id))
        ? dir
        : id.slice(0, -3);
      const root = id.includes("/src/")
        ? id.slice(0, id.lastIndexOf("/src/") + 4)
        : id.startsWith("src/")
          ? "src"
          : dir;
      const rust = (p, base) => choose([p + ".rs", p + "/mod.rs"], { base });
      for (const m of code.matchAll(/\bmod\s+(\w+)\s*;/g))
        emit(rust(m[1], sub));
      for (const m of code.matchAll(/\buse\s+((?:\w+::)*\w+)/g)) {
        const parts = m[1].split("::");
        let base = sub;
        if (parts[0] === "crate") {
          parts.shift();
          base = root;
        } else if (parts[0] === "self") parts.shift();
        while (parts[0] === "super") {
          parts.shift();
          base = path.dirname(base);
        }
        while (parts.length) {
          const found = rust(parts.join("/"), base);
          if (found) {
            emit(found);
            break;
          }
          parts.pop();
        }
      }
      each(/\binclude(?:_str|_bytes)?!\s*\(\s*"([^"]+)"/g, (m) => file(m[1]));
    }
    if (lang === "go") {
      for (const m of body.matchAll(/^[ \t]*\/\/go:embed[ \t]+([^\n]+)/gm))
        for (const literal of m[1].trim().split(/\s+/))
          file(literal, "resource", false);
      each(
        /\bimport\s+(?:\(([^)]*)\)|(?:[.\w]+\s+)?(["`][^"`]+["`]))/g,
        (m) => {
          for (const item of (m[1] || m[2]).matchAll(/["`]([^"`]+)["`]/g)) {
            const key = item[1],
              module = goMods.find(
                (o) => key === o.mod || key.startsWith(o.mod + "/"),
              );
            let folder = module
              ? path.join(module.dir, key.slice(module.mod.length))
              : goMods.length
                ? undefined
                : dirs.get(key);
            if (
              !module &&
              !goMods.length &&
              folder === undefined &&
              key.split("/")[0].includes(".")
            ) {
              const parts = key.split("/");
              for (let i = 2; i < parts.length && folder === undefined; i++)
                folder = dirs.get(parts.slice(i).join("/"));
            }
            if (folder === null) {
              emit(null);
              continue;
            }
            for (const target of packages.get("go:" + folder) || [])
              emit(target);
          }
        },
      );
    }
    if (parsed.has(id)) {
      const family = lang === "cs" ? "cs" : lang === "swift" ? "swift" : "jvm";
      const pkg =
        family === "swift"
          ? swiftScope(dir)
          : code.match(/\b(?:package|namespace)\s+([\w.]+)/)?.[1] || "";
      const names = new Set(code.match(/[A-Za-z_$][\w$]*/g) || []);
      const resolveSymbol = (scope, key) => {
        const found = symbols.get(family + ":" + scope + ":" + key);
        if (!found) return false;
        if (found.size === 1 || family === "cs")
          for (const target of found) emit(target);
        else if (!found.has(id)) emit(null);
        return true;
      };
      const used = (scope) => {
        for (const name of names) resolveSymbol(scope, name);
      };
      used(pkg);
      if (family === "swift") {
        for (const m of code.matchAll(
          /\bimport\s+(?:(?:class|struct|func|enum|protocol)\s+)?(\w+)/g,
        )) {
          for (const target of packages.get("swift-module:" + m[1]) || [])
            emit(target);
        }
      } else {
        const re =
          family === "cs"
            ? /\busing\s+(?:static\s+)?(?:\w+\s*=\s*)?(?:global::)?([\w.]+)\s*;/g
            : /\bimport\s+(?:static\s+)?([\w.]+\*?)/g;
        for (const m of code.matchAll(re)) {
          const key = m[1].replace(/\.\*$/, "");
          if (packages.has(family + ":" + key)) {
            used(key);
            continue;
          }
          const parts = key.split(".");
          while (parts.length > 1) {
            const type = parts.pop();
            if (resolveSymbol(parts.join("."), type)) break;
          }
        }
      }
    }
    if (isHtml) {
      for (const t of content.matchAll(
        /<(?:script|link|img|source|video|audio|a|iframe|object|use)\b[^>]*>/gi,
      )) {
        for (const m of t[0].matchAll(
          /\s(?:src|href|poster|data)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi,
        ))
          file(m[1] || m[2] || m[3], "resource", false);
      }
    }
    if (isHtml || /^(css|scss|sass|less)$/.test(lang)) {
      const css = content.replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of css.matchAll(
        /@(?:import|use|forward)\s+["']([^"'\n]+)["']|\burl\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/gi,
      ))
        file(m[1] || m[2] || m[3] || m[4], "resource", false);
    }
    if (lang === "php")
      each(
        /\b(?:require|include)(?:_once)?\s*\(?\s*(?:__DIR__\s*\.\s*)?["']([^"']+)["']/g,
        (m) => file(m[1].replace(/^\//, ""), "import"),
      );
    if (lang === "rb")
      each(/\brequire(?:_relative)?\s*\(?\s*["']([^"']+)["']/g, (m) =>
        emit(choose([m[1], m[1] + ".rb"], { fallback: true })),
      );
    if (lang === "lua")
      each(/\brequire\s*\(?\s*["']([^"']+)["']/g, (m) => {
        const p = m[1].replaceAll(".", "/");
        emit(choose([p + ".lua", p + "/init.lua"], { fallback: true }));
      });
    if (/^(sh|bash|zsh)$/.test(lang))
      each(/^[ \t]*(?:source|\.)\s+["']?([^\s"';&]+)/gm, (m) =>
        file(m[1], "import"),
      );
    // Resolve literal workspace resources only. Do not execute calls, expand
    // environment variables or fetch remote paths.
    if (!isHtml && !/^(css|scss|sass|less|mod)$/.test(lang)) {
      for (const m of clean.matchAll(strings)) {
        const val = m[0].slice(1, -1);
        if (!resource.test(val.split(/[?#]/)[0])) continue;
        const before = clean.slice(Math.max(0, m.index - 100), m.index);
        if (
          /(?:#\s*(?:include|import)|\bfrom|\bimport|\brequire\s*\(|\bimport\s*\(|\binclude(?:_str|_bytes)?!\s*\()\s*$/.test(
            before,
          )
        )
          continue;
        file(val);
      }
    }
  };
}
module.exports = { indexDependencies, pattern, asset, lex };
