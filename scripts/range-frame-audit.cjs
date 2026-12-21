// From repo root, with the web Vite dev server on loopback and Playwright installed:
// node scripts/range-frame-audit.cjs [perf] [canal foundry ...]
// Uncapped Chrome tests throughput. Set HS_RANGE_PACED=1 for Chrome's default frame scheduling.
// Performance uses the touch default with full desktop assets. Block network and order APIs.
const { chromium } = require("playwright");
const port = Number(process.env.HS_RANGE_PORT || 5147);
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args:
      process.env.HS_RANGE_PACED === "1"
        ? ["--enable-webgl"]
        : [
            "--enable-webgl",
            "--disable-frame-rate-limit",
            "--disable-gpu-vsync",
          ],
  });
  try {
    const fs = require("fs");
    const list = process.argv.slice(2);
    const lean = list[0] === "perf";
    if (lean) list.shift();

    for (const map of list.length
      ? list
      : fs
          .readdirSync("apps/web/public/maps")
          .filter((x) => x.endsWith(".jpg"))
          .map((x) => x.split(".")[0])) {
      const p = await browser.newPage({
        viewport: { width: 1440, height: 880 },
        deviceScaleFactor: 1,
      });
      try {
        p.setDefaultTimeout(40000);
        let errors = 0;
        p.on("pageerror", (e) => {
          errors++;
          console.error(map, e.stack?.slice(0, 600));
        });
        p.on("console", (m) => {
          if (
            /shader error|INVALID_|GL_INVALID|compile error|is not a function|rejected:|THREE.BufferGeometryUtils|THREE.WebGLProgram/i.test(
              m.text(),
            ) &&
            errors++ < 2
          )
            console.error(map, m.text().slice(-1100));
        });
        await p.route("**/*", (r) => {
          const u = new URL(r.request().url());
          if (u.hostname != "127.0.0.1" || u.pathname.startsWith("/v1"))
            return r.abort();
          return r.continue();
        });
        await p.routeWebSocket("**/*", (s) => {});
        await p.goto(
          "http://127.0.0.1:" +
            port +
            "/?map=" +
            map +
            (lean ? "&lean=0&touch=1" : ""),
        );
        const start = Date.now();
        await p
          .locator(".range-toggle:visible,.tab-range:visible")
          .first()
          .click();
        await p.locator(".range-enter:visible").first().waitFor();
        const elapsed = Date.now() - start;
        await p.locator(".range-enter:visible").first().click();
        await p.waitForTimeout(300);

        const guard = setTimeout(() => {
          console.error("STALLED", map);
          browser.close().finally(() => process.exit(2));
        }, 18000);
        const data = await p
          .evaluate(
            async ({ map, lean, paced }) => {
              const r = window.__hsRange;
              const T = await import(
                performance
                  .getEntriesByType("resource")
                  .find((e) => e.name.includes("deps/three.js")).name
              );
              const targets = r.range.shootable.filter(
                (o) => o.userData.fragile && o.count && o.visible,
              );
              const mesh =
                targets.find((o) => o.name.includes(" / ")) ?? targets[0];
              const count = mesh?.count;
              const pt = new T.Vector3(),
                m = new T.Matrix4();
              if (mesh) {
                mesh.getMatrixAt(0, m);
                mesh.geometry.computeBoundingBox();
                mesh.geometry.boundingBox
                  .getCenter(pt)
                  .applyMatrix4(m.premultiply(mesh.matrixWorld));
              }
              const intervals = [];
              const begin = r.renderer.info.programs.length;
              let old = 0;
              const len = lean ? 540 : 330;
              for (let i = 0; i < len; i++) {
                await new Promise(requestAnimationFrame);
                const now = performance.now();
                if (old) intervals.push(+(now - old).toFixed(2));
                old = now;
                const t = i / len;
                if (map === "canal" && t < 0.14)
                  r.view(-9.55, 2, Math.PI / 2, -0.63);
                else if (mesh && t < 0.26)
                  r.view(pt.x, pt.z + 1.6, 0, Math.atan2(pt.y - 1.62, 1.6));
                else {
                  const k = (t - 0.26) / 0.74;
                  r.view(
                    Math.sin(k * 8) * 3,
                    7 - k * 23,
                    k * 9,
                    -0.22 + 0.28 * Math.sin(k * 10),
                  );
                }
                if (i === 5) r.hold(true);
              }
              r.hold(false);
              const sorted = intervals.slice().sort((a, b) => a - b),
                q = (x) => sorted[Math.floor((len - 2) * x)];
              return {
                width: r.renderer.domElement.width,
                height: r.renderer.domElement.height,
                mesh: mesh?.name,
                removed: mesh ? count - mesh.count : 0,
                mean: +(
                  intervals.reduce((x, y) => x + y, 0) / intervals.length
                ).toFixed(3),
                compiled: r.renderer.info.programs.length - begin,
                median: q(0.5),
                p95: q(0.95),
                p99: q(0.99),
                max: q(1),
                worstFrame: intervals.indexOf(q(1)) + 1,
                misses: intervals.filter((x) => x > 1000 / (lean ? 120 : 60))
                  .length,
                ...(paced
                  ? { over25: intervals.filter((x) => x > 25).length }
                  : {}),
                frames: intervals.length,
              };
            },
            { map, lean, paced: process.env.HS_RANGE_PACED === "1" },
          )
          .finally(() => clearTimeout(guard));
        if (errors) process.exitCode = 1;
        console.log(
          JSON.stringify({
            map,
            mode: lean ? "Performance" : "High",
            elapsed,
            errors,
            ...data,
          }),
        );
      } catch (e) {
        process.exitCode = 1;
        console.error("FAILED", map, e.message.slice(0, 240));
      } finally {
        await p.close();
      }
    }
  } finally {
    await browser.close();
  }
})();
