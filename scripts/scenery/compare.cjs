// Run with STREET=1 for the neighbourhood pass (Vite port 5158), otherwise 5162.
// BEFORE=1 captures the matching baseline on port 5161.
const { chromium } = require("playwright");
const fs = require("node:fs");
const maps = Object.keys(
  require("../../apps/web/src/range/maps/finishes.json"),
);
const views = [
  [0, -16, 0, 0.175],
  [-4.3, -21, -0.37, 0.28],
];
const street = process.env.STREET;
const streetViews = {
  dam: [[3,-40,.54,.35],[-9,-3,1.51,-.47]],
  basin: [[-9.7,-9.6,1.57,-.66],[-9.4,-12,1.31,-.34]],
  jungle: [
    [-6.2, -11, 1.52, 0.15],
    [-8.42, -3.35, 1.08, 0.11],
  ],
  eclipse: [
    [0, 3, 0, 0.49],
    [3.1, -13, -0.23, 0.46],
  ],
  foundry: views,
  atoll: [
    [-5.48, -8.32, 1.12, 0.09],
    [-7.55, -12.53, 1.74, 0.19],
  ],
  quay: [
    [-6, 1, 2.77, 0.16],
    [6, 2, -2.62, 0.16],
  ],
  matsuri: [
    [-5.4, -8.55, 1.28, 0.12],
    [-7.7, -6.32, 1.62, 0.14],
  ],
};
const dir =
  process.env.CAPTURE_DIR ||
  (street ? "output/tour/" : "output/facade/") +
    (process.env.BEFORE ? "before" : "after");
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-webgl"],
  });
  fs.mkdirSync(dir, { recursive: true });
  try {
    for (const map of process.argv.length > 2
      ? process.argv.slice(2)
      : street
        ? Object.keys(streetViews)
        : maps) {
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
        await page.addInitScript((fov) => {
          localStorage.setItem("hyperstrike.range.quality", "HIGH");
          localStorage.setItem("hyperstrike.range.fov", fov);
        }, street && (map === "dam" || map === "basin") ? "90" : "76");
        await page.goto(
          "http://127.0.0.1:" +
            (process.env.BEFORE ? 5161 : street ? 5158 : 5162) +
            "/?map=" +
            (map === "quay" ? "matsuri" : map === "basin" ? "jungle" : map),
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
        for (const [i, view] of (street ? streetViews[map] : views).entries()) {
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
