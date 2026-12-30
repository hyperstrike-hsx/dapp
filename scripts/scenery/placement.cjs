const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-webgl"],
  });
  try {
    for (const map of process.argv.length > 2
      ? process.argv.slice(2)
      : Object.keys(require("../../apps/web/src/range/maps/finishes.json"))) {
      const phone = process.env.DESKTOP !== "1";
      const page = await browser.newPage({
        viewport: phone
          ? { width: 844, height: 390 }
          : { width: 1000, height: 630 },
        isMobile: phone,
        hasTouch: phone,
        deviceScaleFactor: 1,
      });
      page.on("pageerror", (e) => {
        process.exitCode = 1;
        console.log("error", e.message);
      });
      page.on("console", (m) => {
        if (
          /mergeGeometries|GL_INVALID|shader error|THREE.WebGL|interrupted|Cannot read|GL ERROR|WARNING: .*shader/i.test(
            m.text(),
          )
        )
          console.log(m.text().slice(-800));
      });
      await page.route("**/*", (r) =>
        new URL(r.request().url()).hostname === "127.0.0.1"
          ? r.continue()
          : r.abort(),
      );
      await page.routeWebSocket("**/*", () => {});
      await page.goto(
        `http://127.0.0.1:${process.env.PORT || 5158}/` +
          (map === "foundry" ? "" : "?map=" + map),
      );
      try {
        await page
          .locator(".arrival button.range-enter")
          .waitFor({ timeout: 65000 });
        console.log(map, "ready");

        if (phone) {
          await page.locator(".arrival button.range-enter").tap();
          await page.locator(".touch-fire").tap({ timeout: 6000 });
          await page.locator(".touch-light").tap({ timeout: 6000 });
          await page.waitForFunction(
            () =>
              window.__hsRange?.scene
                .getObjectByName(
                  "Architecture / " +
                    (new URL(location.href).searchParams.get("map") ||
                      "foundry"),
                )
                ?.children.some(
                  (o) =>
                    o.material?.normalMap?.isCompressedTexture &&
                    o.material.map.image.width === 1024 &&
                    o.material.aoMap.isCompressedTexture,
                ),
            null,
            { timeout: 20000 },
          );
          if (map === "piazza" || map === "atoll")
            await page.waitForFunction(
              () => {
                const a = new Set();
                window.__hsRange.scene.traverse((o) => {
                  if (o.material?.map?.isCompressedTexture)
                    a.add(o.material.map);
                });
                return a.size >= 3;
              },
              null,
              { timeout: 16000 },
            );
        } else {
          await page.locator(".arrival button.range-enter").click();
          await page.waitForFunction(
            () =>
              window.__hsRange?.scene
                .getObjectByName(
                  "Architecture / " +
                    (new URL(location.href).searchParams.get("map") ||
                      "foundry"),
                )
                ?.children.some(
                  (o) =>
                    o.material?.normalMap?.isCompressedTexture &&
                    o.material.map.image.width === 4096,
                ),
            null,
            { timeout: 60000 },
          );
        }
        console.log(
          map,
          await page.locator(".native-app").getAttribute("class"),
        );
        if (["office", "hospital", "rooftop"].includes(map)) {
          const loaded = await page.evaluate(() =>
            window.__hsRange.scene.children.some(
              (o) => o.geometry?.name === "Blender / night district",
            ),
          );
          if (!loaded) throw Error("District fallback active");
        }
        if (map === "atoll" || map === "jungle") {
          await page.waitForFunction(
            (parts) =>
              parts.every((part) =>
                window.__hsRange.scene.getObjectByName("Sculpture / " + part),
              ),
            map === "atoll"
              ? ["Cedar", "Sailcloth", "Shutters", "Pandanus", "Headlands"]
              : ["Ironwood", "Lattice", "PalmThatch"],
            { timeout: 20000 },
          );
        }
        await page.evaluate(
          async ({ map, phone }) => {
            const T = await import("/node_modules/.vite/deps/three.js");
            const scene = window.__hsRange.scene;
            scene.updateMatrixWorld(true);
            const gallery = scene.getObjectByName("Index gallery / " + map);
            if (!gallery) throw Error("Missing gallery " + map);
            const bounds = new T.Box3().setFromObject(gallery);
            if (
              Math.abs(bounds.min.y) > 0.002 ||
              bounds.max.x > 9 ||
              bounds.min.x < -9
            )
              throw Error("Out of envelope " + map);
            const body = gallery.getObjectByName("Body");
            if (
              !body?.material.map?.image ||
              (phone && body.material.map.image.width > 1024)
            )
              throw Error("Bad gallery sheet " + map);
            const ray = new T.Raycaster();
            ray.far = 0.8;
            // Nine screen apertures, sampled at the centre and near every corner.
            for (const [y, xs] of [
              [3.65, [-5.75, -2.88, 0, 2.88, 5.75]],
              [1.91, [-4.35, -1.45, 1.45, 4.35]],
            ]) {
              for (const x of xs)
                for (const [dx, dy] of [
                  [0, 0],
                  [-1.24, 0.67],
                  [1.24, 0.67],
                  [-1.24, -0.67],
                  [1.24, -0.67],
                ]) {
                  ray.set(
                    new T.Vector3(x + dx, y + dy, -25.06),
                    new T.Vector3(0, 0, -1),
                  );
                  if (ray.intersectObject(gallery, true).length)
                    throw Error(
                      "Display obscured " + map + " " + [x, y, dx, dy],
                    );
                }
            }
          },
          { map, phone },
        );
        const report = await page.evaluate(async () => {
          const r = window.__hsRange,
            T = await import("/node_modules/.vite/deps/three.js");
          r.scene.updateMatrixWorld(true);
          const byOrigin = new Map(),
            floating = [],
            overlap = [],
            duplicates = [];
          const seen = new Set(),
            M = new T.Matrix4(),
            pos = new T.Vector3(),
            hit = new T.Raycaster();
          r.scene.traverse((o) => {
            if (
              !o.isInstancedMesh ||
              !o.count ||
              !o.geometry.attributes.position
            )
              return;
            if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
            for (let i = 0; i < o.count; i++) {
              o.getMatrixAt(i, M);
              M.premultiply(o.matrixWorld);
              const id =
                o.uuid +
                "/" +
                M.elements.map((x) => Math.round(x * 10000)).join(",");
              if (seen.has(id) && M.determinant() !== 0 && o.userData.fragile)
                duplicates.push([o.name, M.elements.slice(12, 15)]);
              seen.add(id);
              if (
                !o.userData.cargo &&
                !o.name.startsWith("Stock /") &&
                !["Chaise", "Parasol"].includes(o.name)
              )
                continue;
              if (o.name.endsWith("Glow")) continue;
              const box = o.geometry.boundingBox.clone().applyMatrix4(M);
              const label =
                o.userData.placementKind ||
                o.name ||
                o.userData.breakKind ||
                "prop";
              if (
                box.min.y > 4 ||
                box.max.y < 0.03 ||
                box.min.x > 10 ||
                box.max.x < -10
              )
                continue;
              // One object can have several material passes sharing a single pose.
              const pose = M.elements
                .map((x) => Math.round(x * 10000))
                .join(",");
              if (!byOrigin.has(pose))
                byOrigin.set(pose, { label, box, o, i, parts: [o] });
              else {
                byOrigin.get(pose).box.union(box);
                byOrigin.get(pose).parts.push(o);
              }
            }
          });
          const boxes = [...byOrigin.values()];
          // Broad phase only. Intersections can be deliberate (fruit in baskets,
          // nested ceramics) and must be inspected before moving anything.

          for (const [index, a] of boxes.entries()) {
            const b = a.box,
              c = b.getCenter(new T.Vector3());
            if (
              b.min.y > 0.055 &&
              !boxes.some(
                (q) =>
                  q !== a &&
                  Math.abs(q.box.max.y - b.min.y) < 0.055 &&
                  Math.min(b.max.x, q.box.max.x) >
                    Math.max(b.min.x, q.box.min.x) &&
                  Math.min(b.max.z, q.box.max.z) >
                    Math.max(b.min.z, q.box.min.z),
              )
            ) {
              // Slatted decks and uneven cargo may only make contact near
              // their corners. Ignore the item’s own material passes.
              const down = new T.Vector3(0, -1, 0);
              const size = b.getSize(new T.Vector3());
              const support = r.range.shootable.filter(
                (mesh) => !a.parts.includes(mesh),
              );
              const supported = [
                [0, 0],
                [1, 1],
                [1, -1],
                [-1, 1],
                [-1, -1],
              ].some(([x, z]) => {
                hit.set(
                  pos.set(
                    c.x + x * size.x * 0.29,
                    b.min.y + 0.025,
                    c.z + z * size.z * 0.29,
                  ),
                  down,
                );
                hit.far = 0.115;
                return hit.intersectObjects(support, false).length > 0;
              });
              if (!supported) floating.push([a.label, c.x, b.min.y, c.z]);
            }
            for (const q of boxes.slice(0, index)) {
              if (!b.intersectsBox(q.box)) continue;
              // The parasol's canopy is above the chaise. Only its foot can hit one.
              if (
                [a.label, q.label].includes("Parasol") &&
                [a.label, q.label].includes("Chaise")
              ) {
                const chair = a.label === "Chaise" ? b : q.box;
                const base = a.label === "Parasol" ? b : q.box;
                const p = base.getCenter(pos);
                if (
                  chair.max.y < 1.78 &&
                  Math.max(chair.min.z - p.z, p.z - chair.max.z) > 0.26
                )
                  continue;
              }
              const s = b.clone().intersect(q.box).getSize(new T.Vector3());
              if (Math.min(s.x, s.y, s.z) < 0.09) continue;
              if (
                a.label === q.label &&
                q.box.getCenter(pos).distanceTo(c) < 0.02
              )
                continue;
              const other = q.box.getCenter(pos);
              overlap.push([
                a.label,
                q.label,
                c.x,
                c.z,
                other.x,
                other.z,
                ...s.toArray(),
              ]);
            }
          }
          return JSON.parse(
            JSON.stringify(
              {
                checked: boxes.length,
                duplicates,
                floating,
                overlap,
                blocked: r.stationSightlines(),
              },
              (_, v) => (typeof v === "number" ? +v.toFixed(3) : v),
            ),
          );
        });
        console.log(JSON.stringify({ map, ...report }));
        if (report.blocked.length || report.duplicates.length)
          process.exitCode = 1;
      } catch (e) {
        process.exitCode = 1;
        console.log(
          e.message,
          (await page.locator("body").innerText()).slice(0, 440),
        );
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
})();
