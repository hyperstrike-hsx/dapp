import { expect, it } from "vitest";
import { PerspectiveCamera } from "three";
import { RANGE_MAPS } from "./mapList";
import { present } from "./presentation";

it.each(RANGE_MAPS)("stays inside $id and hides every camera cut", ({ id }) => {
  const camera = new PerspectiveCamera();
  for (let i = 0; i < 4; i++) {
    const start = i * 11000;
    expect(present(camera, id, start)).toBe(i === 0 ? 1 : 0);
    const origin = camera.position.clone();
    const rotation = camera.quaternion.clone();
    expect(present(camera, id, start + 5500)).toBe(1);
    expect(camera.position.distanceTo(origin)).toBeLessThan(1);
    expect(camera.quaternion.angleTo(rotation)).toBeGreaterThan(0.1);
    expect(present(camera, id, start + 10999)).toBeLessThan(0.01);
    if (id === "matsuri" && i === 1) {
      // The glide stays over water for its whole length, clear of the
      // cherry roots at -12.26, the shop signs at -15.6 and both bridges.
      for (const point of [origin, camera.position]) {
        expect(point.x).toBeLessThan(-12.4);
        expect(point.x).toBeGreaterThan(-15);
        expect(point.z).toBeGreaterThan(-21);
        expect(point.z).toBeLessThan(4);
      }
    } else expect(Math.abs(camera.position.x)).toBeLessThan(8.6);
    expect(camera.position.z).toBeGreaterThan(-24);
    expect(camera.position.z).toBeLessThan(8);
  }
  present(camera, id, 5500);
  const mid = camera.matrixWorld.clone();
  present(camera, id, 0);
  present(camera, id, 5500);
  expect(camera.matrixWorld.equals(mid)).toBe(true);
});
