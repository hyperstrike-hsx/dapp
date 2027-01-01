import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import * as T from "three";
import { geometryDebris } from "./geometryDebris";
import { looseGround } from "./looseGround";
import { shotQuery } from "./shotQuery";
import { practicals } from "./practicals";
import { removeInstance } from "./breakables";
import type { RangeEnvironment } from "./kit";

it.each([true, false])(
  "tracks repeated soft ground impacts through cached shot bounds (%s)",
  (snow) => {
    const { g, dent } = looseGround(80, 80, -10, snow);
    const ground = new T.Mesh(g, new T.MeshBasicMaterial());
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = -10;
    ground.updateMatrixWorld();
    const trace = shotQuery([ground]);
    const hit = () =>
      trace(
        new T.Raycaster(new T.Vector3(1, 1, -1), new T.Vector3(0, -1, 0)),
        [],
      )[0];
    expect(hit().point.y).toBeCloseTo(0);
    for (let i = 0; i < 8; i++) dent(hit().point);
    expect(hit().point.y).toBeCloseTo(-0.095, 3);
    expect(g.attributes.normal.getY(111)).toBeCloseTo(0);
  },
);

it("retains a split path for a single face and lets the children catch fire", () => {
  const scene = new T.Scene(),
    debris = geometryDebris(scene, "wood", "plank", false);
  const g = new T.BufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute([0, 1, 0, 1, 1, 0, 0, 2, 0], 3),
  );
  g.setAttribute("uv", new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
  const plank = new T.Mesh(g, new T.MeshStandardMaterial());
  debris.burst([plank], 0, new T.Vector3());
  const mesh = debris.mesh;
  for (let i = 0; i < 6; i++) {
    debris.update(0.04);
    const v = mesh.geometry.drawRange.count - 3;
    const point = new T.Vector3().fromBufferAttribute(
      mesh.geometry.attributes.position,
      v,
    );
    expect(mesh.userData.splitFragment({ faceIndex: v / 3, point })).toBe(true);
    expect(mesh.geometry.drawRange.count).toBe(v + 9);
  }
  debris.update(0.04);
  const ignite = vi.fn(() => vi.fn());
  const point = new T.Vector3().fromBufferAttribute(
    mesh.geometry.attributes.position,
    mesh.geometry.drawRange.count - 1,
  );
  mesh.userData.igniteFragments(point, ignite);
  expect(ignite).toHaveBeenCalled();
  debris.dispose();
});

it("only extinguishes the light that belonged to a shattered fitting", () => {
  const scene = new T.Scene(),
    bulbs = new T.InstancedMesh(
      new T.SphereGeometry(0.08),
      new T.MeshBasicMaterial({ color: new T.Color(3, 2, 1) }),
      2,
    );
  bulbs.setMatrixAt(1, new T.Matrix4().makeTranslation(3, 0, 0));
  const a = new T.PointLight(0xffffff, 3, 7),
    b = a.clone();
  b.position.x = 3;
  scene.add(bulbs, a, b);
  const registerBreakable = vi.fn();
  const update = practicals(scene, {
    registerBreakable,
  } as unknown as RangeEnvironment);
  expect(registerBreakable).toHaveBeenCalledWith([bulbs], "bulb");
  removeInstance([bulbs], 0);
  update();
  expect([a.intensity, b.intensity]).toEqual([0, 3]);
  removeInstance([bulbs], 0);
  update();
  expect(b.intensity).toBe(0);
});

it("ships paired 4K relief and surface response with full mip chains", () => {
  for (const family of ["atelier", "heritage", "marine", "industrial"])
    for (const channel of ["normal", "orm"]) {
      const b = readFileSync(
        new URL(
          "../../public/scenery/details/" + family + "-" + channel + ".ktx2",
          import.meta.url,
        ),
      );
      expect(b.toString("ascii", 1, 7)).toBe("KTX 20");
      expect([20, 24, 40].map((offset) => b.readUInt32LE(offset))).toEqual([
        4096, 4096, 13,
      ]);
    }
});

it("lets a foot sweep settled shards without recreating the fracture", () => {
  const debris = geometryDebris(new T.Scene(), "wood", "fallen chips", false);
  const piece = new T.Mesh(
    new T.BoxGeometry(0.14, 0.08, 0.12),
    new T.MeshStandardMaterial(),
  );
  piece.position.y = 0.12;
  piece.updateMatrixWorld();
  debris.burst([piece], 0, new T.Vector3(0, 0.12, 0));
  for (let i = 0; i < 240; i++) debris.update(1 / 60);
  const geometry = debris.mesh.geometry;
  const count = geometry.drawRange.count;
  const position = geometry.attributes.position;
  const at = new T.Vector3().fromBufferAttribute(position, 0);
  const dir = new T.Vector3(1, 0, 0);
  const player = new T.Vector3(at.x - 0.17, 1.6, at.z);
  expect(debris.mesh.userData.brushFragments(player, dir, 2)).toBeGreaterThan(
    0,
  );
  for (let i = 0; i < 10; i++) debris.update(1 / 60);
  expect(geometry.drawRange.count).toBe(count);
  expect(position.getX(0)).toBeGreaterThan(at.x);
  debris.dispose();
});
