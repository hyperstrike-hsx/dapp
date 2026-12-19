import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, expect, it, vi } from "vitest";
import { createArsenal } from "./arsenal";
import { emptyPose } from "./hands";
import { classifyFoundryDetails } from "./foundryLook";
import { foundryDebris, impactSurface } from "./foundryFx";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("builds the Foundry AK locally and returns both the action and hands to rest after a reload", () => {
  const loader = vi.spyOn(GLTFLoader.prototype, "load").mockImplementation(() => {});
  const ink = { fillText() {}, fillRect() {}, translate() {}, rotate() {}, strokeRect() {}, setTransform() {} };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ink }) });
  const arsenal = createArsenal(1, new THREE.LoadingManager(), () => false);
  try {
    const rig = arsenal.byId("ak47");
    expect(rig.ready).toBe(true);
    expect(loader.mock.calls.some(([url]) => url.includes("ak-platform"))).toBe(false);
    const pose = {
      left: emptyPose(),
      right: emptyPose(),
      bodyPosition: new THREE.Vector3(),
      bodyRotation: new THREE.Euler(),
    };
    rig.pose(null, 0, pose);
    const left = pose.left.position.clone(),
      right = pose.right.position.clone();
    const parts = rig.movers();
    rig.pose(rig.cycle!, 0.32, pose);
    expect(parts.some(({ object, position }) => object.position.z - position.z > 0.06)).toBe(true);
    rig.pose(rig.reload, 0.39, pose);
    expect(parts.some(({ object }) => !object.visible)).toBe(true);
    expect(pose.left.position.distanceTo(left)).toBeGreaterThan(0.1);
    rig.pose(rig.reload, 1, pose);
    for (const { object, position, quaternion } of parts) {
      expect(object.visible).toBe(true);
      expect(object.position.distanceTo(position)).toBeCloseTo(0);
      expect(object.quaternion.angleTo(quaternion)).toBeCloseTo(0);
    }
    expect(pose.left.position.distanceTo(left)).toBeCloseTo(0);
    expect(pose.right.position.distanceTo(right)).toBeCloseTo(0);
    for (const id of ["m4", "famas", "uzi"] as const) {
      const auto = arsenal.byId(id);
      expect(auto.spec.cycleMs).toBeGreaterThan(0);
      expect(auto.spec.cycleMs).toBeLessThan(60000 / auto.spec.rpm);
      auto.pose(auto.cycle!, 0.37, pose);
      expect(auto.movers().some(({ object, position }) => object.position.distanceTo(position) > 0.005)).toBe(true);
      auto.pose(auto.cycle!, 1, pose);
      for (const { object, position } of auto.movers()) expect(object.position.distanceTo(position)).toBeCloseTo(0);
    }
  } finally {
    arsenal.dispose();
  }
});

it("keeps live displays clean while honoring explicit hot brick and timber surfaces", () => {
  const material = new THREE.MeshStandardMaterial({ emissiveMap: new THREE.Texture() });
  expect(impactSurface(material)).toBe("display");
  material.userData.impact = "brick";
  expect(impactSurface(material)).toBe("brick");
  const map = new THREE.Texture();
  map.userData.impact = "wood";
  expect(impactSurface(new THREE.MeshStandardMaterial({ map }))).toBe("wood");
});

it("recycles impact fragments and muzzle smoke through sustained fire and hides them after cooling", () => {
  const group = new THREE.Group();
  const debris = foundryDebris(group, new THREE.Texture());
  const size = group.children.length;
  const point = new THREE.Vector3(0, 1, 0),
    normal = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < 60; i++) {
    debris.fire(i * 90, point, normal);
    debris.impact(i * 90, point, normal, "brick");
    debris.update(i * 90, 0.09);
  }
  expect(group.children).toHaveLength(size);
  const fragments = group.children.find((o) => o instanceof THREE.InstancedMesh)!;
  expect(fragments.count).toBe(fragments.instanceMatrix.count);
  expect(fragments.visible).toBe(true);
  debris.update(7000, 0.01);
  expect(group.children.some((o) => o.visible)).toBe(false);
  debris.dispose();
});

it("keeps emissive detail and large silhouettes in Foundry reflections", () => {
  const scene = new THREE.Scene();
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), new THREE.MeshStandardMaterial());
  const lamp = trim.clone(),
    pillar = trim.clone();
  lamp.material = new THREE.MeshStandardMaterial({ emissive: 0xffcc88 });
  pillar.scale.y = 40;
  scene.add(trim, lamp, pillar);
  const hidden: THREE.Object3D[] = [];
  expect(classifyFoundryDetails(scene, hidden)).toEqual(new Set([trim]));
  expect(hidden).toEqual([trim]);
});
