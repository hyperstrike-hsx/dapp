// Run against the local Vite preview. Capture fixed cross sections before
// placement and material batching. The build machine needs Playwright.
const { chromium } = require("playwright");
const fs = require("node:fs");
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-webgl"],
  });
  const parts = {},
    maps = {};
  try {
    for (const id of Object.keys(
      require("../../apps/web/src/range/maps/finishes.json"),
    )) {
      const page = await browser.newPage();
      await page.route("**/*", (r) =>
        new URL(r.request().url()).hostname === "127.0.0.1"
          ? r.continue()
          : r.abort(),
      );
      await page.goto("http://127.0.0.1:5158/src/range/kit.ts");
      const items = await page.evaluate(async (id) => {
        const T = await import("/node_modules/.vite/deps/three.js");
        const { buildMap } = await import("/src/range/maps/index.ts");
        const items = {};
        window.__captureSection = (key, g) => {
          if (items[key]) return;
          items[key] = {
            p: Array.from(g.attributes.position.array),
            uv: Array.from(g.attributes.uv.array),
            i: g.index ? Array.from(g.index.array) : [],
            groups: g.groups,
          };
        };
        const scene = new T.Scene(),
          renderer = new T.WebGLRenderer(),
          loadingManager = new T.LoadingManager();
        buildMap(id, {
          scene,
          renderer,
          loadingManager,
          quality: "HIGH",
          cue: () => {},
          blocked: () => false,
        });
        return items;
      }, id);
      maps[id] = Object.keys(items);
      Object.assign(parts, items);
      console.log(id, maps[id].length);
      await page.close();
    }
    fs.writeFileSync("output/sections.json", JSON.stringify({ parts, maps }));
  } finally {
    await browser.close();
  }
})();
