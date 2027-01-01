import { createBreakables } from "./breakables";
import type { Kit } from "./kit";
import { expect, it, vi } from "vitest";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { detachFixture } from "./fixtureParts";
import { practicals } from "./practicals";
import type { RangeEnvironment } from "./kit";
import { cityDamage } from "./maps/cityDamage";
import { shotQuery } from "./shotQuery";

it.each([true, false])(
  "breaks only the struck pane in a shared facade, indexed=%s",
  (indexed) => {
    const g = mergeGeometries([
      new T.PlaneGeometry(),
      new T.PlaneGeometry().translate(2, 0, 0),
    ]);
    const mesh = new T.Mesh(
      indexed ? g : g.toNonIndexed(),
      new T.MeshStandardMaterial(),
    );
    mesh.material.userData.fixtureKind = "pane";
    const copy = mesh.clone();
    copy.position.z = -2;
    const scene = new T.Scene();
    scene.add(mesh, copy);
    const shootable: T.Object3D[] = [];
    practicals(scene, { shootable } as RangeEnvironment);
    expect(mesh.userData.penetrable).toBe(true);
    const query = shotQuery(shootable);
    const hit = (x: number) =>
      query(
        new T.Raycaster(new T.Vector3(x, 0, 3), new T.Vector3(0, 0, -1)),
        [],
      )[0];
    expect(hit(0).object).toBe(mesh);
    const part = detachFixture(mesh, hit(0).faceIndex!);
    expect(part?.geometry.index?.count).toBe(6);
    expect(hit(0).object).toBe(copy);
    expect(hit(2).object).toBe(mesh);
    expect(detachFixture(mesh, 0)).toBeUndefined();
  },
);

it("adds collision-free architecture to shots without adding fog cards or duplicating existing objects", () => {
  const scene = new T.Scene();
  const stone = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  stone.userData.walkThrough = true;
  const sign = stone.clone(),
    fog = new T.Mesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.2 }),
    );
  const lamp = new T.Mesh(
    new T.SphereGeometry(0.12),
    new T.MeshBasicMaterial({ color: new T.Color(3, 2, 1) }),
  );
  const light = new T.SpotLight();
  light.position.set(0, 0, 0);
  scene.add(stone, sign, fog, lamp, light);
  const shootable: T.Object3D[] = [sign];
  const update = practicals(scene, {
    shootable,
    registerBreakable: vi.fn(),
  } as unknown as RangeEnvironment);
  expect(shootable).toEqual([sign, stone, lamp]);
  expect(stone.userData.walkThrough).toBe(true);
  lamp.userData.extinguish(new T.Vector3());
  update();
  expect(light.intensity).toBe(0);
});

it("keeps city glass and light damage local to one bay and rejects brick", () => {
  const damage = cityDamage(),
    mesh = new T.Mesh(new T.PlaneGeometry(4, 4));
  const g = mesh.geometry;
  g.setAttribute(
    "aCell",
    new T.Float32BufferAttribute(Array(4).fill([0.5, 0.5, 1, 1]).flat(), 4),
  );
  g.setAttribute(
    "aWin",
    new T.Float32BufferAttribute(
      Array(4).fill([0.05, 0.05, 0.45, 0.04]).flat(),
      4,
    ),
  );
  damage.attach(mesh);
  const strike = (x: number) =>
    mesh.userData.cityPane({
      faceIndex: 0,
      uv: new T.Vector2(x, 0.25),
      point: new T.Vector3(),
    })?.userData.breakKind;
  expect(strike(0.01)).toBeUndefined();
  expect(strike(0.25)).toBe("pane");
  expect(strike(0.25)).toBe("bulb");
  expect(strike(0.25)).toBeUndefined();
  expect(strike(0.75)).toBe("pane");
  damage.dispose();
});

it("shatters one merged lamp, emits physical debris and turns off its own light", () => {
  const scene = new T.Scene(),
    shootable: T.Object3D[] = [];
  const updates: ((now: number) => void)[] = [];
  const cleanup: { dispose: () => void }[] = [];
  const kit = {
    scene,
    shootable,
    updates,
    mirrorHidden: [],
    probeHidden: [],
    high: false,
    track: (v: { dispose: () => void }) => {
      cleanup.push(v);
      return v;
    },
  } as unknown as Kit;
  const damage = createBreakables(kit);
  const light = new T.PointLight(0xffaa44, 2, 5);
  const neighbor = light.clone();
  neighbor.position.x = 2;
  const lamps = new T.Mesh(
    mergeGeometries([
      new T.BoxGeometry(0.2, 0.2, 0.2),
      new T.BoxGeometry(0.2, 0.2, 0.2).translate(2, 0, 0),
    ]),
    new T.MeshBasicMaterial({ color: new T.Color(2, 1.3, 0.7) }),
  );
  scene.add(lamps, light, neighbor);
  const update = practicals(scene, {
    shootable,
    registerBreakable: damage.add,
  } as RangeEnvironment);
  const ray = new T.Raycaster(new T.Vector3(0, 0, 1), new T.Vector3(0, 0, -1));
  expect(damage.strike(ray.intersectObject(lamps)[0])).toBe(true);
  update();
  for (const tick of updates) tick(16);
  expect([light.intensity, neighbor.intensity]).toEqual([0, 2]);
  expect(ray.intersectObject(lamps)).toHaveLength(0);
  ray.ray.origin.x = 2;
  expect(ray.intersectObject(lamps).length).toBeGreaterThan(0);
  const debris = scene.getObjectByName("Glass shards") as T.Mesh;
  expect(debris.geometry.drawRange.count).toBeGreaterThan(0);
  for (const d of cleanup) d.dispose();
});

it("registers late architecture at long range and isolates touching panes", () => {
  const scene = new T.Scene(),
    root = new T.Group();
  scene.add(root);
  const shootable: T.Object3D[] = [];
  const inventory = practicals(scene, { shootable } as RangeEnvironment);
  const panes = new T.Mesh(
    mergeGeometries([
      new T.PlaneGeometry(),
      new T.PlaneGeometry().translate(1, 0, 0),
    ]).toNonIndexed(),
    new T.MeshStandardMaterial(),
  );
  panes.material.userData.fixtureKind = "pane";
  panes.position.z = -160;
  root.add(panes);
  scene.add(new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial()));
  scene.updateMatrixWorld(true);
  inventory.refresh();
  inventory.refresh();
  expect(shootable).toEqual([panes]);
  const query = shotQuery(shootable);
  const hit = (x: number) =>
    query(
      new T.Raycaster(new T.Vector3(x, 0, 0), new T.Vector3(0, 0, -1)),
      [],
    )[0];
  expect(hit(0).distance).toBe(160);
  detachFixture(panes, hit(0).faceIndex!);
  expect(hit(0)).toBeUndefined();
  expect(hit(1).object).toBe(panes);
});
