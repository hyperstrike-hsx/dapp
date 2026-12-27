import { expect, it, vi } from "vitest";
import * as T from "three";
import { clearPaneEdges, createBreakables } from "./breakables";
import { burnSurfaces } from "./burnSurface";
import { hazards } from "./hazards";
import { destruction, uniteParts } from "./fracture";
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
  advance(damage, 1);
  expect(fuel.instanceColor!.getX(1)).toBe(1);
  advance(damage, 0.6);
  expect(fuel.instanceColor!.getX(1)).toBeLessThan(0.2);
  expect(crate.instanceColor!.getX(0)).toBe(1);
  advance(damage, 2.4);
  const mid = crate.instanceColor!.getX(0);
  expect(mid).toBeGreaterThan(0.25);
  expect(mid).toBeLessThan(1);
  advance(damage, 12);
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
  advance(damage, 4);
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

function advance(damage: ReturnType<typeof destruction>, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 60); i++) damage.update(1 / 60);
}

it.each([true, false])(
  "starts flames small, grows them and cools to smoke (high=%s)",
  (high) => {
    const fx = hazards(new T.Scene(), undefined, undefined, high);
    fx.start("fuel", new T.Vector3(1, 0.4, 0), 1);
    fx.start("fuel", new T.Vector3(2, 0.4, 0), 1);
    const fire = () =>
      Array.from({ length: fx.mesh.count }, (_, i) =>
        fx.mesh.instanceMatrix.array.slice(i * 16, i * 16 + 16),
      ).filter((x) => x[8] === 1);
    fx.update(0.04);
    const spark = fire();
    expect(spark).toHaveLength(2);
    expect(spark[0][4]).toBeLessThan(0.12);
    expect(spark[0][10]).not.toBe(spark[1][10]);
    fx.update(0.7);
    const mid = fire()[0][4];
    expect(mid).toBeGreaterThan(spark[0][4]);
    fx.update(1.3);
    expect(fire()[0][4]).toBeGreaterThan(mid);
    fx.update(5);
    expect(fire()).toHaveLength(0);
    expect(fx.smoke.count).toBeGreaterThan(0);
    fx.dispose();
  },
);

it("consumes cartons before timber, releases support and leaves no intact boards behind", () => {
  const { scene, range } = room();
  const fuel = new T.Mesh(
    new T.BoxGeometry(0.2, 0.3, 0.2),
    new T.MeshStandardMaterial(),
  );
  fuel.userData.hazard = "fuel";
  fuel.userData.retain = true;
  const boxes = [true, false].map((cardboard, i) => {
    const m = new T.InstancedMesh(
      new T.BoxGeometry(0.4, 0.4, 0.4),
      new T.MeshStandardMaterial(),
      1,
    );
    m.setMatrixAt(0, new T.Matrix4().makeTranslation(i ? -1.1 : 0.7, 0.2, 0));
    m.userData.impact = "wood";
    m.userData.cardboard = cardboard;
    return m;
  });
  scene.add(fuel, ...boxes);
  const damage = destruction(scene, range, true),
    erase = vi.fn();
  damage.strike(
    { object: fuel, point: new T.Vector3(0, 0.1, 0), distance: 1 },
    100,
    erase,
  );
  advance(damage, 3);
  expect(boxes[0].geometry.attributes.burnFront.getW(0)).toBeGreaterThan(0);
  expect(boxes.map((m) => m.count)).toEqual([1, 1]);
  advance(damage, 3);
  expect(boxes.map((m) => m.count)).toEqual([0, 1]);
  expect(damage.changed()).toBe(true);
  expect(erase).toHaveBeenCalledWith(boxes[0], 0);
  advance(damage, 6);
  expect(boxes.map((m) => m.count)).toEqual([0, 1]);
  advance(damage, 11);
  expect(boxes.map((m) => m.count)).toEqual([0, 0]);
  expect(scene.getObjectByName("Range debris")!.visible).toBe(false);
  expect(
    shotQuery(boxes)(
      new T.Raycaster(new T.Vector3(0, 0.2, 0), new T.Vector3(-1, 0, 0)),
      [],
    ),
  ).toHaveLength(0);
  damage.dispose();
});

it("follows a burning timber case through slot swaps without burning or healing its neighbours", () => {
  const { scene, kit, range } = room();
  const fuel = new T.Mesh(
    new T.BoxGeometry(0.2, 0.2, 0.2),
    new T.MeshStandardMaterial(),
  );
  fuel.userData.hazard = "fuel";
  fuel.userData.retain = true;
  const boards = [0, 1].map(
    () =>
      new T.InstancedMesh(
        new T.BoxGeometry(0.4, 0.4, 0.4),
        new T.MeshStandardMaterial(),
        3,
      ),
  );
  for (const m of boards)
    for (const [i, x] of [5, 8, 0.7].entries())
      m.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0.2, 0));
  scene.add(fuel, ...boards);
  const fragile = createBreakables(kit);
  fragile.add(boards, "timber");
  range.struck = (_object, _point, hit) => !!hit && fragile.strike(hit);
  const damage = destruction(scene, range, false);
  const strike = (slot: number) =>
    damage.strike(
      {
        object: boards[0],
        instanceId: slot,
        point: new T.Vector3(),
        distance: 1,
      },
      40,
      vi.fn(),
    );
  damage.strike(
    { object: fuel, distance: 1, point: new T.Vector3() },
    70,
    vi.fn(),
  );
  advance(damage, 2.3);
  strike(1);
  strike(0);
  strike(0);
  expect(boards[0].count).toBe(2);
  expect(boards[1].geometry.attributes.burnFront.getW(0)).toBeGreaterThan(0);
  advance(damage, 21);
  expect(boards.map((m) => m.count)).toEqual([1, 1]);
  expect(boards[1].geometry.attributes.burnFront.getW(0)).toBe(0);
  strike(0);
  expect(boards.map((m) => m.count)).toEqual([0, 0]);
  damage.dispose();
});

it("passes shots through missing material while keeping the unburnt edge solid", () => {
  const skin = burnSurfaces();
  const panel = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 0.04),
    new T.MeshStandardMaterial(),
    1,
  );
  panel.setMatrixAt(0, new T.Matrix4().makeTranslation(3, 1, 1));
  const behind = new T.Mesh(
    new T.BoxGeometry(1, 1, 0.2),
    new T.MeshStandardMaterial(),
  );
  behind.position.set(3, 1, 0);
  behind.updateMatrixWorld();
  skin.prepare(panel);
  const trace = shotQuery([panel, behind]);
  const shoot = (x: number) =>
    trace(
      new T.Raycaster(new T.Vector3(x, 1, 3), new T.Vector3(0, 0, -1)),
      [],
    )[0].object;
  expect(shoot(3)).toBe(panel);
  skin.advance(panel, 0, new T.Vector3(0, 0, 0.02), 0.44);
  expect(shoot(3)).toBe(behind);
  expect(shoot(3.47)).toBe(panel);
  skin.dispose();
});

it("keeps the broken glazing only while the matching frame exists", () => {
  const { kit } = room();
  const batch = createBreakables(kit);
  const glass = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshStandardMaterial(),
    2,
  );
  glass.setMatrixAt(1, new T.Matrix4().makeTranslation(4, 1, 0));
  batch.add([glass], "pane");
  for (let i = 0; i < 2; i++)
    batch.strike({
      object: glass,
      instanceId: 0,
      point: new T.Vector3(i * 4, i, 0),
      distance: 0,
    });
  const rim = kit.scene.getObjectByName("Broken glazing") as T.InstancedMesh;
  expect(rim.count).toBe(2);
  clearPaneEdges(glass, new T.Vector3(), 1.65);
  expect(rim.count).toBe(1);
  clearPaneEdges(glass, new T.Vector3(4, 0, 0), 1.65);
  expect(rim.visible).toBe(false);
});

it.each([0, 0.25, 0.99])(
  "rolls a delayed drum blast once and respects solid cover (roll %s)",
  (roll) => {
    const { scene, range } = room();
    const drums = new T.InstancedMesh(
      new T.CylinderGeometry(0.24, 0.24, 0.8, 10),
      new T.MeshStandardMaterial(),
      2,
    );
    drums.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0.4, 0));
    drums.setMatrixAt(1, new T.Matrix4().makeTranslation(9, 0.4, 0));
    Object.assign(drums.userData, {
      barrel: true,
      retain: true,
      hazard: "fuel",
      looseCargo: true,
    });
    uniteParts([drums]);
    const stock = new T.InstancedMesh(
      new T.BoxGeometry(0.4, 0.6, 0.4),
      new T.MeshStandardMaterial(),
      3,
    );
    for (const [i, x] of [2, -2, 7].entries())
      stock.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0.4, 0));
    uniteParts([stock]);
    const wall = new T.Mesh(
      new T.BoxGeometry(0.2, 3, 5),
      new T.MeshStandardMaterial(),
    );
    wall.position.x = -1;
    scene.add(drums, stock, wall);
    const cue = vi.fn(),
      rng = vi.fn(() => roll);
    const damage = destruction(scene, range, true, cue, rng);
    const trace = shotQuery(range.shootable);
    const hit = {
      object: drums,
      instanceId: 0,
      point: new T.Vector3(0, 0.45, 0),
      distance: 0,
    };
    for (let i = 0; i < 10; i++) damage.strike(hit, 100, vi.fn(), trace);
    advance(damage, 1);
    expect(drums.count).toBe(2);
    expect(cue.mock.calls.some(([name]) => name === "fuelBlast")).toBe(false);
    advance(damage, 3);
    const blast = roll < 0.25;
    expect(rng).toHaveBeenCalledTimes(blast ? 2 : 1);
    expect(drums.count).toBe(blast ? 1 : 2);
    expect(stock.count).toBe(blast ? 2 : 3);
    expect(
      cue.mock.calls.filter(([name]) => name === "fuelBlast"),
    ).toHaveLength(blast ? 1 : 0);
    if (blast) {
      const m = new T.Matrix4();
      stock.getMatrixAt(1, m);
      expect(m.elements[12]).toBe(-2);
      expect(scene.getObjectByName("Range debris")!.visible).toBe(true);
    }
    damage.dispose();
  },
);
