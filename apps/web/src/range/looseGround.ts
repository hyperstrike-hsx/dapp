import * as T from "three";

// Concentrate the lattice in the playable footprint. The far apron still
// reaches its original boundary and uses the same metres per texture tile.
export function looseGround(w: number, d: number, z: number, snow: boolean) {
  const nx = 224,
    ny = 400;
  const g = new T.PlaneGeometry(w, d, nx, ny);
  const p = g.attributes.position as T.BufferAttribute,
    uv = g.attributes.uv;
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i,
        x = i === 0 ? -w / 2 : i === nx ? w / 2 : (i - nx / 2) * 0.1,
        y = j === 0 ? d / 2 : j === ny ? -d / 2 : (ny / 2 - j) * 0.1;
      p.setXYZ(k, x, y, 0);
      uv.setXY(k, x / w + 0.5, y / d + 0.5);
    }
  // Reserve the entire deformation envelope for the cached shot query.
  g.userData.dentDepth = 0.1;
  g.computeBoundingBox();
  g.boundingBox!.expandByVector(new T.Vector3(0, 0, 0.1));
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 0.1;
  const n = g.attributes.normal as T.BufferAttribute;
  function dent(at: T.Vector3) {
    const cx = nx / 2 + 10 * at.x,
      cy = ny / 2 + 10 * (at.z - z);
    for (const normals of [false, true]) {
      for (
        let j = Math.max(1, Math.floor(cy) - 5);
        j <= Math.min(ny - 1, cy + 5);
        j++
      ) {
        const a = Math.max(1, Math.floor(cx) - 5),
          b = Math.min(nx - 1, Math.ceil(cx) + 5);
        if (b < a) continue;
        for (let i = a; i <= b; i++) {
          const k = j * (nx + 1) + i;
          if (normals) {
            const dx = (p.getZ(k - 1) - p.getZ(k + 1)) * 5,
              dy = (p.getZ(k + nx + 1) - p.getZ(k - nx - 1)) * 5;
            const inv = 1 / Math.hypot(dx, dy, 1);
            n.setXYZ(k, dx * inv, dy * inv, inv);
          } else {
            const r = Math.hypot(i - cx, j - cy) * (snow ? 0.84 : 1);
            const cut =
              0.012 * Math.exp(-5 * (r - 1.76) ** 2) -
              0.063 * Math.exp(-1.35 * r * r);
            p.setZ(
              k,
              T.MathUtils.clamp(
                p.getZ(k) + cut * (0.82 + 0.36 * Math.random()),
                -0.095,
                0.029,
              ),
            );
          }
        }
        (normals ? n : p).addUpdateRange(
          3 * (j * (nx + 1) + a),
          3 * (b - a + 1),
        );
      }
    }
    p.needsUpdate = n.needsUpdate = true;
  }
  return { g, dent };
}
