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

it.each([60, 120])(
  "a passing shoulder moves light cargo farther than a heavy crate, without launching either at %i Hz",
  (rate) => {
    function shift(size: number) {
      const sim = propPhysics(true);
      const obj = new T.InstancedMesh(
        new T.BoxGeometry(size, size, size),
        new T.MeshStandardMaterial(),
        1,
      );
      obj.setMatrixAt(
        0,
        new T.Matrix4().makeTranslation(size / 2, size / 2, 0),
      );
      sim.track([obj]);
      const pose = new T.Matrix4();
      const player = new T.Vector3(-0.34, 1.55, 0);
      for (let i = 0; i < rate / 4; i++) {
        sim.brush(player, new T.Vector3(1, 0, 0), 2, 1 / rate);
        sim.update(1 / rate);
      }
      for (let i = 0; i < rate * 3; i++) sim.update(1 / rate);
      obj.getMatrixAt(0, pose);
      expect(pose.elements[13]).toBeCloseTo(size / 2, 2);
      return pose.elements[12] - size / 2;
    }
    const light = shift(0.24),
      heavy = shift(0.85);
    expect(light).toBeGreaterThan(0.01);
    expect(light).toBeLessThan(0.24);
    expect(heavy).toBeLessThan(light);
  },
);

it("an off-centre shot transfers momentum across all parts but removal cancels a queued impulse", () => {
  const sim = propPhysics(false);
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(0.31, 0.36, 0.32),
    new T.MeshBasicMaterial(),
    2,
  );
  mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0.18, 0));
  mesh.setMatrixAt(1, new T.Matrix4().makeTranslation(2, 0.18, 0));
  const trim = mesh.clone();
  sim.track([mesh, trim]);
  const strike = (instanceId: number) =>
    sim.strike(
      {
        object: trim,
        distance: 1,
        instanceId,
        point: new T.Vector3(instanceId * 2, 0.24, 0.14),
      } as T.Intersection,
      new T.Vector3(1, 0, 0),
      45,
    );
  strike(0);
  strike(1);
  sim.remove(mesh, 1);
  for (let i = 0; i < 60; i++) sim.update(1 / 60);
  expect(mesh.instanceMatrix.array[12]).toBeGreaterThan(0);
  expect(mesh.instanceMatrix.array[28]).toBe(2);
  expect(trim.instanceMatrix.array).toEqual(mesh.instanceMatrix.array);
});

it("drains tipped loose bottles once, while a sealed keg keeps its liquid", () => {
  const spill = vi.fn();
  const sim = propPhysics(true, undefined, spill);
  const bottles = new T.InstancedMesh(
    new T.BoxGeometry(0.12, 0.38, 0.12),
    new T.MeshStandardMaterial(),
    1,
  );
  bottles.userData = { hazard: "liquid", contents: "wine" };
  bottles.setMatrixAt(
    0,
    new T.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, 0.06, 0),
  );
  const keg = bottles.clone();
  keg.setMatrixAt(
    0,
    new T.Matrix4().makeRotationZ(Math.PI / 2).setPosition(2, 0.06, 0),
  );
  keg.userData.retain = true;
  for (const object of [keg, bottles]) {
    sim.track([object]);
    sim.strike(
      { object, instanceId: 0, point: new T.Vector3(), distance: 1 },
      new T.Vector3(1, 0, 0),
      3,
    );
  }
  for (let i = 0; i < 120; i++) sim.update(1 / 60);
  expect(spill).toHaveBeenCalledTimes(1);
  expect(spill.mock.calls[0][2]).toBe("wine");
  expect(sim.drained(bottles)).toBe(true);
  expect(sim.drained(keg)).toBe(false);
});

it("keeps cargo on a thin fixed shelf and stops it at a partition", () => {
  const scene = new T.Scene();
  const shelf = new T.Mesh(
    new T.BoxGeometry(3, 0.02, 1),
    new T.MeshStandardMaterial(),
  );
  shelf.position.y = 0.99;
  const wall = new T.Mesh(
    new T.BoxGeometry(0.012, 2, 2),
    new T.MeshStandardMaterial(),
  );
  wall.position.set(0.13, 1, 0);
  scene.add(shelf, wall);
  const sim = propPhysics(true, scene);
  const obj = new T.InstancedMesh(
    new T.BoxGeometry(0.2, 0.2, 0.2),
    new T.MeshStandardMaterial(),
    1,
  );
  obj.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 1.1, 0));
  scene.add(obj);
  sim.track([obj]);
  for (let i = 0; i < 90; i++) {
    if (i < 30)
      sim.strike(
        {
          object: obj,
          instanceId: 0,
          point: new T.Vector3(0, 1.1, 0),
          distance: 1,
        },
        new T.Vector3(1, 0, 0),
        190,
      );
    sim.update(1 / 60);
    expect(obj.instanceMatrix.array[12]).toBeLessThan(0.027);
    expect(obj.instanceMatrix.array[13]).toBeGreaterThan(1.095);
  }
  expect(obj.instanceMatrix.array[12]).toBeGreaterThan(0.015);
});

it("uses the object's weight and remaining shot strength independently", () => {
  function displacement(massKg: number, damage: number) {
    const sim = propPhysics(true);
    const obj = new T.InstancedMesh(
      new T.BoxGeometry(0.3, 0.3, 0.3),
      new T.MeshStandardMaterial(),
      1,
    );
    obj.userData.massKg = massKg;
    obj.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0.15, 0));
    sim.track([obj]);
    sim.strike(
      {
        object: obj,
        instanceId: 0,
        point: new T.Vector3(0, 0.15, 0),
        distance: 2,
      },
      new T.Vector3(1, 0, 0),
      damage,
    );
    sim.update(1 / 90);
    return obj.instanceMatrix.array[12];
  }
  expect(displacement(1, 190)).toBeGreaterThan(displacement(1, 22));
  expect(displacement(1, 36)).toBeGreaterThan(displacement(6, 36));
});

it("sweeps a fast falling object against an angled partition without sealing its open end", () => {
  const move = (offset: number) => {
    const scene = new T.Scene();
    const wall = new T.Mesh(
      new T.BoxGeometry(0.012, 3, 2),
      new T.MeshStandardMaterial(),
    );
    wall.rotation.y = Math.PI / 4;
    wall.position.y = 1.5;
    scene.add(wall);
    const model = new T.Group();
    model.add(new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.1)));
    model.position.set(-0.2 + offset, 1, 0.2 + offset);
    const sim = propPhysics(true, scene);
    sim.toss(model, new T.Vector3(24, 0, -24), () => false);
    sim.update(0.04);
    return model.position.x - model.position.z;
  };
  expect(move(0)).toBeLessThan(0);
  expect(move(2)).toBeGreaterThan(0);
});
