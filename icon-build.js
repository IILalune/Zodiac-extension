const { chromium } = require("playwright-core");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 512, height: 512 },
    });
    await page.goto("file://" + process.cwd() + "/media/zodiac.svg");
    await page.screenshot({ path: "media/zodiac.png", omitBackground: true });
  } finally {
    await browser.close();
  }
})();
