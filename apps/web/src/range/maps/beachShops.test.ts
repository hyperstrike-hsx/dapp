import { describe, expect, it } from "vitest";
import { Triangle } from "three";
import { surfShape } from "./beachShops";

describe.each([false, true])("rental boards, compact=%s", (compact) => {
  it.each([0, 1, 2])(
    "keeps the outline and rounded rails for style %i",
    (style) => {
      const { geo, h } = surfShape(style, compact);
      const pos = geo.getAttribute("position");
      const uv = geo.getAttribute("uv");
      const indices = geo.getIndex()!;
      const triangle = new Triangle();
      let smallest = Infinity;
      for (let i = 0; i < indices.count; i += 3) {
        triangle.setFromAttributeAndIndices(
          pos,
          indices.getX(i),
          indices.getX(i + 1),
          indices.getX(i + 2),
        );
        smallest = Math.min(smallest, triangle.getArea());
      }
      expect(smallest).toBeGreaterThan(0);
      expect(uv.array.every((v) => v >= 0 && v <= 1)).toBe(true);
      geo.computeBoundingBox();
      expect(geo.boundingBox!.max.y - geo.boundingBox!.min.y).toBeCloseTo(h);
      geo.dispose();
    },
  );
});
