import * as T from "three";
import profiles from "./profiles.json";
import type { RangeMapId } from "./mapList";

type Wall = "quarry" | "rainscreen" | "wainscot" | "clapboard";
type Trim =
  | "cornice"
  | "gutter"
  | "soffit"
  | "casing"
  | "lint"
  | "rake"
  | "cap";
const styles: Record<RangeMapId, [Wall, Trim]> = {
  foundry: ["rainscreen", "gutter"],
  reactor: ["rainscreen", "soffit"],
  rooftop: ["rainscreen", "casing"],
  metro: ["wainscot", "soffit"],
  courtyard: ["quarry", "cap"],
  piazza: ["quarry", "cornice"],
  canal: ["quarry", "lint"],
  vault: ["wainscot", "cornice"],
  hangar: ["rainscreen", "gutter"],
  outpost: ["clapboard", "rake"],
  yard: ["quarry", "gutter"],
  docks: ["rainscreen", "gutter"],
  bazaar: ["wainscot", "lint"],
  ruin: ["quarry", "cap"],
  glasshouse: ["quarry", "casing"],
  dam: ["rainscreen", "soffit"],
  cinema: ["wainscot", "cornice"],
  office: ["rainscreen", "casing"],
  hospital: ["wainscot", "casing"],
  cathedral: ["quarry", "cornice"],
  matsuri: ["clapboard", "lint"],
  atoll: ["clapboard", "rake"],
  jungle: ["clapboard", "cap"],
  eclipse: ["rainscreen", "soffit"],
};
type Key = keyof typeof profiles;
export function roof(key: "hip" | "distantHip" | "vault") {
  const [p, f] = profiles[key];
  const g = new T.BufferGeometry();
  g.name = "Blender / " + key;
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      p.map((n) => n / 1e5),
      3,
    ),
  );
  g.setIndex(f);
  g.computeVertexNormals();
  const uv = new T.BufferAttribute(new Float32Array((p.length / 3) * 2), 2);
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(
      i,
      0.5 + (0.5 * p[i * 3]) / (key === "vault" ? 1008000 : 100000),
      0.5 + (0.5 * p[3 * i + 2]) / (key === "vault" ? 290000 : 100000),
    );
  }
  g.setAttribute("uv", uv);
  return g;
}

export function profile(
  key: Key,
  w: number,
  h: number,
  d: number,
  metres: number,
  vertical = false,
) {
  const [p, faces] = profiles[key];
  const g = new T.BufferGeometry();
  g.name = "Blender / " + key;
  const a = new Float32Array(faces.length * 3);
  // Limit reveals to a few centimetres even on a deep masonry block.
  const side = !vertical && d > w;
  const depth = side ? w : d;
  const relief = key === "flange" ? depth : Math.min(depth, 0.11);
  for (let i = 0; i < faces.length; i++) {
    const j = 3 * faces[i],
      u = p[j] / 1e5,
      v = p[j + 1] / 1e5,
      s = p[j + 2] / 1e5;
    const z = Math.sign(s) * (depth - relief) * 0.5 + s * relief;
    a[3 * i] = vertical ? -v * w : side ? z : u * w;
    a[3 * i + 1] = vertical ? u * h : v * h;
    a[3 * i + 2] = vertical ? z : side ? -u * d : z;
  }
  g.setAttribute("position", new T.BufferAttribute(a, 3));
  g.computeVertexNormals();
  const uv = new T.BufferAttribute(new Float32Array(faces.length * 2), 2);
  const n = g.attributes.normal;
  for (let i = 0; i < faces.length; i++) {
    const x = Math.abs(n.getX(i)),
      y = Math.abs(n.getY(i)),
      z = Math.abs(n.getZ(i));
    const u = x >= y && x >= z ? 2 : 0,
      v = y > x && y >= z ? 2 : 1;
    uv.setXY(i, a[i * 3 + u] / metres, a[i * 3 + v] / metres);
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

export function architecture(id: RangeMapId) {
  const [wall, trim] = styles[id];
  return (w: number, h: number, d: number, metres = 2.4) => {
    const run = Math.max(w, d),
      depth = Math.min(w, d);
    // Leave thin face plates, prop stock and decals on their authored UV layout.
    if (depth >= 0.055 && h >= 1.55 && run >= 1.4)
      return profile(wall, w, h, d, metres);
    if (depth >= 0.052 && h >= 0.07 && h <= 1.4 && run >= 2.2)
      return profile(depth > 1.3 ? "cap" : trim, w, h, d, metres);
    if (h >= 1.65 && depth >= 0.06 && run < 1.4)
      return profile("casing", w, h, d, metres, true);
    return undefined;
  };
}
