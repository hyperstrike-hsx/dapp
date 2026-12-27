import { indexRoundedGrid } from "./roundedGrid";
import * as T from "three";

function sameTransforms(
  packed: T.InstancedBufferAttribute,
  source: T.InstancedBufferAttribute,
  slots: Uint32Array,
  count: number,
) {
  for (let i = 0; i < count; i++) {
    const offset = slots[i] * 16;
    for (let k = 0; k < 16; k++)
      if (packed.array[i * 16 + k] !== source.array[offset + k]) return false;
  }
  return true;
}

// A station's row of pillars or a whole train can have a bounding sphere
// enclosing the camera even when every individual instance is off screen.
// Keep the original buffers and slot order for raycasts and destruction.
export function batchVisibility(scene: T.Scene) {
  const view = new T.Frustum(),
    lens = new T.Matrix4(),
    matrix = new T.Matrix4();
  type Batch = {
    mesh: T.InstancedMesh;
    boxes: T.Box3[];
    version: number;
    world: T.Matrix4;
    bounds: T.Box3;
    matrices?: T.InstancedBufferAttribute;
    packed?: T.InstancedBufferAttribute;
    colors?: T.InstancedBufferAttribute;
    packedColors?: T.InstancedBufferAttribute;
    colorVersion?: number;
    slots?: Uint32Array;
    savedCount: number;
    changed: boolean;
    packedCount?: number;
  };
  const batches: Batch[] = [];
  const compacted: Batch[] = [];
  const skipped: T.Mesh[] = [];
  const singles: {
    mesh: T.Mesh;
    bounds: T.Box3;
    world: T.Matrix4;
    box: T.Box3;
    material: T.Material;
    position: T.BufferAttribute;
    version: number;
  }[] = [];
  scene.traverse((mesh) => {
    if (
      !(mesh instanceof T.Mesh) ||
      mesh instanceof T.SkinnedMesh ||
      mesh instanceof T.BatchedMesh ||
      mesh.morphTargetInfluences ||
      !mesh.frustumCulled ||
      mesh.children.length ||
      (mesh instanceof T.InstancedMesh &&
        (mesh.morphTexture ||
          (!mesh.userData.rigidMotion &&
            (!mesh.count ||
              mesh.instanceMatrix.usage !== T.StaticDrawUsage)))) ||
      !(
        mesh.material instanceof T.MeshStandardMaterial ||
        mesh.material instanceof T.MeshBasicMaterial
      ) ||
      ("displacementMap" in mesh.material && mesh.material.displacementMap) ||
      (mesh.material.onBeforeCompile !== T.Material.prototype.onBeforeCompile &&
        mesh.material.customProgramCacheKey() !== "range-room-reflection" &&
        !mesh.material.customProgramCacheKey().startsWith("metro-weather-"))
    )
      return;
    if (!(mesh instanceof T.InstancedMesh)) {
      // A wall's sphere can extend through the entire room. Use the actual
      // bounds for long rigid pieces, retaining Three's normal cull as well.
      const g = mesh.geometry as T.BufferGeometry,
        position = g.attributes.position;
      if (
        g instanceof T.InstancedBufferGeometry ||
        !(position instanceof T.BufferAttribute) ||
        position.usage !== T.StaticDrawUsage ||
        mesh.material.onBeforeCompile !== T.Material.prototype.onBeforeCompile
      )
        return;
      if (!g.boundingBox) g.computeBoundingBox();
      const bounds = g.boundingBox;
      if (!bounds || bounds.isEmpty()) return;
      const size = bounds.getSize(new T.Vector3());
      if (
        Math.max(size.x, size.y, size.z) <
        2 * Math.min(size.x, size.y, size.z)
      )
        return;
      singles.push({
        mesh,
        bounds,
        material: mesh.material,
        world: mesh.matrixWorld.clone(),
        box: bounds.clone().applyMatrix4(mesh.matrixWorld),
        position,
        version: position.version,
      });
      return;
    }
    indexRoundedGrid(mesh.geometry);
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox;
    if (!bounds || bounds.isEmpty()) return;
    // Large rigid batches pay vertex and normal-pass costs for every
    // instance if even one is visible. Pack the visible transforms for
    // those draws only. Remap RGB alongside each transform. Leave custom
    // attributes (including foliage and burns) in their original order.
    const compact =
      (mesh.userData.rigidMotion ||
        (mesh.count >= 4 &&
          (mesh.geometry.index?.count ??
            mesh.geometry.attributes.position.count) *
            mesh.count >=
            1600)) &&
      (!mesh.instanceColor ||
        (mesh.instanceColor.itemSize === 3 &&
          mesh.instanceColor.array instanceof Float32Array &&
          mesh.instanceColor.meshPerAttribute === 1)) &&
      !Object.values(mesh.geometry.attributes).some(
        (a) =>
          a instanceof T.InstancedBufferAttribute ||
          a instanceof T.InterleavedBufferAttribute,
      );
    batches.push({
      packed: compact
        ? new T.InstancedBufferAttribute(
            new Float32Array(mesh.instanceMatrix.array.length),
            16,
          ).setUsage(T.DynamicDrawUsage)
        : undefined,
      packedColors:
        compact && mesh.instanceColor
          ? new T.InstancedBufferAttribute(
              new Float32Array(mesh.instanceColor.array.length),
              3,
            ).setUsage(T.DynamicDrawUsage)
          : undefined,
      slots: compact
        ? new Uint32Array(mesh.instanceMatrix.count).fill(0xffffffff)
        : undefined,
      savedCount: 0,
      changed: true,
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
      for (const entry of singles) {
        const { mesh, box, world, bounds, position } = entry;
        if (
          !mesh.visible ||
          !mesh.frustumCulled ||
          mesh.children.length ||
          mesh.material !== entry.material ||
          mesh.geometry.boundingBox !== bounds ||
          mesh.geometry.attributes.position !== position ||
          position.version !== entry.version
        )
          continue;
        if (!world.equals(mesh.matrixWorld))
          box.copy(bounds).applyMatrix4(world.copy(mesh.matrixWorld));
        if (!view.intersectsBox(box)) {
          skipped.push(mesh);
          mesh.visible = false;
        }
      }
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
          entry.changed = true;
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
        } else if (
          entry.packed &&
          entry.slots &&
          !!entry.packedColors === !!mesh.instanceColor
        ) {
          const { slots, packed } = entry;
          let n = 0;
          for (; i < mesh.count; i++) {
            if (!view.intersectsBox(boxes[i])) continue;
            if (slots[n] !== i) entry.changed = true;
            slots[n++] = i;
          }
          if (n === mesh.count || mesh.count - n < mesh.count / 8) continue;
          const colors = mesh.instanceColor,
            rgb = entry.packedColors;
          if (colors && rgb) {
            if (
              entry.changed ||
              n !== entry.packedCount ||
              entry.colors !== colors ||
              entry.colorVersion !== colors.version
            ) {
              for (let j = 0; j < n; j++) rgb.copyAt(j, colors, slots[j]);
              rgb.clearUpdateRanges();
              rgb.addUpdateRange(0, n * 3);
              rgb.needsUpdate = true;
              entry.colorVersion = colors.version;
              entry.colors = colors;
            }
            mesh.instanceColor = rgb;
          }
          if (entry.changed || n !== entry.packedCount) {
            // A train rolling outside the frustum shouldn't upload the
            // stationary train on the platform on every tick.
            if (
              !mesh.userData.rigidMotion ||
              !sameTransforms(packed, mesh.instanceMatrix, slots, n)
            ) {
              for (let j = 0; j < n; j++)
                packed.copyAt(j, mesh.instanceMatrix, slots[j]);
              packed.clearUpdateRanges();
              packed.addUpdateRange(0, n * 16);
              packed.needsUpdate = true;
            }
            entry.packedCount = n;
            entry.changed = false;
          }
          // Three caches the sphere on the mesh, including during sorting.
          // Its first computation must include the offscreen instances too.
          if (!mesh.boundingSphere) mesh.computeBoundingSphere();
          entry.savedCount = mesh.count;
          entry.matrices = mesh.instanceMatrix;
          mesh.instanceMatrix = packed;
          mesh.count = n;
          compacted.push(entry);
        }
      }
    },
    restore() {
      for (const mesh of skipped) mesh.visible = true;
      skipped.length = 0;
      for (const entry of compacted) {
        entry.mesh.instanceMatrix = entry.matrices!;
        if (entry.colors) entry.mesh.instanceColor = entry.colors;
        entry.mesh.count = entry.savedCount;
      }
      compacted.length = 0;
    },
  };
}
