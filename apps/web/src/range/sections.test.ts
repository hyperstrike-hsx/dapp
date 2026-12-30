import { gunzipSync } from "node:zlib";
import { Vector3 } from "three";
import { checkDistrict, decodeDistrict } from "./skyline";
import { masonryBlock } from "./architecture";
import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import type { Pack } from "./sections";
import { fittedPart } from "./architecture";
import { RANGE_MAPS } from "./mapList";
import { districts } from "./grain";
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
it("assigns each range exactly one local finish sheet", () => {
  expect(Object.values(districts).flat().sort()).toEqual(
    RANGE_MAPS.map((r) => r.id).sort(),
  );
});
it("includes native 4K grain and a matching phone preview for each family", () => {
  for (const name of [
    ...Object.keys(districts),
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

it("retains the masonry footprint and unit normals at both detail levels", () => {
  for (const fine of [false, true]) {
    const g = masonryBlock(1.7, 0.3, 0.22, 0.036, fine);
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new Vector3()).toArray();
    [1.7, 0.3, 0.22].forEach((value, i) =>
      expect(size[i]).toBeCloseTo(value, 4),
    );
    const n = g.getAttribute("normal");
    for (let i = 0; i < n.count; i++)
      expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 4);
    g.dispose();
  }
});

it("ships the eight district batches with finite vertex and light data", () => {
  for (const tier of ["high", "lite"]) {
    const raw = gunzipSync(
      readFileSync(new URL("../district-" + tier + ".bin.gz", dir)),
    );
    const data = checkDistrict(
      new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4),
    );
    expect(data.every(Number.isFinite)).toBe(true);
    expect(data.length).toBeGreaterThan(104 * 10000);
    expect(() => checkDistrict(data.subarray(0, 100))).toThrow();
  }
});

it("accepts compressed and HTTP-decoded skyline responses", async () => {
  const packed = readFileSync(new URL("../district-lite.bin.gz", dir));
  const compressed = await decodeDistrict(Uint8Array.from(packed).buffer);
  const decoded = await decodeDistrict(
    Uint8Array.from(gunzipSync(packed)).buffer,
  );
  expect(compressed.length).toBe(decoded.length);
  expect(compressed.every((value, i) => value === decoded[i])).toBe(true);
});

it("loads Blender assemblies with valid UVs, paint and triangle references", async () => {
  const { formRanges } = await import("./sections");
  let total = 0;
  for (const id of formRanges) {
    const bytes = readFileSync(new URL("../forms/" + id + ".json.gz", dir));
    const pack: Pack = JSON.parse(gunzipSync(bytes).toString());
    for (const [key, [p, uv, indices, groups, , colour]] of Object.entries(
      pack,
    )) {
      expect(key.startsWith(id + "/"), key).toBe(true);
      expect(p.length / 3).toBe(uv.length / 2);
      expect(
        p.every(Number.isSafeInteger) && uv.every(Number.isSafeInteger),
      ).toBe(true);
      if (colour) expect(colour.length).toBe(p.length);
      expect(indices.length % 3).toBe(0);
      expect(
        indices.every(
          (j) => Number.isSafeInteger(j) && j >= 0 && j < p.length / 3,
        ),
      ).toBe(true);
      for (const [start, count] of groups)
        expect(start + count).toBeLessThanOrEqual(indices.length);
      total++;
    }
  }
  expect(total).toBeGreaterThanOrEqual(343);
});
it("provides a native 4K colour bake for each wall definition", async () => {
  const { WALLS } = await import("./walls");
  for (const name of Object.keys(WALLS)) {
    const file = readFileSync(new URL("../walls/" + name + ".webp", dir));
    expect(file.toString("ascii", 8, 16)).toBe("WEBPVP8X");
    for (const offset of [24, 27])
      expect(file.readUIntLE(offset, 3) + 1, name).toBe(4096);
  }
});
