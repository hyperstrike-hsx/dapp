import * as T from "three";

// Clip the original two triangles separately against the same fracture cells.
// This keeps their winding and atlas UVs, even for rotated, non-square glazing.
export function paneFracture(source: T.BufferGeometry, hit: T.Vector3) {
  const pos = source.attributes.position,
    tex = source.attributes.uv;
  const vertices: number[] = [],
    uvs: number[] = [];
  const patches: { vertices: number[]; bounds: T.Box3 }[] = [];
  const triangles = [0, 3].map((offset) =>
    [0, 1, 2].map((n) => {
      const i = source.index?.getX(offset + n) ?? offset + n;
      return {
        p: new T.Vector3().fromBufferAttribute(pos, i),
        uv: tex ? new T.Vector2(tex.getX(i), tex.getY(i)) : new T.Vector2(),
      };
    }),
  );
  const [a, b, c] = triangles[0];
  const normal = new T.Triangle(a.p, b.p, c.p).getNormal(new T.Vector3());
  const x = b.p.clone().sub(a.p).normalize(),
    y = normal.clone().cross(x);
  const span = Math.max(...triangles.flat().map(({ p }) => p.distanceTo(hit)));
  // A crushed centre, radial splinters and larger outer pieces.
  const seeds = [hit];
  const phase = Math.random() * Math.PI;
  for (const [radius, count] of [
    [0.042, 8],
    [0.185, 11],
    [0.49, 15],
    [0.86, 16],
  ]) {
    for (let i = 0; i < count; i++) {
      const angle = phase + (2 * Math.PI * (i + Math.random() * 0.54)) / count;
      const r = radius * span * (0.78 + Math.random() * 0.42);
      seeds.push(
        hit
          .clone()
          .addScaledVector(x, r * Math.cos(angle))
          .addScaledVector(y, r * Math.sin(angle)),
      );
    }
  }
  const axis = new T.Vector3();
  for (const seed of seeds) {
    const patch = { vertices: [] as number[], bounds: new T.Box3() };
    for (const tri of triangles) {
      let poly = tri;
      for (const other of seeds) {
        if (other === seed) continue;
        axis.subVectors(other, seed);
        const mid = (seed.dot(axis) + other.dot(axis)) * 0.5;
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
      for (let j = 2; j < poly.length; j++) {
        for (const { p, uv } of [poly[0], poly[j - 1], poly[j]]) {
          patch.bounds.expandByPoint(p);
          patch.vertices.push(vertices.length / 3);
          vertices.push(p.x, p.y, p.z);
          uvs.push(uv.x, uv.y);
        }
      }
    }
    if (patch.vertices.length) patches.push(patch);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  return { geometry, patches };
}
