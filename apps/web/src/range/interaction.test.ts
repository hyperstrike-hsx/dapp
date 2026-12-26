import * as T from "three";
import { expect, it } from "vitest";
import { shotQuery, throughGlass } from "./shotQuery";
import { textile } from "./textile";
import { followSupports } from "./supportedDetails";
import { removeInstance } from "./breakables";
import { grains } from "./grains";
import { dolphinPass, whalePass } from "./maps/offshore";
import { paneFace, laminate, glassDepth, paneFracture } from "./paneFracture";
import { flashlight } from "./practical";

it("keeps the original pane footprint and adds closed, bevelled edges to its glass shards", () => {
  const pane = new T.PlaneGeometry(1.2, 0.7);
  const { geometry, patches } = paneFracture(pane, new T.Vector3(), 0.008);
  expect(patches.length).toBeGreaterThan(45);
  const vertex = geometry.attributes.position,
    t = new T.Triangle();
  let projected = 0,
    back = 0;
  for (let i = 0; i < vertex.count; i += 3) {
    t.setFromAttributeAndIndices(vertex, i, i + 1, i + 2);
    const area = t.getNormal(new T.Vector3()).z * t.getArea();
    if (area > 0) projected += area;
    else back -= area;
  }
  expect(projected).toBeCloseTo(0.84, 4);
  expect(back).toBeCloseTo(0.84, 4);
  for (const p of patches)
    expect(p.bounds.max.z - p.bounds.min.z).toBeCloseTo(0.008, 5);
});

function plane(z: number) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(5, 5),
    new T.MeshStandardMaterial(),
  );
  mesh.position.z = z;
  mesh.updateMatrixWorld();
  return mesh;
}

it("lets station shots cross the lagoon without ignoring solid cover or losing open-water impacts", () => {
  const water = plane(-1),
    button = plane(-3),
    wall = plane(-2),
    ray = new T.Raycaster();
  water.userData.lagoon = true;
  const trace = shotQuery([water, wall]);
  expect(trace(ray, [])[0].object).toBe(water);
  water.userData.wet = () => false;
  expect(trace(ray, [])[0].object).toBe(wall);
  water.userData.wet = () => true;
  for (const tag of ["voteSide", "marketDial"]) {
    button.userData = { [tag]: true };
    wall.userData.broken = false;
    expect(trace(ray, ray.intersectObject(button))[0].object).toBe(wall);
    wall.userData.broken = true;
    expect(trace(ray, ray.intersectObject(button))[0].object).toBe(button);
  }
});

it("cuts one cloth hole per new impact and still hits the object behind it", () => {
  const drape = plane(-1),
    wall = plane(-3),
    ray = new T.Raycaster();
  const cloth = textile(drape.material);
  drape.userData = { fabric: cloth, penetrable: true };
  const trace = shotQuery([drape, wall]);
  const result = throughGlass(
    ray,
    [],
    trace,
    (h, d) => {
      cloth.add(h.point, d);
      return true;
    },
    50,
  );
  expect(result.hits[0].object).toBe(wall);
  expect(result.damage).toBe(48);
  expect(trace(ray, [])[0].object).toBe(wall);
  ray.ray.origin.x = 0.12;
  expect(trace(ray, [])[0].object).toBe(drape);
});

it("keeps fire and falling snow attached across slot swaps", () => {
  for (const falling of [false, true]) {
    const kit = { updates: [] as ((now: number) => void)[] };
    const row = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshStandardMaterial(),
      2,
    );
    const nodes = [new T.Group(), new T.Group()];
    nodes.forEach((node, i) => {
      node.position.set(i, 1, 0);
      row.setMatrixAt(i, new T.Matrix4().makeTranslation(i, 0, 0));
    });
    followSupports(kit, row, nodes, falling);
    kit.updates[0](1000);
    removeInstance([row], 0);
    expect(nodes[0].visible).toBe(falling);
    row.setMatrixAt(0, new T.Matrix4().makeTranslation(3, 0, 0));
    row.instanceMatrix.needsUpdate = true;
    kit.updates[0](1250);
    expect(nodes[1].position.x).toBe(3);
    if (falling) expect(nodes[0].position.y).toBeLessThan(1);
    kit.updates[0](2000);
    expect(nodes[0].visible).toBe(false);
    expect(nodes[1].visible).toBe(true);
  }
});

it("places diffuse return on the illuminated side of a real surface and loses it after removal", () => {
  const camera = new T.PerspectiveCamera();
  const control = flashlight(
    camera,
    { shadowMap: {} } as T.WebGLRenderer,
    true,
  );
  const wall = plane(-3);
  wall.material.color.set(0xff1000);
  const trace = shotQuery([wall]);
  control.toggle();
  control.update(0.1, false, trace);
  const returnLight = camera.getObjectByName(
    "Flashlight diffuse return",
  ) as T.SpotLight;
  expect(returnLight.intensity).toBeGreaterThan(1);
  expect(returnLight.position.z).toBeCloseTo(-2.83);
  expect(returnLight.color.r).toBeGreaterThan(returnLight.color.g);
  wall.userData.broken = true;
  control.update(0.4, true, trace);
  expect(returnLight.intensity).toBeLessThan(0.01);
  control.dispose();
});

it("cuts a round rose with its full UV footprint and a solid return", () => {
  const face = new T.CircleGeometry(1.32, 36);
  const slab = laminate(face);
  expect(slab.boundingBox!.min.z).toBeCloseTo(-glassDepth, 5);
  expect(paneFace.get(slab)).toBe(face);
  const { patches, geometry } = paneFracture(
    face,
    new T.Vector3(0.5, 0.2, -glassDepth),
    glassDepth,
  );
  expect(patches.length).toBeGreaterThan(45);
  let area = 0;
  const tri = new T.Triangle(),
    normal = new T.Vector3();
  for (let j = 0; j < geometry.attributes.position.count; j += 3) {
    tri.setFromAttributeAndIndices(
      geometry.attributes.position,
      j,
      j + 1,
      j + 2,
    );
    area += Math.max(0, tri.getNormal(normal).z) * tri.getArea();
  }
  expect(area).toBeCloseTo(18 * 1.32 ** 2 * Math.sin(Math.PI / 18), 4);
});

it("limits breaches to solo passes and keeps the whale submerged between crossings", () => {
  let count = 0,
    airborne = false;
  for (let j = 0; j < 5600; j++) {
    const t = j / 100,
      a = dolphinPass(t, 0),
      b = dolphinPass(t, 1);
    if (a.y > 0.89 && b.y > 0.89) throw Error("Synchronized breach at " + t);
    const breach = Math.max(a.y, b.y) > 0.89;
    if (breach && !airborne) count++;
    airborne = breach;
  }
  expect(count).toBe(2);
  expect(whalePass(1).y).toBeGreaterThan(0);
  expect(whalePass(9).pitch).toBeLessThan(-0.2);
  for (const t of [14, 23, 37, 44]) expect(whalePass(t).y).toBeLessThan(-2);
});

it("stops a leak on removal and preserves the tear on the swapped sack", () => {
  const scene = new T.Scene(),
    bag = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshStandardMaterial(),
      2,
    );
  bag.setMatrixAt(1, new T.Matrix4().makeTranslation(3, 0, 0));
  const sand = grains(scene, false);
  for (let i = 0; i < 2; i++)
    sand.puncture(
      bag,
      i,
      new T.Vector3(i * 3, 0.4, 0.5),
      new T.Vector3(0, 0, 1),
      0,
      false,
    );
  sand.update(0.02);
  removeInstance([bag], 0);
  sand.update(0.02);
  const tears = scene.getObjectByName("Sack tears") as T.InstancedMesh,
    m = new T.Matrix4();
  tears.getMatrixAt(0, m);
  expect(m.determinant()).toBe(0);
  tears.getMatrixAt(1, m);
  expect(m.elements[12]).toBeCloseTo(3);
  for (let i = 0; i < 350; i++) sand.update(0.02);
  expect(scene.getObjectByName("Falling grains")?.visible).toBe(false);
  sand.dispose();
  expect(scene.children.length).toBe(0);
});
