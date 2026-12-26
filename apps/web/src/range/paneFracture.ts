import * as T from "three";

// Keep the original cutting surface separate from the closed render mesh.
// This also avoids fracturing the perimeter bevel as a second sheet.
export const paneFace = new WeakMap<T.BufferGeometry, T.BufferGeometry>();
export const glassDepth = 0.024;
export function isSheet(g: T.BufferGeometry) {
  return (
    (g.index?.count ?? g.attributes.position.count) === 6 ||
    g instanceof T.CircleGeometry ||
    g instanceof T.ShapeGeometry
  );
}
export function laminate(face: T.BufferGeometry) {
  const { geometry } = paneFracture(face, new T.Vector3(), glassDepth, true);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  paneFace.set(geometry, face);
  return geometry;
}

export function paneFracture(
  source: T.BufferGeometry,
  hit: T.Vector3,
  thickness = 0,
  whole = false,
) {
  const pos = source.attributes.position,
    tex = source.attributes.uv;
  const vertices: number[] = [],
    uvs: number[] = [];
  const patches: { vertices: number[]; bounds: T.Box3 }[] = [];
  // The range uses convex, affinely mapped lights. Walk the perimeter
  // once so cut edges never follow an internal triangulation seam.
  const contour =
    source instanceof T.CircleGeometry
      ? Array.from({ length: pos.count - 2 }, (_, i) => i + 1)
      : source instanceof T.ShapeGeometry
        ? Array.from({ length: pos.count }, (_, i) => pos.count - 1 - i)
        : [0, 1, 4, 2].map((i) => source.index?.getX(i) ?? i);
  const polygon = contour.map((i) => ({
    p: new T.Vector3().fromBufferAttribute(pos, i),
    uv: tex ? new T.Vector2(tex.getX(i), tex.getY(i)) : new T.Vector2(),
  }));
  const [a, b, c] = polygon;
  const normal = new T.Triangle(a.p, b.p, c.p).getNormal(new T.Vector3());
  if (
    source.attributes.normal &&
    normal.dot(
      new T.Vector3().fromBufferAttribute(source.attributes.normal, 0),
    ) < 0
  ) {
    normal.negate();
    polygon.reverse();
  }
  const x = b.p.clone().sub(a.p).normalize(),
    y = normal.clone().cross(x);
  const span = Math.max(...polygon.map(({ p }) => p.distanceTo(hit)));
  // A crushed centre, radial splinters and larger outer pieces.
  hit = hit.clone().addScaledVector(normal, a.p.clone().sub(hit).dot(normal));
  const seeds = [hit];
  const phase = Math.random() * Math.PI;
  if (!whole)
    for (const [radius, count] of [
      [0.022, 10],
      [0.071, 14],
      [0.17, 18],
      [0.33, 22],
      [0.57, 25],
      [0.86, 25],
    ]) {
      for (let i = 0; i < count; i++) {
        const angle =
          phase + (2 * Math.PI * (i + Math.random() * 0.54)) / count;
        const r = radius * span * (0.78 + Math.random() * 0.42);
        seeds.push(
          hit
            .clone()
            .addScaledVector(x, r * Math.cos(angle))
            .addScaledVector(y, r * Math.sin(angle)),
        );
      }
    }
  const offset = normal.clone().multiplyScalar(-thickness);
  const axis = new T.Vector3();
  for (const seed of seeds) {
    const patch = { vertices: [] as number[], bounds: new T.Box3() };
    {
      let poly = polygon;
      for (const other of seeds) {
        if (other === seed) continue;
        axis.subVectors(other, seed);
        const mid = (seed.dot(axis) + other.dot(axis)) * 0.5;
        // Skip a bisector when it cannot cut this cell.
        let inside = 0;
        for (const v of poly) if (v.p.dot(axis) < mid) inside++;
        if (inside === poly.length) continue;
        if (!inside) {
          poly = [];
          break;
        }
        const next: typeof poly = [];
        let prev = poly[poly.length - 1],
          d = prev.p.dot(axis) - mid;
        for (const v of poly) {
          const h = v.p.dot(axis) - mid;
          if (d < 0 !== h < 0) {
            const t = d / (d - h);
            next.push({
              p: prev.p.clone().lerp(v.p, t),
              uv: prev.uv.clone().lerp(v.uv, t),
            });
          }
          if (h < 0) next.push(v);
          prev = v;
          d = h;
        }
        poly = next;
        if (poly.length < 3) break;
      }
      if (poly.length < 3) continue;
      const push = (v: typeof a, depth = 0) => {
        axis.copy(v.p).addScaledVector(offset, depth);
        patch.bounds.expandByPoint(axis);
        patch.vertices.push(vertices.length / 3);
        vertices.push(axis.x, axis.y, axis.z);
        uvs.push(v.uv.x, v.uv.y);
      };
      // A sloped arris catches light independently of the face and edge.
      const centre = new T.Vector3();
      for (const v of poly) centre.add(v.p);
      centre.divideScalar(poly.length);
      const face = thickness
        ? poly.map((v) => ({
            p: v.p
              .clone()
              .lerp(
                centre,
                Math.min(
                  0.11,
                  (thickness * 0.18) / Math.max(0.001, v.p.distanceTo(centre)),
                ),
              ),
            uv: v.uv,
          }))
        : poly;
      for (let j = 2; j < poly.length; j++) {
        push(face[0]);
        push(face[j - 1]);
        push(face[j]);
        if (thickness) {
          push(poly[0], 1);
          push(poly[j], 1);
          push(poly[j - 1], 1);
        }
      }
      if (thickness)
        for (let j = 0; j < poly.length; j++) {
          const k = (j + 1) % poly.length;
          if (poly[j].p.distanceToSquared(poly[k].p) < 1e-10) continue;
          push(face[j]);
          push(poly[j], 0.18);
          push(poly[k], 0.18);
          push(face[j]);
          push(poly[k], 0.18);
          push(face[k]);
          push(poly[j], 0.18);
          push(poly[j], 1);
          push(poly[k], 1);
          push(poly[j], 0.18);
          push(poly[k], 1);
          push(poly[k], 0.18);
        }
    }
    if (patch.vertices.length) patches.push(patch);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  return { geometry, patches };
}
