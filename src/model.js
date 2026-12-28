const {
  hidden,
  excludedNames,
  annotations,
  addTags,
  normalizeTag,
} = require("./annotations");
const { indexDependencies } = require("./dependencies");
const yaml = require("yaml"),
  md = require("markdown-it")({ html: false, breaks: true }),
  path = require("node:path").posix;
const esc = md.utils.escapeHtml;
function front(text) {
  const m = /^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(text);
  const raw = m?.index === 0 ? m[0] : "";
  const doc = yaml.parseDocument(raw ? m[1] : "", { schema: "core" });
  let props = {};
  try {
    if (doc.errors.length || (doc.contents && !yaml.isMap(doc.contents)))
      throw Error();
    props = doc.toJS({ maxAliasCount: 0 }) || {};
  } catch {
    return { error: true, props, body: text, raw };
  }
  return { doc, props, body: text.slice(raw.length), raw };
}
function safe(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
md.inline.ruler.before("link", "orbit", (state, silent) => {
  const m = /^(?:(!?)\[\[([^\]\n]+)\]\]|==(.+?)==|%%([\s\S]*?)%%)/.exec(
    state.src.slice(state.pos),
  );
  if (!m) return false;
  if (!silent) {
    const t = state.push("orbit", "", 0);
    t.meta = m;
  }
  state.pos += m[0].length;
  return true;
});
md.renderer.rules.orbit = (tokens, i, o, env) => {
  const [, embed, ref, mark] = tokens[i].meta;
  if (!ref) return mark ? "<mark>" + esc(mark) + "</mark>" : "";
  const [to, label] = ref.split("|");
  return env.link(to, label || to, embed);
};
for (const rule of ["image", "link_open"]) {
  const original = md.renderer.rules[rule];
  md.renderer.rules[rule] = (tokens, i, o, env, self) => {
    const t = tokens[i],
      key = rule === "image" ? "src" : "href",
      url = t.attrGet(key) || "";
    if (!/^[a-z]+:|^\/\//i.test(url)) {
      if (rule === "image") return env.link(safe(url), t.content || url, true);
      t.attrSet(key, "#");
      t.attrSet("data-ref", env.ref(safe(url)));
    } else if (rule === "image") return esc(t.content);
    return original
      ? original(tokens, i, o, env, self)
      : self.renderToken(tokens, i, o);
  };
}
md.renderer.rules.list_item_open = (tokens, i, options, env, self) => {
  const line = tokens[i].map?.[0];
  const match = env.lines?.[line]?.match(
    /^(\s*(?:[-+*]|\d+[.)])\s+\[)([ xX])\] /,
  );
  if (match && env.tasks) {
    const index =
      env.tasks.push({ line: line + env.offset, column: match[1].length }) - 1;
    const text = tokens[i + 2]?.children?.[0];
    if (text?.type === "text" && /^\[[ xX]\] /.test(text.content)) {
      text.content = text.content.slice(4);
      return (
        '<li class="task"><input aria-label="Toggle task" type="checkbox" data-task="' +
        index +
        '" ' +
        (match[2] !== " " ? "checked" : "") +
        "> "
      );
    }
  }
  return self.renderToken(tokens, i, options);
};
function render(body, env) {
  env.lines = body.split(/\r?\n/);
  return md
    .render(body, env)
    .replace(
      /<blockquote>\s*<p>\[!([\w-]+)\]([+-]?)([^<\n]*)/gi,
      (_, type, fold, title) =>
        '<blockquote class="callout"><p><strong>' +
        (title.trim() || type) +
        "</strong>",
    )
    .replace(
      /<li>\[([ xX])\] /g,
      (_, x) => "<li>" + (x === " " ? "☐" : "☑") + " ",
    );
}
function model(
  files,
  { includeHidden = false, excluded = [], commentsOnly = true } = {},
) {
  if (!includeHidden) {
    const hiddenFiles = files.filter((f) => hidden(f.relative ?? f.id));
    excluded = excluded.concat(hiddenFiles.map((f) => f.id));
    files = files.filter((f) => !hidden(f.relative ?? f.id));
  }
  const excludedKeys = excludedNames(excluded);
  const nodes = [],
    edges = [],
    lookup = new Map(),
    by = new Map(),
    missing = new Map();
  let ambiguous = 0;
  const put = (key, id) =>
    lookup.set(key, lookup.has(key) && lookup.get(key) !== id ? null : id);
  for (const f of files) {
    by.set(f.id, f);
    const parts = f.id.split("/");
    for (let i = 0; i < parts.length; i++) {
      const key = parts.slice(i).join("/");
      put(key, f.id);
      if (/\.md$/i.test(key)) put(key.slice(0, -3), f.id);
    }
    const kind = /\.(md|txt)$/i.test(f.id)
      ? "note"
      : f.asset
        ? "asset"
        : /\.(h|hh|hpp|hxx|ipp|inl|cuh)$/i.test(f.id)
          ? "header"
          : "code";
    if (kind === "note") f.fm = front(f.body);
    const properties = f.fm?.props || {};
    nodes.push({
      id: f.id,
      label: path.basename(f.id).replace(/\.md$/i, ""),
      kind,
      fields: Object.entries(properties)
        .map(([k, v]) => k + ":" + String(v))
        .join(" ")
        .toLowerCase(),
    });
  }
  function resolve(id, to, angle = false) {
    const key = to.split("#")[0].trim();
    if (!key) return id;
    const local = path.join(path.dirname(id), key);
    if (!angle) for (const k of [local, local + ".md"]) if (by.has(k)) return k;
    return lookup.get(path.normalize(key.replace(/^\//, "")));
  }
  const scan = indexDependencies(files, by);
  const seen = new Set();
  for (const f of files) {
    const { id, body } = f;
    const add = (to, type = "wiki", direct = false) => {
      let target = direct ? to : resolve(id, to);
      if (target === null) {
        ambiguous++;
        return;
      }
      if (!target && !direct) {
        const key = path.normalize(to.split("#")[0].trim().replace(/^\//, ""));
        if (
          (!includeHidden && hidden(key)) ||
          excludedKeys.has(key) ||
          excludedKeys.has(path.join(path.dirname(id), key))
        )
          return;
        const label = to.split("#")[0].trim();
        target = "?/" + label;
        missing.set(target, { id: target, label, kind: "missing" });
      }
      if (!target || target === id) return;
      const key = JSON.stringify([id, target, type]);
      if (!seen.has(key)) {
        edges.push({ source: id, target, type });
        seen.add(key);
      }
    };
    const wiki = (s) => {
      for (const m of s.matchAll(/\[\[([^\]|\n]+)(?:\|[^\]\n]*)?\]\]/g))
        add(m[1]);
    };
    const tags = new Set();
    if (f.fm) {
      for (const tag of [f.fm.props.tags ?? []].flat())
        if (typeof tag === "string") tags.add(tag);
      wiki(f.fm.raw);
      render(f.fm.body, {
        ref: (t) => {
          add(t, "markdown");
          return "";
        },
        link: (t) => {
          add(t);
          return "";
        },
      });
      for (const t of md.parse(f.fm.body, {}))
        for (const c of t.children || [])
          if (c.type === "text") addTags(c.content, tags);
    } else if (!f.asset) {
      if (body.includes("[[") || body.includes("#")) {
        const comments = annotations(id, body);
        wiki(commentsOnly ? comments : body);
        addTags(comments.replace(/#(?:include|import)\s*(?=[<"])/g, " "), tags);
      }
      scan(f, (target, type) => add(target, type, true));
    }
    const linked = new Set();
    for (const raw of tags) {
      const tag = normalizeTag(raw);
      if (!tag) continue;
      const target = "tag/#" + tag.toLowerCase();
      if (linked.has(target)) continue;
      linked.add(target);
      if (!missing.has(target))
        missing.set(target, { id: target, label: "#" + tag, kind: "tag" });
      edges.push({ source: id, target, type: "tag" });
    }
  }
  return {
    nodes: nodes.concat([...missing.values()]),
    edges,
    ambiguous,
    resolve,
    by,
  };
}
module.exports = { model, front, render, esc };
