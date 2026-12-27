import * as T from "three";
import { expect, it } from "vitest";
import { batchVisibility } from "./batchVisibility";
import { shotQuery } from "./shotQuery";

it("culls empty spans without changing shot slots, moved props or hidden objects", () => {
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial(),
    3,
  );
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  const m = new T.Matrix4();
  [12, 16, -14].forEach((x, i) =>
    mesh.setMatrixAt(i, m.makeTranslation(x, 0, -6)),
  );
  scene.add(mesh);
  const visibility = batchVisibility(scene),
    trace = shotQuery([mesh]);
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, -1), 0, 4);
  trace.prepare();
  visibility.cull(camera);
  expect(mesh.visible).toBe(false);
  visibility.restore();
  expect(mesh.visible).toBe(true);
  mesh.setMatrixAt(2, m.makeTranslation(0, 0, -6));
  mesh.instanceMatrix.needsUpdate = true;
  visibility.cull(camera);
  expect(mesh.visible).toBe(true);
  expect(trace(ray, [])).toHaveLength(0);
  ray.far = 10;
  expect(trace(ray, [])[0].instanceId).toBe(2);
  mesh.count = 2;
  visibility.cull(camera);
  expect(mesh.visible).toBe(false);
  visibility.restore();
  expect(trace(ray, [])).toHaveLength(0);
  mesh.position.x = -12;
  mesh.updateMatrixWorld();
  visibility.cull(camera);
  expect(mesh.visible).toBe(true);
  expect(trace(ray, [])[0].instanceId).toBe(0);
  mesh.visible = false;
  visibility.cull(camera);
  visibility.restore();
  expect(mesh.visible).toBe(false);
});

it("leaves shader-deformed, dynamic and mixed visibility batches alone", () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  for (let mode = 0; mode < 3; mode++) {
    const mesh = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshStandardMaterial(),
      3,
    );
    for (let i = 0; i < 3; i++)
      mesh.setMatrixAt(
        i,
        new T.Matrix4().makeTranslation(mode === 2 && i === 0 ? 0 : 100, 0, -5),
      );
    if (mode === 0) mesh.material.onBeforeCompile = () => {};
    if (mode === 1) mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
  }
  batchVisibility(scene).cull(camera);
  expect(scene.children.every((mesh) => mesh.visible)).toBe(true);
});

it("packs large rigid batches for drawing, then restores every original shot slot", () => {
  const mesh = new T.InstancedMesh(
    new T.SphereGeometry(0.5, 16, 10),
    new T.MeshStandardMaterial(),
    20,
  );
  const scene = new T.Scene();
  scene.add(mesh);
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  const m = new T.Matrix4();
  const original = mesh.instanceMatrix;
  for (let i = 0; i < 20; i++)
    mesh.setMatrixAt(i, m.makeTranslation(i === 11 ? 0 : 20, 0, -6));
  const visibility = batchVisibility(scene);
  const trace = shotQuery([mesh]);
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 0, -1));
  visibility.cull(camera);
  expect(mesh.count).toBe(1);
  expect(mesh.boundingSphere?.containsPoint(new T.Vector3(20, 0, -6))).toBe(
    true,
  );
  mesh.getMatrixAt(0, m);
  expect(m.elements[12]).toBe(0);
  const packed = mesh.instanceMatrix;
  const version = packed.version;
  visibility.restore();
  expect(mesh.count).toBe(20);
  expect(mesh.instanceMatrix).toBe(original);
  expect(trace(ray, [])[0].instanceId).toBe(11);
  visibility.cull(camera);
  expect(mesh.instanceMatrix.version).toBe(version);
  visibility.restore();
  mesh.setMatrixAt(11, m.makeTranslation(0, 0, -9));
  original.needsUpdate = true;
  visibility.cull(camera);
  mesh.getMatrixAt(0, m);
  expect(m.elements[14]).toBe(-9);
  visibility.restore();
  mesh.count = 10;
  visibility.cull(camera);
  expect(mesh.visible).toBe(false);
  visibility.restore();
  expect(mesh.count).toBe(10);
  expect(mesh.visible).toBe(true);
});

it("remaps changed instance tints independently in each view", () => {
  const mesh = new T.InstancedMesh(
    new T.SphereGeometry(0.5, 16, 10),
    new T.MeshStandardMaterial(),
    20,
  );
  for (let i = 0; i < 20; i++) {
    mesh.setMatrixAt(
      i,
      new T.Matrix4().makeTranslation(0, 0, i === 9 ? -6 : 6),
    );
    mesh.setColorAt(i, new T.Color(i / 20, 0, 0));
  }
  const scene = new T.Scene();
  scene.add(mesh);
  const camera = new T.PerspectiveCamera();
  const main = batchVisibility(scene),
    mirror = batchVisibility(scene);
  const original = mesh.instanceColor!;
  main.cull(camera);
  expect(mesh.instanceColor!.getX(0)).toBeCloseTo(0.45);
  main.restore();
  mesh.setColorAt(9, new T.Color(0, 1, 0));
  original.needsUpdate = true;
  mirror.cull(camera);
  expect(mesh.instanceColor!.getY(0)).toBe(1);
  mirror.restore();
  main.cull(camera);
  expect(mesh.instanceColor!.getY(0)).toBe(1);
  main.restore();
  expect(mesh.instanceColor).toBe(original);
  expect(mesh.count).toBe(20);
});

it("keeps transparent draw order and sort bounds for smaller unlit batches", () => {
  const mesh = new T.InstancedMesh(
    new T.SphereGeometry(0.5, 16, 10),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.3 }),
    4,
  );
  const scene = new T.Scene();
  scene.add(mesh);
  const m = new T.Matrix4();
  [8, -9, 7, -4].forEach((z, i) =>
    mesh.setMatrixAt(i, m.makeTranslation(0, 0, z)),
  );
  const visibility = batchVisibility(scene);
  visibility.cull(new T.PerspectiveCamera());
  expect(mesh.count).toBe(2);
  expect(mesh.boundingSphere?.containsPoint(new T.Vector3(0, 0, 8))).toBe(true);
  mesh.getMatrixAt(0, m);
  expect(m.elements[14]).toBe(-9);
  mesh.getMatrixAt(1, m);
  expect(m.elements[14]).toBe(-4);
  visibility.restore();
  expect(mesh.count).toBe(4);
  mesh.getMatrixAt(0, m);
  expect(m.elements[14]).toBe(8);
});

it("leaves per-instance variations aligned even when most instances are offscreen", () => {
  const mesh = new T.InstancedMesh(
    new T.SphereGeometry(0.5, 16, 10),
    new T.MeshStandardMaterial(),
    20,
  );
  const scene = new T.Scene();
  scene.add(mesh);
  const m = new T.Matrix4();
  for (let i = 0; i < 20; i++)
    mesh.setMatrixAt(i, m.makeTranslation(i === 11 ? 0 : 20, 0, -6));
  mesh.geometry.setAttribute(
    "propShift",
    new T.InstancedBufferAttribute(new Float32Array(80), 4),
  );
  const visibility = batchVisibility(scene);
  visibility.cull(new T.PerspectiveCamera(60, 1, 0.1, 100));
  expect(mesh.count).toBe(20);
  expect(mesh.visible).toBe(true);
  visibility.restore();
});

it("culls long side walls and small instance batches without hiding replacements", () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  const wall = new T.Mesh(
    new T.BoxGeometry(0.2, 40, 1),
    new T.MeshStandardMaterial(),
  );
  const posts = new T.InstancedMesh(wall.geometry, wall.material, 2);
  wall.position.set(12, 0, -6);
  posts.position.copy(wall.position);
  scene.add(wall, posts);
  scene.updateMatrixWorld();
  const pass = batchVisibility(scene);
  pass.cull(camera);
  expect([wall.visible, posts.visible]).toEqual([false, false]);
  pass.restore();
  expect([wall.visible, posts.visible]).toEqual([true, true]);
  wall.position.x = 0;
  scene.updateMatrixWorld();
  pass.cull(camera);
  expect(wall.visible).toBe(true);
  pass.restore();
  wall.position.x = 12;
  scene.updateMatrixWorld();
  wall.geometry = new T.BoxGeometry(40, 1, 1);
  pass.cull(camera);
  expect(wall.visible).toBe(true);
  pass.restore();
});

it("keeps the parked car buffered while the other car enters and leaves view", () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  const cars = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial(),
    2,
  );
  const matrices = cars.instanceMatrix.setUsage(T.DynamicDrawUsage);
  cars.userData.rigidMotion = true;
  cars.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, -6));
  cars.count = 0;
  scene.add(cars);
  const pass = batchVisibility(scene);
  const move = (x: number) => {
    cars.count = 2;
    cars.setMatrixAt(1, new T.Matrix4().makeTranslation(x, 0, -6));
    matrices.needsUpdate = true;
    cars.computeBoundingSphere();
    pass.cull(camera);
  };
  move(18);
  const buffer = cars.instanceMatrix,
    version = buffer.version;
  expect(cars.count).toBe(1);
  pass.restore();
  expect(cars.instanceMatrix).toBe(matrices);
  move(14);
  expect(cars.instanceMatrix).toBe(buffer);
  expect(buffer.version).toBe(version);
  pass.restore();
  move(1);
  expect(cars.count).toBe(2);
  expect(cars.instanceMatrix).toBe(matrices);
  pass.restore();
  cars.setMatrixAt(0, new T.Matrix4().makeTranslation(2, 0, -6));
  move(15);
  expect(buffer.version).toBeGreaterThan(version);
  expect(buffer.array[12]).toBe(2);
  pass.restore();
  expect(cars.count).toBe(2);
});
