import { groundPatrol, route } from "./fauna";
import { probeLight } from "./probes";
import { it, expect } from "vitest";
import { createAnimal, listSpecies } from "procedural-animals";
import * as T from "three";
import { residents, studies, castFor, habitat } from "./habitats";
import { RANGE_MAPS } from "./mapList";
import type { Kit } from "./kit";
import { anatomy } from "./maps/marine";
import { crabTrack, tidePool } from "./maps/tidePool";
import { shoreDistance } from "./maps/shore";

it("covers every range and the upstream species catalogue", () => {
  const seen = new Set<string>();
  for (const { id } of RANGE_MAPS) {
    expect(residents[id].length).toBeGreaterThan(0);
    for (const a of castFor(id, null)) seen.add(a.id);
  }
  for (const [id, map] of Object.entries(studies)) {
    const [guest] = castFor(map, id);
    expect(guest.id).toBe(id);
    const returns = Array.from(
      { length: 6 },
      (_, i) => castFor(map, null, i * 2 + 1)[0].id,
    );
    expect(returns).toContain(guest.id);
    seen.add(guest.id);
  }
  expect([...seen].sort()).toEqual(listSpecies().sort());
  expect(castFor("hospital", "shark")).toEqual(residents.hospital);
  expect(castFor("metro", "__proto__")).toEqual(residents.metro);
});
it("keeps turning animals inside a clear aisle and rejects blocked rooms", () => {
  expect(habitat("cat", { blocked: () => true }, 1)).toBeNull();
  const h = habitat("cat", { blocked: (x) => x > 0 }, 1)!;
  expect(h.x + h.rx).toBeLessThan(0);
});
it("keeps shore crabs on sand through sustained and distant hits at variable frame rates", () => {
  const a = crabTrack(0.48, 2),
    b = crabTrack(0.48, 2);
  let t = 0;
  for (let i = 0; i < 1800; i++) {
    const before = a.x,
      dt = [1 / 30, 1 / 120, 1 / 60, 0.075][i % 4];
    if (i % 5 === 0) a.scare(new T.Vector3(a.x, 1.3, a.z), 1);
    b.scare(new T.Vector3(85, 1, 39), 1);
    t += dt;
    a.step(t, dt);
    b.step(t, dt);
    expect(Math.abs(a.x - before)).toBeLessThan(dt * 0.9);
    expect(shoreDistance(a.x, a.z)).toBeLessThan(-0.3);
  }
  expect(a.x).toBeLessThan(b.x - 0.25);
});

it("varies patrols within the surveyed ground and separates residents", () => {
  const floor = { blocked: () => false };
  const h = habitat("cat", floor, 1)!;
  const second = habitat("goat", floor, 1, [h])!;
  const p = new T.Vector3(),
    v = new T.Vector3();
  route(h, 0, 9, p, v);
  const first = p.clone();
  route(h, 2 * Math.PI, 9, p, v);
  expect(first.distanceTo(p)).toBeGreaterThan(0.03);
  for (let i = 0; i < 1800; i++) {
    route(h, i * 0.01, 9, p, v);
    expect(v.length()).toBeGreaterThan(0.25);
    expect(Math.abs(p.x - h.x)).toBeLessThanOrEqual(h.rx);
    expect(Math.abs(p.z - h.z)).toBeLessThanOrEqual(h.rz);
    expect(
      Math.abs(p.x - second.x) > second.rx ||
        Math.abs(p.z - second.z) > second.rz,
    ).toBe(true);
  }
});
it("walks on the rig's own steps and comes to rest without sliding", async () => {
  const h = habitat("cat", { blocked: () => false }, 1)!;
  const position = new T.Vector3(),
    tangent = new T.Vector3();
  const heading = route(h, 0, 15, position, tangent);
  const animal = await createAnimal("cat", {
    seed: 15,
    position,
    heading,
    worker: false,
    quality: "low",
  });
  const steer = groundPatrol(animal, h, 0);
  const steps = new Set<string>();
  animal.on("footstep", (e) => steps.add(e.foot));
  try {
    for (const fps of [60, 120]) {
      const start = animal.position.clone();
      steps.clear();
      for (let frame = 0; frame < fps * 4; frame++) {
        const planted = animal.position.clone();
        steer(0.52);
        expect(animal.position.equals(planted)).toBe(true);
        animal.update(1 / fps);
      }
      expect(steps.size).toBeGreaterThanOrEqual(2);
      expect(animal.position.distanceTo(start)).toBeGreaterThan(0.7);
      const stopped = new T.Vector3();
      for (let frame = 0; frame < 2 * fps; frame++) {
        steer(0);
        animal.update(1 / fps);
        if (frame === fps) stopped.copy(animal.position);
      }
      expect(animal.position.distanceTo(stopped)).toBeLessThan(0.001);
    }
  } finally {
    animal.dispose();
  }
}, 20000);

it("lights the coats from a uniform room probe without a directional bias", () => {
  const data = new Uint16Array(768 * 1024 * 4).fill(
    T.DataUtils.toHalfFloat(0.35),
  );
  const texture = new T.DataTexture(
    data,
    768,
    1024,
    T.RGBAFormat,
    T.HalfFloatType,
  );
  texture.mapping = T.CubeUVReflectionMapping;
  const sh = probeLight(texture)!;
  for (const n of [
    new T.Vector3(1, 0, 0),
    new T.Vector3(0, 0, -1),
    new T.Vector3(0, 1, 0),
  ]) {
    expect(sh.getIrradianceAt(n, new T.Vector3()).x).toBeCloseTo(
      0.35 * Math.PI,
      2,
    );
  }
  texture.dispose();
});

it.each([true, false])(
  "keeps the octopus anchored while only the nearby den responds, high=%s",
  (high) => {
    const scene = new T.Scene();
    const kit = {
      scene,
      high,
      probeHidden: [],
      track: (resource: unknown) => resource,
    } as unknown as Kit;
    const shore = tidePool(kit, anatomy(kit, { value: 0 }));
    shore.update(0, 0.016);
    const octos = scene.getObjectByName("Day octopus") as T.InstancedMesh;
    const crabs = scene.getObjectByName("Shore crabs") as T.InstancedMesh;
    const start = octos.instanceMatrix.array.slice();
    const point = new T.Vector3().fromArray(start, 12);
    shore.flee(point, 1);
    shore.update(0.016, 0.016);
    const pulse = octos.geometry.getAttribute("tide");
    expect(pulse.getY(0)).toBeGreaterThan(0.9);
    expect(pulse.getY(1)).toBe(0);
    for (let i = 1; i <= 200; i++) shore.update(i * 0.05, 0.05);
    expect(pulse.getY(0)).toBeLessThan(0.001);
    expect(octos.instanceMatrix.array).toEqual(start);
    for (const mesh of [octos, crabs]) {
      expect(mesh.geometry.getAttribute("tide").count).toBe(mesh.count);
      for (const a of Object.values(mesh.geometry.attributes))
        expect(a.array.every(Number.isFinite)).toBe(true);
    }
  },
);
