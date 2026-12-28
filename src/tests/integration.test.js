const v = require("vscode"),
  assert = require("node:assert/strict");
exports.run = async () => {
  const uri = v.Uri.joinPath(
    v.workspace.workspaceFolders[0].uri,
    "Overview.md",
  );
  const run = v.commands.executeCommand;
  const tab = () => v.window.tabGroups.activeTabGroup.activeTab?.input;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await run("vscode.open", uri);
  await wait(1400);
  console.log("Markdown opens with", tab()?.viewType);
  assert.equal(tab().viewType, "codeOrbit.live");
  await run("codeOrbit.source");
  await wait(700);
  assert(tab() instanceof v.TabInputText);
  await run("codeOrbit.live", uri);
  await wait(600);
  assert.equal(tab().viewType, "codeOrbit.live");
  await run("codeOrbit.source");
  await wait(650);
  assert(tab() instanceof v.TabInputText);
  await run("codeOrbit.read", uri);
  await wait(550);
  assert.equal(tab().viewType, "codeOrbit.preview");
  await run("codeOrbit.source");
  await wait(700);
  assert.equal(
    v.window.activeTextEditor?.document.uri.toString(),
    uri.toString(),
  );
  const doc = v.window.activeTextEditor.document;
  const at = doc.positionAt(doc.getText().indexOf("[[Design") + 2);
  const results = await run("vscode.executeCompletionItemProvider", uri, at);
  assert(results.items.some((i) => i.label === "Design"));
  assert(
    results.items.some(
      (i) =>
        i.label === "Start here" &&
        i.insertText.startsWith("Overview|Start here"),
    ),
  );
  assert(
    results.items.some(
      (i) => i.label === "More" && i.insertText.startsWith("Inbox/More"),
    ),
  );
  const headings = await run(
    "vscode.executeCompletionItemProvider",
    uri,
    doc.positionAt(doc.getText().indexOf("Design#") + 7),
  );
  assert(headings.items.some((i) => i.label === "Interface"));
  const anchors = await run("vscode.executeLinkProvider", uri);
  assert(
    anchors.some((link) => link.target?.fragment === "L6"),
    "heading target missing",
  );
  const more = v.Uri.joinPath(
    v.workspace.workspaceFolders[0].uri,
    "Inbox",
    "More.md",
  );
  await v.workspace.openTextDocument(more);
  const tagItems = await run(
    "vscode.executeCompletionItemProvider",
    more,
    new v.Position(0, 6),
  );
  assert(tagItems.items.some((i) => i.label === "#engineering"));
  console.log("Zodiac alias, heading, vault path and tag checks passed");
  for (const filename of [
    "moon.frag",
    "scene.json",
    "report.py",
    "label.ts",
    "Circle.h",
    "Shape.h",
    "Medal.h",
  ]) {
    assert(
      results.items.some((item) => item.label === filename),
      "Missing " + filename,
    );
  }
  assert(
    !results.items.some((i) =>
      ["secret", "Inside", "hiddenConfig.json", ".dot"].includes(i.label),
    ),
  );
  console.log("Hidden file exclusions verified");
  console.log("Mixed workspace indexed");
  const groups = v.window.tabGroups.all.length;
  const column = v.window.tabGroups.activeTabGroup.viewColumn;
  const graphTabs = () =>
    v.window.tabGroups.all.flatMap((g) =>
      g.tabs.filter((t) =>
        t.input?.viewType?.includes("mainThreadWebview-codeOrbit"),
      ),
    );
  await run("codeOrbit.open", uri);
  await wait(900);
  console.log("Graph", tab()?.viewType);
  assert(tab()?.viewType.includes("codeOrbit"));
  assert.equal(v.window.tabGroups.all.length, groups);
  assert.equal(v.window.tabGroups.activeTabGroup.viewColumn, column);
  assert.equal(graphTabs().length, 1);
  assert(
    v.window.tabGroups.activeTabGroup.tabs.some(
      (t) => t.input?.uri?.toString() === uri.toString(),
    ),
  );
  await run(
    "vscode.open",
    v.Uri.joinPath(v.workspace.workspaceFolders[0].uri, "Design.md"),
    v.ViewColumn.One,
  );
  await wait(700);
  assert.equal(tab().viewType, "codeOrbit.live");
  assert.equal(graphTabs().length, 1);
  await run("codeOrbit.open");
  await wait(500);
  assert.equal(v.window.tabGroups.all.length, groups);
  assert.equal(graphTabs().length, 1);
  assert(graphTabs()[0].isActive);
  console.log("Single graph tab reused in original group");
  const txt = v.Uri.joinPath(
    v.workspace.workspaceFolders[0].uri,
    "Example.txt",
  );
  await v.workspace.fs.writeFile(txt, Buffer.from("Plain text"));
  await run("vscode.open", txt, v.ViewColumn.One);
  await wait(650);
  assert(tab() instanceof v.TabInputText);
  console.log("TXT native source and Markdown live toggle verified");
  const type = (text) => run("type", { text });
  await type("---");
  await type("\n");
  await type("\n");
  await wait(150);
  assert(!v.window.activeTextEditor.document.getText().includes("aliases:"));
  const sample = v.Uri.joinPath(
    v.workspace.workspaceFolders[0].uri,
    "My Note.md",
  );
  await v.workspace.fs.writeFile(sample, Buffer.from("Body stays here."));
  await run("vscode.open", sample, v.ViewColumn.One);
  await wait(450);
  assert.equal(tab().viewType, "codeOrbit.live");
  await run("codeOrbit.source");
  await wait(700);
  const editor = v.window.activeTextEditor;
  assert.equal(editor.document.uri.toString(), sample.toString());
  await type("---");
  await type("\n");
  await wait(100);
  assert.equal(editor.document.getText(), "---\nBody stays here.");
  await type("\n");
  await wait(350);
  console.log("Template output", JSON.stringify(editor.document.getText()));
  assert.equal(editor.document.getText(), "---\n\n---\n\nBody stays here.");
  assert.equal(editor.selection.active.line, 1);
  await type("tags: [design]");
  await run("jumpToNextSnippetPlaceholder");
  await wait(100);
  assert.equal(editor.selection.active.line, 4);
  await run("leaveSnippet");
  editor.selection = new v.Selection(0, 3, 0, 3);
  await type("\n");
  await type("\n");
  await wait(200);
  assert.equal(editor.document.getText().split("---").length, 3);
  console.log("Empty template and body verified");
  await run("codeOrbit.manual");
  await wait(550);
  console.log("Manual", tab()?.viewType);
  assert(tab()?.viewType?.includes("markdown"));
  assert(
    v.workspace.textDocuments.some(
      (d) =>
        d.uri.path.endsWith("/manual.md") &&
        d.getText().includes("## Settings") &&
        d.getText().includes("[[January]]") &&
        d.getText().includes("[Explore the full reference](./reference.md)"),
    ),
  );
  await run("codeOrbit.reference");
  await wait(650);
  assert(tab()?.viewType?.includes("markdown"));
  assert(
    v.workspace.textDocuments.some(
      (d) =>
        d.uri.path.endsWith("/reference.md") &&
        d.getText().includes("## Automatic dependencies"),
    ),
  );
  console.log("Zodiac manual and full reference verified");
  console.log("ORBIT PASS");
};
