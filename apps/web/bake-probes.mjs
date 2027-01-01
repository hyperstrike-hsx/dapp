// Run against the local Vite dev server with Playwright available. Bake the same
// 256px two-bounce lighting as live capture, including HDR highlights and all mips.
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = fileURLToPath(new URL("./public/", import.meta.url));
const dir = process.env.PROBE_OUTPUT || root + "probes/";
const origin = new URL(process.env.RANGE_URL || "http://127.0.0.1:1337").origin;
const maps = (await readdir(root + "maps/")).filter((file) => file.endsWith(".webp")).map((file) => file.slice(0, -5));
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const map of process.argv.length > 2 ? process.argv.slice(2) : maps) {
    if (!maps.includes(map)) throw new Error(map);
    const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (/shader error|INVALID_|GL_INVALID|compile error/i.test(m.text())) errors.push(m.text());
    });
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      return url.origin === origin && !url.pathname.startsWith("/v1") ? route.continue() : route.abort();
    });
    await page.routeWebSocket("**/*", () => {});
    await page.goto(origin + "/?map=" + map + "&liveProbe=1&lean=0&touch=0");
    await page.locator(".range-toggle:visible,.tab-range:visible").first().click();
    await page.locator(".range-enter:visible").first().waitFor({ timeout: 90000 });
    const bytes = await page.evaluate(() => {
      const { renderer, scene, composer } = window.__hsRange;
      const target = scene.environment.renderTarget;
      if (!composer.passes[1].enabled || !target || target.width !== 768 || target.height !== 1024)
        throw Error("Invalid probe " + target?.width + "x" + target?.height);
      const data = new Uint16Array(target.width * target.height * 4);
      renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, data);
      if (!data.some((n, i) => n && i % 4 !== 3) || renderer.getContext().isContextLost()) throw Error("Empty probe");
      // Delta-code adjacent half floats, split into byte planes. Lossless, even in the HDR range.
      const planes = new Uint8Array(data.byteLength);
      for (let i = 0; i < data.length; i++) {
        const d = data[i] - (i < 4 ? 0 : data[i - 4]);
        planes[i] = d;
        planes[i + data.length] = d >> 8;
      }
      let raw = "";
      for (let i = 0; i < planes.length; i += 32768) raw += String.fromCharCode(...planes.subarray(i, i + 32768));
      return btoa(raw);
    });
    if (errors.length) throw Error(errors.join("\n"));
    const packed = gzipSync(Buffer.from(bytes, "base64"), { level: 6 });
    await writeFile(dir + "/" + map + ".bin", packed);
    console.log(map, packed.length);
    await page.close();
  }
} finally {
  await browser.close();
}
