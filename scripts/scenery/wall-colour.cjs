// Bake native wall colour at 4096 texels with the same UV origin and seeds
// as the live normal/height shaders. No source images or resampling.
const { chromium } = require("playwright");
const fs = require("node:fs");
(async () => {
  const dir = "apps/web/public/scenery/walls";
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-webgl"],
  });
  try {
    const page = await browser.newPage();
    page.on("console", (m) => {
      if (m.type() === "error") console.error(m.text().slice(-300));
    });
    await page.route("**/*", (r) =>
      new URL(r.request().url()).hostname === "127.0.0.1"
        ? r.continue()
        : r.abort(),
    );
    await page.routeWebSocket("**/*", () => {});
    await page.route("**/save-wall/*", async (r) => {
      const name = new URL(r.request().url()).pathname.split("/").pop();
      if (!/^[a-zA-Z]+$/.test(name)) throw Error(name);
      const bytes = r.request().postDataBuffer();
      if (bytes.toString("ascii", 8, 12) !== "WEBP" || bytes.length < 20000)
        throw Error("Bad output " + name);
      fs.writeFileSync(dir + "/" + name + ".webp", bytes);
      console.log(name, bytes.length);
      await r.fulfill({ status: 200, body: "ok" });
    });
    await page.goto("http://127.0.0.1:5158/src/range/kit.ts");
    await page.evaluate(async (selected) => {
      const T = await import("/node_modules/.vite/deps/three.js");
      const { WALLS, createWalls } = await import("/src/range/walls.ts");
      const r = new T.WebGLRenderer();
      const n = 4096,
        screen = document.createElement("canvas");
      screen.width = screen.height = n;
      const ctx = screen.getContext("2d"),
        image = ctx.createImageData(n, n);
      const target = new T.WebGLRenderTarget(n, n, {
        colorSpace: T.SRGBColorSpace,
        depthBuffer: false,
      });
      const draw = r.render.bind(r);
      r.render = (scene, camera) => {
        const u = scene.children[0].material.uniforms;
        if (u.uMode.value !== 0) return;
        u.uTexel.value = 1 / n;
        r.setRenderTarget(target);
        draw(scene, camera);
        r.readRenderTargetPixels(
          target,
          0,
          0,
          n,
          n,
          new Uint8Array(image.data.buffer),
        );
        ctx.putImageData(image, 0, 0);
      };
      const temp = [];
      const wall = createWalls(r, {
        high: false,
        anisotropy: 1,
        track: (o) => {
          if (o.isWebGLRenderTarget) temp.push(o);
          return o;
        },
      });
      for (const id of selected.length ? selected : Object.keys(WALLS)) {
        WALLS[id].size = 512;
        wall(id);
        const blob = await new Promise((resolve) =>
          screen.toBlob(resolve, "image/webp", 0.94),
        );
        if (
          !blob ||
          !(await fetch("/save-wall/" + id, { method: "POST", body: blob })).ok
        )
          throw Error(id);
        temp.splice(0).forEach((o) => o.dispose());
      }
      target.dispose();
      r.dispose();
    }, process.argv.slice(2));
  } finally {
    await browser.close();
  }
})();
