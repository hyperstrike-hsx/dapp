import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { expect, it } from "vitest";
import { indexRoundedGrid } from "./roundedGrid";
import { projectUv, indexedPart } from "./kit";

it.each([1, 2, 3])(
  "packs rounded hardware with %i bevel segments losslessly",
  (steps) => {
    const part = projectUv(new RoundedBoxGeometry(3, 0.1, 1, steps, 0.04), 1.6);
    const expanded = part.clone();
    const copy = indexedPart(part);
    expect(part.index).toBeNull();
    indexRoundedGrid(part);
    for (const g of [part, copy]) {
      expect(g.attributes.position.count).toBeLessThan(
        expanded.attributes.position.count / 3,
      );
      const restored = g.toNonIndexed();
      for (const name of ["position", "normal", "uv"])
        expect(restored.attributes[name].array).toEqual(
          expanded.attributes[name].array,
        );
    }
  },
);

it("leaves a custom UV seam in the original flat geometry", () => {
  const part = new RoundedBoxGeometry(1, 1, 1, 3, 0.07);
  part.attributes.uv.setX(1, 123);
  const positions = part.attributes.position;
  indexRoundedGrid(part);
  expect(part.index).toBeNull();
  expect(part.attributes.position).toBe(positions);
});
