const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  { model } = require("../model");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    const tmp = ".vault-test.html";
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    fs.writeFileSync(
      tmp,
      fs
        .readFileSync("src/view.html", "utf8")
        .replaceAll("NONCE", "abcdef12345678")
        .replace("VIEW_JS", "dist/view.js")
        .replace(
          "<body>",
          '<body><script nonce="abcdef12345678">window.acquireVsCodeApi=()=>({postMessage:m=>window.last=m,getState:()=>null,setState:()=>{}})</script>',
        ),
    );
    await page.goto("file://" + process.cwd() + "/" + tmp);
    const root = "examples/Orbit-Vault/";
    const files = fs
      .readdirSync(root, { recursive: true })
      .filter((id) => fs.statSync(root + id).isFile())
      .map((id) => ({ id, body: fs.readFileSync(root + id, "utf8") }));
    async function update(includeHidden) {
      const { nodes, edges } = model(files, { includeHidden });
      await page.evaluate((m) => window.postMessage(m, "*"), {
        nodes,
        edges,
        includeHidden,
        isVault: true,
      });
      await page.waitForTimeout(100);
    }
    await update(false);
    await page.click("#tools");
    assert(await page.isChecked("#opt-vault"));
    assert(!(await page.isChecked("#opt-hidden")));
    const status = () => page.innerText("#status");
    assert.match(await status(), /2 nodes · 1 links?/);
    await page.click("#opt-tag");
    assert.match(await status(), /4 nodes · 4 links/);
    await page.fill("#search", "tag:#PROJECT");
    assert.match(await status(), /4 nodes · 4 links/);
    await page.fill("#search", "#project/rendering");
    assert.match(await status(), /2 nodes · 1 links?/);
    await page.fill("#search", "");
    await page.click("#opt-tag");
    await page.click("#opt-vault");
    assert.match(await status(), /5 nodes · 3 links/);
    await page.click("#opt-hidden");
    await update(true);
    assert.match(await status(), /7 nodes · 5 links/);
    await update(false);
    assert.match(await status(), /5 nodes · 3 links/);
    const notes = [{ id: "2026.md", body: "" }];
    for (let m = 1; m <= 12; m++) {
      const month = new Date(2026, m - 1, 1).toLocaleString("en-US", {
        month: "long",
      });
      notes[0].body += "[[" + month + "]]\n";
      notes.push({ id: month + ".md", body: "[[2026]]" });
      for (let d = 1; d <= new Date(2026, m, 0).getDate(); d++)
        notes.push({ id: month + " " + d + ".md", body: "[[" + month + "]]" });
    }
    await page.reload();
    const { nodes, edges } = model(notes);
    await page.setViewportSize({ width: 1000, height: 760 });
    await page.evaluate(
      (m) => {
        const ctx = document.querySelector("canvas").getContext("2d");
        const arc = ctx.arc.bind(ctx),
          clear = ctx.clearRect.bind(ctx);
        ctx.clearRect = (...a) => {
          window.radii = [];
          window.outerCount = 0;
          clear(...a);
        };
        ctx.arc = (x, y, r, ...args) => {
          if (!window.radii.length) window.center = [x, y];
          if (Math.abs(ctx.globalAlpha - 0.85) < 0.001) window.outerCount++;
          window.radii.push(r);
          arc(x, y, r, ...args);
        };
        window.postMessage(m, "*");
      },
      { nodes, edges, isVault: true, preferences: { animate: false } },
    );
    await page.waitForFunction(() => window.radii?.length === 378, null, {
      timeout: 3500,
    });
    const ratio = () =>
      page.evaluate(() => window.radii[0] / Math.max(...window.radii.slice(1)));
    assert((await ratio()) > 1.4);
    await page.screenshot({ path: "calendar-preview.png" });
    await page.mouse.move(...(await page.evaluate(() => window.center)));
    await page.waitForFunction(() => window.outerCount === 365, null, {
      timeout: 2500,
    });
    await page.keyboard.down("Space");
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => window.outerCount), 365);
    await page.screenshot({ path: "calendar-highlight.png" });
    await page.keyboard.up("Space");
    await page.click("#tools");
    await page.locator("#display summary").click();
    assert(await page.isChecked("#opt-markdownHubs"));
    await page.click("#opt-markdownHubs");
    await page.waitForTimeout(180);
    assert((await ratio()) < 1);
    await page.click("#opt-markdownHubs");
    await page.waitForTimeout(180);
    assert((await ratio()) > 1.4);
    assert.deepEqual(errors, []);
    console.log(
      "Vault defaults, tag search, dot-folder and backup filter tests passed",
    );
  } finally {
    await browser.close();
    fs.rmSync(".vault-test.html", { force: true });
  }
})();
