import { RANGE_MAPS } from "./mapList";
import * as T from "three";

function key(data: unknown) {
  const text = JSON.stringify(data, (_, v) =>
    typeof v === "number" ? Math.round(v * 1e6) : v,
  );
  let a = 2166136261,
    b = 333333331;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619);
    b = Math.imul(b ^ text.charCodeAt(i), 65599);
  }
  return (a >>> 0).toString(36) + "-" + (b >>> 0).toString(36);
}

export function extrude(
  ...args: ConstructorParameters<typeof T.ExtrudeGeometry>
): T.BufferGeometry {
  const [shape, settings] = args;
  const k = key([
    Array.isArray(shape)
      ? shape.map((s) => s.extractPoints(settings?.curveSegments ?? 12))
      : shape?.extractPoints(settings?.curveSegments ?? 12),
    settings,
  ]);
  return resolve(k, () => new T.ExtrudeGeometry(...args));
}
export function panel(id: string, shape: T.Shape, segments = 12) {
  return builtForm(
    id + "/panel",
    [shape.extractPoints(segments), segments],
    () => new T.ShapeGeometry(shape, segments),
  );
}
export function lathe(
  ...args: ConstructorParameters<typeof T.LatheGeometry>
): T.BufferGeometry {
  return resolve(key(args), () => new T.LatheGeometry(...args));
}
type Part = [
  number[],
  number[],
  number[],
  [number, number, number][],
  boolean,
  number[]?,
];
export type Pack = Record<string, Part>;
let library: Pack | undefined;

// Map construction is synchronous. Do not retain decoded packs across visits.
export function withSections<R>(parts: Pack, build: () => R) {
  const previous = library;
  library = parts;
  try {
    return build();
  } finally {
    library = previous;
  }
}
export async function loadSections(
  id: string,
  signal: AbortSignal,
): Promise<Pack> {
  const hasSections = ![
    "office",
    "hospital",
    "atoll",
    "jungle",
    "eclipse",
  ].includes(id);
  const [sections, forms] = await Promise.all([
    hasSections
      ? fetch("/scenery/sections/" + id + ".json", { signal }).then(
          (response) => {
            if (!response.ok) throw Error("Unavailable shape pack " + id);
            return response.json();
          },
        )
      : {},
    loadForms(id, signal).catch((error) => {
      if (signal.aborted) throw error;
      return {};
    }),
  ]);
  return Object.assign(sections, forms);
}
// Foundry owns a separate room builder. Every other venue has fixed
// Blender fittings alongside the removable pieces on its stock frames.
export const formRanges: string[] = RANGE_MAPS.map((m) => m.id).filter(
  (id) => id !== "foundry",
);
async function loadForms(id: string, signal: AbortSignal): Promise<Pack> {
  if (!formRanges.includes(id)) return {};
  const response = await fetch("/scenery/forms/" + id + ".json.gz", { signal });
  if (!response.ok) return {};
  const bytes = await response.arrayBuffer();
  const header = new Uint8Array(bytes);
  // Some static hosts already serve the file with Content-Encoding: gzip.
  if (header[0] === 31 && header[1] === 139) {
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).json();
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
function resolve(id: string, make: () => T.BufferGeometry) {
  const part = library?.[id];
  if (!part) {
    const g = make();
    if (import.meta.env.DEV)
      (
        globalThis as typeof globalThis & {
          __captureSection?: (key: string, g: T.BufferGeometry) => void;
        }
      ).__captureSection?.(id, g);
    return g;
  }
  const [p, uv, indices, groups, indexed, colour] = part;
  const g = new T.BufferGeometry();
  g.name = "Blender / " + id;
  function attribute(src: number[], stride: number) {
    const a = new Float32Array(indexed ? src.length : indices.length * stride);
    if (indexed) for (let i = 0; i < a.length; i++) a[i] = src[i] * 0.00001;
    else
      for (let j = 0; j < indices.length; j++)
        for (let k = 0; k < stride; k++)
          a[j * stride + k] = src[indices[j] * stride + k] * 0.00001;
    return new T.BufferAttribute(a, stride);
  }
  g.setAttribute("position", attribute(p, 3));
  g.setAttribute("uv", attribute(uv, 2));
  if (colour) g.setAttribute("color", attribute(colour, 3));
  if (indexed) g.setIndex(indices);
  for (const group of groups) g.addGroup(...group);
  g.computeVertexNormals();
  return g;
}

// Building subassemblies are measured before world transforms or instancing.
// The offline pass retains the builder's attribute layout and material slots.
export function builtForm(
  name: string,
  dimensions: unknown[],
  make: () => T.BufferGeometry,
) {
  const id = name + "/" + key(dimensions);
  return resolve(id, make);
}
