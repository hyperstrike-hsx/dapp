import { Line, Mesh, Points, Sprite, type Material, type Scene, type Object3D } from "three";

function excluded(m: Material) {
  return m.transparent || !m.depthWrite || m.alphaTest > 0;
}

// GTAO's normal override ignores alpha maps. Glass, decals and sprites must
// not write solid rectangles into its depth/normal buffer.
export function withOpaqueOccluders<T>(scene: Scene, render: () => T, omit?: ReadonlySet<Object3D>): T {
  const hidden: Object3D[] = [];
  scene.traverseVisible((object) => {
    const materials = object instanceof Mesh ? object.material : null;
    if (
      omit?.has(object) ||
      object instanceof Sprite ||
      object instanceof Points ||
      object instanceof Line ||
      (materials && (Array.isArray(materials) ? materials.some(excluded) : excluded(materials)))
    ) {
      hidden.push(object);
      object.visible = false;
    }
  });
  try {
    return render();
  } finally {
    hidden.forEach((object) => {
      object.visible = true;
    });
  }
}
