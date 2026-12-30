// Fixed views for contact review. Run from repository root with Vite on port 5158.
const { chromium } = require("playwright");
const fs = require("node:fs");
const maps = Object.keys(
  require("../../apps/web/src/range/maps/finishes.json"),
);
const views = [
  [0, -16, 0, 0.175],
  [-4.3, -21, -0.37, 0.28],
];
const dir = "output/facade/" + (process.env.BEFORE ? "before" : "after");
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-webgl"],
  });
  fs.mkdirSync(dir, { recursive: true });
  try {
    for (const map of process.argv.length > 2 ? process.argv.slice(2) : maps) {
      const phone = !!process.env.TOUCH;
      const page = await browser.newPage({
        viewport: { width: 1280, height: 720 },
        isMobile: phone,
        hasTouch: phone,
        deviceScaleFactor: 1,
      });
      try {
        page.on("pageerror", (e) => console.log("error", map, e.message));
        page.on("console", (m) => {
          if (
            /GL_INVALID|shader error|interrupted|Cannot read|GL ERROR|fallback|unavailable/i.test(
              m.text(),
            )
          )
            console.log(map, m.text().slice(-300));
        });
        await page.route("**/*", (r) =>
          new URL(r.request().url()).hostname === "127.0.0.1"
            ? r.continue()
            : r.abort(),
        );
        await page.routeWebSocket("**/*", () => {});
        await page.addInitScript(() => {
          localStorage.setItem("hyperstrike.range.quality", "HIGH");
          localStorage.setItem("hyperstrike.range.fov", "76");
        });
        await page.goto(
          "http://127.0.0.1:" +
            (process.env.BEFORE ? 5161 : 5162) +
            "/?map=" +
            map,
        );
        const start = page.locator(".arrival button.range-enter");
        await start.waitFor({ timeout: 75000 });
        if (phone) await start.tap();
        else await start.click();
        await page.waitForTimeout(1400);
        await page.addStyleTag({
          content:
            "body * {visibility:hidden!important} canvas {visibility:visible!important}",
        });
        for (const [i, view] of views.entries()) {
          await page.evaluate((a) => window.__hsRange.view(...a), view);
          await page.waitForTimeout(430);
          await page.screenshot({
            path: dir + "/" + map + i + ".jpg",
            quality: 92,
          });
        }
        console.log(map, "captured");
      } catch (e) {
        console.error(map, e.message);
        process.exitCode = 1;
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})();
