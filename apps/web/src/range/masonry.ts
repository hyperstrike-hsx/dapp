import * as T from "three";
import walls from "./masonry.json";

type Opening = {
  x: number;
  width: number;
  spring: number;
  sill?: number;
  flat?: boolean;
};

export function wallKey(w: number, h: number, d: number, openings: Opening[]) {
  return [
    w,
    h,
    d,
    ...openings.flatMap((o) => [
      o.x,
      o.width,
      o.spring,
      o.sill ?? -1,
      Number(!!o.flat),
    ]),
  ]
    .map((v) => Math.round(v * 1000))
    .join(",");
}

// Keep the old non-indexed triangle layout for the building batchers.
export function masonry(key: string, metres: number) {
  const data = (walls as Record<string, number[][]>)[key];
  if (!data)
    throw Error(
      "Missing Blender wall. Add dimensions to openings.json and run masonry.py: " +
        key,
    );
  const [p, f] = data;
  const g = new T.BufferGeometry();
  g.name = "Masonry / " + key;
  const a = new Float32Array(f.length * 3);
  for (let i = 0; i < f.length; i++)
    for (let j = 0; j < 3; j++) a[3 * i + j] = p[3 * f[i] + j] * 0.0001;
  g.setAttribute("position", new T.BufferAttribute(a, 3));
  g.computeVertexNormals();
  const uv = new T.BufferAttribute(new Float32Array(f.length * 2), 2);
  const n = g.attributes.normal;
  for (let i = 0; i < f.length; i++) {
    const x = Math.abs(n.getX(i)),
      y = Math.abs(n.getY(i)),
      z = Math.abs(n.getZ(i));
    uv.setXY(
      i,
      a[i * 3 + (x >= y && x >= z ? 2 : 0)] / metres,
      a[i * 3 + (y > x && y >= z ? 2 : 1)] / metres,
    );
  }
  g.setAttribute("uv", uv);
  return g;
}
