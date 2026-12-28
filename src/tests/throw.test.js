const { chromium } = require("playwright-core"),
  fs = require("fs"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const tmp = ".throw-test.html";
  try {
    for (const local of [false, true]) {
      const script = fs.readFileSync("dist/view.js", "utf8");
      const html = fs
        .readFileSync("src/view.html", "utf8")
        .replaceAll("NONCE", "abcd1234567890")
        .replace(
          'src="VIEW_JS">',
          () =>
            ">window.acquireVsCodeApi=()=>({postMessage(){},getState(){},setState(){}});" +
            script,
        );
      fs.writeFileSync(tmp, html);
      const page = await browser.newPage({
        viewport: { width: 780, height: 680 },
      });
      await page.goto("file://" + process.cwd() + "/" + tmp);
      const result = await page.evaluate(async (local) => {
        const c = document.querySelector("canvas"),
          ctx = c.getContext("2d");
        let hub,
          r = 0;
        const arc = ctx.arc.bind(ctx),
          clear = ctx.clearRect.bind(ctx);
        ctx.clearRect = (...args) => {
          r = 0;
          clear(...args);
        };
        ctx.arc = (x, y, radius, ...args) => {
          if (radius > r) {
            hub = { x, y };
            r = radius;
          }
          arc(x, y, radius, ...args);
        };
        const nodes = Array.from({ length: 12 }, (_, i) => ({
          id: "test" + i,
          label: "test" + i,
          kind: "note",
        }));
        const edges = nodes
          .slice(1, 9)
          .map((n) => ({ source: nodes[0].id, target: n.id }));
        window.postMessage(
          { nodes, edges, focus: local ? "test0" : undefined },
          "*",
        );
        const wait = (t) => new Promise((res) => setTimeout(res, t));
        await wait(2400);
        c.setPointerCapture = () => {};
        const { x, y } = hub;
        function send(type, dx, t) {
          const e = new PointerEvent(type, {
            clientX: x + dx,
            clientY: y,
            pointerId: 1,
          });
          Object.defineProperty(e, "timeStamp", { value: t });
          c.dispatchEvent(e);
        }
        send("pointerdown", 0, 0);
        for (let i = 1; i <= 6; i++) {
          await wait(16);
          send("pointermove", i * 12, i * 16);
        }
        send("pointerup", 72, 97);
        const start = performance.now(),
          dist = [];
        for (const t of [50, 100, 150, 200, 250, 300, 400, 550, 800]) {
          await wait(Math.max(0, t - performance.now() + start));
          dist.push(Math.round(hub.x - x - 72));
        }
        return dist;
      }, local);
      console.log(local ? "Local" : "All files", result);
      {
        assert(result[2] > 25);
        assert(result[3] > result[1]);
      }
      await page.close();
    }
  } finally {
    await browser.close();
    fs.rmSync(tmp, { force: true });
  }
})();
