import * as T from "three";
import bays from "./bays.json";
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
const facades = {
  foundry: "rail",
  reactor: "hatch",
  rooftop: "rail",
  metro: "rail",
  courtyard: "ashlar",
  piazza: "cartouche",
  canal: "ashlar",
  vault: "brass",
  hangar: "hatch",
  outpost: "linenfold",
  yard: "ashlar",
  docks: "rail",
  bazaar: "cartouche",
  ruin: "ashlar",
  glasshouse: "coffer",
  dam: "rail",
  cinema: "brass",
  office: "coffer",
  hospital: "rail",
  cathedral: "cartouche",
  matsuri: "shoji",
  atoll: "linenfold",
  jungle: "shoji",
  eclipse: "hatch",
} as const satisfies Record<RangeMapId, keyof typeof bays>;
const meshes = { ...profiles, ...bays };
type Key = keyof typeof meshes;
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
  const [p, faces] = meshes[key];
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
  return finish(g, a, faces, metres);
}
function finish(
  g: T.BufferGeometry,
  a: Float32Array,
  faces: number[],
  metres: number,
) {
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

// Preserve the baked pivot and scale all axes for instanced fittings.
export function fittedPart(
  key:
    | "barrier"
    | "firebox"
    | "flue"
    | "divider"
    | "mullion"
    | "deck"
    | "pier"
    | "jamb"
    | "shrine"
    | "brace"
    | "slat"
    | "roofSheet"
    | "fluted"
    | "screen"
    | "ogive",
  w = 1,
  h = 1,
  d = 1,
  metres = 2.4,
) {
  const [p, f] = bays[key];
  const g = new T.BufferGeometry();
  g.name = "Blender / " + key;
  const a = new Float32Array(f.length * 3);
  for (let i = 0; i < f.length; i++) {
    a[3 * i] = (p[3 * f[i]] * w) / 1e5;
    a[3 * i + 1] = (p[3 * f[i] + 1] * h) / 1e5;
    a[3 * i + 2] = (p[3 * f[i] + 2] * d) / 1e5;
  }
  return finish(g, a, f, metres);
}

// Scale the flat spans independently from the bevel. This keeps the arris
// radius constant along a lintel as well as a square ashlar block.
export function masonryBlock(
  w: number,
  h: number,
  d: number,
  radius: number,
  fine = true,
) {
  const [points, faces] = fine ? bays.dressed : bays.block;
  const r = Math.min(radius, Math.min(w, h, d) * 0.2);
  const half = [w / 2, h / 2, d / 2];
  const positions = new Float32Array(faces.length * 3);
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < faces.length; i++) {
    let length = 0;
    for (let k = 0; k < 3; k++) {
      const n = points[faces[i] * 3 + k] / 100000;
      const offset = (n - Math.sign(n) * 0.4) * 10;
      positions[i * 3 + k] = Math.sign(n) * (half[k] - r) + offset * r;
      normals[i * 3 + k] = offset;
      length += offset * offset;
    }
    const scale = 1 / Math.sqrt(length);
    for (let k = 0; k < 3; k++) normals[i * 3 + k] *= scale;
  }
  const g = new T.BufferGeometry();
  g.name = "Blender / dressed masonry";
  g.setAttribute("position", new T.BufferAttribute(positions, 3));
  g.setAttribute("normal", new T.BufferAttribute(normals, 3));
  g.setAttribute(
    "uv",
    new T.BufferAttribute(new Float32Array(faces.length * 2), 2),
  );
  return g;
}

// Keep full-width bearing planes where adjacent pieces support each other.
// Relief is applied across the short axis so long rails keep a constant edge.
export function structuralMember(
  w: number,
  h: number,
  d: number,
  metres = 2.4,
) {
  const run = Math.max(w, d),
    depth = Math.min(w, d);
  if (depth < 0.024 || h < 0.025 || Math.max(h, run) < 0.34) return;
  if (h >= run * 1.65 && depth >= run * 0.32)
    return fittedPart(depth > 0.085 ? "divider" : "mullion", w, h, d, metres);
  if (run >= 0.6 && depth >= 0.4 && h <= depth * 0.48)
    return fittedPart("deck", w, h, d, metres);
  if (run >= 0.4 && run >= depth * 2.2 && run >= h * 1.6)
    return profile("threshold", w, h, d, metres);
  if (h >= 0.46 && run >= 0.28 && depth >= 0.038)
    return profile("threshold", w, h, d, metres);
}

export function architecture(id: RangeMapId) {
  const [wall, trim] = styles[id];
  return (w: number, h: number, d: number, metres = 2.4) => {
    const run = Math.max(w, d),
      depth = Math.min(w, d);
    // Leave thin face plates, prop stock and decals on their authored UV layout.
    // Framed returns on individual bays only. Keep the continuous courses
    // on long runs and the full-depth rim where adjoining panels meet.
    if (
      depth >= 0.065 &&
      depth <= 1.35 &&
      h >= 0.62 &&
      run >= 0.8 &&
      run / h >= 0.55 &&
      run / h <= 2.85 &&
      run >= depth * 2
    )
      return profile(facades[id], w, h, d, metres);
    if (depth >= 0.055 && h >= 1.55 && run >= 1.4)
      return profile(wall, w, h, d, metres);
    if (depth >= 0.052 && h >= 0.07 && h <= 1.4 && run >= 2.2)
      return profile(depth > 1.3 ? "cap" : trim, w, h, d, metres);
    if (h >= 1.65 && depth >= 0.06 && run < 1.4)
      return fittedPart(wall === "quarry" ? "pier" : "jamb", w, h, d, metres);
    if (h >= 0.11 && h < 0.62 && depth >= 0.075 && run >= 1.12)
      return profile("lint", w, h, d, metres);
    if (
      depth >= 0.047 &&
      run >= 0.7 &&
      depth <= 0.31 &&
      h >= 0.065 &&
      h <= 0.45
    )
      return profile(
        wall === "quarry"
          ? "sill"
          : wall === "rainscreen"
            ? "stringer"
            : wall === "clapboard"
              ? "bullnose"
              : "dripEdge",
        w,
        h,
        d,
        metres,
      );
    return structuralMember(w, h, d, metres);
  };
}
