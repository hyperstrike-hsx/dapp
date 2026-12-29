import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import type { Pack } from "./sections";
import { fittedPart } from "./architecture";
import { RANGE_MAPS } from "./mapList";
import bays from "./bays.json";

const dir = new URL("../../public/scenery/sections/", import.meta.url);
it("ships finite Blender mesh buffers and contiguous material ranges", () => {
  const unique = new Set<string>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    expect(RANGE_MAPS.some((m) => file === m.id + ".json")).toBe(true);
    const pack: Pack = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
    for (const [key, [p, uv, indices, groups]] of Object.entries(pack)) {
      unique.add(key);
      expect(p.length / 3).toBe(uv.length / 2);
      expect(
        p.every(Number.isSafeInteger) && uv.every(Number.isSafeInteger),
      ).toBe(true);
      expect(indices.length % 3).toBe(0);
      expect(
        indices.every(
          (j) => Number.isSafeInteger(j) && j >= 0 && j < p.length / 3,
        ),
      ).toBe(true);
      let offset = 0;
      for (const [start, count] of groups) {
        expect(start).toBe(offset);
        offset += count;
      }
      if (groups.length) expect(offset).toBe(indices.length);
    }
  }
  expect(unique.size).toBeGreaterThanOrEqual(414);
});
it("keeps all fitted Blender parts closed and consistently wound", () => {
  for (const [name, [p, f]] of Object.entries(bays)) {
    const edges = new Map<string, number>();
    for (let j = 0; j < f.length; j++) {
      const a = f[j],
        b = f[j % 3 === 2 ? j - 2 : j + 1];
      const k = Math.min(a, b) + ":" + Math.max(a, b);
      edges.set(k, (edges.get(k) ?? 0) + (b > a ? 1 : -1));
    }
    expect(
      [...edges.values()].every((i) => !i),
      name,
    ).toBe(true);
    expect(p.every(Number.isFinite)).toBe(true);
  }
  const mesh = fittedPart("screen", 0.046, 4.83, 1.96);
  mesh.computeBoundingBox();
  expect(mesh.boundingBox!.max.x).toBeCloseTo(0.023, 5);
  expect(mesh.boundingBox!.max.y).toBeCloseTo(2.415, 5);
  expect(mesh.boundingBox!.max.z).toBeCloseTo(0.98, 5);
  mesh.dispose();
});
it("includes native 4K grain and a matching phone preview for each family", () => {
  for (const name of [
    "mineral",
    "ground",
    "soft",
    "metal",
    "manufactured",
    "organic",
  ]) {
    const atlas = readFileSync(new URL("../grain/" + name + ".ktx2", dir));
    expect(atlas.readUInt32LE(20)).toBe(4096);
    expect(atlas.readUInt32LE(24)).toBe(4096);
    expect(atlas.readUInt32LE(40)).toBe(13);
    const phone = readFileSync(new URL("../grain/" + name + ".webp", dir));
    expect(phone.toString("ascii", 8, 12)).toBe("WEBP");
    expect(phone.readUInt16LE(26) & 16383).toBe(1024);
    expect(phone.readUInt16LE(28) & 16383).toBe(1024);
  }
});
