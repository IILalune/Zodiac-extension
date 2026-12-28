import {
  EditorView,
  Decoration,
  ViewPlugin,
  WidgetType,
  keymap,
  placeholder,
} from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { syntaxTree } from "@codemirror/language";
import { markdown } from "@codemirror/lang-markdown";
import { autocompletion } from "@codemirror/autocomplete";
import { GFM } from "@lezer/markdown";

class Marker extends WidgetType {
  constructor(text, kind) {
    super();
    this.text = text;
    this.kind = kind;
  }
  eq(other) {
    return other.kind === this.kind && other.text === this.text;
  }
  toDOM(view) {
    if (this.kind === "task") {
      const el = document.createElement("input");
      el.type = "checkbox";
      el.checked = this.text.toLowerCase() === "[x]";
      el.setAttribute("aria-label", "Toggle task");
      el.onmousedown = (e) => e.preventDefault();
      el.onchange = () => {
        const pos = view.posAtDOM(el);
        if (view.state.sliceDoc(pos, pos + 3) === this.text)
          view.dispatch({
            changes: {
              from: pos,
              to: pos + 3,
              insert: el.checked ? "[x]" : "[ ]",
            },
            userEvent: "input",
          });
      };
      return el;
    }
    const el = document.createElement("span");
    el.className = this.kind;
    el.textContent = this.text;
    return el;
  }
  ignoreEvent() {
    return this.kind === "task";
  }
}

function decorate(view) {
  const { state } = view,
    { doc } = state;
  const active = doc.lineAt(state.selection.main.head);
  const ranges = [],
    hidden = [],
    code = [],
    lines = new Set();
  const mark = (a, b, cls, attributes) => {
    if (a < b)
      ranges.push(Decoration.mark({ class: cls, attributes }).range(a, b));
  };
  const lineStyle = (line, cls) =>
    ranges.push(Decoration.line({ class: cls }).range(line.from));
  function replace(a, b, widget) {
    if (
      b <= a ||
      (a < active.to + 1 && b > active.from) ||
      doc.lineAt(a).number !== doc.lineAt(b).number
    )
      return;
    if (hidden.some(([x, y]) => a < y && b > x)) return;
    hidden.push([a, b]);
    ranges.push(Decoration.replace(widget ? { widget } : {}).range(a, b));
  }
  const tree = syntaxTree(state);
  for (const { from, to } of view.visibleRanges) {
    const start = doc.lineAt(from).from,
      end = doc.lineAt(to).to;
    tree.iterate({
      from: start,
      to: end,
      enter(node) {
        const { name, from: a, to: b } = node;
        if (name === "FencedCode" || name === "CodeBlock") {
          code.push([a, b]);
          for (
            let i = doc.lineAt(Math.max(start, a)).number;
            i <= doc.lineAt(Math.min(end, b)).number;
            i++
          ) {
            const l = doc.line(i);
            lineStyle(l, "lp-codeblock");
            if (
              name === "FencedCode" &&
              (l.from === a || l.to === b) &&
              /^\s*(?:\x60{3,}|~{3,})/.test(l.text)
            )
              replace(l.from, l.to);
          }
          return false;
        }
        if (name === "InlineCode") {
          code.push([a, b]);
          mark(a, b, "lp-code");
        }
        if (name.startsWith("ATXHeading"))
          lineStyle(doc.lineAt(a), "lp-h" + name.at(-1));
        if (name === "StrongEmphasis") mark(a, b, "lp-bold");
        if (name === "Emphasis") mark(a, b, "lp-em");
        if (name === "Strikethrough") mark(a, b, "lp-strike");
        if (
          [
            "EmphasisMark",
            "StrikethroughMark",
            "CodeMark",
            "EscapeMark",
          ].includes(name)
        )
          replace(a, b);
        if (name === "HeaderMark" || name === "QuoteMark") {
          if (name === "QuoteMark") lineStyle(doc.lineAt(a), "lp-quote");
          replace(a, b + (state.sliceDoc(b, b + 1) === " " ? 1 : 0));
        }
        if (name === "ListMark" && /^[*+-]$/.test(state.sliceDoc(a, b))) {
          const task = /^\s+\[[ xX]\] /.test(
            state.sliceDoc(b, doc.lineAt(b).to),
          );
          replace(a, b, task ? undefined : new Marker("•", "lp-bullet"));
        }
        if (name === "TaskMarker")
          replace(a, b, new Marker(state.sliceDoc(a, b), "task"));
        if (name === "HorizontalRule") replace(a, b, new Marker("", "lp-rule"));
        if (name === "Link" || name === "Image") {
          const url = node.node.getChild("URL");
          if (!url) return;

          const close = node.node.getChildren("LinkMark")[1];
          if (!close) return;
          const labelStart = a + (name === "Image" ? 2 : 1);
          mark(labelStart, close.from, "lp-link", {
            "data-dest": state.sliceDoc(url.from, url.to),
          });
          replace(a, labelStart);
          replace(close.from, b);
        }
      },
    });
    for (let i = doc.lineAt(start).number; i <= doc.lineAt(end).number; i++) {
      if (lines.has(i)) continue;
      lines.add(i);
      const line = doc.line(i);
      if (i === active.number) lineStyle(line, "lp-active");
      for (const m of line.text.matchAll(
        /!?\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]|==(.+?)==|%%(.*?)%%|(?<=^>\s*)\[!([\w-]+)\][+-]?|(?<!\S)#[\p{L}\p{N}_/-]+/gu,
      )) {
        const a = line.from + m.index,
          b = a + m[0].length;
        if (code.some(([x, y]) => a < y && b > x)) continue;
        if (m[1]) {
          const start = m[2]
            ? b - 2 - m[2].length
            : a + (m[0].startsWith("!") ? 3 : 2);
          mark(start, b - 2, "lp-link", { "data-dest": m[1] });
          replace(a, start);
          replace(b - 2, b);
        } else if (m[3]) {
          mark(a + 2, b - 2, "lp-mark");
          replace(a, a + 2);
          replace(b - 2, b);
        } else if (m[4] !== undefined) replace(a, b);
        else if (m[5])
          replace(a, b, new Marker(m[5].toUpperCase(), "lp-callout"));
        else mark(a, b, "lp-tag");
      }
    }
  }
  return Decoration.set(ranges, true);
}
const preview = ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = decorate(view);
    }
    update(u) {
      if (
        u.docChanged ||
        u.viewportChanged ||
        u.selectionSet ||
        syntaxTree(u.startState) !== syntaxTree(u.state)
      )
        this.decorations = decorate(u.view);
    }
  },
  { decorations: (p) => p.decorations },
);

export function liveEditor(parent, text, onChange, send, suggestions) {
  const extensions = [
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({
      "aria-label": "Live Markdown editor",
      spellcheck: "true",
    }),
    placeholder("Start writing…"),
    history(),
    markdown({ extensions: [GFM], completeHTMLTags: false }),
    preview,
    autocompletion({
      override: [
        (ctx) => {
          const wiki = ctx.matchBefore(/\[\[[^\[\]|\n]*$/);
          if (!wiki) {
            const tag = ctx.matchBefore(/(?:^|\s)#[\p{L}\p{N}_/-]*$/u);
            if (!tag || tag.text === "#") return null;
            return {
              from: tag.from + tag.text.indexOf("#"),
              options: suggestions()
                .filter((item) => item[2] === "tag")
                .map(([label]) => ({ label })),
            };
          }
          const suffix = ctx.state
            .sliceDoc(ctx.pos, ctx.pos + 2)
            .match(/^\]{0,2}/)[0];
          return {
            from: wiki.from + 2,
            options: suggestions()
              .filter((item) => item[2] !== "tag")
              .map(([label, target]) => ({
                label,
                detail: target === label ? "" : target,
                apply: target + "]]".slice(suffix.length),
              })),
          };
        },
      ],
    }),
    keymap.of([
      {
        key: "Mod-s",
        run() {
          send({ action: "save" });
          return true;
        },
      },
      ...defaultKeymap,
      ...historyKeymap,
    ]),
    EditorView.domEventHandlers({
      mousedown(e) {
        const dest = e.target.closest("[data-dest]")?.dataset.dest;
        if (!dest || !(e.metaKey || e.ctrlKey)) return false;
        e.preventDefault();
        send(
          /^https?:\/\//i.test(dest) ? { external: dest } : { liveLink: dest },
        );
        return true;
      },
    }),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) onChange(u.state.doc.toString());
    }),
  ];
  const create = (doc, anchor = 0) =>
    EditorState.create({ doc, selection: { anchor }, extensions });
  const view = new EditorView({ state: create(text), parent });
  return {
    focus() {
      view.requestMeasure();
      view.focus();
    },
    sync(value) {
      if (view.state.doc.toString() !== value)
        view.setState(
          create(value, Math.min(view.state.selection.main.head, value.length)),
        );
    },
  };
}
