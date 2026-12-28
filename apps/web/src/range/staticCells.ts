import * as T from "three";

// Avoid sending a whole courtyard's opaque detail when only one corner
// intersects the camera. Split between parts, never through a triangle.
// Use only for static scenery without gameplay IDs or blended draw order.
export function staticCells(parts: T.BufferGeometry[]) {
  const size = (part: T.BufferGeometry) =>
    part.index?.count ?? part.attributes.position.count;
  const maxIndices = 48000;
  if (parts.length < 2 || parts.reduce((n, p) => n + size(p), 0) <= maxIndices)
    return [parts];
  const centres = parts.map((geometry) => {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    return { geometry, p: geometry.boundingBox!.getCenter(new T.Vector3()) };
  });
  const result: T.BufferGeometry[][] = [];
  function split(list: typeof centres, depth: number) {
    const bounds = new T.Box3();
    let count = 0;
    for (const entry of list) {
      count += size(entry.geometry);
      bounds.expandByPoint(entry.p);
    }
    const w = bounds.max.x - bounds.min.x,
      d = bounds.max.z - bounds.min.z;
    if (count <= maxIndices || depth === 4 || Math.max(w, d) < 7) {
      result.push(list.map((t) => t.geometry));
      return;
    }
    const axis = w > d ? "x" : "z";
    const mid = (bounds.max[axis] + bounds.min[axis]) * 0.5;
    const left: typeof list = [],
      right: typeof list = [];
    for (const entry of list) (entry.p[axis] < mid ? left : right).push(entry);
    split(left, depth + 1);
    split(right, depth + 1);
  }
  split(centres, 0);
  return result;
}
