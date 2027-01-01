import { expect, it } from "vitest";
import { Body, Plane, World, Sphere, Vec3 } from "cannon-es";
import { type BufferAttribute, Scene, Vector3 } from "three";
import { bindSoil, looseGround, soils } from "./looseGround";

it.each([true, false])(
  "compresses alternating soles and raises a lip without decals (compact %s)",
  (compact) => {
    const { g, step } = looseGround(40, 50, 0, false, compact);
    const p = g.attributes.position as BufferAttribute;
    step(new Vector3(0, 1.6, 0), 0, -1, 1);
    let left = 0,
      right = 0,
      rim = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) < -0.005) {
        if (p.getX(i) < 0) left++;
        else right++;
      }
      if (p.getZ(i) > 0) rim++;
    }
    expect(left).toBeGreaterThan(4);
    expect(right).toBe(0);
    expect(rim).toBeGreaterThan(0);
    expect(p.updateRanges.length).toBeLessThan(24);
    g.dispose();
  },
);

it("transfers impact energy from Cannon contacts, without compressing resting bodies each frame", () => {
  const scene = new Scene(),
    soil = looseGround(80, 80, 0, false);
  soils.set(scene, soil);
  const world = new World({ gravity: new Vec3(0, -9.81, 0) });
  const floor = new Body({ shape: new Plane() });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floor);
  bindSoil(scene, floor);
  for (const x of [-1, 1])
    world.addBody(
      new Body({
        shape: new Sphere(0.18),
        mass: x < 0 ? 0.2 : 3,
        position: new Vec3(x, 1, 0),
      }),
    );
  for (let i = 0; i < 120; i++) world.step(1 / 60);
  const p = soil.g.attributes.position as BufferAttribute;
  let light = 0,
    heavy = 0;
  for (let i = 0; i < p.count; i++)
    if (p.getX(i) < 0) light = Math.min(light, p.getZ(i));
    else heavy = Math.min(heavy, p.getZ(i));
  expect(heavy).toBeLessThan(light);
  expect(light).toBeLessThan(0);
  expect(p.version).toBe(2);
  soil.g.dispose();
});

it("samples the actual dent for resting fragments at and between vertices", () => {
  const soil = looseGround(80, 80, -10, false);
  soil.dent(new Vector3(0, 0, -10));
  expect(soil.height(0, -10)).toBeCloseTo(-0.063);
  const mid = soil.height(1 / 32, -10 + 1 / 32);
  expect(mid).toBeCloseTo(soil.height(1 / 16, -10));
  expect(soil.height(35, -10)).toBe(0);
  soil.g.dispose();
});

it("leaves snow untouched by steps and landings while retaining craters", () => {
  const soil = looseGround(40, 50, 0, true);
  const at = new Vector3();
  soil.step(at, 0, 1, 1);
  soil.step(at, 0, -1, 1.8);
  expect((soil.g.attributes.position as BufferAttribute).version).toBe(0);
  soil.dent(at);
  expect(soil.height(0, 0)).toBeLessThan(0);
  soil.g.dispose();
});
