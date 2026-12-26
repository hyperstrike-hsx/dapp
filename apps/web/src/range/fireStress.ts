// Dev-only load for benchmark-range.mjs. Use the same geometry, heat sources
// and occlusion queries even in rooms with no authored fuel storage.
import * as T from "three";
import { uniteParts } from "./fracture";
import type { RangeEnvironment } from "./kit";

export function fireStress(scene: T.Scene, range: RangeEnvironment) {
  function batch(xs: number[], tags: Record<string, unknown>) {
    const mesh = new T.InstancedMesh(
      new T.BoxGeometry(0.52, 0.64, 0.52),
      new T.MeshStandardMaterial(),
      xs.length,
    );
    xs.forEach((x, i) =>
      mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0.32, 1)),
    );
    // Keep the temporary test row out of the walking survey.
    Object.assign(mesh.userData, {
      looseCargo: true,
      walkThrough: true,
      ...tags,
    });
    scene.add(mesh);
    range.shootable.push(mesh);
    uniteParts([mesh]);
    return mesh;
  }
  const drums = batch([-3, 0, 3], {
    hazard: "fuel",
    barrel: true,
    retain: true,
  });
  const wood = batch([-3.8, -2.2, -0.8, 0.8, 2.2, 3.8], { impact: "wood" });
  const cardboard = batch([-4.5, -1.5, 1.5, 4.5], {
    impact: "wood",
    cardboard: true,
  });
  let rolls = 0;
  return {
    // First drum blows. The next two remain alight.
    roll: () => (++rolls === 1 ? 0 : 0.8),
    start(strike: (hit: T.Intersection) => void) {
      for (let i = 0; i < 3; i++) {
        const matrix = new T.Matrix4();
        drums.getMatrixAt(i, matrix);
        strike({
          object: drums,
          instanceId: i,
          point: new T.Vector3().setFromMatrixPosition(matrix),
          distance: 0,
        });
      }
    },
    sample() {
      let burning = 0;
      for (const m of [wood, cardboard])
        for (let i = 0; i < m.count; i++)
          if (m.geometry.attributes.burnFront.getW(i) > 0) burning++;
      return {
        burning,
        drums: drums.count,
        wood: wood.count,
        cardboard: cardboard.count,
      };
    },
  };
}
