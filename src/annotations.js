const path = require("node:path").posix;
function hidden(name) {
  return name
    .replaceAll("\\", "/")
    .split("/")
    .some((part) => part.startsWith(".") && part !== "." && part !== "..");
}
function excludedNames(paths) {
  const names = new Set();
  for (const id of paths) {
    const parts = id.split("/");
    for (let i = 0; i < parts.length; i++) {
      const name = parts.slice(i).join("/");
      names.add(name);
      if (/\.md$/i.test(name)) names.add(name.slice(0, -3));
    }
  }
  return names;
}
// Keep source offsets stable for VS Code document links. A comment marker
// inside a quoted string is not the beginning of an annotation.
function annotations(id, text) {
  const lang = path.extname(id).slice(1).toLowerCase();
  if (["md", "txt"].includes(lang)) return text;
  let comment;
  const strings = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/;
  if (/^(pyi?|sh|bash|zsh|rb|yaml|yml|toml|conf|cfg|ini)$/.test(lang)) {
    comment = /"""[\s\S]*?"""|'''[\s\S]*?'''|#[^\n]*/;
  } else if (lang === "lua") comment = /--\[\[[\s\S]*?\]\]|--[^\n]*/;
  else if (lang === "sql") comment = /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/;
  else if (/^(html?|xml|svg)$/.test(lang)) comment = /<!--[\s\S]*?(?:-->|$)/;
  else if (lang === "css") comment = /\/\*[\s\S]*?(?:\*\/|$)/;
  else if (/^(json|csv|txt|env)$/.test(lang)) return "";
  else if (/^(vue|svelte)$/.test(lang))
    comment = /<!--[\s\S]*?(?:-->|$)|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/;
  else if (lang === "php")
    comment = /#[^\n]*|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/;
  else comment = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/;
  const re = new RegExp(comment.source + "|" + strings.source, "g");
  let result = "",
    end = 0;
  for (const m of text.matchAll(re)) {
    if (/^["'`]/.test(m[0])) continue;
    const prefix = m[0].match(/^(?:<!--|\/\/|\/\*|--|#)/)?.[0].length || 0;
    // Slice matching delimiters only. This is source text, never HTML.
    const raw = m[0];
    const suffix =
      raw.startsWith("<!--") && raw.endsWith("-->")
        ? 3
        : raw.startsWith("/*") && raw.endsWith("*/")
          ? 2
          : 0;
    const clean = raw.slice(prefix, raw.length - suffix);
    result += " ".repeat(m.index + prefix - end) + clean;
    end = m.index + prefix + clean.length;
  }
  return result;
}
const tagPattern =
  /(?:^|[\s(\[>])#([\p{L}\p{M}\p{N}\p{Extended_Pictographic}\u200d_\/-]+)/gu;
function addTags(text, tags) {
  for (const m of text.matchAll(tagPattern)) tags.add(m[1]);
}
function normalizeTag(raw) {
  const tag = String(raw).trim().replace(/^#/, "").normalize("NFC");
  if (
    !tag ||
    /^\p{N}+$/u.test(tag) ||
    !/^[\p{L}\p{M}\p{N}\p{Extended_Pictographic}\u200d_\/-]+$/u.test(tag)
  )
    return;
  return tag;
}
module.exports = { hidden, excludedNames, annotations, addTags, normalizeTag };
