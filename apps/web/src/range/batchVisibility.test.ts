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
