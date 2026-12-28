const { hidden, annotations } = require("./annotations");
const v = require("vscode"),
  fs = require("node:fs"),
  path = require("node:path").posix;
const { outlines } = require("./outlines");
const { model, render, esc, front } = require("./model");
const { window: w, workspace: ws, commands: cmd, Uri } = v;
const { pattern, asset } = require("./dependencies");
const name = (u) =>
  ws.getWorkspaceFolder(u) ? ws.asRelativePath(u, true) : u.toString();
const active = () =>
  w.tabGroups.activeTabGroup.activeTab?.input?.uri ||
  w.activeTextEditor?.document.uri;
exports.activate = (context) => {
  const sub = (...a) => context.subscriptions.push(...a);
  // Only expand two successive line breaks at the opening marker.
  const started = new WeakMap();
  function propertyShortcut(event) {
    const doc = event.document,
      editor = w.activeTextEditor;
    const prev = started.get(doc);
    started.delete(doc);
    if (
      !editor ||
      editor.document !== doc ||
      editor.selections.length !== 1 ||
      doc.languageId !== "markdown" ||
      event.reason ||
      event.contentChanges.length !== 1
    )
      return;
    const change = event.contentChanges[0];
    if (
      !change.range.isEmpty ||
      !/^\r?\n$/.test(change.text) ||
      doc.lineAt(0).text !== "---"
    )
      return;
    const { line, character } = change.range.start;
    if (line === 0 && character === 3) {
      if (!front(doc.getText()).raw) started.set(doc, doc.version);
      return;
    }
    if (
      line !== 1 ||
      character !== 0 ||
      prev !== doc.version - 1 ||
      doc.lineAt(1).text
    )
      return;
    const version = doc.version;
    setTimeout(async () => {
      if (
        doc.isClosed ||
        doc.version !== version ||
        w.activeTextEditor !== editor
      )
        return;
      const snippet = new v.SnippetString();
      snippet
        .appendText("---\n")
        .appendTabstop(1)
        .appendText("\n---\n\n")
        .appendTabstop(0);
      await editor.insertSnippet(snippet, new v.Range(0, 0, 2, 0));
    }, 0);
  }
  sub(ws.onDidChangeTextDocument(propertyShortcut));
  const includeHidden = () => context.workspaceState.get("orbit.hidden", false);
  const commentsOnly = () =>
    ws.getConfiguration("codeOrbit").get("commentLinksOnly", true);
  const outlineCache = new Map();
  const readers = new Map(),
    cache = new Map();
  let graph,
    db,
    pending,
    timer,
    revision = 0,
    focus;
  let pendingFollow;
  const theme = () =>
    ws.getConfiguration("codeOrbit").get("graphTheme", "LaLune Dorée");
  function follow() {
    const uri = w.tabGroups.activeTabGroup.activeTab?.input?.uri;
    if (
      !graph ||
      !uri ||
      !ws.getConfiguration("codeOrbit").get("followEditor", true)
    )
      return;
    // The graph can now be hidden behind the file it follows.
    if (!graph.visible) pendingFollow = name(uri);
    else graph.webview.postMessage({ follow: name(uri) });
  }
  sub(
    w.tabGroups.onDidChangeTabs(follow),
    w.tabGroups.onDidChangeTabGroups(follow),
    ws.onDidChangeConfiguration((e) => {
      if (
        e.affectsConfiguration("codeOrbit.commentLinksOnly") ||
        e.affectsConfiguration("codeOrbit.vaultSettings") ||
        e.affectsConfiguration("files.exclude")
      ) {
        cache.clear();
        invalidate();
      }
      if (graph && e.affectsConfiguration("codeOrbit.graphTheme"))
        graph.webview.postMessage({ theme: theme() });
    }),
  );
  function invalidate(uri) {
    if (uri) cache.delete(name(uri));
    revision++;
    db = null;
    clearTimeout(timer);
    if (graph || readers.size)
      timer = setTimeout(() => load().then(update).catch(report), 280);
  }
  const report = (e) => w.showErrorMessage("Zodiac • " + e.message);
  async function readSettings(folder, file) {
    if (
      !folder ||
      ws.workspaceFolders?.length !== 1 ||
      !ws.getConfiguration("codeOrbit").get("vaultSettings", true)
    )
      return {};
    try {
      const uri = Uri.joinPath(folder.uri, ".obsidian", file + ".json");
      const stat = await ws.fs.stat(uri);
      if (stat.size > 262144 || stat.type !== v.FileType.File) return {};
      const obj = JSON.parse(
        Buffer.from(await ws.fs.readFile(uri)).toString("utf8"),
      );
      return obj && typeof obj === "object" ? obj : {};
    } catch {
      return {};
    }
  }
  async function load() {
    if (db) return db;
    if (pending) return pending;
    pending = (async () => {
      while (true) {
        const rev = revision;
        const include = includeHidden(),
          excluded = [];
        const roots = ws.workspaceFolders || [];
        let isVault = false;
        if (roots.length === 1) {
          try {
            isVault = !!(
              (await ws.fs.stat(Uri.joinPath(roots[0].uri, ".obsidian"))).type &
              v.FileType.Directory
            );
          } catch {}
        }
        const [app, graphPrefs] = isVault
          ? await Promise.all(
              ["app", "graph"].map((file) => readSettings(roots[0], file)),
            )
          : [{}, {}];
        const vaultDefaults = {};
        for (const [key, setting] of Object.entries({
          tag: "showTags",
          asset: "showAttachments",
          orphans: "showOrphans",
          arrows: "showArrow",
        })) {
          if (typeof graphPrefs[setting] === "boolean")
            vaultDefaults[key] = graphPrefs[setting];
        }
        if (typeof graphPrefs.hideUnresolved === "boolean")
          vaultDefaults.existing = graphPrefs.hideUnresolved;
        const list = await ws.findFiles(
          pattern,
          "**/{.git,node_modules,.venv,build,target,dist,out,vendor}/**",
        );
        const visible = new Set(
          (await ws.findFiles(pattern, undefined)).map((u) => u.toString()),
        );
        const allowed = (uri) => {
          const relative = ws.asRelativePath(uri, false);
          if (!include && hidden(relative)) return false;
          return visible.has(uri.toString()) || !ws.getWorkspaceFolder(uri);
        };
        const docs = new Map(
          ws.textDocuments.map((d) => [d.uri.toString(), d]),
        );
        const unique = new Map();
        for (const u of list) {
          if (allowed(u)) unique.set(name(u), u);
          else excluded.push(name(u));
        }
        for (const d of readers.values())
          if (!ws.getWorkspaceFolder(d.uri) && allowed(d.uri))
            unique.set(name(d.uri), d.uri);
        const entries = [...unique],
          files = [];
        let skipped = 0;
        for (let i = 0; i < entries.length; i += 24) {
          await Promise.all(
            entries.slice(i, i + 24).map(async ([id, uri]) => {
              try {
                const doc = docs.get(uri.toString());
                let body = doc?.getText() ?? cache.get(id);
                if (asset(id)) body = "";
                if (body === undefined) {
                  if ((await ws.fs.stat(uri)).size > 2000000) {
                    skipped++;
                    return;
                  }
                  body = Buffer.from(await ws.fs.readFile(uri)).toString();
                  cache.set(id, body);
                }
                files.push({
                  id,
                  body,
                  uri,
                  relative: ws.asRelativePath(uri, false),
                  asset: asset(id),
                });
              } catch {
                skipped++;
              }
            }),
          );
        }
        if (rev === revision) {
          const index = model(
            files.sort((a, b) => a.id.localeCompare(b.id)),
            { includeHidden: include, excluded, commentsOnly: commentsOnly() },
          );
          const outline = outlines(files, index.edges, outlineCache);
          index.edges = index.edges.concat(outline.inheritance);
          return (db = {
            ...index,
            outline,
            skipped,
            isVault,
            app,
            vaultDefaults,
          });
        }
      }
    })();
    try {
      return await pending;
    } finally {
      pending = null;
    }
  }
  const watcher = ws.createFileSystemWatcher(pattern);
  sub(
    watcher,
    watcher.onDidChange(invalidate),
    watcher.onDidCreate(invalidate),
    watcher.onDidDelete(invalidate),
    ws.onDidChangeTextDocument((e) => {
      if (
        e.contentChanges.length &&
        (e.document.uri.scheme === "file" ||
          [...readers.values()].includes(e.document))
      )
        invalidate(e.document.uri);
    }),
    ws.onDidChangeWorkspaceFolders(() => {
      cache.clear();
      invalidate();
    }),
    ws.onDidCloseTextDocument((d) => {
      if (d.uri.scheme === "file") invalidate(d.uri);
    }),
  );
  function html(web, file) {
    const base = Uri.joinPath(context.extensionUri, "dist");
    web.options = {
      enableScripts: true,
      localResourceRoots: [
        base,
        ...(ws.workspaceFolders || []).map((f) => f.uri),
      ],
    };
    const url = (n) => web.asWebviewUri(Uri.joinPath(base, n)).toString();
    const nonce = require("crypto").randomBytes(18).toString("hex");
    web.html = fs
      .readFileSync(context.asAbsolutePath("dist/" + file + ".html"), "utf8")
      .replaceAll("CSP_SOURCE", web.cspSource)
      .replaceAll("NONCE", nonce)
      .replace("VIEW_JS", url(file + ".js"));
  }
  function update(data) {
    if (graph) {
      const { nodes, edges, ambiguous, skipped } = data;
      graph.webview.postMessage({
        nodes,
        edges,
        ambiguous,
        skipped,
        focus,
        includeHidden: includeHidden(),
        isVault: data.isVault,
        vaultDefaults: data.vaultDefaults,
        preferences: context.workspaceState.get("orbit.graph", {}),
        theme: theme(),
      });
      focus = undefined;
    }
    for (const [panel, d] of readers) paint(panel, d, data);
  }
  async function open(id, anchor, viewColumn = v.ViewColumn.Active) {
    const f = (await load()).by.get(id);
    if (!f) return;
    if (f.fm && anchor) {
      const editor = await w.showTextDocument(f.uri, {
        viewColumn,
        preview: false,
      });
      if (anchor) {
        const slug = (s) => s.trim().toLowerCase().replace(/\s+/g, "-");
        const line = f.body
          .split(/\r?\n/)
          .findIndex((s) =>
            anchor.startsWith("^")
              ? s.trim().endsWith(anchor)
              : /^#+\s/.test(s) &&
                slug(s.replace(/^#+\s+/, "")) === slug(anchor),
          );
        if (line >= 0) {
          editor.selection = new v.Selection(line, 0, line, 0);
          editor.revealRange(editor.selection);
        }
      }
      return;
    }
    await cmd.executeCommand("vscode.open", f.uri, {
      viewColumn,
      preview: false,
    });
  }
  async function note(initial = "", origin) {
    const folder =
      (origin && ws.getWorkspaceFolder(origin)) || ws.workspaceFolders?.[0];
    if (!folder)
      return w.showInformationMessage(
        "Open a workspace folder to create notes.",
      );
    const app = await readSettings(folder, "app");
    const from = origin || active();
    let dir = "";
    if (
      app.newFileLocation === "current" &&
      from &&
      ws.getWorkspaceFolder(from)?.uri.toString() === folder.uri.toString()
    )
      dir = path.dirname(ws.asRelativePath(from, false));
    if (
      app.newFileLocation === "folder" &&
      typeof app.newFileFolderPath === "string"
    )
      dir = app.newFileFolderPath.replace(/\/+$/, "");
    const prefix =
      !initial.includes("/") &&
      dir &&
      dir
        .split("/")
        .every(
          (part) =>
            part.trim() && !part.startsWith(".") && !/[\\:*?"<>|]/.test(part),
        )
        ? dir + "/"
        : "";
    const title = (
      await w.showInputBox({
        prompt: "New Markdown note • path from workspace root",
        value: prefix + initial,
        valueSelection: [prefix.length, prefix.length + initial.length],
        validateInput: (s) =>
          !s.trim() ||
          s.split("/").some((x) => !x.trim() || /^\.{1,2}$/.test(x)) ||
          /[\\:*?"<>|]/.test(s)
            ? "Enter a valid relative note path"
            : null,
      })
    )?.trim();
    if (!title) return;
    const uri = Uri.joinPath(folder.uri, title.replace(/\.md$/i, "") + ".md");
    const edit = new v.WorkspaceEdit();
    edit.createFile(uri, {
      overwrite: false,
      contents: Buffer.from(""),
    });
    if (!(await ws.applyEdit(edit)))
      return w.showWarningMessage(
        "Could not create note. Check if the file already exists.",
      );
    invalidate(uri);
    await cmd.executeCommand("vscode.open", uri, { preview: false });
  }
  async function property(d, key) {
    const version = d.version;
    const { doc, raw, props, error } = front(d.getText());
    if (error)
      return w.showWarningMessage("Fix the YAML in source view first.");
    if (key === undefined) {
      key = await w.showInputBox({
        prompt: "Property name",
        validateInput: (k) =>
          !k.trim() || Object.hasOwn(props, k.trim())
            ? "Choose a new name"
            : null,
      });
      if (!key) return;
      key = key.trim();
    }
    const old = Object.hasOwn(props, key) ? props[key] : undefined;
    const types = ["Text", "List", "Number", "Checkbox", "Date", "Date & time"];
    if (Object.hasOwn(props, key)) types.push("Delete property");
    const preferred =
      Array.isArray(old) || ["aliases", "tags"].includes(key)
        ? "List"
        : typeof old === "boolean"
          ? "Checkbox"
          : typeof old === "number"
            ? "Number"
            : /^\d{4}-\d\d-\d\dT/.test(old)
              ? "Date & time"
              : /^\d{4}-\d\d-\d\d$/.test(old)
                ? "Date"
                : "Text";
    const type = await w.showQuickPick(
      [preferred, ...types.filter((t) => t !== preferred)],
      { title: key + " • property type" },
    );
    if (!type) return;
    if (
      Object.hasOwn(props, key) &&
      type !== "Delete property" &&
      old &&
      typeof old === "object" &&
      (!Array.isArray(old) || old.some((v) => v && typeof v === "object"))
    )
      return w.showInformationMessage(
        "Edit nested YAML in source view to keep its structure.",
      );
    if (type === "Delete property") doc.delete(key);
    else {
      const val =
        type === "Checkbox"
          ? await w.showQuickPick(["true", "false"], { title: key })
          : await w.showInputBox({
              prompt:
                key +
                (type === "List" ? " • comma-separated values" : " • " + type),
              value: Array.isArray(old) ? old.join(", ") : String(old ?? ""),
              validateInput: (x) =>
                type === "Number" && (!x.trim() || !Number.isFinite(+x))
                  ? "Enter a number"
                  : type.startsWith("Date") &&
                      (!/^\d{4}-\d\d-\d\d/.test(x) ||
                        isNaN(Date.parse(x)) ||
                        (type === "Date & time" && !x.includes("T")))
                    ? "Use YYYY-MM-DD or YYYY-MM-DDTHH:mm"
                    : null,
            });
      if (val === undefined) return;
      doc.set(
        key,
        type === "List"
          ? val
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : type === "Checkbox"
            ? val === "true"
            : type === "Number"
              ? +val
              : val,
      );
    }
    if (version !== d.version)
      return w.showWarningMessage("Note changed. Please retry.");
    const edit = new v.WorkspaceEdit();
    edit.replace(
      d.uri,
      new v.Range(d.positionAt(0), d.positionAt(raw.length)),
      "---\n" + doc.toString() + "---\n",
    );
    await ws.applyEdit(edit);
  }
  async function writeBody(p, d, m) {
    const source = d.getText(),
      fm = front(source);
    const raw = fm.error ? "" : fm.raw;
    const previous = fm.body.replace(/\r\n/g, "\n");
    const reply = (conflict) =>
      p.webview.postMessage({ ack: m.serial, version: d.version, conflict });
    if (previous !== m.before) return reply(true);
    if (m.text !== previous) {
      const next = m.text.replace(
        /\n/g,
        d.eol === v.EndOfLine.CRLF ? "\r\n" : "\n",
      );
      const old = fm.body;
      let start = 0,
        end = 0;
      while (start < old.length && old[start] === next[start]) start++;
      while (
        end < Math.min(old.length, next.length) - start &&
        old[old.length - end - 1] === next[next.length - end - 1]
      )
        end++;
      const edit = new v.WorkspaceEdit();
      edit.replace(
        d.uri,
        new v.Range(
          d.positionAt(raw.length + start),
          d.positionAt(source.length - end),
        ),
        next.slice(start, next.length - end),
      );
      if (!(await ws.applyEdit(edit))) return reply(true);
    }
    return reply(false);
  }
  function paint(p, d, data) {
    const id = name(d.uri),
      f = data.by.get(id) ?? { body: d.getText(), id, fm: front(d.getText()) };
    if (!f?.fm || f.body !== d.getText()) return;
    const refs = [],
      tasks = [];
    function body(file, depth = 0) {
      const ref = (to) => String(refs.push({ from: file.id, to }) - 1);
      return render(file.fm.body, {
        ref,
        tasks: depth ? null : tasks,
        offset: file.fm.raw.split(/\n/).length - 1,
        link: (to, label, embed) => {
          const target = data.resolve(file.id, to),
            other = data.by.get(target);
          const a =
            '<a class="' +
            (other ? "" : "missing") +
            '" href="#" data-ref="' +
            ref(to) +
            '">' +
            esc(label) +
            "</a>";
          if (embed && other?.asset && /\.(png|jpe?g|webp|gif)$/i.test(target))
            return (
              '<img src="' +
              esc(p.webview.asWebviewUri(other.uri).toString()) +
              '" alt="' +
              esc(label) +
              '" ' +
              (/^\d+$/.test(label) ? 'width="' + label + '"' : "") +
              ">"
            );
          if (embed && other?.fm && depth < 1 && !to.includes("#"))
            return "<section>" + a + body(other, depth + 1) + "</section>";
          return a;
        },
      });
    }
    const content = body(f);
    p.refs = refs;
    p.tasks = tasks;
    p.version = d.version;
    const incoming = data.edges
      .filter((e) => e.target === id)
      .map((e) => e.source);
    const outgoing = data.edges
      .filter((e) => e.source === id && data.by.has(e.target))
      .map((e) => e.target);
    p.webview.postMessage({
      content,
      reading: !p.live,
      markdown: /\.md$/i.test(d.uri.path),
      suggestions: data.nodes.flatMap((n) => {
        if (n.kind === "tag") return [[n.label, n.label, "tag"]];
        if (n.kind !== "note" || !/\.md$/i.test(n.id)) return [];
        const root = n.id.replace(/\.md$/i, "");
        const target =
          data.app.newLinkFormat === "relative"
            ? path.relative(path.dirname(id), root)
            : data.app.newLinkFormat === "absolute" ||
                data.resolve(id, n.label) !== n.id
              ? root
              : n.label;
        const aliases = [data.by.get(n.id)?.fm?.props.aliases ?? []]
          .flat()
          .filter(
            (a) => typeof a === "string" && a.trim() && !/[|\[\]\r\n]/.test(a),
          );
        return [
          [n.label, target],
          ...aliases.map((a) => [a, target + "|" + a]),
        ];
      }),
      title: path.basename(id).replace(/\.(md|txt)$/i, ""),
      text: f.fm.body.replace(/\r\n/g, "\n"),
      version: d.version,
      hasProperties: !!f.fm.raw,
      props: f.fm.props,
      error: f.fm.error,
      incoming: [...new Set(incoming)],
      outgoing: [...new Set(outgoing)],
    });
  }
  for (const viewType of [
    "codeOrbit.reader",
    "codeOrbit.preview",
    "codeOrbit.live",
  ])
    sub(
      w.registerCustomEditorProvider(
        viewType,
        {
          resolveCustomTextEditor(d, p) {
            p.live = viewType === "codeOrbit.live";
            readers.set(p, d);
            invalidate(d.uri);
            p.onDidDispose(() => {
              readers.delete(p);
            });
            p.webview.onDidReceiveMessage(async (m) => {
              try {
                if (m.ready) return paint(p, d, await load());
                if (m.action === "write") return await writeBody(p, d, m);
                if (m.action === "save") return d.save();
                if (m.action === "reload") return paint(p, d, await load());
                if (m.task !== undefined) {
                  const task = p.tasks?.[m.task];
                  if (!task || p.version !== d.version)
                    return paint(p, d, await load());
                  const { line, column } = task;
                  const old = d.lineAt(line).text[column];
                  if (!/[ xX]/.test(old)) return;
                  const edit = new v.WorkspaceEdit();
                  edit.replace(
                    d.uri,
                    new v.Range(line, column, line, column + 1),
                    old === " " ? "x" : " ",
                  );
                  return ws.applyEdit(edit);
                }
                if (m.action === "edit")
                  return cmd.executeCommand(
                    "workbench.action.reopenTextEditor",
                  );
                if (m.action === "graph") return show(d.uri);
                if (m.action === "new") return note("", d.uri);
                if (m.action === "jump") return jump();
                if (m.action === "property") return await property(d, m.key);
                if (m.open) return open(m.open);
                if (m.external && /^https?:\/\//i.test(m.external))
                  return v.env.openExternal(Uri.parse(m.external));
                const r =
                  typeof m.liveLink === "string"
                    ? { from: name(d.uri), to: m.liveLink }
                    : p.refs?.[m.ref];
                if (r) {
                  const [to, anchor] = r.to.split("#"),
                    target = to ? (await load()).resolve(r.from, to) : r.from;
                  if (target === null)
                    return w.showInformationMessage(
                      "Several files match. Use a longer path.",
                    );
                  if (target) return open(target, anchor);
                  if (!path.extname(to) || to.endsWith(".md"))
                    return note(to, d.uri);
                  w.showInformationMessage("File not found in the workspace.");
                }
              } catch (e) {
                if (m.action === "write")
                  p.webview.postMessage({
                    ack: m.serial,
                    version: d.version,
                    conflict: true,
                  });
                report(e);
              }
            });
            html(p.webview, "reader");
          },
        },
        {
          webviewOptions: { retainContextWhenHidden: true },
          supportsMultipleEditorsPerDocument: true,
        },
      ),
    );
  async function show(uri = active()) {
    focus = uri ? name(uri) : null;
    pendingFollow = undefined;
    if (graph) {
      graph.reveal(graph.viewColumn);
      update(await load());
      return;
    }
    const p = (graph = w.createWebviewPanel(
      "codeOrbit",
      "Zodiac",
      v.ViewColumn.Active,
      { retainContextWhenHidden: true },
    ));
    p.iconPath = Uri.joinPath(
      context.extensionUri,
      "src",
      "media",
      "zodiac.png",
    );
    p.onDidChangeViewState(() => {
      if (p.visible && pendingFollow) {
        if (ws.getConfiguration("codeOrbit").get("followEditor", true))
          p.webview.postMessage({ follow: pendingFollow });
        pendingFollow = undefined;
      }
    });
    p.onDidDispose(() => (graph = undefined));
    p.webview.onDidReceiveMessage(async (m) => {
      if (m.outline) {
        const index = await load();
        const f = index.by.get(m.outline);
        if (!f || p !== graph) return;
        const info = index.outline.get(f.id);
        if (!info.classes.length && !info.functions.length && !f.asset) {
          if (f.fm) {
            f.body.split(/\r?\n/).forEach((line, i) => {
              const heading = line.match(/^#{1,6}\s+(.+)/);
              if (heading)
                info.functions.push({ signature: heading[1], line: i });
            });
          } else {
            try {
              const symbols = await cmd.executeCommand(
                "vscode.executeDocumentSymbolProvider",
                f.uri,
              );
              const collect = (list, parent = "") => {
                for (const sym of list || []) {
                  if (info.functions.length >= 160) return;
                  const line = (
                    sym.selectionRange ||
                    sym.location?.range ||
                    sym.range
                  )?.start.line;
                  if (
                    [
                      v.SymbolKind.Function,
                      v.SymbolKind.Method,
                      v.SymbolKind.Constructor,
                    ].includes(sym.kind) &&
                    Number.isInteger(line)
                  )
                    info.functions.push({ signature: parent + sym.name, line });
                  if (sym.children) collect(sym.children, sym.name + ".");
                }
              };
              collect(symbols);
            } catch {}
          }
        }
        if (p === graph)
          await p.webview.postMessage({
            outline: m.outline,
            request: m.request,
            info,
          });
        return;
      }
      if (m.jump && Number.isInteger(m.line)) {
        const f = (await load()).by.get(m.jump);
        if (!f || f.asset) return;
        const editor = await w.showTextDocument(f.uri, {
          viewColumn: p.viewColumn ?? v.ViewColumn.Active,
          preview: false,
        });
        const line = Math.max(
          0,
          Math.min(editor.document.lineCount - 1, m.line),
        );
        const col =
          editor.document.lineAt(line).firstNonWhitespaceCharacterIndex;
        editor.selection = new v.Selection(line, col, line, col);
        editor.revealRange(
          editor.selection,
          v.TextEditorRevealType.InCenterIfOutsideViewport,
        );
        return;
      }
      if (typeof m.includeHidden === "boolean" && p === graph) {
        await context.workspaceState.update("orbit.hidden", m.includeHidden);
        cache.clear();
        invalidate();
        return;
      }
      if (m.preferences && p === graph)
        return context.workspaceState.update("orbit.graph", m.preferences);
      if (
        m.theme &&
        [
          "LaLune Dorée",
          "LaLune Dorée Light",
          "VS Code",
          "Gold",
          "Ocean",
        ].includes(m.theme)
      )
        return ws
          .getConfiguration("codeOrbit")
          .update("graphTheme", m.theme, v.ConfigurationTarget.Global);
      if (m.open)
        return open(m.open, undefined, p.viewColumn ?? v.ViewColumn.Active);
      if (m.create) return note(m.create);
      if (m.refresh) {
        cache.clear();
        invalidate();
      }
      if (m.ready) update(await load());
    });
    html(p.webview, "view");
  }
  async function jump(back = false) {
    const uri = active(),
      data = await load();
    const ids =
      back && uri
        ? new Set(
            data.edges
              .filter((e) => e.target === name(uri))
              .map((e) => e.source),
          )
        : null;
    const pick = await w.showQuickPick(
      [...data.by.values()]
        .filter((f) => !ids || ids.has(f.id))
        .map((f) => ({
          label: path.basename(f.id),
          description: f.id,
          detail: [f.fm?.props.aliases, f.fm?.props.tags]
            .flat()
            .filter(Boolean)
            .join(" "),
        })),
      {
        matchOnDescription: true,
        matchOnDetail: true,
        title: back ? "Backlinks" : "Quick switcher",
      },
    );
    if (pick) open(pick.description);
  }
  for (const [key, fn] of Object.entries({
    manual: () =>
      cmd.executeCommand(
        "markdown.showPreview",
        Uri.joinPath(context.extensionUri, "manual.md"),
      ),
    reference: () =>
      cmd.executeCommand(
        "markdown.showPreview",
        Uri.joinPath(context.extensionUri, "reference.md"),
      ),
    open: show,
    note: () => note("", active()),
    jump: () => jump(),
    backlinks: () => jump(true),
    live: (uri) => {
      const target = uri || active();
      if (!target || !/\.md$/i.test(target.path))
        return w.showInformationMessage(
          "Open a Markdown file to use Zodiac Live Preview.",
        );
      return cmd.executeCommand("vscode.openWith", target, "codeOrbit.live");
    },
    read: (uri) =>
      cmd.executeCommand(
        "vscode.openWith",
        uri || active(),
        /\.md$/i.test((uri || active())?.path)
          ? "codeOrbit.preview"
          : "codeOrbit.reader",
      ),
    source: () => cmd.executeCommand("workbench.action.reopenTextEditor"),
  }))
    sub(cmd.registerCommand("codeOrbit." + key, fn));
  sub(
    v.languages.registerDocumentLinkProvider(
      { scheme: "file" },
      {
        async provideDocumentLinks(d) {
          const raw = d.getText();
          if (!raw.includes("[[")) return [];
          const text = commentsOnly() ? annotations(d.uri.path, raw) : raw;
          const data = await load(),
            links = [];
          for (const m of text.matchAll(
            /\[\[([^\]#|\n]*)(#[^\]|\n]+)?(?:\|[^\]\n]*)?\]\]/g,
          )) {
            if (!m[1] && !m[2]) continue;
            const file = data.by.get(
              m[1] ? data.resolve(name(d.uri), m[1]) : name(d.uri),
            );
            let target = file?.uri;
            if (m[2] && file?.fm) {
              const anchor = m[2].slice(1).trim().toLowerCase();
              const line = file.body.split(/\r?\n/).findIndex((s) =>
                anchor.startsWith("^")
                  ? s.trimEnd().toLowerCase().endsWith(anchor)
                  : /^#+\s/.test(s) &&
                    s
                      .replace(/^#+\s+/, "")
                      .replace(/\s+#+$/, "")
                      .trim()
                      .toLowerCase() === anchor,
              );
              if (line >= 0)
                target = target.with({ fragment: "L" + (line + 1) });
            }
            if (file)
              links.push(
                new v.DocumentLink(
                  new v.Range(
                    d.positionAt(m.index + 2),
                    d.positionAt(
                      m.index + 2 + m[1].length + (m[2]?.length || 0),
                    ),
                  ),
                  target,
                ),
              );
          }
          return links;
        },
      },
    ),
  );
  sub(
    v.languages.registerCompletionItemProvider(
      { scheme: "file" },
      {
        async provideCompletionItems(d, pos) {
          const line = d.lineAt(pos).text;
          const before = line.slice(0, pos.character);
          const md = d.languageId === "markdown";
          const wiki = before.match(/\[\[([^\[\]\n|#]*)(?:#([^\[\]\n|#]*))?$/);
          if (!wiki) {
            if (
              !md ||
              !/(?:^|\s)#[\p{L}\p{N}_/-]*$/u.test(before) ||
              /^#{1,6}$/.test(before)
            )
              return;
            const start = before.lastIndexOf("#") + 1;
            const data = await load();
            return data.nodes
              .filter((n) => n.kind === "tag")
              .map((n) => {
                const item = new v.CompletionItem(
                  n.label,
                  v.CompletionItemKind.Keyword,
                );
                item.range = new v.Range(
                  pos.line,
                  start,
                  pos.line,
                  pos.character,
                );
                item.insertText = item.filterText = n.label.slice(1);
                item.detail = "Vault tag";
                return item;
              });
          }
          if (
            !md &&
            (!before.endsWith("[[") ||
              (commentsOnly() &&
                !annotations(
                  d.uri.path,
                  d.getText().slice(0, d.offsetAt(pos)),
                ).endsWith("[[")))
          )
            return;
          const data = await load(),
            from = name(d.uri);
          const suffix = line.slice(pos.character);
          const close = /^[|#]/.test(suffix)
            ? ""
            : "]]".slice(suffix.match(/^\]{0,2}/)[0].length);
          const part = wiki[2] ?? wiki[1];
          const range = new v.Range(
            pos.line,
            pos.character - part.length,
            pos.line,
            pos.character,
          );
          if (wiki[2] !== undefined) {
            const file = data.by.get(
              wiki[1] ? data.resolve(from, wiki[1]) : from,
            );
            if (!file?.fm) return;
            const result = [];
            for (const match of file.fm.body.matchAll(/^#{1,6}[ \t]+(.+)$/gm)) {
              const heading = match[1].replace(/\s+#+$/, "").trim();
              const item = new v.CompletionItem(
                heading,
                v.CompletionItemKind.Reference,
              );
              item.detail = file.id;
              item.insertText = heading + close;
              item.range = range;
              result.push(item);
            }
            return result;
          }
          const items = [];
          for (const f of data.by.values()) {
            const label = path.basename(f.id).replace(/\.md$/i, "");
            const rootPath = ws
              .asRelativePath(f.uri, false)
              .replace(/\.md$/i, "");
            let target = data.resolve(from, label) === f.id ? label : rootPath;
            if (md && /\.md$/i.test(f.id)) {
              if (data.app.newLinkFormat === "absolute") target = rootPath;
              if (data.app.newLinkFormat === "relative")
                target = path.relative(path.dirname(from), rootPath);
            }
            const add = (title, text) => {
              const item = new v.CompletionItem(
                title,
                v.CompletionItemKind.File,
              );
              item.detail = f.id;
              item.range = range;
              item.insertText = text + close;
              items.push(item);
            };
            add(label, target);
            if (md && !/^[|#]/.test(suffix)) {
              for (const alias of [f.fm?.props.aliases ?? []].flat()) {
                if (
                  typeof alias === "string" &&
                  alias.trim() &&
                  alias !== label &&
                  !/[\[\]|\r\n]/.test(alias)
                )
                  add(alias, target + "|" + alias);
              }
            }
          }
          return items;
        },
      },
      "[",
      "#",
    ),
  );
};
