import { destruction } from "../fracture";
import { afterEach, expect, it, vi } from "vitest";
import * as T from "three";
import { RANGE_MAPS } from "../mapList";
import { workshop } from "./workshop";
import { bakeFloorShade, localReflections } from "../roomLight";
import type { RangeEnvironment } from "../kit";

afterEach(() => vi.unstubAllGlobals());

it.each(RANGE_MAPS)("operates the $id props without touching market or weapon state", ({ id }) => {
  const ctx = { fillRect() {}, strokeRect() {}, fillText() {}, arc() {}, beginPath() {}, fill() {} };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ctx }) });
  const scene = new T.Scene(),
    cue = vi.fn();
  const renderer = { shadowMap: { needsUpdate: false } } as T.WebGLRenderer;
  const previous = vi.fn(),
    cleanup = vi.fn();
  const range = {
    furnace: new T.Group(),
    shootable: [],
    mirrorHidden: [],
    sun: new T.DirectionalLight(),
    update: previous,
    dispose: cleanup,
  } as unknown as RangeEnvironment;
  const props = workshop(id, range, {
    scene,
    renderer,
    quality: id === "foundry" ? "HIGH" : "PERFORMANCE",
    cue,
    loadingManager: new T.LoadingManager(),
  });
  const stand = scene.getObjectByName("Task light")!.parent!;
  function point(root: T.Object3D, x: number, y: number, d = 1.8) {
    const from = root.localToWorld(new T.Vector3(x, 1.62, d));
    const direction = root
      .localToWorld(new T.Vector3(x, y, 0))
      .sub(from)
      .normalize();
    return props.focus(new T.Raycaster(from, direction));
  }
  expect(point(stand, 0.2, 1.12, 4)).toBeNull();
  const action = point(stand, 0.21, 1.12)!;
  const start = action.label();
  action.use();
  expect(action.label()).not.toBe(start);
  const skeleton = stand.children[0];
  // Measure the actual shade and motor vertices in cabinet space, so
  // rotating the whole workbench cannot inflate these bounds.
  stand.updateMatrixWorld(true);
  const inverse = stand.matrixWorld.clone().invert();
  function bounds(group: T.Object3D) {
    const box = new T.Box3(),
      v = new T.Vector3();
    group.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return;
      const transform = inverse.clone().multiply(mesh.matrixWorld);
      const vertices = mesh.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++)
        box.expandByPoint(v.fromBufferAttribute(vertices, i).applyMatrix4(transform));
    });
    return box;
  }
  const shade = bounds(scene.getObjectByName("Reflector")!);
  expect(bounds(skeleton).min.x - shade.max.x).toBeGreaterThan(0.025);
  const pivots: T.Object3D[] = [];
  skeleton.traverse((obj) => {
    if (obj instanceof T.Group) pivots.push(obj);
  });
  const rest = pivots.map((c) => c.quaternion.clone());
  range.update(100);
  range.update(150);
  expect(pivots.some((c, i) => !c.quaternion.equals(rest[i]))).toBe(true);
  action.use();
  expect(action.label()).toBe(start);
  const lamp = point(stand, -0.48, 1.68)!;
  expect(lamp.label()).toBe("SWITCH LAMP OFF");
  lamp.use();
  const light = scene.getObjectByName("Bench reflector") as T.SpotLight;
  for (let i = 1; i <= 8; i++) range.update(150 + i * 50);
  expect(light.intensity).toBeLessThan(0.01);
  expect(lamp.label()).toBe("SWITCH LAMP ON");
  lamp.use();
  const plant = scene.getObjectByName("Palm court");
  const side = plant ?? scene.getObjectByName("Air trolley")!;
  const circuit = point(stand, 0, 0.52)!;
  expect(circuit.label()).toContain("LOW-LIGHT");
  circuit.use();
  expect(props.lowLight()).toBe(true);
  circuit.use();
  expect(props.lowLight()).toBe(false);
  const other = point(side, 0, 0.49);
  if (plant) {
    expect(other).toBeNull();
  } else {
    other!.use();
    range.update(600);
    expect(range.mirrorHidden[0].visible).toBe(true);
    for (let i = 1; i <= 30; i++) range.update(600 + i * 50);
    expect(range.mirrorHidden[0].visible).toBe(false);
  }
  expect(cue).toHaveBeenCalled();
  expect(previous).toHaveBeenCalled();
  for (const item of range.shootable) {
    const mesh = item as T.Mesh;
    expect(mesh.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
  }
  // A machine failure must be local and permanent, even after cycling
  // controls. Its frame, the task light and workbench should all survive.
  const damage = destruction(scene, range, true, cue);
  function shoot(group: T.Object3D) {
    let target: T.Mesh | undefined;
    group.traverse((object) => {
      if (!target && object instanceof T.Mesh && range.shootable.includes(object)) target = object;
    });
    if (!target) throw Error(group.name);
    const hit = { object: target, point: new T.Vector3(), distance: 2 };
    for (let i = 0; i < 8; i++) damage.strike(hit, 40, vi.fn());
    expect((target as T.Mesh).visible).toBe(true);
  }
  action.use();
  shoot(skeleton);
  expect(skeleton.userData.failed).toBe(true);
  expect(stand.userData.broken).toBeFalsy();
  expect(point(stand, 0.21, 1.12)).toBeNull();
  expect(point(stand, -0.48, 1.68)).toBe(lamp);
  expect(cue.mock.calls.filter(([name]) => name === "sparkZap")).toHaveLength(1);
  shoot(scene.getObjectByName("Task light")!);
  expect(point(stand, -0.48, 1.68)).toBeNull();
  expect(cue.mock.calls.filter(([name]) => name === "sparkZap")).toHaveLength(2);
  if (!plant) {
    shoot(side);
    expect(point(side, 0, 0.49)).toBeNull();
    expect(cue.mock.calls.some(([name]) => name === "fuelBlast")).toBe(false);
  }
  expect(damage.changed()).toBe(false);
  damage.dispose();
  range.dispose();
  expect(cleanup).toHaveBeenCalledOnce();
});

it("limits probe reprojection to reflective materials with the default shader", () => {
  const scene = new T.Scene();
  const glass = new T.MeshStandardMaterial({ roughness: 0.13 });
  const custom = new T.MeshStandardMaterial({ metalness: 0.9 });
  const hook = (custom.onBeforeCompile = vi.fn());
  const stone = new T.MeshStandardMaterial();
  scene.add(new T.Mesh(new T.BoxGeometry(), [glass, custom, stone]));
  localReflections(scene, new T.Vector3(0, 2, -9), 8);
  expect(glass.customProgramCacheKey()).toBe("range-room-reflection");
  expect(custom.onBeforeCompile).toBe(hook);
  expect(stone.onBeforeCompile).toBe(T.Material.prototype.onBeforeCompile);
});

it("restores render state and mesh layers when the floor bake is interrupted", () => {
  const scene = new T.Scene(),
    background = new T.Color(0x302918);
  scene.background = background;
  const solid = new T.Mesh(),
    debris = new T.Mesh();
  solid.castShadow = debris.castShadow = true;
  debris.userData.walkThrough = true;
  scene.add(solid, debris);
  const restore = vi.fn();
  const renderer = {
    getRenderTarget: () => null,
    setRenderTarget: restore,
    getClearColor: () => new T.Color(),
    getClearAlpha: () => 1,
    setClearColor: vi.fn(),
    shadowMap: { needsUpdate: true },
    clear: vi.fn(),
    render() {
      expect(solid.layers.isEnabled(8)).toBe(true);
      expect(debris.layers.isEnabled(8)).toBe(false);
      throw new Error("context lost");
    },
  } as unknown as T.WebGLRenderer;
  expect(() => bakeFloorShade(renderer, scene, true)).toThrow("context lost");
  expect(scene.background).toBe(background);
  expect(scene.overrideMaterial).toBeNull();
  expect(solid.layers.isEnabled(8)).toBe(false);
  expect(renderer.shadowMap.needsUpdate).toBe(true);
  expect(restore).toHaveBeenLastCalledWith(null);
});
