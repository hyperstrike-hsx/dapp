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
    for (const id of process.argv.length > 2
      ? process.argv.slice(2)
      : Object.keys(require("../../apps/web/src/range/maps/finishes.json"))) {
      const page = await browser.newPage();
      await page.route("**/*", (r) =>
        new URL(r.request().url()).hostname === "127.0.0.1"
          ? r.continue()
          : r.abort(),
      );
      page.on("console", (m) => {
        if (m.text().startsWith("special attributes")) console.log(m.text());
      });
      await page.goto(
        `http://127.0.0.1:${process.env.PORT || 5158}/src/range/kit.ts`,
      );
      const items = await page.evaluate(
        async ([id, forms]) => {
          const T = await import("/node_modules/.vite/deps/three.js");
          const { loadMap } = await import("/src/range/maps/index.ts");
          const buildMap = await loadMap(id);
          const items = {};
          window.__captureSection = (key, g) => {
            if (items[key] || forms !== key.includes("/")) return;
            if (
              !g.attributes.uv ||
              Object.keys(g.attributes).some(
                (a) => !["position", "normal", "uv", "color"].includes(a),
              )
            ) {
              console.log("special attributes", key, Object.keys(g.attributes));
              return;
            }
            items[key] = {
              c: g.attributes.color
                ? Array.from(g.attributes.color.array)
                : undefined,
              p: Array.from(g.attributes.position.array),
              uv: Array.from(g.attributes.uv.array),
              i: g.index ? Array.from(g.index.array) : [],
              groups: g.groups,
            };
          };
          const scene = new T.Scene(),
            renderer = new T.WebGLRenderer(),
            loadingManager = new T.LoadingManager();
          for (const quality of forms ? ["HIGH", "PERFORMANCE"] : ["HIGH"])
            buildMap({
              scene,
              renderer,
              loadingManager,
              quality,
              cue: () => {},
              blocked: () => false,
            });
          return items;
        },
        [id, !!process.env.FORMS],
      );
      maps[id] = Object.keys(items);
      Object.assign(parts, items);
      console.log(id, maps[id].length);
      await page.close();
    }
    if (process.env.MERGE) {
      const current = JSON.parse(fs.readFileSync("output/forms.json", "utf8"));
      for (const [name, keys] of Object.entries(current.maps))
        if (!maps[name]) {
          maps[name] = keys;
          for (const key of keys) parts[key] = current.parts[key];
        }
    }
    fs.writeFileSync(
      process.env.FORMS ? "output/forms.json" : "output/sections.json",
      JSON.stringify({ parts, maps }),
    );
  } finally {
    await browser.close();
  }
})();
