import * as T from "three";
import { beforeRemoval } from "./breakables";
import type { RangeEnvironment } from "./kit";

// Only solid, local emitters. Sky domes, signage, reflected highlights,
// particles and animated proxy props do not represent independent bulbs.
export function practicals(scene: T.Scene, range: RangeEnvironment) {
  const lamps: T.InstancedMesh[] = [];
  const lights: T.PointLight[] = [];
  scene.updateMatrixWorld(true);
  scene.traverseVisible((o) => {
    if (o instanceof T.PointLight && o.distance > 0) lights.push(o);
    if (
      !(o instanceof T.InstancedMesh) ||
      !o.count ||
      o.userData.assembly ||
      o.userData.infrastructure ||
      o.userData.fragile ||
      o.userData.animal ||
      o.userData.rangeAction ||
      o.userData.hazard ||
      o.instanceMatrix.usage === T.DynamicDrawUsage
    )
      return;
    const m = o.material;
    if (
      Array.isArray(m) ||
      m.transparent ||
      m.map ||
      m.blending === T.AdditiveBlending
    )
      return;
    const luminous =
      m instanceof T.MeshStandardMaterial
        ? !m.emissiveMap &&
          m.emissiveIntensity *
            Math.max(m.emissive.r, m.emissive.g, m.emissive.b) >
            0.65
        : m instanceof T.MeshBasicMaterial &&
          Math.max(m.color.r, m.color.g, m.color.b) > 1.05;
    if (!luminous) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const transform = new T.Matrix4(),
      size = new T.Vector3(),
      box = new T.Box3();
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, transform);
      box
        .copy(o.geometry.boundingBox!)
        .applyMatrix4(transform.premultiply(o.matrixWorld))
        .getSize(size);
      if (size.length() > 4.5 || Math.min(size.x, size.y, size.z) > 0.52)
        return;
    }
    lamps.push(o);
  });
  const disabled = new Set<T.PointLight>();
  const at = new T.Vector3(),
    matrix = new T.Matrix4(),
    centre = new T.Vector3();
  for (const lamp of lamps) {
    const previous = beforeRemoval.get(lamp);
    beforeRemoval.set(lamp, (i) => {
      lamp.getMatrixAt(i, matrix);
      lamp.geometry
        .boundingBox!.getCenter(centre)
        .applyMatrix4(matrix)
        .applyMatrix4(lamp.matrixWorld);
      for (const light of lights)
        if (light.getWorldPosition(at).distanceToSquared(centre) < 0.55 ** 2)
          disabled.add(light);
      previous?.(i);
    });
    range.registerBreakable?.([lamp], "bulb");
  }
  return () => {
    for (const light of disabled) light.intensity = 0;
  };
}
