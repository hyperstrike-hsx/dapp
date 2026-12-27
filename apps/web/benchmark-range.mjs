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
// FIRE_STRESS=1 adds a controlled chain reaction to each map and holds
// the trigger through a reload. The fixture exists only in dev builds.
const stress = process.env.FIRE_STRESS === "1";
const track = process.env.TRACK_WILDLIFE === "1";
// Combined runs measure wildlife after the full destruction and traversal pass.
const wildlife = track || process.env.WILDLIFE === "1";
// Fast offline smoke test for scene edits, independent of GPU timing.
const sightlines = process.env.SIGHTLINES === "1";
// A visual or physics regression should always fail the run. Make timing
// failures opt-in because shared CI machines vary in available GPU capacity.
const checkBudget = process.env.FRAME_BUDGET === "1";
const presets = process.env.PRESET
  ? [process.env.PRESET]
  : ["HIGH", "PERFORMANCE"];
for (const preset of presets) {
  if (!["HIGH", "PERFORMANCE"].includes(preset))
    throw new Error("Use HIGH or PERFORMANCE");
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: [
      "--enable-webgl",
      "--disable-frame-rate-limit",
      "--disable-gpu-vsync",
    ],
  });
  try {
    for (const map of ids) {
      const page = await browser.newPage({
        viewport: sightlines
          ? { width: 1024, height: 690 }
          : stress || track
            ? { width: 1440, height: 880 }
            : { width: 1512, height: 982 },
        deviceScaleFactor: stress || track || sightlines ? 1 : 2,
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (msg) => {
        if (
          /Wildlife build failed|shader error|INVALID_|GL_INVALID|compile error|rejected:/i.test(
            msg.text(),
          )
        )
          errors.push(msg.text().slice(-300));
      });
      // Keep tests offline, including any stray shot that hits a paper market.
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        return url.origin === origin && !url.pathname.startsWith("/v1")
          ? route.continue()
          : route.abort();
      });
      await page.routeWebSocket("**/*", () => {});
      const watchdog = setTimeout(() => void page.close(), 90000);
      try {
        await page.goto(
          origin +
            "/?map=" +
            map +
            (wildlife && process.env.STUDY
              ? "&animal=" + encodeURIComponent(process.env.STUDY)
              : "") +
            (stress ? "&fireStress=1" : "") +
            (preset === "HIGH" ? "" : "&lean=0&touch=1"),
        );
        const start = performance.now();
        await page
          .locator(".range-toggle:visible,.tab-range:visible")
          .first()
          .click();
        const deploy = page.locator(".range-enter:visible").first();
        await deploy.waitFor({ timeout: 45000 });
        const entryMs = Math.round(performance.now() - start);
        await deploy.click();
        await page.waitForTimeout(80);
        if (wildlife) {
          await page.waitForFunction(
            () => {
              const group =
                window.__hsRange?.scene.getObjectByName("Range wildlife");
              return (
                group &&
                group.children.length === group.userData.expected &&
                group.children.every((a) => a.userData.at?.lengthSq() > 0)
              );
            },
            null,
            { timeout: 25000 },
          );
          const residents = await page.evaluate(() => {
            const r = window.__hsRange;
            const group = r.scene.getObjectByName("Range wildlife");
            return group.children.map((a) => [
              a.name,
              ...a.userData.at.toArray(),
            ]);
          });
          if (
            process.env.STUDY &&
            residents[0][0] !== "Wildlife / " + process.env.STUDY
          )
            throw Error("Requested animal did not spawn");
          await page.waitForFunction(
            (initial) => {
              const group =
                window.__hsRange.scene.getObjectByName("Range wildlife");
              return group.children.every((a, i) => {
                const p = a.userData.at;
                const distance = Math.hypot(
                  p.x - initial[i][1],
                  p.z - initial[i][3],
                );
                return Number.isFinite(distance) && distance > 0.003;
              });
            },
            residents,
            { timeout: 10000 },
          );
          console.log(JSON.stringify({ map, residents }));
        }
        async function followWildlife() {
          // A fast turn can miss an animal entirely. Keep one resident at
          // a time centred while its gait, coat, shadows and room stay live.
          const results = await page.evaluate(async (preset) => {
            const r = window.__hsRange;
            const actors = r.scene.getObjectByName("Range wildlife").children;
            const budget = 1000 / (preset === "HIGH" ? 60 : 120);
            const rows = [];
            for (const actor of actors) {
              const base = actor.getObjectByName("base");
              const shells = actor.getObjectByName("shells");
              const after = base.onAfterRender;
              let submitted = false;
              base.onAfterRender = function (...args) {
                if (args[2] === r.camera) submitted = true;
                after.apply(this, args);
              };
              const side = actor.userData.at.x < 0 ? 1 : -1;
              const intervals = [];
              let drawn = 0,
                coated = 0;
              const start = performance.now();
              let previous = start;
              while (previous - start < 3000) {
                const u = (previous - start) / 3000;
                const p = actor.userData.at;
                const d = 2.8 + 1.2 * Math.cos(2 * Math.PI * u);
                const x = side * d;
                r.view(
                  p.x + x,
                  p.z,
                  (Math.sign(x) * Math.PI) / 2,
                  Math.atan2(p.y + 0.26 - r.camera.position.y, d),
                );
                submitted = false;
                await new Promise(requestAnimationFrame);
                const now = performance.now();
                intervals.push(now - previous);
                previous = now;
                if (submitted) drawn++;
                if (submitted && shells.visible) coated++;
              }
              base.onAfterRender = after;
              intervals.sort((a, b) => a - b);
              const frames = intervals.length;
              rows.push({
                animal: actor.name,
                frames,
                drawn,
                coated,
                fps: +((1000 * frames) / (previous - start)).toFixed(1),
                p95: +intervals[Math.floor((frames - 1) * 0.95)].toFixed(2),
                worst: +intervals.at(-1).toFixed(2),
                overBudget: intervals.filter((d) => d > budget).length,
              });
            }
            return rows;
          }, preset);
          console.log(
            JSON.stringify({ preset, map, entryMs, results, errors }),
          );
          if (
            !results.length ||
            errors.length ||
            results.some(
              (r) => r.drawn < r.frames * 0.95 || (checkBudget && r.overBudget),
            )
          )
            process.exitCode = 1;
        }
        if (track && !stress) {
          await followWildlife();
          continue;
        }
        if (sightlines) {
          const result = await page.evaluate((preset) => {
            const r = window.__hsRange;
            if (!r || r.composer.passes[1].enabled !== (preset === "HIGH"))
              throw Error("Missing range or wrong preset");
            const blocked = r.blockedLanes(),
              stations = r.stationSightlines();
            const devices = [
              "Spotting scope",
              "Audio monitor",
              "Finish bench",
            ].filter((name) =>
              r.scene
                .getObjectByName(name)
                ?.children.some((m) => m.userData.rangeAction),
            );
            const switches = new Set();
            r.scene.traverse((o) => {
              if (!o.parent?.userData.instrument && o.userData.rangeAction)
                switches.add(o.userData.rangeAction);
            });
            for (const action of switches) {
              action.use();
              action.use();
            }
            const d = r.drill;
            d.use();
            let hits = 0;
            for (let i = 0; i < 1400 && d.active(); i++) {
              d.update(0.016);
              if (d.target() && d.hit()) hits++;
            }
            return {
              blocked,
              stations,
              devices,
              switches: switches.size,
              hits,
              solid: r.hasSolids(),
            };
          }, preset);
          // A single invalid HDR sample in the shuttle exhaust can turn
          // into a screen-sized black block after bloom. Track a moving
          // silhouette on both presets. Keep readbacks out of timing runs.
          if (map === "eclipse") {
            await page.evaluate(async () => {
              const { scene, renderer, composer, view, camera } =
                window.__hsRange;
              const ship = scene.getObjectByName("Orbital tender");
              const bloom = composer.passes.find(
                (pass) => pass.renderTargetsHorizontal,
              );
              const glow = bloom.renderTargetsHorizontal[0];
              const gl = renderer.getContext();
              const data = new Float32Array(4 * glow.width * glow.height);
              if (
                !ship?.visible ||
                !ship.children.some((o) => o.material?.transparent)
              )
                throw Error("Missing shuttle or exhaust");
              for (let frame = 0; frame < 48; frame++) {
                const { x, y, z } = ship.position;
                view(
                  0,
                  0,
                  Math.atan2(-x, -z),
                  Math.atan2(y - camera.position.y, Math.hypot(x, z)),
                );
                await new Promise(requestAnimationFrame);
                const before = renderer.getRenderTarget();
                try {
                  renderer.setRenderTarget(glow);
                  gl.readPixels(
                    0,
                    0,
                    glow.width,
                    glow.height,
                    gl.RGBA,
                    gl.FLOAT,
                    data,
                  );
                } finally {
                  renderer.setRenderTarget(before);
                }
                if (gl.getError() !== gl.NO_ERROR)
                  throw Error("Bloom readback failed");
                for (let i = 0; i < data.length; i++)
                  if (!Number.isFinite(data[i]))
                    throw Error("Invalid Eclipse bloom at frame " + frame);
              }
            });
          }
          await page.waitForTimeout(150);
          console.log(JSON.stringify({ preset, map, ...result, errors }));
          if (
            errors.length ||
            result.blocked.length ||
            result.stations.length ||
            result.devices.length !== 3 ||
            !result.solid ||
            result.hits !== 8 ||
            ([
              "atoll",
              "jungle",
              "cathedral",
              "hospital",
              "matsuri",
              "eclipse",
            ].includes(map) &&
              result.switches < 3)
          )
            process.exitCode = 1;
          continue;
        }
        if (stress) {
          const result = await page.evaluate(
            async ([preset, profile]) => {
              const r = window.__hsRange;
              if (
                !r?.fireState ||
                r.composer.passes[1].enabled !== (preset === "HIGH")
              )
                throw Error("Missing fire fixture or wrong preset");
              r.view(0, 7, 0, -0.17);
              await new Promise((resolve) => setTimeout(resolve, 500));
              const start = performance.now(),
                intervals = [];
              let previous = start,
                shot = r.lastShot(),
                shots = 0,
                peak = 0;
              // Optional host-side submission timing. A delayed JS call can
              // also mean the browser is waiting for GPU command space.
              const spans = {};
              const programs = r.renderer.info.programs.length;
              // Distinguish a delayed start of rendering from work inside
              // a frame. Chrome supplies these entries for stalls over 50 ms.
              const stalls = [];
              const observer =
                profile &&
                PerformanceObserver.supportedEntryTypes.includes(
                  "long-animation-frame",
                )
                  ? new PerformanceObserver((list) => {
                      for (const e of list.getEntries()) {
                        if (e.startTime < start) continue;
                        stalls.push({
                          elapsed: Math.round(e.startTime - start),
                          duration: Math.round(e.duration),
                          beforeRender: e.renderStart
                            ? Math.round(e.renderStart - e.startTime)
                            : null,
                          blocked: Math.round(e.blockingDuration),
                        });
                      }
                    })
                  : null;
              observer?.observe({ type: "long-animation-frame" });
              const restore = [];
              function measure(object, method, name) {
                const original = object[method];
                restore.push(() => {
                  object[method] = original;
                });
                object[method] = function (...args) {
                  const before = performance.now();
                  const value = original.apply(this, args);
                  spans[name] = (spans[name] ?? 0) + performance.now() - before;
                  return value;
                };
              }
              if (profile) {
                measure(r.arms, "update", "hands");
                measure(r.horde, "update", "horde");
                measure(r.range, "update", "mapUpdate");
                measure(r.range.reflection, "bake", "floorShade");
                measure(r.range.reflection, "render", "reflection");
                r.composer.passes.forEach((pass, index) =>
                  measure(pass, "render", "pass" + index),
                );
              }
              const slowest = [];
              function record(now) {
                if (!profile) return;
                const count = r.renderer.info.programs.length;
                const delta = now - previous;
                if (slowest.length < 3 || delta > slowest[2].ms) {
                  slowest.push({
                    elapsed: Math.round(now - start),
                    ms: +delta.toFixed(2),
                    newProgramsSinceStart: count - programs,
                    ...Object.fromEntries(
                      Object.entries(spans).map(([k, v]) => [k, +v.toFixed(2)]),
                    ),
                  });
                  slowest.sort((a, b) => b.ms - a.ms);
                  if (slowest.length > 3) slowest.pop();
                }
                for (const key in spans) spans[key] = 0;
              }
              r.ignite();
              r.hold(true);
              while (previous - start < 7600) {
                await new Promise(requestAnimationFrame);
                const now = performance.now();
                record(now);
                intervals.push(now - previous);
                previous = now;
                if (shot !== r.lastShot()) {
                  shots++;
                  shot = r.lastShot();
                }
                peak = Math.max(peak, r.fireState().burning);
              }
              r.hold(false);
              const remaining = r.fireState();
              // Traverse the spent scene separately. Include first turns, so an
              // on-demand shader compilation is visible in the worst interval.
              const budget = 1000 / (preset === "HIGH" ? 60 : 120);
              const run = [];
              const turn = previous;
              while (previous - turn < 2300) {
                const u = (previous - turn) / 2300;
                r.view(
                  Math.sin(u * 6.28),
                  7 - u * 16,
                  Math.sin(u * 6.28) * 2.1,
                  0.32 * Math.sin(u * 12.56),
                );
                await new Promise(requestAnimationFrame);
                const now = performance.now();
                record(now);
                run.push(now - previous);
                previous = now;
              }
              observer?.disconnect();
              for (const reset of restore) reset();
              run.sort((a, b) => a - b);
              intervals.sort((a, b) => a - b);
              const ms = (q) =>
                +intervals[Math.floor(q * (intervals.length - 1))].toFixed(2);
              const fps = (durations) =>
                +(
                  (1000 * durations.length) /
                  durations.reduce((sum, dt) => sum + dt, 0)
                ).toFixed(1);
              return {
                fps: fps(intervals),
                frames: intervals.length,
                shots,
                peak,
                overBudget: intervals.filter((d) => d > budget).length,
                traversal: {
                  fps: fps(run),
                  frames: run.length,
                  p99: +run[Math.floor((run.length - 1) * 0.99)].toFixed(2),
                  overBudget: run.filter((d) => d > budget).length,
                  p95: +run[Math.floor((run.length - 1) * 0.95)].toFixed(2),
                  worst: +run.at(-1).toFixed(2),
                },
                ...remaining,
                width: r.renderer.getContext().drawingBufferWidth,
                height: r.renderer.getContext().drawingBufferHeight,
                ...(profile ? { slowest, stalls } : {}),
                solid: r.hasSolids(),
                p50: ms(0.5),
                p95: ms(0.95),
                p99: ms(0.99),
                worst: ms(1),
                over50: intervals.filter((d) => d > 50).length,
                lost: r.renderer.getContext().isContextLost(),
              };
            },
            [preset, process.env.PROFILE === "1"],
          );
          console.log(
            JSON.stringify({ preset, map, entryMs, ...result, errors }),
          );
          if (
            errors.length ||
            result.lost ||
            (checkBudget &&
              (result.overBudget || result.traversal.overBudget)) ||
            !result.solid ||
            result.peak < 2 ||
            result.shots < 30 ||
            result.drums !== 2 ||
            result.wood >= 6 ||
            result.cardboard >= 4
          )
            process.exitCode = 1;
          if (track) await followWildlife();
          continue;
        }
        const metrics = await page.evaluate(async (preset) => {
          const r = window.__hsRange;
          if (!r) throw new Error("The dev server is required");
          if (r.composer.passes[1].enabled !== (preset === "HIGH"))
            throw new Error("Preset mismatch");
          const gl = r.renderer.getContext(),
            ext = gl.getExtension("WEBGL_debug_renderer_info");
          const gpu = ext
            ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
            : "unavailable";
          const lamp = r.scene.getObjectByName("Task light");
          const target = lamp.localToWorld(
            lamp.position.clone().set(0, 0.162, 0),
          );
          const effects = r.scene.getObjectByName(
            "Combustion, discharge and spills",
          );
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
                Math.atan2(
                  target.y - r.camera.position.y,
                  Math.hypot(x - target.x, z - target.z),
                ),
              );
            } else
              r.view(
                Math.sin(t * 15),
                6 - t * 26,
                Math.sin(t * 19) * 1.8,
                0.22 * Math.sin(t * 62) - 0.18,
              );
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
          const quantile = (ms, q) =>
            Number(
              ms.sort((a, b) => a - b)[Math.floor(ms.length * q)].toFixed(2),
            );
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
        console.log(
          JSON.stringify({ preset, map, entryMs, ...metrics, errors }),
        );
        if (
          errors.length ||
          metrics.lost ||
          (checkBudget && metrics.overBudget) ||
          metrics.error ||
          !metrics.solid ||
          metrics.blockedLanes.length ||
          !metrics.failedLamp ||
          !metrics.activeFrames
        )
          process.exitCode = 1;
      } catch (error) {
        console.error(
          JSON.stringify({ preset, map, reason: error.message, errors }),
        );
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
