import { MeshoptSimplifier } from "meshoptimizer/simplifier";

export type CoatData = {
  index: Uint32Array;
  pos: Float32Array;
  nrm: Float32Array;
  tint: Float32Array;
  coat: Float32Array;
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
};
export type CoatLevels = {
  index: Uint32Array;
  ranges: { start: number; count: number; error: number }[];
  radius: number;
};

// Run in the meshing worker. All levels refer to the SAME vertices, weights,
// strand attributes and pose atlas. Only the triangle lists vary. The skin,
// eyes, fins and membranes are never simplified.
export async function buildCoatLevels(
  data: CoatData,
): Promise<CoatLevels | undefined> {
  const { pos, nrm, tint, coat, skinWeight, skinIndex } = data;
  if (!MeshoptSimplifier.supported) return;
  await MeshoptSimplifier.ready;
  const n = pos.length / 3;
  const attrs = new Float32Array(n * 10);
  let radius = 0,
    hairy = false;
  for (let i = 0; i < n; i++) {
    const p = 3 * i,
      a = i * 4,
      o = i * 10;
    const m = Math.round(tint[a + 3]);
    if ((m === 0 || m === 4 || m === 8 || m === 9) && coat[a + 2] > 0.0005)
      hairy = true;
    radius = Math.max(radius, Math.hypot(pos[p], pos[p + 1], pos[p + 2]));
    attrs[o] = nrm[p];
    attrs[o + 1] = nrm[p + 1];
    attrs[o + 2] = nrm[p + 2];
    attrs[o + 3] = coat[a + 2];
    attrs[o + 4] = coat[a + 3];
    attrs[o + 5] = tint[a];
    attrs[o + 6] = tint[a + 1];
    attrs[o + 7] = tint[a + 2];
    // Distinguish bones even at joints where the first weight is equal.
    for (let j = 0; j < 4; j++) {
      const bone = skinIndex[a + j],
        w = skinWeight[a + j];
      attrs[o + 8] += w * Math.sin(bone * 2.39);
      attrs[o + 9] += w * Math.cos(bone * 2.39);
    }
  }
  if (!hairy) return;
  const original = new Uint32Array(data.index);
  const parts: Uint32Array[] = [original];
  const ranges = [{ start: 0, count: original.length, error: 0 }];
  let size = original.length;
  // Large animals used to jump from a half-millimetre grid straight to
  // 1.2 mm. Fill that gap while retaining the same pixel-error ceiling.
  const tolerances = radius >= 0.55
    ? [0.00016, 0.0003, 0.00045, 0.00072, 0.00095, 0.0012, 0.0035]
    : [0.00016, 0.00045, 0.0012, 0.0035];
  for (const error of tolerances) {
    const [part, deviation] = MeshoptSimplifier.simplifyWithAttributes(
      original,
      pos,
      3,
      attrs,
      10,
      [0.004, 0.004, 0.004, 0.22, 0.006, 0.003, 0.003, 0.003, 0.009, 0.009],
      null,
      Math.max(3, Math.floor((original.length * 0.025) / 3) * 3),
      error,
      ["ErrorAbsolute", "LockBorder"],
    );
    if (part.length >= parts[parts.length - 1].length * 0.9 || !part.length)
      continue;
    ranges.push({ start: size, count: part.length, error: deviation });
    parts.push(part);
    size += part.length;
    if (part.length <= original.length * 0.026) break;
  }
  if (parts.length < 2) return;
  const index = new Uint32Array(size);
  parts.forEach((part, i) => index.set(part, ranges[i].start));
  return { index, ranges, radius };
}
