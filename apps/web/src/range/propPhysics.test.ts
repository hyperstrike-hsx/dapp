import * as T from "three";
import { expect, it, vi } from "vitest";
import { propPhysics } from "./propPhysics";
import { destruction, uniteParts } from "./fracture";
import { impactMarks } from "./impactMarks";
import { hazards } from "./hazards";
import type { RangeEnvironment } from "./kit";
import { onRangeFov, rangeFov, setRangeFov } from "./fov";

it("moves the scar with a falling crate and clears it on deletion", () => {
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial(),
    1,
  );
  mesh.userData.cargo = true;
  const frame = new T.Matrix4();
  mesh.setMatrixAt(0, frame.makeTranslation(0, 1.5, 0));
  const group = new T.Group();
  const marks = impactMarks(group, 4, new T.MeshBasicMaterial(), false);
  const hits = group.children[0] as T.InstancedMesh;
  marks.add(
    {
      object: mesh,
      instanceId: 0,
      point: new T.Vector3(0, 1.5, 0.5),
      distance: 1,
    },
    new T.Vector3(0, 0, 1),
    "wood",
  );
  mesh.setMatrixAt(0, frame.makeTranslation(0, 0.5, 0));
  mesh.instanceMatrix.needsUpdate = true;
  marks.update();
  hits.getMatrixAt(0, frame);
  expect(frame.elements[13]).toBeCloseTo(0.5);
  marks.erase(mesh, 0);
  mesh.instanceMatrix.needsUpdate = true;
  marks.update();
  hits.getMatrixAt(0, frame);
  expect(frame.determinant()).toBe(0);
  marks.dispose();
});

it("persists a valid vertical FOV in the session and ignores invalid settings", () => {
  const changed = vi.fn(),
    stop = onRangeFov(changed);
  const original = rangeFov();
  setRangeFov(90);
  setRangeFov(90);
  setRangeFov(NaN);
  setRangeFov(200);
  expect(rangeFov()).toBe(90);
  expect(changed).toHaveBeenCalledOnce();
  stop();
  setRangeFov(original);
});

it.each([true, false])(
  "drops a swapped stack as a unit and keeps the neighbouring stack still (high %s)",
  (high) => {
    const scene = new T.Scene();
    const parts = [0, 1].map(() => {
      const mesh = new T.InstancedMesh(
        new T.BoxGeometry(0.8, 0.8, 0.8),
        new T.MeshStandardMaterial(),
        4,
      );
      for (const [i, x, y] of [
        [0, 0, 0.4],
        [1, 2, 0.4],
        [2, 2, 1.2],
        [3, 0, 1.2],
      ])
        mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, y, 0));
      scene.add(mesh);
      return mesh;
    });
    uniteParts(parts);
    const range = {
      furnace: new T.Group(),
      shootable: [],
      mirrorHidden: [],
    } as unknown as RangeEnvironment;
    const damage = destruction(scene, range, high);
    const strike = (instanceId: number) =>
      damage.strike(
        {
          instanceId,
          object: parts[1],
          point: new T.Vector3(0, 0.4, 0.35),
          distance: 1,
        },
        200,
        vi.fn(),
      );
    expect(strike(0)).toBe(true);
    for (let i = 0; i < 150; i++) damage.update(1 / 60);
    for (const part of parts) {
      const m = new T.Matrix4();
      part.getMatrixAt(0, m);
      expect(m.elements[13]).toBeCloseTo(0.4, 1);
      part.getMatrixAt(2, m);
      expect(m.elements[13]).toBeCloseTo(1.2);
    }
    expect(strike(0)).toBe(true);
    expect(strike(1)).toBe(true);
    for (let i = 0; i < 150; i++) damage.update(1 / 60);
    expect(parts[0].count).toBe(1);
    const m = new T.Matrix4();
    parts[0].getMatrixAt(0, m);
    expect(m.elements[12]).toBeCloseTo(2, 1);
    expect(m.elements[13]).toBeCloseTo(0.4, 1);
    damage.dispose();
  },
);

it.each([60, 120])(
  "makes a thrown rig collectible on the ground at %i Hz",
  (rate) => {
    const model = new T.Group();
    model.add(new T.Mesh(new T.BoxGeometry(0.064, 0.36, 1.12)));
    model.rotation.x = -0.3;
    model.position.y = 1.33;
    const sim = propPhysics(true);
    const item = sim.toss(model, new T.Vector3(0, 1.5, -4.2), () => false);
    for (let i = 0; i < rate * 3; i++) sim.update(1 / rate);
    expect(item.resting()).toBe(true);
    expect(new T.Box3().setFromObject(model).min.y).toBeCloseTo(0, 2);
    item.remove();
  },
);

it("keeps distinct drink tints through spray, runoff and pooling within the instance budget", () => {
  const fx = hazards(new T.Scene());
  for (const contents of ["water", "beer", "wine"] as const) {
    fx.start(
      "liquid",
      new T.Vector3(0, 1, 0),
      0.54,
      new T.Vector3(1, 0, 0),
      contents,
    );
  }
  const visible = (kind: number) =>
    new Set(
      Array.from({ length: fx.mesh.count }, (_, i) => i * 16)
        .filter((i) => fx.mesh.instanceMatrix.array[i + 8] === kind)
        .map((i) => fx.mesh.instanceMatrix.array[i + 3]),
    );
  fx.update(0.17);
  expect(visible(5)).toEqual(new Set([0, 1, 2]));
  fx.update(0.7);
  expect(visible(4)).toEqual(new Set([0, 1, 2]));
  expect(visible(5).size).toBe(3);
  for (let i = 0; i < 25; i++)
    fx.start(
      "liquid",
      new T.Vector3(0, 2, 0),
      0.54,
      new T.Vector3(0, 0, 1),
      "wine",
    );
  fx.update(0.23);
  expect(fx.mesh.count).toBeLessThanOrEqual(fx.mesh.instanceMatrix.count);
  fx.dispose();
});
