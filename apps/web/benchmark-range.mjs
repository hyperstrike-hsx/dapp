// Run against a local Vite server. Like bake-probes.mjs, this uses Playwright
// from the tooling environment. Leave the game and other GPU workloads closed.
import { readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";

const { chromium } = createRequire(import.meta.url)("playwright");
const origin = new URL(process.env.RANGE_URL || "http://127.0.0.1:5147").origin;
const all = (await readdir(new URL("./public/maps/", import.meta.url)))
  .filter((f) => f.endsWith(".jpg"))
  .map((f) => f.slice(0, -4));
const ids = process.argv.length > 2 ? process.argv.slice(2) : all;
if (ids.some((id) => !all.includes(id))) throw new Error("Unknown range ID");
const presets = process.env.PRESET ? [process.env.PRESET] : ["HIGH", "PERFORMANCE"];
for (const preset of presets) {
  if (!["HIGH", "PERFORMANCE"].includes(preset)) throw new Error("Use HIGH or PERFORMANCE");
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-webgl", "--disable-frame-rate-limit", "--disable-gpu-vsync"],
  });
  try {
    for (const map of ids) {
      const page = await browser.newPage({ viewport: { width: 1512, height: 982 }, deviceScaleFactor: 2 });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (msg) => {
        if (/shader error|INVALID_|GL_INVALID|compile error|rejected:/i.test(msg.text()))
          errors.push(msg.text().slice(-300));
      });
      // Keep tests offline, including any stray shot that hits a paper market.
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        return url.origin === origin && !url.pathname.startsWith("/v1") ? route.continue() : route.abort();
      });
      await page.routeWebSocket("**/*", () => {});
      const watchdog = setTimeout(() => void page.close(), 90000);
      try {
        await page.goto(origin + "/?map=" + map + (preset === "HIGH" ? "" : "&lean=0&touch=1"));
        const start = performance.now();
        await page.locator(".range-toggle:visible,.tab-range:visible").first().click();
        const deploy = page.locator(".range-enter:visible").first();
        await deploy.waitFor({ timeout: 45000 });
        const entryMs = Math.round(performance.now() - start);
        await deploy.click();
        await page.waitForTimeout(80);
        const metrics = await page.evaluate(async (preset) => {
          const r = window.__hsRange;
          if (!r) throw new Error("The dev server is required");
          if (r.composer.passes[1].enabled !== (preset === "HIGH")) throw new Error("Preset mismatch");
          const gl = r.renderer.getContext(),
            ext = gl.getExtension("WEBGL_debug_renderer_info");
          const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unavailable";
          const lamp = r.scene.getObjectByName("Task light");
          const target = lamp.localToWorld(lamp.position.clone().set(0, 0.162, 0));
          const effects = r.scene.getObjectByName("Combustion, discharge and spills");
          const blockedLanes = r.blockedLanes();
          const start = performance.now(),
            intervals = [],
            shots = [];
          let last = start,
            next = start,
            activeFrames = 0;
          const frames = preset === "HIGH" ? 280 : 600;
          const width = gl.drawingBufferWidth;
          for (let i = 0; i < frames; i++) {
            const t = Math.max(0, i / frames - 0.25);
            if (!t) {
              const x = -2.84,
                z = 5.1;
              r.view(
                x,
                z,
                Math.atan2(x - target.x, z - target.z),
                Math.atan2(target.y - r.camera.position.y, Math.hypot(x - target.x, z - target.z)),
              );
            } else r.view(Math.sin(t * 15), 6 - t * 26, Math.sin(t * 19) * 1.8, 0.22 * Math.sin(t * 62) - 0.18);
            if (i > 2 && performance.now() >= next && shots.length < 30) {
              const at = performance.now();
              r.shoot();
              shots.push(performance.now() - at);
              next = at + 100;
            }
            await new Promise(requestAnimationFrame);
            const now = performance.now();
            intervals.push(now - last);
            last = now;
            if (effects.visible) activeFrames++;
          }
          const budget = 1000 / (preset === "HIGH" ? 60 : 120);
          const quantile = (ms, q) => Number(ms.sort((a, b) => a - b)[Math.floor(ms.length * q)].toFixed(2));
          return {
            gpu,
            width,
            height: gl.drawingBufferHeight,
            frames,
            shots: shots.length,
            activeFrames,
            fps: Math.round((frames * 1000) / (last - start)),
            p50: quantile(intervals, 0.5),
            p95: quantile(intervals, 0.95),
            p99: quantile(intervals, 0.99),
            worst: Math.round(Math.max(...intervals)),
            overBudget: intervals.filter((d) => d > budget).length,
            shotP95: quantile(shots, 0.95),
            solid: r.hasSolids(),
            blockedLanes,
            failedLamp: !!lamp.userData.failed,
            lost: gl.isContextLost(),
            error: gl.getError(),
          };
        }, preset);
        console.log(JSON.stringify({ preset, map, entryMs, ...metrics, errors }));
        if (
          errors.length ||
          metrics.lost ||
          metrics.error ||
          !metrics.solid ||
          metrics.blockedLanes.length ||
          !metrics.failedLamp ||
          !metrics.activeFrames
        )
          process.exitCode = 1;
      } catch (error) {
        console.error(JSON.stringify({ preset, map, reason: error.message, errors }));
        process.exitCode = 1;
      } finally {
        clearTimeout(watchdog);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}
