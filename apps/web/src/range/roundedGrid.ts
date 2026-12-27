import * as T from "three";

// RoundedBoxGeometry expands a BoxGeometry grid to triangle soup before
// rounding it. Recover its original per-face grid only if all corners still
// match exactly after projection, weathering and other map-specific edits.
const grids = new Map<number, T.BufferAttribute>();
export function indexRoundedGrid(g: T.BufferGeometry) {
  if (
    g.type !== "RoundedBoxGeometry" ||
    g.index ||
    Object.keys(g.morphAttributes).length ||
    Object.keys(g.attributes).length !== 3
  )
    return;
  const n = g.attributes.position.count;
  const steps = Math.sqrt(n / 36);
  if (!Number.isInteger(steps) || steps < 2) return;
  let grid = grids.get(steps);
  if (!grid) {
    grid = new T.BoxGeometry(1, 1, 1, steps, steps, steps).index!;
    grids.set(steps, grid);
  }
  const size = 6 * (steps + 1) ** 2;
  const packed: Record<string, T.BufferAttribute> = {};
  for (const name of ["position", "normal", "uv"]) {
    const a = g.attributes[name];
    if (
      !(a instanceof T.BufferAttribute) ||
      a instanceof T.InstancedBufferAttribute ||
      a.usage !== T.StaticDrawUsage ||
      a.count !== n ||
      !(a.array instanceof Float32Array)
    )
      return;
    const stride = a.itemSize;
    const data = new Float32Array(size * stride);
    const index = grid.array;
    for (let i = 0; i < n; i++) {
      const dst = index[i] * stride;
      for (let k = 0; k < stride; k++) data[dst + k] = a.array[i * stride + k];
    }
    for (let i = 0; i < n; i++) {
      const src = index[i] * stride;
      for (let k = 0; k < stride; k++) {
        if (!Object.is(data[src + k], a.array[i * stride + k])) return;
      }
    }
    packed[name] = new T.BufferAttribute(data, stride, a.normalized);
  }
  for (const name in packed) g.setAttribute(name, packed[name]);
  g.setIndex(grid.clone());
}
