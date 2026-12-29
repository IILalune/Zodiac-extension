const { chromium } = require("playwright-core"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 820, height: 540 },
    });
    const light = !!process.env.ORBIT_LIGHT;
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const html = fs
      .readFileSync("src/view.html", "utf8")
      .replaceAll("NONCE", "abcdef12345678")
      .replace("VIEW_JS", "dist/view.js")
      .replace(
        "<body>",
        '<body><script nonce="abcdef12345678">window.acquireVsCodeApi=()=>({postMessage:m=>window.last=m,getState:()=>null,setState:()=>{}})</script>',
      );
    fs.writeFileSync(".hover.html", html);
    await page.addInitScript(() => {
      const proto = CanvasRenderingContext2D.prototype;
      const { arc, clearRect } = proto;
      proto.clearRect = function (...args) {
        window.dots = new Map();
        return clearRect.apply(this, args);
      };
      proto.arc = function (x, y, ...args) {
        window.dots.set(x + "," + y, [x, y]);
        return arc.call(this, x, y, ...args);
      };
    });
    await page.goto("file://" + process.cwd() + "/.hover.html");
    const files = fs.readdirSync("examples/Orbit-Lineage").map((id) => ({
      id,
      body: fs.readFileSync("examples/Orbit-Lineage/" + id, "utf8"),
    }));
    const { nodes, edges } = require("../model").model(files);
    const o = require("../outlines").outlines(files, edges);
    await page.evaluate((m) => window.postMessage(m, "*"), {
      nodes,
      edges,
      theme: light ? "LaLune Dorée Light" : "LaLune Dorée",
      focus: "Circle.h",
    });
    await page.waitForTimeout(850);
    await page.mouse.move(410, 270);
    await page.waitForTimeout(420);
    const req = await page.evaluate(() => window.last);
    assert.equal(req.outline, "Circle.h", JSON.stringify(errors));
    await page.evaluate((m) => window.postMessage(m, "*"), {
      ...req,
      info: o.get(req.outline),
    });
    await page.waitForTimeout(260);
    assert(await page.isVisible(".outlineCard"));
    assert(
      (await page.locator(".origin").first().getAttribute("title")).includes(
        "Overrides Shape.area()",
      ),
    );
    assert(!(await page.innerText(".outlineCard")).includes("Overrides"));
    assert.equal(await page.locator(".outlineCard .treeRow").count(), 6);
    assert((await page.innerText(".outlineCard")).includes("Grandchild"));
    await page.screenshot({
      path: light ? "outline-light.png" : "outline-preview.png",
    });
    const card = page.locator(".outlineCard");
    assert.equal(await page.getAttribute("body", "data-light"), String(light));
    const initialCard = await card.boundingBox();
    assert(
      initialCard.x > 410 ||
        initialCard.x + initialCard.width < 410 ||
        initialCard.y > 270 ||
        initialCard.y + initialCard.height < 270,
    );
    const header = await card.locator(".cap strong").boundingBox();
    await page.mouse.move(header.x + 10, header.y + 10);
    await page.mouse.down();
    await page.mouse.move(
      header.x + 10 + (header.x > 410 ? -40 : 40),
      header.y + 10,
    );
    await page.mouse.up();
    assert(Math.abs((await card.boundingBox()).x - initialCard.x) > 30);
    const opacity = () => card.evaluate((el) => getComputedStyle(el).opacity);
    assert.equal((await card.boundingBox()).width, 258);
    await page.keyboard.down("Space");
    assert.equal(await opacity(), "0");
    await page.keyboard.up("Space");
    await page.waitForFunction(
      () =>
        getComputedStyle(document.querySelector(".outlineCard")).opacity ===
        "1",
      null,
      { timeout: 1500 },
    );
    assert.equal(await opacity(), "1");
    await page.getByLabel("Larger outline").click({ timeout: 1200 });
    assert((await card.boundingBox()).width > 280);
    assert.equal(
      (await page.evaluate(() => window.last)).preferences.outlineScale,
      110,
    );
    await page.getByLabel("Smaller outline").click({ timeout: 1200 });
    assert.equal((await card.boundingBox()).width, 258);
    await page.getByLabel("Pin outline", { exact: true }).click();
    await page.mouse.move(45, 360);
    await page.waitForTimeout(420);
    assert(await card.isVisible());
    assert.equal(
      await card.locator(".pin").getAttribute("aria-pressed"),
      "true",
    );
    await page.screenshot({ path: light ? "pin-light.png" : "pin-dark.png" });
    await page.keyboard.down("Space");
    await page.waitForTimeout(300);
    assert.equal(await opacity(), "0");
    await page.screenshot({ path: light ? "peek-light.png" : "peek-dark.png" });
    const highlighted = await page.evaluate((light) => {
      const c = document.querySelector("canvas");
      const pixels = c
        .getContext("2d")
        .getImageData(0, 0, c.width, c.height).data;
      const rgb = light ? [0, 73, 156] : [118, 202, 255];
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (
          pixels[i] === rgb[0] &&
          pixels[i + 1] === rgb[1] &&
          pixels[i + 2] === rgb[2] &&
          pixels[i + 3] > 225
        )
          count++;
      return count;
    }, light);
    assert(highlighted > 55, "Parent highlight missing " + highlighted);
    await page.keyboard.up("Space");
    await page.mouse.move(410, 270);
    await page.mouse.wheel(0, -50);
    await page.waitForTimeout(350);
    assert(await card.isVisible());
    await page.mouse.wheel(0, 50);
    await page.waitForTimeout(450);
    const next = await page.evaluate(() =>
      [...window.dots.values()].find(
        ([x, y]) =>
          Math.hypot(x - 410, y - 270) > 30 &&
          document.elementFromPoint(x, y)?.tagName === "CANVAS",
      ),
    );
    assert(next, "Expected a visible second node");
    await page.mouse.move(...next);
    await page.waitForTimeout(460);
    const second = await page.evaluate(() => window.last);
    assert(second.outline && second.outline !== req.outline);
    await page.evaluate((m) => window.postMessage(m, "*"), {
      ...second,
      info: o.get(second.outline),
    });
    await page
      .getByLabel("Pin outline", { exact: true })
      .click({ timeout: 2000 });
    const pinned = page.locator(".outlineCard.pinned");
    assert.equal(await pinned.count(), 2);
    await page.keyboard.down("Space");
    assert.deepEqual(
      await pinned.evaluateAll((cards) =>
        cards.map((el) => getComputedStyle(el).opacity),
      ),
      ["0", "0"],
    );
    await page.keyboard.up("Space");
    await pinned.last().locator(".dismiss").click({ timeout: 2000 });
    assert.equal(await pinned.count(), 1);
    assert((await pinned.innerText()).includes("Circle.h"));
    await page.getByLabel("Unpin outline").click();
    assert.equal(
      await card.locator(".pin").getAttribute("aria-pressed"),
      "false",
    );
    await page.locator(".origin").first().click({ timeout: 2000 });
    assert.deepEqual(await page.evaluate(() => window.last), {
      jump: "Shape.h",
      line: 5,
    });
    await page.mouse.move(5, 220);
    await page.mouse.move(410, 270);
    await page.waitForTimeout(420);
    const again = await page.evaluate(() => window.last);
    await page.evaluate((m) => window.postMessage(m, "*"), {
      ...again,
      info: o.get("Circle.h"),
    });
    await page.getByLabel("Expand family tree").click({ timeout: 2400 });
    assert(await page.isVisible("#familyView"));
    const cards = page.locator(".classNode");
    const positions = await cards.evaluateAll((xs) =>
      xs.map((el) => [
        el.querySelector("strong").innerText,
        el.getBoundingClientRect().y,
        getComputedStyle(el).color,
      ]),
    );
    assert.equal(positions.length, 6);
    assert.equal(new Set(positions.map((p) => p[2])).size, 6);
    const levels = Object.fromEntries(positions);
    assert(
      levels.Shape < levels.Circle &&
        levels.Circle === levels.Square &&
        levels.Circle < levels.Disk &&
        levels.Disk < levels.Badge &&
        levels.Badge < levels.Medal,
    );
    await page.screenshot({
      path: light ? "family-light.png" : "family-preview.png",
    });
    await cards.filter({ hasText: "Circle" }).hover();
    assert.equal(await page.locator("path.lit").count(), 2);
    await page.screenshot({
      path: light ? "family-hover-light.png" : "family-hover-dark.png",
    });
    const ink = await page
      .locator(".classNode.linked")
      .first()
      .evaluate((el) => getComputedStyle(el).color);
    assert.equal(ink, light ? "rgb(255, 253, 247)" : "rgb(16, 14, 25)");
    const transform = () =>
      page.locator(".familyStage").evaluate((el) => el.style.transform);
    const initial = await transform();
    await page.mouse.move(80, 170);
    await page.mouse.down();
    await page.mouse.move(130, 180);
    await page.mouse.up();
    assert.notEqual(await transform(), initial);
    await page.mouse.wheel(0, -150);
    await page.waitForTimeout(100);
    assert((await cards.first().boundingBox()).width > 160);
    await page.getByLabel("Fit family tree").click();
    assert.equal(await transform(), initial);
    await page.setViewportSize({ width: 320, height: 420 });
    await page.waitForTimeout(120);
    for (const card of await cards.all()) {
      const box = await card.boundingBox();
      assert(
        box.x >= 0 && box.x + box.width <= 320 && box.y + box.height <= 420,
      );
    }
    await page.setViewportSize({ width: 820, height: 540 });
    await page.waitForTimeout(120);
    await page
      .locator("#familyView .classNode")
      .filter({ hasText: "Badge" })
      .click();
    assert.deepEqual(await page.evaluate(() => window.last), {
      jump: "Badge.h",
      line: 3,
    });
    await page.click("#replay");
    await page.waitForTimeout(100);
    const count = () =>
      page.evaluate(() => {
        const c = document.querySelector("canvas");
        return c
          .getContext("2d")
          .getImageData(0, 0, c.width, c.height)
          .data.filter((x, i) => i % 4 === 3 && x > 150).length;
      });
    const before = await count();
    await page.waitForTimeout(1300);
    assert((await count()) > before);
    await page.setViewportSize({ width: 320, height: 420 });
    await page.waitForTimeout(160);
    await page.mouse.move(160, 210);
    await page.waitForTimeout(410);
    const compact = await page.evaluate(() => window.last);
    assert.equal(compact.outline, "Circle.h");
    await page.evaluate((m) => window.postMessage(m, "*"), {
      ...compact,
      info: o.get(compact.outline),
    });
    await page.waitForTimeout(220);
    const rect = await page.locator(".outlineCard").boundingBox();
    assert(
      rect &&
        rect.x >= 0 &&
        rect.x + rect.width <= 320 &&
        rect.y + rect.height <= 420,
    );
    await page.locator(".inherited summary").click({ timeout: 1500 });
    assert((await page.innerText(".inherited")).includes("Shape.visible()"));
    await page.keyboard.press("Escape");
    assert(await page.isHidden(".outlineCard"));
    assert.deepEqual(errors, []);
    console.log("Outline hover, parent jump and animation replay passed");
  } finally {
    fs.rmSync(".hover.html", { force: true });
    await browser.close();
  }
})();
