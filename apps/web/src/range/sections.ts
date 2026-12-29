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
export function lathe(
  ...args: ConstructorParameters<typeof T.LatheGeometry>
): T.BufferGeometry {
  return resolve(key(args), () => new T.LatheGeometry(...args));
}
type Part = [number[], number[], number[], [number, number, number][], boolean];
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
  if (["office", "hospital", "atoll", "jungle", "eclipse"].includes(id))
    return {};
  const response = await fetch("/scenery/sections/" + id + ".json", { signal });
  if (!response.ok) throw Error("Unavailable shape pack " + id);
  return response.json();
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
  const [p, uv, indices, groups, indexed] = part;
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
  if (indexed) g.setIndex(indices);
  for (const group of groups) g.addGroup(...group);
  g.computeVertexNormals();
  return g;
}
