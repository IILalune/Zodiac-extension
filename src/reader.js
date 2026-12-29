import DOMPurify from "dompurify";
import { liveEditor } from "./live";
let live,
  markdown = false,
  suggestions = [];
const api = acquireVsCodeApi(),
  q = (s) => document.querySelector(s);
const writer = q("#writer");
let last = "",
  version = 0,
  serial = 0,
  pending = null,
  conflict = false,
  writing = true,
  hasProps = false,
  afterWrite = [];
function resizeWriter() {
  if (!writing || markdown) return;
  const top = window.scrollY;
  writer.style.height = "auto";
  writer.style.height = writer.scrollHeight + 2 + "px";
  if (top !== window.scrollY) window.scrollTo(0, top);
}
window.addEventListener("resize", resizeWriter);
function mode(write) {
  writing = write;
  q("#mode").textContent = write ? "Read" : markdown ? "Live Preview" : "Write";
  q("article").hidden = write;
  q("#outline").hidden = write || !q("article :is(h1,h2,h3,h4,h5,h6)");
  writer.hidden = !write || markdown;
  q("#live").hidden = !write || !markdown;
  if (write && markdown) {
    if (!live)
      live = liveEditor(
        q("#live"),
        writer.value,
        (text) => {
          writer.value = text;
          flush();
        },
        send,
        () => suggestions,
      );
    live.sync(writer.value);
    live.focus();
    return;
  }
  if (write) {
    resizeWriter();
    writer.focus({ preventScroll: true });
  }
}
function flush() {
  if (conflict || pending || writer.disabled) return;
  if (writer.value !== last) {
    pending = {
      action: "write",
      serial: ++serial,
      before: last,
      text: writer.value,
    };
    api.postMessage(pending);
  } else {
    const actions = afterWrite;
    afterWrite = [];
    for (const action of actions) api.postMessage(action);
  }
}
function send(message) {
  afterWrite.push(message);
  flush();
}
writer.oninput = (e) => {
  if (
    !hasProps &&
    !e.isComposing &&
    writer.selectionStart === 3 &&
    /^---(?:\n|$)/.test(writer.value) &&
    e.inputType === "insertText"
  ) {
    writer.setRangeText("", 0, writer.value[3] === "\n" ? 4 : 3, "start");
    q("#meta").open = true;
    q("#meta").scrollIntoView({ block: "nearest" });
    send({ action: "property" });
  }
  resizeWriter();
  flush();
};
writer.onkeydown = (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && !e.shiftKey) {
    e.preventDefault();
    send({ action: "save" });
  }
};
q("#mode").onclick = () => {
  if (writing) send({ action: "reload" });
  mode(!writing);
};
q("#reload").onclick = () => {
  conflict = false;
  q("#conflict").hidden = true;
  afterWrite = [];
  writer.disabled = true;
  api.postMessage({ action: "reload" });
};
function button(parent, label, click) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = click;
  parent.append(b);
  return b;
}
document.onchange = (e) => {
  if (e.target.dataset.task !== undefined)
    api.postMessage({ task: e.target.dataset.task });
};
document.onclick = (e) => {
  const el = e.target.closest("a,[data-action]");
  if (!el) return;
  e.preventDefault();
  send({ ...el.dataset, external: el.getAttribute("href") });
};
let first = true;
window.onmessage = ({ data: m }) => {
  if (m.ack !== undefined) {
    if (pending?.serial !== m.ack) return;
    version = m.version;
    if (m.conflict) {
      conflict = true;
      q("#conflict").hidden = false;
      afterWrite = [];
    } else last = pending.text;
    pending = null;
    flush();
    return;
  }
  if (m.content !== undefined) {
    if (m.version < version || conflict || pending) return;
    version = m.version ?? 0;
    markdown = !!m.markdown;
    suggestions = m.suggestions || [];
    hasProps = !!m.hasProperties;
    last = m.text ?? "";
    const start = writer.selectionStart,
      end = writer.selectionEnd;
    writer.disabled = false;
    if (writer.value !== last) {
      writer.value = last;
      writer.setSelectionRange(
        Math.min(start, last.length),
        Math.min(end, last.length),
      );
    }
    live?.sync(last);
    resizeWriter();
    if (first) mode(!m.reading);
    // Only the reader's own controls can dispatch data-action commands.
    const article = DOMPurify.sanitize(m.content, {
      RETURN_DOM_FRAGMENT: true,
      ALLOWED_TAGS: [
        "p",
        "br",
        "hr",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "strong",
        "em",
        "s",
        "mark",
        "blockquote",
        "pre",
        "code",
        "ol",
        "ul",
        "li",
        "input",
        "a",
        "img",
        "section",
        "table",
        "thead",
        "tbody",
        "tr",
        "th",
        "td",
      ],
      ALLOWED_ATTR: [
        "href",
        "src",
        "alt",
        "title",
        "width",
        "class",
        "start",
        "checked",
        "type",
        "data-ref",
        "data-task",
        "aria-label",
      ],
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
    });
    for (const input of article.querySelectorAll("input")) {
      if (input.type !== "checkbox" || !/^\d+$/.test(input.dataset.task))
        input.remove();
    }
    q("article").replaceChildren(article);
    q("#title").textContent = m.title;
    q("#fields").replaceChildren();
    if (first) {
      q("#meta").open = !!Object.keys(m.props).length || m.error;
      first = false;
    }
    if (m.error)
      q("#fields").textContent =
        "Invalid YAML. Choose Source to repair the properties.";
    for (const [key, value] of Object.entries(m.props)) {
      const b = button(q("#fields"), "", () =>
        send({ action: "property", key }),
      );
      for (const text of [
        key,
        Array.isArray(value)
          ? value.join("  ·  ")
          : typeof value === "boolean"
            ? value
              ? "☑ Yes"
              : "☐ No"
            : value && typeof value === "object"
              ? JSON.stringify(value)
              : (value ?? ""),
      ]) {
        const span = document.createElement("span");
        span.textContent = text;
        b.append(span);
      }
    }
    const headings = document.querySelectorAll(
      "article :is(h1,h2,h3,h4,h5,h6)",
    );
    q("#outline").hidden = writing || !headings.length;
    q("#outline div").replaceChildren();
    for (const h of headings)
      button(q("#outline div"), h.textContent, () =>
        h.scrollIntoView(),
      ).style.paddingLeft = 12 * Number(h.tagName[1]) + "px";
    q("footer").replaceChildren();
    const stats = document.createElement("small");
    stats.textContent =
      (q("article").textContent.match(/\S+/g) || []).length + " words";
    q("footer").append(stats);
    for (const [title, ids] of [
      ["Backlinks", m.incoming],
      ["Outgoing links", m.outgoing],
    ]) {
      const d = document.createElement("details"),
        s = document.createElement("summary");
      s.textContent = title + " · " + ids.length;
      d.open = !!ids.length;
      d.append(s);
      for (const id of ids) button(d, id, () => send({ open: id }));
      q("footer").append(d);
    }
  }
  if (m.anchor) {
    mode(false);
    const slug = (s) => s.trim().toLowerCase().replace(/\s+/g, "-");
    const h = [
      ...document.querySelectorAll("article :is(h1,h2,h3,h4,h5,h6,p,li)"),
    ].find((el) =>
      m.anchor.startsWith("^")
        ? el.textContent.trim().endsWith(m.anchor)
        : slug(el.textContent) === slug(m.anchor),
    );
    h?.scrollIntoView();
  }
};
api.postMessage({ ready: true });
