const { chromium } = require("playwright-core"),
  fs = require("fs"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 854, height: 650 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text());
    });
    const html = fs
      .readFileSync("dist/reader.html", "utf8")
      .replaceAll("NONCE", "abc1234567")
      .replace("CSP_SOURCE", "'self'")
      .replace("VIEW_JS", "dist/reader.js")
      .replace(
        "<body>",
        '<body style="background:#181620;color:#ece8f4;font-family:system-ui;--vscode-textLink-foreground:#c8b2fe;--vscode-button-background:#5e4a89;--vscode-panel-border:#554864"><script nonce="abc1234567">window.messages=[];window.acquireVsCodeApi=()=>({postMessage(m){messages.push(m);if(m.action==="write")window.postMessage({ack:m.serial,version:m.serial+1},"*")}})</script>',
      );
    fs.writeFileSync(".live-test.html", html);
    await page.goto("file://" + process.cwd() + "/.live-test.html");
    const text =
      "# Lunar journal\n\nA **clear night** above [[Observatory|the observatory]].\n\n## Field notes\nThe *first stars* appeared at ==dusk==. #astronomy\n\n> [!tip] Best time to look\n> Wait for the moon to set.\n\n- [ ] Check the lens\n- [x] Pack the tripod\n\nRead [sky chart](sky.md) and `latitude`.";
    const initial = {
      markdown: true,
      reading: false,
      title: "Lunar journal",
      content:
        '<h1>Lunar journal</h1><a href="#" data-ref="0" data-action="edit">Note</a><input type="checkbox" checked data-task="0"><input type="text"><iframe></iframe><mark style="color:red">Stars</mark>',
      version: 1,
      text,
      props: {},
      incoming: [],
      outgoing: [],
      suggestions: [["Observatory", "Observatory"]],
    };
    await page.evaluate((m) => window.postMessage(m, "*"), initial);
    await page.waitForTimeout(500);
    console.log("errors", errors);
    const lines = page.locator(".cm-line");
    console.log(await lines.allTextContents());
    assert.equal(await lines.nth(0).textContent(), "# Lunar journal");
    assert.equal(
      await lines.nth(2).textContent(),
      "A clear night above the observatory.",
    );
    await lines.nth(2).click();
    assert.equal(await lines.first().textContent(), "Lunar journal");
    assert.equal(await lines.nth(2).textContent(), text.split("\n")[2]);
    await page.keyboard.press("End");
    await page.keyboard.type(" Nice.");
    await page.waitForTimeout(120);
    await page.screenshot({ path: "live-preview.png" });
    await page.keyboard.press("ControlOrMeta+s");
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => messages.at(-1).action), "save");
    assert.equal(
      await page.evaluate(
        () => messages.filter((x) => x.action === "write").at(-1).text,
      ),
      text.replace("]].", "]]. Nice."),
    );
    await page.locator(".cm-line input").first().click();
    await page.waitForTimeout(100);
    assert(
      (
        await page.evaluate(
          () => messages.filter((x) => x.action === "write").at(-1).text,
        )
      ).includes("[x] Check the lens"),
    );
    await page.click("#mode");
    assert(await page.isVisible("article"));
    assert.equal(
      await page
        .locator(
          "article [data-action],article iframe,article mark[style],article input[type=text]",
        )
        .count(),
      0,
    );
    assert.equal(await page.locator("article a").getAttribute("data-ref"), "0");
    assert(await page.locator('article input[data-task="0"]').isChecked());
    assert.equal(await page.locator("article mark").textContent(), "Stars");
    await page.click("#mode");
    assert(await page.isVisible("#live"));
    await page.click("[data-action=edit]");
    assert.equal(await page.evaluate(() => messages.at(-1).action), "edit");
    assert.deepEqual(errors, []);
    console.log(
      "Live preview rendering, typing, task toggle, save, read and source passed",
    );
  } finally {
    await browser.close();
    fs.rmSync(".live-test.html", { force: true });
  }
})();
