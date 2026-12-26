import { expect, it, vi } from "vitest";
import * as T from "three";
import { boundaries, roomReturns } from "./acoustics";
import type { Kit } from "./kit";
import { RANGE_MAPS } from "./mapList";
import { expressway, vehicle } from "./maps/traffic";
import { canalBirds, localWildlife, mouseRun } from "./wildlife";

function makeKit() {
  return {
    scene: new T.Scene(),
    high: true,
    updates: [],
    shootable: [],
    mirrorHidden: [],
    probeHidden: [],
    track: (x: unknown) => x,
  } as unknown as Kit;
}

it("keeps all three Nightline bodies grounded with glass, tyres and separate lamps", () => {
  const sizes = new Set<number>();
  for (const kind of ["fastback", "wagon", "van"] as const) {
    const geo = vehicle(kind);
    geo.computeBoundingBox();
    expect(geo.boundingBox!.min.y).toBeCloseTo(0);
    sizes.add(geo.boundingBox!.max.y);
    expect(new Set(geo.attributes.finish.array)).toEqual(new Set([0, 1, 2, 3, 4, 5, 6]));
    const {radial,finish}=geo.attributes;
    expect(radial.count).toBe(finish.count);
    let rim=0;
    for(let i=0;i<radial.count;i++){
      const radius=Math.hypot(radial.getX(i),radial.getY(i));
      if(finish.getX(i)===6)rim=Math.max(radius,rim);
      else if(radius!==0)throw Error("Non-wheel geometry rotates");
    }
    expect(rim).toBeCloseTo(.202,4);
    expect(geo.attributes.position.array.every(Number.isFinite)).toBe(true);
    geo.dispose();
  }
  expect(sizes.size).toBe(3);
});

it("preserves lane spacing at the traffic loop seam and after long sessions", () => {
  const kit = makeKit(),
    m = new T.Matrix4();
  let n = 0;
  expressway(kit, -2.4, () => ((++n * 37) % 101) / 101);
  for (const now of [1, 13020, 42958, 3600000]) {
    const lanes = new Map<number, number[]>();
    kit.updates.forEach((tick) => tick(now));
    for (const obj of kit.scene.children) {
      if (!(obj instanceof T.InstancedMesh) || !obj.name) continue;
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, m);
        const x = m.elements[12];
        if (!lanes.has(x)) lanes.set(x, []);
        lanes.get(x)!.push(m.elements[14]);
      }
    }
    expect(lanes.size).toBe(4);
    for (const values of lanes.values()) {
      values.sort((a, b) => a - b);
      values.push(values[0] + 720);
      expect(values.slice(1).every((z, i) => z - values[i] > 6)).toBe(true);
    }
  }
});

it("keeps the ducks in open water, with a wake and a response to a nearby disturbance", () => {
  const kit = makeKit(),
    cue = vi.fn(),
    wake = vi.fn();
  const startle = canalBirds(kit, -1.6, wake, cue);
  for (let i = 1; i <= 360; i++) {
    kit.updates.forEach((tick) => tick(i * 100));
    for (const { position } of kit.scene.children) {
      expect(position.x).toBeLessThan(-14);
      expect(position.z).toBeGreaterThan(-2);
      expect(Math.abs(position.y + 1.6)).toBeLessThan(0.02);
    }
  }
  expect(wake).toHaveBeenCalled();
  expect(cue.mock.calls.some((c) => c[0] === "mallard")).toBe(true);
  startle(new T.Vector3(-8, 1.62, 2));
  expect(cue.mock.calls.at(-1)?.[0]).toBe("splash");
});

it("requires a clear path for a mouse and moves the sound along it", () => {
  expect(mouseRun({ blocked: () => true })).toBeNull();
  const scene = new T.Scene(),
    cue = vi.fn();
  const step = localWildlife(scene, "metro", { blocked: (x) => x < 0 }, cue, true)!;
  const mouse = scene.getObjectByName("Field mouse")!;
  const from = mouse.position.x;
  for (let i = 0; i < 52; i++) step(0.1, i * 0.1, new T.Vector3(), false);
  expect(mouse.position.x).toBeCloseTo(from - 2.8);
  expect(cue).toHaveBeenCalledTimes(1);
  expect(cue.mock.calls[0][2].travel).toEqual([-2.8, 0]);
});

it("keeps both butterfly wings attached and lifts them on approach", () => {
  const scene = new T.Scene(),
    step = localWildlife(scene, "glasshouse", null, vi.fn(), true)!;
  const wings = scene.children[0] as T.InstancedMesh;
  const a = new T.Matrix4(),
    b = new T.Matrix4();
  step(0.016, 1, new T.Vector3(), false);
  wings.getMatrixAt(0, a);
  wings.getMatrixAt(1, b);
  expect(a.elements.slice(12)).toEqual(b.elements.slice(12));
  expect(wings.geometry.attributes.normal.array.every(Number.isFinite)).toBe(true);
  step(0.016, 1, new T.Vector3().setFromMatrixPosition(a), false);
  wings.getMatrixAt(0, b);
  expect(b.elements[13] - a.elements[13]).toBeGreaterThan(1);
});

it("brings side returns forward on approach, flips them on turning, and disconnects on exit", () => {
  const channel = () => ({ value: 0, setTargetAtTime: vi.fn() });
  const node = () => ({
    gain: channel(),
    delayTime: channel(),
    pan: channel(),
    frequency: channel(),
    Q: channel(),
    connect: (n: AudioNode) => n,
    disconnect: vi.fn(),
  });
  for (const { id } of RANGE_MAPS) {
    const delays = vi.fn(node),
      panners = vi.fn(node);
    const ctx = {
      createGain: node,
      createBiquadFilter: node,
      createDelay: delays,
      createStereoPanner: panners,
    } as unknown as BaseAudioContext;
    const room = roomReturns(ctx, id, {} as AudioNode);
    room.listen(8, Math.PI, 4);
    const right = delays.mock.results[1].value.delayTime;
    expect(right.setTargetAtTime.mock.calls[0][0]).toBeCloseTo(((boundaries[id][1][0] - 8) * 2) / 343);
    expect(panners.mock.results[1].value.pan.setTargetAtTime.mock.calls[0][0]).toBeLessThan(0);
    room.dispose();
    expect(panners.mock.results[1].value.disconnect).toHaveBeenCalledOnce();
  }
});

it("a burning Nightline car keeps its slot, stops the cars behind it and leaves other lanes open", () => {
  const kit = makeKit();
  expressway(kit, -2.4, () => 0.6);
  const cars = kit.shootable[0] as T.InstancedMesh;
  const z = (slot: number) => {
    const pose = new T.Matrix4();
    cars.getMatrixAt(slot, pose);
    return pose.elements[14];
  };
  kit.updates.forEach((tick) => tick(2000));
  const wreck = z(0),
    open = z(1);
  cars.userData.disable(0);
  kit.updates.forEach((tick) => tick(12000));
  expect(z(0)).toBeCloseTo(wreck);
  expect(z(cars.count - 4)).toBeCloseTo(wreck - 7.4);
  expect(z(1)).not.toBeCloseTo(open);
  expect(cars.instanceColor!.getX(0)).toBe(0);
  expect(cars.instanceColor!.getX(1)).toBeGreaterThan(0);
});
