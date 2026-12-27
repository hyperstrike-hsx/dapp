import { expect, it } from "vitest";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { fracturePatches, geometryDebris, mergeShardUpdates } from "./geometryDebris";

it.each([1, 4])(
  "separates planks across UV seams without losing triangles at subdivision %i",
  (segments) => {
    const boards = Array.from({ length: 19 }, (_, i) =>
      new T.BoxGeometry(0.61, 0.095, 0.023, segments, segments, 1).translate(
        0,
        0.1 * i,
        0,
      ),
    );
    for (const shape of [
      mergeGeometries(boards),
      mergeGeometries(boards).toNonIndexed(),
    ]) {
      const patches = fracturePatches(shape, "wood");
      expect(patches).toHaveLength(boards.length);
      expect(
        patches.every((p) => p.vertices.length === boards[0].index!.count),
      ).toBe(true);
      expect(fracturePatches(shape, "wood")).toBe(patches);
    }
  },
);

it.each([60, 120])(
  "drops the struck instance in world space with every fragment resting at %i Hz",
  (hz) => {
    const scene = new T.Scene();
    const debris = geometryDebris(scene, "wood", "boards", hz === 60);
    const wood = new T.BoxGeometry(0.6, 0.11, 0.08);
    const g = mergeGeometries([
      wood,
      wood.clone().translate(0, 0.14, 0),
      wood.clone().translate(0, 0.28, 0),
    ]);
    const source = new T.InstancedMesh(g, new T.MeshStandardMaterial(), 2);
    source.position.set(6, 0, -12);
    source.updateMatrixWorld();
    source.setMatrixAt(
      1,
      new T.Matrix4().makeRotationY(0.8).setPosition(1, 1.8, 1),
    );
    debris.burst([source], 1, new T.Vector3(7, 1.8, -11));
    debris.update(0);
    const result = debris.mesh.geometry;
    const pos = result.attributes.position as T.BufferAttribute;
    expect(result.drawRange.count).toBe(g.index!.count);
    expect(pos.getX(0)).toBeCloseTo(
      7 + 0.3 * Math.cos(0.8) + 0.04 * Math.sin(0.8),
      4,
    );
    expect(pos.getY(0)).toBeCloseTo(1.855, 4);
    for (let i = 0; i < 8 * hz; i++) debris.update(1 / hz);
    for (let offset = 0; offset < g.index!.count; offset += 36) {
      const low = Math.min(
        ...Array.from({ length: 36 }, (_, i) => pos.getY(i + offset)),
      );
      expect(low).toBeCloseTo(0.001, 4);
    }
    const last = pos.version;
    debris.update(1 / hz);
    expect(pos.version).toBe(last);
    debris.dispose();
    expect(scene.children).toHaveLength(0);
  },
);
it("cuts a quad into glass pieces that conserve its surface area", () => {
  const debris = geometryDebris(new T.Scene(), "glass", "shards", false);
  const pane = new T.Mesh(
    new T.PlaneGeometry(1.2, 0.7),
    new T.MeshStandardMaterial(),
  );
  pane.position.y = 2;
  pane.updateMatrixWorld();
  debris.prepare(pane);
  debris.burst([pane], 0, new T.Vector3(0, 2, 0));
  debris.update(0);
  const {
    drawRange,
    attributes: { position },
  } = debris.mesh.geometry;
  expect(drawRange.count).toBeGreaterThan(6);
  const t = new T.Triangle();
  let area = 0;
  for (let i = 0; i < drawRange.count; i += 3)
    area += t.setFromAttributeAndIndices(position, i, i + 1, i + 2).getArea();
  expect(area).toBeCloseTo(0.84, 4);
  debris.dispose();
});

it("interpolates between solver steps and handles an oversized assembly without dropping triangles", () => {
  const debris = geometryDebris(new T.Scene(), "solid", "range", false);
  const g = new T.SphereGeometry(0.24, 96, 92);
  const source = new T.Mesh(g, new T.MeshStandardMaterial());
  source.position.set(1, 3, -4);
  source.updateMatrixWorld();
  const hit = new T.Vector3(1, 3, -4);
  debris.burst([source], 0, hit);
  debris.update(0.012);
  const buffer = debris.mesh.geometry;
  expect(buffer.drawRange.count).toBe(g.index!.count);
  const positions = buffer.attributes.position;
  const before = positions.array.slice(0, 30);
  expect(before[1]).toBeGreaterThan(2.5);
  debris.update(0.003);
  expect(positions.array.slice(0, 30)).not.toEqual(before);
  debris.burst([source], 0, hit);
  debris.update(0.016);
  expect(buffer.drawRange.count).toBe(g.index!.count);
  expect(buffer.attributes.normal.count).toBe(positions.count);
  debris.dispose();
});

it("keeps timber grain and material response attached to the original triangle corners", () => {
  const debris = geometryDebris(new T.Scene(), "wood", "boards", true);
  const texture = new T.Texture(),
    normal = new T.Texture();
  const g = new T.BoxGeometry(0.8, 0.45, 0.12);
  const source = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      map: texture,
      normalMap: normal,
      roughness: 0.65,
    }),
  );
  source.position.y = 1;
  source.updateMatrixWorld();
  debris.prepare(source);
  debris.burst([source], 0, new T.Vector3(0, 1, 0));
  debris.update(1 / 60);
  expect(debris.mesh.material[0].map).toBe(texture);
  expect(debris.mesh.material[0].normalMap).toBe(normal);
  expect(debris.mesh.material[0].roughness).toBe(0.65);
  const corners = fracturePatches(g, "wood").flatMap((p) => p.vertices);
  const uv = debris.mesh.geometry.attributes.uv;
  for (const [i, vertex] of corners.entries()) {
    expect(uv.getX(i)).toBe(g.attributes.uv.getX(vertex));
    expect(uv.getY(i)).toBe(g.attributes.uv.getY(vertex));
  }
  debris.dispose();
});

it("keeps a planter's cutout atlas, seasonal tags and pot finish separate", () => {
  const chips = geometryDebris(new T.Scene(), "solid", "plants", true);
  const foliage = new T.MeshStandardMaterial({
    map: new T.Texture(),
    normalMap: new T.Texture(),
    alphaTest: 0.5,
    alphaToCoverage: true,
    vertexColors: true,
  });
  const pot = new T.MeshStandardMaterial({
    map: new T.Texture(),
    roughnessMap: new T.Texture(),
  });
  const g = new T.PlaneGeometry();
  g.userData.treePart = "foliage";
  g.setAttribute(
    "treeWind",
    new T.BufferAttribute(new Float32Array(16).fill(0.25), 4),
  );
  g.setAttribute(
    "treeVary",
    new T.InstancedBufferAttribute(
      new Float32Array([0, 0, 0, 0, 0, 0.4, 0, 1]),
      4,
    ),
  );
  g.setAttribute(
    "color",
    new T.BufferAttribute(new Float32Array(16).fill(1), 4),
  );
  const leaves = new T.InstancedMesh(g, foliage, 2);
  leaves.setColorAt(1, new T.Color(0.2, 0.8, 0.1));
  const planter = new T.InstancedMesh(new T.CylinderGeometry(), pot, 2);
  planter.geometry.userData.treePart = "pot";
  chips.burst([leaves, planter], 1, new T.Vector3());
  chips.update(1 / 60);
  const { material, geometry } = chips.mesh;
  expect(geometry.groups.map((g) => g.materialIndex)).toEqual([0, 1]);
  expect(material[0].map).toBe(foliage.map);
  expect(material[0].normalMap).toBe(foliage.normalMap);
  expect(material[0].alphaTest).toBe(0.5);
  expect(material[0].alphaToCoverage).toBe(true);
  expect(material[1].map).toBe(pot.map);
  expect(material[1].roughnessMap).toBe(pot.roughnessMap);
  expect(geometry.attributes.treeVary.getY(0)).toBeCloseTo(0.4);
  expect(geometry.attributes.color.getY(0)).toBeCloseTo(0.8);
  expect(geometry.attributes.treeWind.getZ(0)).toBe(0.25);
  chips.dispose();
});

it("retains instanced label coordinates and atlas offsets after slot reuse", () => {
  const chips = geometryDebris(new T.Scene(), "solid", "labels", false);
  const g = new T.BoxGeometry();
  g.setAttribute("decalUv", g.attributes.uv.clone());
  g.setAttribute(
    "propShift",
    new T.InstancedBufferAttribute(
      new Float32Array([0, 0, 0, 1, 0.25, 0.5, 0.75, 1]),
      4,
    ),
  );
  const source = new T.InstancedMesh(
    g,
    new T.MeshStandardMaterial({ map: new T.Texture() }),
    2,
  );
  source.setColorAt(1, new T.Color(0.25, 0.5, 0.75));
  chips.burst([source], 1, new T.Vector3());
  g.attributes.propShift.setX(1, 0);
  const a = chips.mesh.geometry.attributes;
  expect(a.propShift.getX(0)).toBe(0.25);
  expect(a.propTint.getY(0)).toBe(0.5);
  expect(a.decalUv.getY(0)).toBe(a.uv.getY(0));
  chips.dispose();
});

it("coalesces neighbouring shard updates without uploading the entire pool", () => {
  const a = new T.BufferAttribute(new Float32Array(4096), 3);
  a.addUpdateRange(80, 60);
  a.addUpdateRange(4, 120);
  a.addUpdateRange(2450, 20);
  a.addUpdateRange(292, 12);
  mergeShardUpdates(a);
  expect(a.updateRanges).toEqual([
    { start: 4, count: 300 },
    { start: 2450, count: 20 },
  ]);
});
