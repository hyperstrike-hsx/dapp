import { looseSolids, releaseFootprint } from "./solids";
import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import { RANGE_MAPS } from "./mapList";
import { practice } from "./practice";
import { shotQuery } from "./shotQuery";
import { hazards } from "./hazards";
import { destruction } from "./fracture";
import type { RangeEnvironment } from "./kit";

afterEach(() => vi.unstubAllGlobals());

it("persists one finish per perfect range, validates ownership and can restore standard issue", async () => {
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => stored.get(k),
    setItem: (k: string, v: string) => stored.set(k, v),
  });
  const { getCollection, selectFinish, earnFinish, subscribeFinishes, families } = await import("./families");
  const changed = vi.fn();
  const off = subscribeFinishes(changed);
  selectFinish("dam");
  expect(getCollection()).toEqual({ owned: [], equipped: null });
  const names = new Set<string>();
  for (const { id } of RANGE_MAPS) {
    expect(earnFinish(id)).toContain("UNLOCKED");
    expect(getCollection().equipped).toBe(id);
    names.add(families[id][0]);
  }
  expect(names.size).toBe(RANGE_MAPS.length);
  expect(changed).toHaveBeenCalledTimes(RANGE_MAPS.length);
  off();
  expect(earnFinish("dam")).toContain("EQUIPPED");
  expect(getCollection().owned).toHaveLength(RANGE_MAPS.length);
  expect(changed).toHaveBeenCalledTimes(RANGE_MAPS.length);
  vi.resetModules();
  const restored = await import("./families");
  expect(restored.getCollection()).toEqual(getCollection());
  restored.selectFinish(null);
  expect(restored.getCollection().equipped).toBe(null);
  expect(restored.getCollection().owned).toHaveLength(RANGE_MAPS.length);
});

it("a miss, replay or early exit never grants an unearned finish", () => {
  const earn = vi.fn(),
    report = vi.fn();
  const drill = practice(new T.Scene(), "metro", vi.fn(), report, earn);
  drill.use();
  let missed = false;
  for (let i = 0; i < 1800 && drill.active(); i++) {
    drill.update(1 / 60);
    if (report.mock.calls.at(-1)?.[0]?.includes("MISS")) missed = true;
    if (missed && drill.target()) drill.hit();
  }
  expect(report.mock.calls.at(-1)?.[0]).toMatch(/7\/8.*TRY AGAIN/);
  drill.use();
  drill.stop();
  expect(drill.active()).toBe(false);
  expect(report).toHaveBeenLastCalledWith(null);
  expect(earn).not.toHaveBeenCalled();
});

it.each([true, false])("returns the same face and UV as Three for dense scenery (indexed %s)", (indexed) => {
  const g = new T.SphereGeometry(1, 56, 40);
  const a = new T.Mesh(indexed ? g : g.toNonIndexed(), new T.MeshStandardMaterial());
  const b = new T.InstancedMesh(a.geometry, a.material, 2);
  const m = new T.Matrix4();
  b.setMatrixAt(0, m.makeTranslation(4, 0, 0));
  b.setMatrixAt(1, m.makeTranslation(0, 0, 2));
  a.position.z = -2;
  a.updateMatrixWorld();
  const trace = shotQuery([a, b]);
  const ray = new T.Raycaster(new T.Vector3(0.29, 0.17, 5), new T.Vector3(0, 0, -1));
  for (let i = 0; i < 4; i++) {
    const expected = ray.intersectObjects([a, b], false)[0];
    const actual = trace(ray, [])[0];
    expect(actual.object).toBe(expected.object);
    expect(actual.faceIndex).toBe(expected.faceIndex);
    expect(actual.instanceId).toBe(expected.instanceId);
    expect(actual.uv).toEqual(expected.uv);
    expect(a.geometry.drawRange).toEqual({ start: 0, count: Infinity });
    b.setMatrixAt(1, m.makeTranslation(1.7 * i, 0, 2));
    b.instanceMatrix.needsUpdate = true;
    if (i === 2) b.count = 1;
  }
  a.userData.broken = true;
  expect(trace(ray, [])).toHaveLength(0);
});

it("arcs, ignites, smokes, and lets falling liquid reach the floor before it pools", () => {
  const fx = hazards(new T.Scene(), vi.fn());
  const kinds = () => Array.from({ length: fx.mesh.count }, (_, i) => fx.mesh.instanceMatrix.array[i * 16 + 8]);
  const p = new T.Vector3(1, 0.95, 0);
  for (const k of ["liquid", "vehicle", "fuel", "electric"] as const) fx.start(k, p, 1);
  fx.update(0.1);
  expect(kinds()).toEqual(expect.arrayContaining([1, 2, 3, 5, 6]));
  expect(kinds()).not.toContain(4);
  fx.update(0.8);
  expect(kinds()).toEqual(expect.arrayContaining([1, 3, 4]));
  expect(fx.smoke.visible).toBe(true);
  fx.update(7);
  expect(fx.smoke.count).toBeGreaterThan(0);
  expect(kinds()).not.toContain(1);
  fx.update(5);
  expect(kinds()).toEqual([4]);
  for (let i = 0; i < 100; i++) fx.start("fuel", p, 1);
  fx.update(0.05);
  expect(fx.mesh.count).toBeLessThanOrEqual(fx.mesh.instanceMatrix.count);
  fx.update(24);
  expect(fx.mesh.visible).toBe(false);
  expect(fx.smoke.visible).toBe(false);
  fx.dispose();
});

it("keeps branched arcs on the outward side of the struck plane under sustained fire", () => {
  const fx = hazards(new T.Scene());
  const normal = new T.Vector3(-1, 0, 0);
  const point = new T.Vector3(2, 1, 0);
  for (let i = 0; i < 12; i++) fx.start("electric", point, 1, normal);
  fx.update(0.18);
  expect(fx.mesh.count).toBeLessThanOrEqual(fx.mesh.instanceMatrix.count);
  const data = fx.mesh.instanceMatrix.array;
  const starts: T.Vector3[] = [],
    ends: T.Vector3[] = [];
  for (let i = 0; i < fx.mesh.count * 16; i += 16) {
    if (data[i + 8] !== 3) continue;
    const center = new T.Vector3().fromArray(data, i);
    const delta = new T.Vector3().fromArray(data, i + 12);
    const start = center.clone().addScaledVector(delta, -0.5);
    const end = center.clone().addScaledVector(delta, 0.5);
    expect(start.x).toBeLessThan(point.x);
    expect(end.x).toBeLessThan(point.x);
    starts.push(start);
    ends.push(end);
  }
  expect(starts.length).toBeGreaterThan(12);
  // A fork must leave a shared node, not an unrelated floating streak.
  expect(ends.some((end) => starts.filter((start) => start.distanceTo(end) < 1e-5).length > 12)).toBe(true);
  fx.dispose();
});

it("keeps flight time continuous down a broken bottle stream and fades its impact wake", () => {
  const fx = hazards(new T.Scene(), undefined, undefined, false);
  fx.start("liquid", new T.Vector3(1, 0.95, 1), 0.54, undefined, "wine");
  fx.update(0.55);
  const data = fx.mesh.instanceMatrix.array;
  let flight = 0;
  for (let i = 0; i < fx.mesh.count * 16; i += 16) {
    if (data[i + 8] !== 5 || data[i + 10] !== -1) continue;
    expect(data[i + 6]).toBeCloseTo(flight);
    flight = data[i + 7];
  }
  expect(flight).toBeCloseTo(Math.sqrt(0.95 / 4.905));
  expect(data[8]).toBe(4);
  expect(data[13]).toBeGreaterThan(0);
  fx.update(2);
  expect(fx.mesh.count).toBe(1);
  expect(data[13]).toBe(0);
  fx.dispose();
});

it("lets fragile glass shatter once while retaining the spill", () => {
  const scene = new T.Scene(),
    bottle = new T.Mesh();
  const range = {
    furnace: new T.Group(),
    shootable: [bottle],
    mirrorHidden: [],
    struck: vi.fn(() => true),
  } as unknown as RangeEnvironment;
  bottle.userData.hazard = "liquid";
  bottle.userData.fragile = true;
  scene.add(bottle);
  const cue = vi.fn(),
    damage = destruction(scene, range, true, cue);
  expect(damage.strike({ object: bottle, point: new T.Vector3(0, 0.8, 0), distance: 2 }, 32, vi.fn())).toBe(true);
  damage.update(0.1);
  expect(cue).toHaveBeenCalledWith("splash", expect.anything(), expect.anything());
  expect(range.struck).toHaveBeenCalledOnce();
  expect(damage.changed()).toBe(false);
  damage.dispose();
});

it("updates just the destroyed instance's footprint, including overlapping stacks and swapped neighbours", () => {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(0.8, 0.65, 0.8), new T.MeshStandardMaterial(), 4);
  const position = new T.Matrix4();
  mesh.setMatrixAt(0, position.makeTranslation(0, 0.35, 0));
  mesh.setMatrixAt(1, position.makeTranslation(0, 0.85, 0));
  mesh.setMatrixAt(2, position.makeTranslation(2, 2, 0)); // above the player
  mesh.setMatrixAt(3, position.makeTranslation(4, 0.35, 0));
  const grid = looseSolids([mesh], 6);
  expect(Math.max(...new Set(grid))).toBe(2);
  const before = grid.reduce((a, b) => a + b, 0);
  releaseFootprint(mesh, 0);
  expect(Math.max(...new Set(grid))).toBe(1);
  expect(grid.reduce((a, b) => a + b, 0)).toBeCloseTo((before * 2) / 3);
  releaseFootprint(mesh, 0);
  expect(grid.reduce((a, b) => a + b, 0)).toBeCloseTo(before / 3);
  releaseFootprint(mesh, 1);
  expect(grid.some(Boolean)).toBe(false);
});

it("keeps a spent fuel drum solid, and scorches and ignites each slot independently", () => {
  const scene = new T.Scene(),
    cue = vi.fn();
  const drum = new T.InstancedMesh(new T.CylinderGeometry(0.3, 0.3, 0.8), new T.MeshStandardMaterial(), 2);
  drum.setColorAt(0, new T.Color(1, 1, 1));
  drum.setColorAt(1, new T.Color(1, 1, 1));
  drum.userData.hazard = "fuel";
  drum.userData.retain = true;
  scene.add(drum);
  const range = { furnace: new T.Group(), shootable: [drum], mirrorHidden: [] } as unknown as RangeEnvironment;
  const damage = destruction(scene, range, true, cue);
  for (let i = 0; i < 5; i++)
    damage.strike({ object: drum, point: new T.Vector3(), instanceId: 0, distance: 2 }, 36, vi.fn());
  expect(drum.count).toBe(2);
  expect(drum.instanceColor!.getX(0)).toBeLessThan(0.25);
  expect(drum.instanceColor!.getX(1)).toBe(1);
  expect(cue.mock.calls.filter(([name]) => name === "fuelBlast")).toHaveLength(1);
  damage.strike({ object: drum, point: new T.Vector3(), instanceId: 1, distance: 2 }, 80, vi.fn());
  expect(cue.mock.calls.filter(([name]) => name === "fuelBlast")).toHaveLength(2);
  damage.dispose();
});

it("waits for the firing line, holds still, then folds a struck silhouette before presenting another", () => {
  const eye = new T.PerspectiveCamera();
  const report = vi.fn();
  const drill = practice(new T.Scene(), "foundry", vi.fn(), report, vi.fn(), eye);
  eye.position.set(-2.41, 1.62, 4.76);
  drill.use();
  const advance = (frames: number) => {
    for (let i = 0; i < frames; i++) drill.update(1 / 60);
  };
  advance(300);
  expect(report.mock.calls.at(-1)?.[0]).toContain("CENTER LANE");
  expect(drill.target()).toBeNull();
  eye.position.set(0, 1.62, 6);
  eye.rotation.y = Math.PI;
  advance(300);
  expect(report.mock.calls.at(-1)?.[0]).toContain("FACE DOWNRANGE");
  eye.rotation.y = 0;
  advance(210);
  const target = drill.target()!;
  const point = target.localToWorld(new T.Vector3(0, 1.05, 0));
  const trace = (at: T.Vector3) =>
    new T.Raycaster(eye.position, at.clone().sub(eye.position).normalize()).intersectObject(target, false);
  expect(trace(point).length).toBeGreaterThan(0);
  expect(trace(target.localToWorld(new T.Vector3(0.29, 1.56, 0)))).toHaveLength(0);
  advance(120);
  expect(drill.target()).toBe(target);
  expect(target.localToWorld(new T.Vector3(0, 1.05, 0))).toEqual(point);
  expect(drill.hit()).toBe(true);
  advance(25);
  expect(drill.target()).toBeNull();
  expect(target.parent!.rotation.x).toBeCloseTo(-Math.PI / 2);
  advance(45);
  expect(drill.target()).toBeTruthy();
  expect(drill.target()).not.toBe(target);
  drill.dispose();
});

it("drains in a narrow arc, leaves fine spray only near the floor and stops flowing", () => {
  const fx = hazards(new T.Scene());
  fx.start("liquid", new T.Vector3(0, 0.8, 0), 1, new T.Vector3(1, 0, 0));
  const data = fx.mesh.instanceMatrix.array;
  const water = () => Array.from({ length: fx.mesh.count }, (_, i) => i * 16).filter((i) => data[i + 8] === 5);
  fx.update(0.7);
  const stream = water().filter((i) => data[i + 15] === 1);
  expect(stream.length).toBeGreaterThan(5);
  expect(stream.every((i) => data[i + 4] <= 0.0121)).toBe(true);
  expect(
    water()
      .filter((i) => data[i + 15] === 0)
      .every((i) => data[i + 1] < 0.06 && data[i + 4] < 0.007),
  ).toBe(true);
  const end = stream.at(-1)!;
  const reach = data[end];
  expect(data[end + 1]).toBeLessThan(0.05);
  fx.update(1.8);
  expect(data[end]).toBeLessThan(reach);
  fx.update(1);
  expect(water()).toHaveLength(0);
  expect(fx.mesh.count).toBe(1);
  fx.dispose();
});

it("keeps local qualifications and wallet holdings separate across account changes and reloads", async () => {
  vi.resetModules();
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  const f = await import("./families");
  f.earnFinish("office");
  f.setPortableFinishes(["docks", "canal"]);
  f.selectFinish("docks");
  expect(f.getCollection().equipped).toBe("docks");
  f.setPortableFinishes(["metro"]);
  expect(f.getCollection()).toEqual({ owned: ["office", "metro"], equipped: "office" });
  f.selectFinish("docks");
  expect(f.getCollection().equipped).toBe("office");
  f.earnFinish("foundry");
  f.selectFinish("metro");
  vi.resetModules();
  const restored = await import("./families");
  expect(restored.getCollection()).toEqual({ owned: ["foundry", "office"], equipped: "foundry" });
  restored.setPortableFinishes(["foundry", "metro"]);
  restored.setPortableFinishes([]);
  expect(restored.getCollection().owned).toEqual(["foundry", "office"]);
});

it("keeps the permanent token numbers aligned with all range codes", async () => {
  const { tokenId, finishIds } = await import("../../../../packages/range-drill/index");
  expect(finishIds).toHaveLength(RANGE_MAPS.length);
  for (const entry of RANGE_MAPS) expect(tokenId(entry.id)).toBe(Number(entry.code));
});

it("wraps in-game cycling through owned families and standard issue, including wallet changes", async () => {
  vi.resetModules();
  const f = await import("./families");
  expect(f.cycleFinish(1)).toBeNull();
  f.earnFinish("office");
  f.setPortableFinishes(["docks", "office", "metro"]);
  expect(f.cycleFinish(1)).toBeNull();
  expect(f.cycleFinish(1)).toBe("metro");
  expect(f.cycleFinish(1)).toBe("docks");
  expect(f.cycleFinish(-1)).toBe("metro");
  f.setPortableFinishes([]);
  expect(f.getCollection().equipped).toBeNull();
  expect(f.cycleFinish(-1)).toBe("office");
  expect(f.cycleFinish(-1)).toBeNull();
});

it("points to the upright bullseye and retracts each elevated lane on a hit", async () => {
  const { lanes, rise, resetTime, hingeY, windowSeconds } = await import("../../../../packages/range-drill/index");
  const drill = practice(new T.Scene(), "foundry", vi.fn(), vi.fn(), () => "UNLOCKED");
  const point = new T.Vector3();
  drill.use();
  expect(drill.sightPoint(point)).toBe(false);
  drill.update(3);
  const elevations = new Set<number>();
  for (let n = 1; n <= 8; n++) {
    expect(drill.sightPoint(point)).toBe(true);
    drill.update(rise);
    const plate = drill.target()!;
    const index = Number(plate.name.split(" ")[1]) - 1;
    const [x, z, height] = lanes[index];
    expect(point.distanceTo(plate.localToWorld(new T.Vector3(0, 1.05, 0)))).toBeLessThan(0.001);
    expect(point.x).toBe(x);
    expect(point.z).toBe(z);
    elevations.add(height);
    expect(windowSeconds(n)).toBeLessThan(0.38 + 3.85 - 0.18 * (n - 1));
    expect(drill.hit()).toBe(true);
    expect(drill.sightPoint(point)).toBe(false);
    drill.update(resetTime);
    expect(plate.parent!.position.y).toBeCloseTo(hingeY);
  }
  expect(elevations.size).toBeGreaterThanOrEqual(4);
  drill.dispose();
});
