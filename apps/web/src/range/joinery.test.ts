import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import solids from "./joinery.json";
import { joinery } from "./joinery";
import finishes from "./maps/finishes.json";

for (const name of Object.keys(solids) as (keyof typeof solids)[]) {
  it(name + " stays closed after cutting in either direction", () => {
    for (const [w, h, d] of [
      [0.35, 4, 11],
      [11, 4, 0.35],
    ]) {
      const g = joinery(name, w, h, d);
      g.computeBoundingBox();
      const b = g.boundingBox!;
      const edge = new Map<string, number>();
      const pos = g.attributes.position;
      for (const [i, n] of [w, h, d].entries()) {
        expect(b.max.getComponent(i)).toBeCloseTo(n / 2);
        expect(b.min.getComponent(i)).toBeCloseTo(-n / 2);
      }
      for (let i = 0; i < pos.count; i++) {
        const a = solids[name][1][i],
          b = solids[name][1][i % 3 === 2 ? i - 2 : i + 1];
        const k = a < b ? a + ":" + b : b + ":" + a;
        edge.set(k, (edge.get(k) ?? 0) + (a < b ? 1 : -1));
      }
      expect([...edge.values()].every((n) => n === 0)).toBe(true);
      expect(g.attributes.uv.array.every(Number.isFinite)).toBe(true);
      expect(g.attributes.normal.array.every(Number.isFinite)).toBe(true);
      g.dispose();
    }
  });
}
for (const sheet of new Set([
  ...Object.values(finishes),
  "polyps",
  "limestone",
  "granite",
  "copper",
  "ashlar",
  "cedar",
  "sailcloth",
])) {
  it(sheet + " has complete desktop and touch texture sets", () => {
    const family = Object.values(finishes).includes(sheet);
    for (const mobile of [false, true])
      for (const field of ["colour", "normal", "orm"]) {
        const bytes = readFileSync(
          new URL(
            "../../public/scenery/" +
              (family ? "details/" : "surfaces/") +
              sheet +
              "-" +
              field +
              (mobile ? "-mobile" : "") +
              ".ktx2",
            import.meta.url,
          ),
        );
        const width = mobile ? 1024 : 4096;
        expect(bytes.toString("ascii", 1, 7)).toBe("KTX 20");
        expect(bytes.readUInt32LE(20)).toBe(width);
        expect(bytes.readUInt32LE(24)).toBe(width);
        expect(bytes.readUInt32LE(40)).toBe(Math.log2(width) + 1);
        for (let level = 0; level <= Math.log2(width); level++) {
          const offset = 80 + 24 * level;
          const end =
            bytes.readBigUInt64LE(offset) + bytes.readBigUInt64LE(offset + 8);
          expect(Number(end)).toBeLessThanOrEqual(bytes.length);
        }
      }
  });
}
