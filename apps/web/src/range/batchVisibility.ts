import * as T from "three";

// A station's row of pillars or a whole train can have a bounding sphere
// enclosing the camera even when every individual instance is off screen.
// Keep the original buffers and slot order for raycasts and destruction.
export function batchVisibility(scene: T.Scene) {
  const view = new T.Frustum(),
    lens = new T.Matrix4(),
    matrix = new T.Matrix4();
  const batches: {
    mesh: T.InstancedMesh;
    boxes: T.Box3[];
    version: number;
    world: T.Matrix4;
    bounds: T.Box3;
  }[] = [];
  const skipped: T.InstancedMesh[] = [];
  scene.traverse((mesh) => {
    if (
      !(mesh instanceof T.InstancedMesh) ||
      !mesh.frustumCulled ||
      mesh.count < 3 ||
      mesh.children.length ||
      mesh.instanceMatrix.usage !== T.StaticDrawUsage ||
      !(mesh.material instanceof T.MeshStandardMaterial) ||
      mesh.morphTexture ||
      mesh.material.displacementMap ||
      mesh.material.onBeforeCompile !== T.Material.prototype.onBeforeCompile
    )
      return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox;
    if (!bounds || bounds.isEmpty()) return;
    batches.push({
      mesh,
      bounds,
      boxes: Array.from(
        { length: mesh.instanceMatrix.count },
        () => new T.Box3(),
      ),
      version: -1,
      world: new T.Matrix4(),
    });
  });
  return {
    cull(camera: T.Camera) {
      view.setFromProjectionMatrix(
        lens.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      );
      for (const entry of batches) {
        const { mesh, boxes, bounds } = entry;
        if (
          !mesh.visible ||
          !mesh.count ||
          !mesh.frustumCulled ||
          mesh.geometry.boundingBox !== bounds
        )
          continue;
        if (
          entry.version !== mesh.instanceMatrix.version ||
          !entry.world.equals(mesh.matrixWorld)
        ) {
          entry.version = mesh.instanceMatrix.version;
          entry.world.copy(mesh.matrixWorld);
          for (let i = 0; i < boxes.length; i++) {
            mesh.getMatrixAt(i, matrix);
            boxes[i].copy(bounds).applyMatrix4(matrix.premultiply(entry.world));
          }
        }
        let i = 0;
        while (i < mesh.count && !view.intersectsBox(boxes[i])) i++;
        if (i === mesh.count) {
          mesh.visible = false;
          skipped.push(mesh);
        }
      }
    },
    restore() {
      for (const mesh of skipped) mesh.visible = true;
      skipped.length = 0;
    },
  };
}
