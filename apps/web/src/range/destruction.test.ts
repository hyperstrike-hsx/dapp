import { expect, it, vi } from "vitest";
import * as T from "three";
import { createBreakables } from "./breakables";
import { destruction } from "./fracture";
import { geometryDebris } from "./geometryDebris";
import { shotQuery, throughGlass } from "./shotQuery";
import type { Kit, RangeEnvironment } from "./kit";

function room() {
  const scene = new T.Scene();
  const range = {
    shootable: [],
    mirrorHidden: [],
    furnace: new T.Group(),
  } as unknown as RangeEnvironment;
  const kit = {
    ...range,
    scene,
    updates: [],
    probeHidden: [],
    track: (x: unknown) => x,
  } as unknown as Kit;
  return { scene, range, kit };
}

it("recasts through two panes of the same batch and breaks a small prop, stopping at solid cover", () => {
  const { scene, range, kit } = room();
  const glass = createBreakables(kit);
  const pane = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshStandardMaterial(),
    2,
  );
  pane.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, 2));
  pane.setMatrixAt(1, new T.Matrix4().makeTranslation(0, 0, 1));
  glass.add([pane], "pane");
  range.struck = (_object, _point, hit) => !!hit && glass.strike(hit);
  const small = new T.Mesh(
    new T.BoxGeometry(0.14, 0.12, 0.08),
    new T.MeshStandardMaterial(),
  );
  small.userData.walkThrough = true;
  const wall = new T.Mesh(new T.BoxGeometry(9, 8, 0.2), small.material);
  wall.position.z = -1;
  scene.add(small, pane, wall);
  const damage = destruction(scene, range, false);
  const trace = shotQuery(range.shootable);
  const fire = () =>
    throughGlass(
      new T.Raycaster(new T.Vector3(0, 0, 3), new T.Vector3(0, 0, -1)),
      [],
      trace,
      (h, d) => damage.strike(h, d, vi.fn()),
      40,
    );
  const hit = fire();
  expect(pane.count).toBe(0);
  expect(hit.hits[0].object).toBe(small);
  expect(hit.damage).toBeCloseTo(40 * 0.82 * 0.82);
  expect(damage.strike(hit.hits[0], hit.damage, vi.fn())).toBe(true);
  expect(small.visible).toBe(false);
  expect(fire().hits[0].object).toBe(wall);
  damage.dispose();
});

it("allows a hit on any material in a bottle batch", () => {
  const { scene, kit } = room(),
    fragile = createBreakables(kit);
  const parts = [0, 1].map(
    () =>
      new T.InstancedMesh(
        new T.BoxGeometry(0.1, 0.2, 0.1),
        new T.MeshStandardMaterial(),
        1,
      ),
  );
  scene.add(...parts);
  fragile.add(parts, "glass");
  expect(kit.shootable).toContain(parts[1]);
  expect(
    fragile.strike({
      object: parts[1],
      point: new T.Vector3(),
      instanceId: 0,
      distance: 1,
    }),
  ).toBe(true);
  expect(parts.map((m) => m.count)).toEqual([0, 0]);
});

it("propagates fire with a delay, darkens just the neighbouring wood and weakens it", () => {
  const { scene, range } = room();
  const fuel = new T.InstancedMesh(
    new T.BoxGeometry(0.3, 0.4, 0.3),
    new T.MeshStandardMaterial(),
    2,
  );
  fuel.userData.hazard = "fuel";
  fuel.userData.retain = true;
  fuel.setMatrixAt(1, new T.Matrix4().makeTranslation(1, 0, 0));
  const crate = new T.InstancedMesh(
    new T.BoxGeometry(0.4, 0.4, 0.4),
    new T.MeshStandardMaterial(),
    2,
  );
  crate.userData.impact = "wood";
  crate.userData.strength = 60;
  crate.setMatrixAt(0, new T.Matrix4().makeTranslation(2.3, 0, 0));
  crate.setMatrixAt(1, new T.Matrix4().makeTranslation(7, 0, 0));
  scene.add(fuel, crate);
  const cue = vi.fn(),
    damage = destruction(scene, range, false, cue);
  const hit = {
    object: fuel,
    instanceId: 0,
    point: new T.Vector3(),
    distance: 2,
  };
  damage.strike(hit, 60, vi.fn());
  expect(fuel.instanceColor!.getX(1)).toBe(1);
  damage.update(0.6);
  expect(fuel.instanceColor!.getX(1)).toBeLessThan(0.2);
  damage.update(0.6);
  expect(crate.instanceColor!.getX(0)).toBeLessThan(0.25);
  expect(crate.instanceColor!.getX(1)).toBe(1);
  expect(cue.mock.calls.filter(([name]) => name === "fuelBlast")).toHaveLength(
    2,
  );
  expect(damage.strike({ ...hit, object: crate }, 22, vi.fn())).toBe(true);
  expect(crate.instanceColor!.getX(0)).toBe(1);
  expect(damage.strike({ ...hit, object: crate }, 22, vi.fn())).toBe(false);
  damage.dispose();
});

it("keeps fire from crossing a solid barrier and leaves shared materials untouched", () => {
  const { scene, range } = room();
  const mat = new T.MeshStandardMaterial();
  const drum = new T.Mesh(new T.BoxGeometry(0.2, 0.3, 0.2), mat);
  drum.userData.hazard = "fuel";
  drum.userData.retain = true;
  const other = drum.clone();
  other.position.x = 1.3;
  const wall = new T.Mesh(new T.BoxGeometry(0.1, 2, 2), mat);
  wall.position.x = 0.6;
  scene.add(drum, other, wall);
  const damage = destruction(scene, range, true);
  damage.strike(
    { object: drum, point: new T.Vector3(0.1, 0, 0), distance: 1 },
    60,
    vi.fn(),
    shotQuery(range.shootable),
  );
  damage.update(0.6);
  expect(drum.material.color.r).toBeLessThan(0.2);
  expect(other.material.color.r).toBe(1);
  expect(other.userData.failed).toBeUndefined();
  damage.dispose();
});

it("splits settled debris again with a bounded lifetime and retains the original UVs", () => {
  const debris = geometryDebris(new T.Scene(), "wood", "boards", true);
  const plank = new T.Mesh(
    new T.BoxGeometry(1, 0.3, 0.1),
    new T.MeshStandardMaterial(),
  );
  plank.position.y = 1;
  plank.updateMatrixWorld();
  debris.burst([plank], 0, new T.Vector3());
  for (let i = 0; i < 180; i++) debris.update(0.05);
  const { mesh } = debris;
  const { position, uv } = mesh.geometry.attributes;
  const before = uv.array.slice(0, 72);
  const tri = new T.Triangle().setFromAttributeAndIndices(position, 0, 1, 2);
  const dir = tri.getNormal(new T.Vector3()),
    origin = tri.getMidpoint(new T.Vector3()).addScaledVector(dir, 0.01);
  const ray = new T.Raycaster(origin, dir.negate(), 0, 0.012);
  const hit = ray.intersectObject(mesh)[0];
  expect(hit).toBeDefined();
  expect(mesh.userData.splitFragment(hit)).toBe(true);
  debris.update(0.016);
  expect(mesh.userData.splitFragment(hit)).toBe(false);
  expect(uv.array.slice(0, 72)).toEqual(before);
  expect(mesh.geometry.drawRange.count).toBe(36);
  debris.dispose();
});
