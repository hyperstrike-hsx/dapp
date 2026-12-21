import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { createBreakables, removeInstance } from "./breakables";
import { impactMarks } from "./impactMarks";
import { foundryWater, puddleField } from "./puddles";
import { waterMaterial } from "./water";
import type { Kit } from "./kit";

function effectsKit() {
  const updates: Kit["updates"] = [];
  const scene = new THREE.Scene();
  const kit = {
    scene,
    updates,
    track: (v: unknown) => v,
    high: false,
    mirrorHidden: [],
    probeHidden: [],
  } as unknown as Kit;
  return { kit, scene, tick: (t: number) => updates.forEach((update) => update(t)) };
}

function prop() {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial(), 3);
  geometry.setAttribute("propShift", new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 2, 3, 4, 5]), 2));
  for (let i = 0; i < 3; i++) {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i * 3, 0, 0));
    mesh.setColorAt(i, new THREE.Color(i * 0.5, 0, 0));
  }
  return mesh;
}
function shot(object: THREE.Object3D, index = 0): THREE.Intersection {
  return { distance: 2, point: new THREE.Vector3(index * 3, 0, 0.5), object, instanceId: index };
}
it("removes all pieces of a prop and preserves the moved instance's tint, UV shift and ray hits", () => {
  const parts = [prop(), prop()];
  removeInstance(parts, 1);
  for (const mesh of parts) {
    expect(mesh.count).toBe(2);
    expect(mesh.instanceColor!.getX(1)).toBe(1);
    expect(mesh.geometry.getAttribute("propShift").getX(1)).toBe(4);
    const ray = new THREE.Raycaster(new THREE.Vector3(3, 0, 2), new THREE.Vector3(0, 0, -1));
    expect(ray.intersectObject(mesh)).toHaveLength(0);
    ray.ray.origin.x = 6;
    expect(ray.intersectObject(mesh)[0].instanceId).toBe(1);
  }
});
it("transfers existing damage on swap, leaves the solid base alone, and settles fragments", () => {
  const { kit, scene, tick } = effectsKit();
  const props = createBreakables(kit);
  const mesh = prop(),
    base = prop();
  props.add([mesh], "timber");
  expect(props.strike(shot(base))).toBe(false);
  expect(props.strike(shot(mesh, 2))).toBe(true);
  expect(mesh.count).toBe(3);
  props.strike(shot(mesh, 0));
  props.strike(shot(mesh, 0));
  expect(mesh.count).toBe(2);
  props.strike(shot(mesh, 0));
  expect(mesh.count).toBe(1);
  expect(base.count).toBe(3);
  tick(16);
  const chips = scene.getObjectByName("Broken boards")!;
  expect(chips.visible).toBe(true);
  for (let i = 1; i <= 120; i++) tick(16 + i * 50);
  expect(chips.visible).toBe(true);
  const buffer = (chips as THREE.Mesh).geometry;
  const { position } = buffer.attributes;
  expect(buffer.drawRange.count).toBe(2 * mesh.geometry.index!.count);
  let min = Infinity;
  for (let i = 0; i < buffer.drawRange.count; i++) min = Math.min(min, position.getY(i));
  expect(min).toBeCloseTo(0, 2);
});
it("places the glass edge at the original pane and leaves a hole for subsequent shots", () => {
  const { kit, scene } = effectsKit();
  const props = createBreakables(kit),
    mesh = prop();
  props.add([mesh], "pane");
  props.strike(shot(mesh, 1));
  const edge = scene.getObjectByName("Broken glazing") as THREE.InstancedMesh;
  expect(edge.count).toBe(1);
  const matrix = new THREE.Matrix4();
  edge.getMatrixAt(0, matrix);
  expect(matrix.elements[12]).toBe(3);
  expect(mesh.count).toBe(2);
  expect(props.strike(shot(mesh, 2))).toBe(false);
});
it("matches the wet threshold at texture centres on the floor, including the leak and foreground basin", () => {
  const field = puddleField(256, -9, 44, [-2.85, -8.95]);
  expect(field.wet(-2.85, -8.95)).toBe(true);
  expect(field.wet(-0.24, 0.83)).toBe(true);
  for (let i = 1; i < 255; i += 7)
    for (let j = 1; j < 255; j += 13) {
      const wet = field.texture.image.data![j * 256 + i] > 0.635 * 255;
      expect(field.wet(((i + 0.5) / 256 - 0.5) * 44, ((j + 0.5) / 256 - 0.5) * 44 - 9)).toBe(wet);
    }
  field.texture.dispose();
});
it("only reacts to water contact, bounds automatic spray and settles after a burst", () => {
  const { kit, scene, tick } = effectsKit();
  const cue = vi.fn(),
    water = foundryWater(kit, cue);
  const p = new THREE.Vector3(-0.24, 0, 0.83);
  expect(water.splash(new THREE.Vector3(45, 0, 0), 1)).toBe(false);
  expect(cue).not.toHaveBeenCalled();
  for (let i = 0; i < 50; i++) water.splash(p, 1);
  tick(16);
  const spray = scene.getObjectByName("Splash droplets") as THREE.InstancedMesh;
  expect(spray.count).toBeGreaterThan(0);
  expect(spray.count).toBeLessThanOrEqual(spray.instanceMatrix.count);
  const crowns = scene.getObjectByName("Splash crowns") as THREE.InstancedMesh;
  expect(crowns.count).toBeGreaterThan(0);
  expect(crowns.count).toBeLessThanOrEqual(crowns.instanceMatrix.count);
  for (let i = 1; i < 32; i++) tick(i * 50);
  expect(spray.visible).toBe(false);
  expect(crowns.visible).toBe(false);
  expect(water.hits.every((hit) => hit.z > 0.9)).toBe(true);
});
it("keeps a mark local to a rotating cabinet until its slot is reused", () => {
  const group = new THREE.Group(),
    owner = new THREE.Mesh();
  owner.userData.marketIndex = 0;
  const marks = impactMarks(group, 1, new THREE.MeshBasicMaterial(), true);
  const normal = new THREE.Vector3(0, 0, 1);
  marks.add(shot(owner), normal, "steel");
  owner.rotation.y = Math.PI / 2;
  marks.update();
  const mesh = group.children[0] as THREE.InstancedMesh;
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(0, matrix);
  expect(matrix.elements[12]).toBeCloseTo(0.501);
  marks.add(shot(new THREE.Mesh()), normal, "brick");
  owner.rotation.y = Math.PI;
  marks.update();
  mesh.getMatrixAt(0, matrix);
  expect(matrix.elements[14]).toBeCloseTo(0.501);
  expect(mesh.geometry.getAttribute("scarTile").getX(0)).toBe(2);
  expect(mesh.count).toBe(1);
  marks.dispose();
});

it("sheds ceramic fragments and breaks beacon lenses with separate audio", () => {
  const { kit, scene, tick } = effectsKit();
  const cue = vi.fn();
  const props = createBreakables(kit, cue);
  for (const [kind, sound, fragments] of [
    ["ceramic", "stoneChip", "Ceramic chips"],
    ["bulb", "sparkZap", "Glass shards"],
  ] as const) {
    const mesh = prop();
    props.add([mesh], kind);
    expect(props.strike(shot(mesh))).toBe(true);
    expect(mesh.count).toBe(2);
    expect(cue.mock.calls.at(-1)?.[0]).toBe(sound);
    tick(16);
    expect(scene.getObjectByName(fragments)?.visible).toBe(true);
  }
});

it("keeps covered floor dry and catches rounds in the adjacent drainage channel", () => {
  const field = puddleField(128, -9, 48, null, 0.05, (x) => (x < 0 ? -1 : 1));
  expect(field.wet(-2, -8)).toBe(false);
  expect(field.wet(2, -8)).toBe(true);
  expect(field.wet(25, -8)).toBe(false);
  field.texture.dispose();
});

it("keeps open water impacts at their own height without overwriting ambient rings", () => {
  const { kit, scene, tick } = effectsKit();
  const cue = vi.fn(),
    water = foundryWater(kit, cue);
  const p = new THREE.Vector3(-17, -1.6, 4);
  const ambient = new THREE.Vector4(1, 2, 3, 0.1);
  const surface = waterMaterial({ time: { value: 7 }, rings: { value: [ambient] }, lean: true });
  for (let i = 0; i < 10; i++) surface.userData.waterStrike(p);
  const rings = surface.userData.water.waterRings.value;
  expect(rings).toHaveLength(3);
  expect(rings[0].toArray()).toEqual([1, 2, 3, 0.1]);
  expect(rings[1].toArray()).toEqual([-17, 4, 7, 0.39]);
  water.sprayAt(p, 1);
  tick(16);
  const spray = scene.getObjectByName("Splash droplets") as THREE.InstancedMesh;
  const matrix = new THREE.Matrix4();
  expect(spray.count).toBeGreaterThan(0);
  spray.getMatrixAt(0, matrix);
  expect(matrix.elements[13]).toBeLessThan(-1.4);
  expect(matrix.elements[13]).toBeGreaterThan(-1.6);
  surface.dispose();
});
