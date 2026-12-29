import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import * as T from "three";
import { masonry, wallKey } from "./masonry";
import { architecture } from "./architecture";
import { RANGE_MAPS } from "./mapList";
import { impactMarks } from "./impactMarks";

it("fits stock in each range to the original structural footprint", () => {
  for (const { id } of RANGE_MAPS) {
    for (const dims of [
      [7, 3, 0.28],
      [0.28, 3, 7],
      [6, 0.32, 0.4],
      [0.23, 4, 0.25],
    ] as const) {
      const g = architecture(id)(dims[0], dims[1], dims[2])!;
      g.computeBoundingBox();
      const bounds = g.boundingBox!.getSize(new T.Vector3()).toArray();
      dims.forEach((v, i) => expect(bounds[i], id).toBeCloseTo(v, 3));
      g.dispose();
    }
  }
});
it("leaves a clear line of sight through every baked opening", () => {
  const walls: Parameters<typeof wallKey>[] = JSON.parse(
    readFileSync(
      new URL("../../../../scripts/scenery/openings.json", import.meta.url),
      "utf8",
    ),
  );
  const mat = new T.MeshBasicMaterial({ side: T.DoubleSide });
  function clear(key: string, points: number[][]) {
    const mesh = new T.Mesh(masonry(key, 1), mat);
    for (const [x, y] of points) {
      const ray = new T.Raycaster(
        new T.Vector3(x, y, 5),
        new T.Vector3(0, 0, -1),
      );
      expect(ray.intersectObject(mesh).length, key).toBe(0);
    }
    mesh.geometry.dispose();
  }
  for (const wall of walls)
    clear(
      wallKey(...wall),
      wall[3].map((o) => [o.x, ((o.sill ?? 0) + o.spring) * 0.5]),
    );
  clear("rose", [[0, 13.1]]);
  clear("aisle", [
    [0, 13.85],
    [-1.46, 7],
    [0, 7],
    [1.46, 7],
  ]);
  mat.dispose();
});
it("recycles masonry chips without leaving them suspended", () => {
  const group = new T.Group();
  const marks = impactMarks(group, 1, new T.MeshBasicMaterial(), true);
  const object = new T.Mesh();
  const hit: T.Intersection = {
    object,
    distance: 1,
    point: new T.Vector3(2, 2, 2),
  };
  const normal = new T.Vector3(0, 0, 1);
  const chips = group.getObjectByName("Masonry chips") as T.InstancedMesh;
  function size() {
    const m = new T.Matrix4();
    chips.getMatrixAt(0, m);
    return m.getMaxScaleOnAxis();
  }
  marks.add(hit, normal, "brick");
  expect(size()).toBeGreaterThan(0);
  marks.erase(object);
  expect(size()).toBe(0);
  marks.add(hit, normal, "concrete");
  marks.add(hit, normal, "steel");
  expect(size()).toBe(0);
  marks.dispose();
});
