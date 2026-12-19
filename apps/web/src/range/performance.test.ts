import { practice } from "./practice";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { it, expect, vi } from "vitest";
import * as T from "three";
import { RANGE_MAPS } from "./mapList";
import { unpackProbe } from "./probes";
import { usePointLightCulling } from "./pointLights";
import { flashlight } from "./practical";
import { breach, destruction, uniteParts } from "./fracture";
import type { RangeEnvironment } from "./kit";

it.each(RANGE_MAPS)("ships a complete linear HDR reflection atlas for $id", ({ id }) => {
  const texture = unpackProbe(gunzipSync(readFileSync(new URL("../../public/probes/" + id + ".bin", import.meta.url))));
  expect(texture.mapping).toBe(T.CubeUVReflectionMapping);
  expect(texture.type).toBe(T.HalfFloatType);
  const values = texture.image.data as Uint16Array;
  let nonZero = 0;
  for (let i = 0; i < values.length; i += 419) {
    if (values[i] !== 0) nonZero++;
    if ((values[i] & 0x7c00) === 0x7c00) throw Error("Non-finite light sample");
  }
  expect(nonZero).toBeGreaterThan(500);
  texture.dispose();
});
it("restores signed byte deltas across channels and rejects incomplete probes", () => {
  expect(() => unpackProbe(new Uint8Array(4))).toThrow();
  const bytes = new Uint8Array(768 * 1024 * 8);
  bytes.set([42, 45, 36, 51, 255, 1, 2, 0]);
  bytes[bytes.length / 2 + 4] = 255;
  expect([...unpackProbe(bytes).image.data!.slice(0, 8)]).toEqual([42, 45, 36, 51, 41, 46, 38, 51]);
});
it("restores Three's lighting chunks after the last renderer unmounts", () => {
  const initial = T.ShaderChunk.lights_fragment_begin;
  const a = usePointLightCulling(),
    b = usePointLightCulling();
  a();
  expect(T.ShaderChunk.lights_fragment_begin).toContain("offsetToLight");
  expect(T.ShaderChunk.lights_fragment_begin).toContain("greaterThan(spotLight.color");
  b();
  expect(T.ShaderChunk.lights_fragment_begin).toBe(initial);
});
it("moves the beam with the eye without changing shader variants", () => {
  const eye = new T.PerspectiveCamera(),
    renderer = { shadowMap: { needsUpdate: false } } as T.WebGLRenderer;
  const control = flashlight(eye, renderer, true);
  const light = eye.getObjectByName("Flashlight") as T.SpotLight;
  expect(light.intensity).toBe(0);
  control.toggle();
  control.update(0.1, false);
  expect(light.intensity).toBeGreaterThan(100);
  expect(renderer.shadowMap.needsUpdate).toBe(true);
  renderer.shadowMap.needsUpdate = false;
  control.update(0.1, false);
  expect(renderer.shadowMap.needsUpdate).toBe(false);
  eye.rotation.y = 0.5;
  control.update(0.1, false);
  expect(renderer.shadowMap.needsUpdate).toBe(true);
  control.toggle();
  control.update(0.3, false);
  expect(light.intensity).toBe(0);
  expect(light.visible).toBe(true);
  control.dispose();
  expect(eye.children.length).toBe(0);
});
it("cuts a real opening through two large triangles without corrupting UVs", () => {
  const original = new T.PlaneGeometry(14, 12);
  const geometry = breach(original, new T.Vector3(), 0.75)!;
  const wall = new T.Mesh(geometry);
  const ray = new T.Raycaster(new T.Vector3(0, 0, 1), new T.Vector3(0, 0, -1));
  expect(ray.intersectObject(wall)).toHaveLength(0);
  ray.ray.origin.x = 1.4;
  expect(ray.intersectObject(wall)[0].uv!.x).toBeCloseTo(0.6);
  expect(original.index!.count).toBe(6);
  expect(geometry.attributes.normal.count).toBe(geometry.attributes.uv.count);
});
it("breaks all pieces of a prop together and keeps damage with the swapped neighbour", () => {
  const scene = new T.Scene(),
    m = new T.Matrix4();
  const parts = [0, 1].map(() => {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ metalness: 0.8 }), 2);
    mesh.setMatrixAt(1, m.makeTranslation(3, 0, 0));
    scene.add(mesh);
    return mesh;
  });
  uniteParts(parts);
  const range = { furnace: new T.Group(), shootable: [], mirrorHidden: [] } as unknown as RangeEnvironment;
  const damage = destruction(scene, range, true);
  const strike = (part: number, slot: number, amount: number) =>
    damage.strike({ object: parts[part], instanceId: slot, point: new T.Vector3(), distance: 2 }, amount, vi.fn());
  expect(strike(1, 1, 33)).toBe(false);
  expect(strike(0, 0, 70)).toBe(true);
  expect(damage.changed()).toBe(true);
  expect(damage.changed()).toBe(false);
  for (const p of parts) {
    expect(p.count).toBe(1);
    p.getMatrixAt(0, m);
    expect(m.elements[12]).toBe(3);
  }
  expect(strike(0, 0, 33)).toBe(true);
  expect(parts.map((p) => p.count)).toEqual([0, 0]);
  damage.dispose();
});

it.each(RANGE_MAPS)("runs a complete eight-clay drill in $id with no double hits", ({ id }) => {
  const report = vi.fn();
  const drill = practice(new T.Scene(), id, vi.fn(), report);
  drill.use();
  let shots = 0;
  for (let i = 0; i < 1800 && drill.active(); i++) {
    drill.update(1 / 60);
    if (drill.disk.visible) {
      expect(drill.disk.position.z).toBeLessThan(0);
      expect(drill.hit()).toBe(true);
      expect(drill.hit()).toBe(false);
      shots++;
    }
  }
  expect(shots).toBe(8);
  expect(report.mock.calls.at(-1)?.[0]).toContain("8 OF 8 HIT");
  expect(drill.active()).toBe(false);
  drill.use();
  drill.use();
  expect(drill.disk.visible).toBe(false);
});
