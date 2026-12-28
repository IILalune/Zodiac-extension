const { chromium } = require("playwright-core"),
  fs = require("fs"),
  assert = require("assert");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text());
    });
    for (const name of ["view", "reader"]) {
      let html = fs
        .readFileSync("src/" + name + ".html", "utf8")
        .replaceAll("NONCE", "abcdefgh12345678")
        .replace("CSP_SOURCE", "'self'")
        .replace("GRAPH_LIB", "dist/cytoscape.min.js")
        .replace("VIEW_JS", "dist/" + name + ".js")
        .replace(
          "<body>",
          '<body><script nonce="abcdefgh12345678">window.acquireVsCodeApi=()=>window.mockApi={postMessage:m=>window.last=m,getState:()=>null,setState:()=>{}}</script>',
        );
      fs.writeFileSync(".test.html", html);
      await page.goto("file://" + process.cwd() + "/.test.html");
      const demo = require("../model").model(
        fs
          .readdirSync("examples/Notebook")
          .filter((id) => !id.startsWith("."))
          .map((id) => ({ id, body: fs.readFileSync("examples/Notebook/" + id, "utf8") })),
      );
      const { nodes, edges } = demo;
      await page.evaluate(
        (m) => window.postMessage(m, "*"),
        name === "view"
          ? { nodes, edges, focus: "Overview.md" }
          : {
              content: '<h1>Hi</h1><a href="#" data-ref="0">Design</a>',
              props: { tags: ["abc"] },
              title: "Overview",
              incoming: ["Design.md"],
              outgoing: ["code.h"],
            },
      );
      await page.waitForTimeout(350);
      console.log(name, errors, await page.locator("body").innerText());
      assert(!errors.length);
      if (name === "view") {
        await page.click("#tools");
        assert(!(await page.isChecked("#opt-hidden")));
        await page.click("#opt-hidden");
        assert.equal(
          (await page.evaluate(() => window.last)).includeHidden,
          true,
        );
        await page.click("#opt-hidden");
        await page.click("#opt-vault");
        assert(!(await page.innerText("#details")).includes("code.cpp"));
        await page.click("#opt-vault");
        await page.click("#display summary");
        assert(await page.locator("#opt-imports").isChecked());
        assert(await page.locator("#opt-resources").isChecked());
        await page.selectOption("#theme", "Ocean");
        assert.equal(await page.getAttribute("body", "data-theme"), "Ocean");
        await page.selectOption("#theme", "Gold");
        await page.evaluate(() =>
          window.postMessage({ follow: "Design.md" }, "*"),
        );
        await page.waitForFunction(
          () =>
            document.querySelector("#details strong")?.textContent ===
            "Design.md",
        );
        await page.click("#groupSection summary");
        await page.click("#newGroup");
        await page.fill(".group input:first-child", "tag:engineering");
        assert.equal(
          (await page.evaluate(() => window.last)).preferences.groups[0].query,
          "tag:engineering",
        );
        await page.click("#forces summary");
        await page.locator("#opt-distance").press("ArrowRight");
        assert.equal(
          (await page.evaluate(() => window.last)).preferences.distance,
          58,
        );
        const restored = await page.evaluate(() => window.last.preferences);
        await page.reload();
        await page.evaluate((m) => window.postMessage(m, "*"), {
          nodes,
          edges,
          focus: "Design.md",
          preferences: restored,
          theme: "Gold",
        });
        await page.click("#tools");
        assert.equal(
          await page.inputValue(".group input:first-child"),
          "tag:engineering",
        );
        assert.equal(await page.inputValue("#opt-distance"), "58");
        await page.fill("#search", "ext:h");
        await page.waitForTimeout(120);
        assert((await page.innerText("#status")).includes("2 nodes"));
        await page.fill("#search", "");
        await page.click("#tools");
        await page.waitForTimeout(800);
        const target = await page.evaluate(() => {
          const c = document.querySelector("canvas"),
            ctx = c.getContext("2d"),
            pixels = ctx.getImageData(0, 0, c.width, c.height).data;
          for (let i = 0; i < pixels.length; i += 4)
            if (
              pixels[i] === 230 &&
              pixels[i + 1] === 223 &&
              pixels[i + 2] === 55 &&
              Math.hypot(
                ((i / 4) % c.width) - c.width / 2,
                Math.floor(i / 4 / c.width) - c.height / 2,
              ) > 35
            )
              return [(i / 4) % c.width, Math.floor(i / 4 / c.width) + 5];
        });
        assert(target);
        await page.mouse.click(...target);
        const opened = (await page.evaluate(() => window.last)).open;
        assert(opened && opened !== "Design.md");
        await page.waitForTimeout(450);
        assert.equal(await page.textContent("#details strong"), opened);
        assert((await page.innerText("#status")).includes("Local"));
        await page.click("#tools");
        await page.click("#all");
        await page.evaluate(() =>
          window.postMessage({ follow: "Overview.md" }, "*"),
        );
        await page.waitForTimeout(50);
        assert((await page.innerText("#status")).includes("Workspace"));
        await page.click("#tools");
        await page.click("text=code.cpp");
        await page.click("#open");
        assert.equal((await page.evaluate(() => window.last)).open, "code.cpp");
        await page.click("#tools");
        await page.setViewportSize({ width: 620, height: 510 });
        await page.evaluate(() => {
          const nodes = Array.from({ length: 130 }, (_, i) => ({
            id: "Note " + i,
            label: "Note " + i,
            kind: i % 11 ? "note" : "missing",
          }));
          const edges = nodes.slice(1).map((n, i) => ({
            source: nodes[i < 10 ? 0 : 1 + (i % 10)].id,
            target: n.id,
          }));
          window.postMessage({ nodes, edges }, "*");
        });
        const perf = await page.evaluate(async () => {
          const times = [];
          for (let i = 0; i < 90; i++) {
            times.push(await new Promise(requestAnimationFrame));
            if (i % 5 === 0)
              document.querySelector("canvas").dispatchEvent(
                new WheelEvent("wheel", {
                  clientX: 310,
                  clientY: 255,
                  deltaY: i % 10 ? 40 : -40,
                }),
              );
          }
          const intervals = times
            .slice(1)
            .map((t, i) => t - times[i])
            .sort((a, b) => a - b);
          return {
            median: intervals[44],
            p95: intervals[84],
            frames: times.length,
          };
        });
        console.log("Frame intervals in ms", perf);
        await page.click("#tools");
        await page.click("#fit");
        await page.waitForTimeout(850);
        await page.screenshot({ path: "graph-preview.png" });
        const pt = await page.evaluate(() => {
          const c = document.querySelector("canvas"),
            d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
          for (let i = 0; i < d.length; i += 4)
            if (d[i] > 208 && d[i + 1] > 200)
              return [(i / 4) % c.width, Math.floor(i / 4 / c.width) + 2];
        });
        assert(pt);
        await page.mouse.click(...pt);
        assert(
          (await page.evaluate(() => window.last)).open?.startsWith("Note "),
        );
        await page.mouse.move(...pt);
        await page.mouse.down();
        await page.mouse.move(pt[0] + 60, pt[1] + 40, { steps: 15 });
        await page.mouse.up();
        await page.waitForTimeout(950);
        const dx = await page.evaluate(async () => {
          const c = document.querySelector("canvas");
          const center = () => {
            const bytes = c
              .getContext("2d")
              .getImageData(0, 0, c.width, c.height).data;
            let sum = 0,
              count = 0;
            for (let i = 0; i < bytes.length; i += 4)
              if (bytes[i] > 180) {
                sum += (i / 4) % c.width;
                count++;
              }
            return sum / count;
          };
          const wait = (t) => new Promise((r) => setTimeout(r, t));
          const send = (type, x) =>
            c.dispatchEvent(
              new PointerEvent(type, { clientX: x, clientY: 12, pointerId: 1 }),
            );
          c.setPointerCapture = () => {};
          send("pointerdown", 15);
          for (let i = 1; i <= 4; i++) {
            await wait(16);
            send("pointermove", 15 + 12 * i);
          }
          send("pointerup", 63);
          await wait(30);
          const a = center();
          await wait(150);
          return center() - a;
        });
        console.log("Pan after release in pixels", dx);
        assert(dx > 4);
        await page.mouse.wheel(0, -240);
        await page.setViewportSize({ width: 320, height: 480 });
        await page.click("#tools");
        await page.screenshot({ path: "settings-preview.png" });
        assert(
          await page.evaluate(
            () =>
              document.querySelector("aside").getBoundingClientRect().right <=
              320,
          ),
        );
        assert(!errors.length);
      } else {
        assert(await page.isVisible("#writer"));
        await page.click("#mode");
        await page.click("a");
        assert.equal((await page.evaluate(() => window.last)).ref, "0");
        await page.click("#fields button");
        assert.equal((await page.evaluate(() => window.last)).key, "tags");
        await page.click("#mode");
        await page.evaluate(() =>
          window.postMessage(
            {
              content: "",
              props: {},
              version: 1,
              text: "",
              title: "Plain.txt",
              incoming: [],
              outgoing: [],
            },
            "*",
          ),
        );
        await page.waitForTimeout(50);
        await page.evaluate(() => {
          window.acquireVsCodeApi;
          window.messages = [];
          window.mockApi.postMessage = (m) => {
            window.messages.push(m);
            if (m.action === "write")
              window.postMessage({ ack: m.serial, version: m.serial + 1 }, "*");
          };
        });
        await page.locator("#writer").pressSequentially("---", { delay: 30 });
        await page.waitForTimeout(100);
        assert(
          await page.evaluate(() =>
            window.messages.some((m) => m.action === "property"),
          ),
        );
        assert.equal(await page.inputValue("#writer"), "");
        await page.locator("#writer").pressSequentially("My plain text");
        await page.waitForTimeout(150);
        assert.equal(
          await page.evaluate(
            () =>
              window.messages.filter((m) => m.action === "write").at(-1).text,
          ),
          "My plain text",
        );
        assert(!errors.length);
      }
    }
  } finally {
    await browser.close();
    fs.rmSync(".test.html", { force: true });
  }
})();
