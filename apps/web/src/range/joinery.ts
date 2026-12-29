import * as T from "three";
import solids from "./joinery.json";

// Blender stock is centred, one metre on each axis. Cut before projecting
// so extending a wall never stretches the grain on its returns.
export function joinery(
  key: keyof typeof solids,
  w: number,
  h: number,
  d: number,
  metres = 2.4,
) {
  const [points, faces] = solids[key];
  const side = (key === "course" || key === "panel" || key === "dado") && d > w;
  const beam = key === "lintel";
  const p = new Float32Array(faces.length * 3);
  for (let i = 0; i < faces.length; i++) {
    const k = faces[i] * 3,
      x = points[k],
      y = points[k + 1],
      z = points[k + 2];
    const [a, b, c] = side
      ? [z, y, -x]
      : beam
        ? w > d
          ? [y, -x, z]
          : [x, -z, y]
        : [x, y, z];
    p.set([w * a * 0.0001, h * b * 0.0001, d * c * 0.0001], 3 * i);
  }
  const g = new T.BufferGeometry();
  g.name = "Joinery / " + key;
  g.setAttribute("position", new T.BufferAttribute(p, 3));
  g.computeVertexNormals();
  const uv = new T.BufferAttribute(new Float32Array(faces.length * 2), 2);
  const n = g.attributes.normal;
  for (let i = 0; i < faces.length; i++) {
    const a = Math.abs(n.getX(i)),
      b = Math.abs(n.getY(i)),
      c = Math.abs(n.getZ(i));
    const u = a >= b && a >= c ? 2 : 0,
      v = b > a && b >= c ? 2 : 1;
    uv.setXY(i, p[3 * i + u] / metres, p[3 * i + v] / metres);
  }
  g.setAttribute("uv", uv);
  g.setIndex(
    new T.BufferAttribute(
      Uint16Array.from(faces, (_, i) => i),
      1,
    ),
  );
  return g;
}
