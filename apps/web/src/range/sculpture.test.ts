import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { staticCells } from "./staticCells";
import { indexedPart } from "./kit";

const assets = {
  atoll: ["Montipora"],
  "lagoon-islets": ["Granite", "ShellSand"],
  jungle: ["StranglerFig", "Epiphyte"],
  matsuri: ["GiltPlumage", "Lotus"],
};

for (const [map, parts] of Object.entries(assets)) {
  it(
    "loads the baked " + map + " meshes through the game's glTF loader",
    async () => {
      const bytes = readFileSync(
        new URL("../../public/scenery/" + map + ".glb", import.meta.url),
      );
      const { scene } = await new GLTFLoader().parseAsync(
        Uint8Array.from(bytes).buffer,
        "",
      );
      let triangles = 0;
      for (const name of parts) {
        const obj = scene.getObjectByName(name) as T.Mesh;
        expect(obj).toBeInstanceOf(T.Mesh);
        expect(obj.matrixWorld.equals(new T.Matrix4())).toBe(true);
        const g = obj.geometry;
        expect(g.index).toBeTruthy();
        triangles += g.index!.count / 3;
        const n = g.attributes.position.count;
        for (const key of ["position", "normal", "color"]) {
          expect(g.attributes[key].count).toBe(n);
          expect(g.attributes[key].array.every(Number.isFinite)).toBe(true);
        }
        if (map === "lagoon-islets" || name === "Montipora" || name === "StranglerFig")
          expect(g.attributes.uv.count).toBe(n);
        g.computeBoundingSphere();
        expect(g.boundingSphere!.radius).toBeGreaterThan(0.1);
      }
      expect(triangles).toBeGreaterThan(map === "atoll" ? 3500 : 10000);
      expect(triangles).toBeLessThan(map === "lagoon-islets" ? 180000 : 30000);
    },
  );
}

it("separates distant details without dropping, duplicating or slicing a part", () => {
  const parts = [10, -10, -11, 11].map((x) =>
    new T.PlaneGeometry(1, 1, 55, 55).translate(x, 0, 0),
  );
  const groups = staticCells(parts);
  expect(groups).toEqual([
    [parts[1], parts[2]],
    [parts[0], parts[3]],
  ]);
  expect(staticCells(groups[0])).toEqual([groups[0]]);
});

it("retains painted vertex colors, UVs and face order when indexing Bazaar fittings", () => {
  const g = new T.BoxGeometry();
  const colors = new T.Float32BufferAttribute(
    new Float32Array(g.attributes.position.count * 3).fill(0.42),
    3,
  );
  g.setAttribute("color", colors);
  const a = indexedPart(g, true);
  expect(a.attributes.color.array).toEqual(colors.array);
  expect(a.attributes.uv.array).toEqual(g.attributes.uv.array);
  expect(a.index!.array).toEqual(g.index!.array);
  expect(indexedPart(g).attributes.color).toBeUndefined();
  expect(g.attributes.color).toBe(colors);
});
