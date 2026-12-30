// Fixed views for contact review. Run from repository root with Vite on port 5158.
const { chromium } = require("playwright");
const fs = require("node:fs");
const maps = Object.keys(
  require("../../apps/web/src/range/maps/finishes.json"),
);
const closeups = {
  courtyard: [[-5.8, 5.3, 1.57, -0.38]],
  piazza: [[-7.3, -21.87, 1.57, -0.36]],
  bazaar: [
    [-7, -13.85, 1.57, -0.36],
    [7.94, -24.4, -1.02, -0.79],
    [-7, -19.2, 1.57, -0.45],
    [7.35, -15.22, -1.57, -0.36],
  ],
};
const views = [
  [-3, 5, 0.79, -0.12],
  [3, 4, -0.92, -0.13],
  [-3, -14, 2.4, -0.09],
  [3, -16, -2.36, -0.1],
  [0, -17, 0.02, 0.28],
];
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-webgl"],
  });
  fs.mkdirSync("output/walk", { recursive: true });
  try {
    for (const map of process.argv.length > 2 ? process.argv.slice(2) : maps) {
      const phone = !!process.env.TOUCH;
      const page = await browser.newPage({
        viewport: { width: 840, height: 500 },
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
        await page.goto("http://127.0.0.1:5158/?map=" + map);
        const start = page.locator(".arrival button.range-enter");
        await start.waitFor({ timeout: 75000 });
        if (phone) await start.tap();
        else await start.click();
        await page.waitForTimeout(1400);
        await page.addStyleTag({
          content:
            "body * {visibility:hidden!important} canvas {visibility:visible!important}",
        });
        for (const [i, view] of (process.env.CLOSEUPS
          ? closeups[map]
          : views
        ).entries()) {
          await page.evaluate((a) => window.__hsRange.view(...a), view);
          await page.waitForTimeout(430);
          await page.screenshot({
            path:
              "output/walk/" +
              map +
              (process.env.CLOSEUPS ? "detail" : "") +
              i +
              ".jpg",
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
