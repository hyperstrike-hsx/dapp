import { readFileSync } from "node:fs";
import { Box3, Mesh, Triangle, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { expect, it } from "vitest";
import finishes from "./galleryFinishes.json";
import { RANGE_MAPS } from "./mapList";

const dir = new URL("../../public/scenery/galleries/", import.meta.url);
it("pairs every range with native 4096 and mobile 1024 finish sheets", () => {
  expect(Object.keys(finishes).sort()).toEqual(
    RANGE_MAPS.map((m) => m.id).sort(),
  );
  for (const name of new Set(Object.values(finishes))) {
    for (const size of [1024, 4096]) {
      const f = readFileSync(
        new URL(name + (size === 1024 ? "-mobile" : "") + ".webp", dir),
      );
      expect(f.toString("ascii", 8, 16)).toBe("WEBPVP8 ");
      for (const offset of [26, 28])
        expect(f.readUInt16LE(offset) & 16383).toBe(size);
    }
  }
});

// Check the full LCD envelopes, not just rays through the centre.
// Allow the metal surrounds to touch the bearing face at z=-.39.
const clearances = [
  [-5.75, -2.88, 0, 2.88, 5.75],
  [-4.35, -1.45, 1.45, 4.35],
].flatMap((row, i) =>
  row.map((x) =>
    new Box3().setFromCenterAndSize(
      new Vector3(x, i ? 1.91 : 3.65, -0.17),
      new Vector3(2.718, 1.578, 0.436),
    ),
  ),
);
it.each(RANGE_MAPS.map((m) => m.id))(
  "%s has a grounded gallery and unobstructed screens",
  async (id) => {
    const bytes = readFileSync(new URL(id + ".glb", dir));
    const { scene } = await new GLTFLoader().parseAsync(
      Uint8Array.from(bytes).buffer,
      "",
    );
    const bounds = new Box3().setFromObject(scene);
    expect(bounds.min.y).toBeCloseTo(0, 4);
    expect(Math.max(-bounds.min.x, bounds.max.x)).toBeLessThan(9);
    expect(bounds.max.z).toBeCloseTo(1.4);
    for (const part of ["Body", "Glow"]) {
      const mesh = scene.getObjectByName(part) as Mesh;
      const g = mesh.geometry;
      const p = g.attributes.position;
      expect(g.attributes.color.count).toBe(p.count);
      expect(g.attributes.uv.count).toBe(p.count);
      const t = new Triangle();
      const box = new Box3();
      const index = g.index!;
      for (let i = 0; i < index.count; i += 3) {
        t.setFromAttributeAndIndices(
          p,
          index.getX(i),
          index.getX(i + 1),
          index.getX(i + 2),
        );
        box
          .makeEmpty()
          .expandByPoint(t.a)
          .expandByPoint(t.b)
          .expandByPoint(t.c);
        if (box.max.z <= -0.389 || box.min.y > 4.44) continue;
        for (const rect of clearances) {
          if (rect.intersectsBox(box) && rect.intersectsTriangle(t))
            throw Error(
              id + " " + part + " intersects LCD " + JSON.stringify(box),
            );
        }
      }
    }
  },
);
