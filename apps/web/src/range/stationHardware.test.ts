import * as T from "three";
import { describe, it, expect } from "vitest";
import { stationHardware } from "./foundryStation";
import { indexedPart, type RangeEnvironment } from "./kit";

describe("range draw batching", () => {
  it("keeps station hardware aligned at different heights through a display turn", () => {
    const scene = new T.Scene();
    const stations = [new T.Group(), new T.Group()];
    const heads = stations.map(() => new T.Group());
    const materials = {
      machine: new T.MeshStandardMaterial(),
      darkMetal: new T.MeshStandardMaterial(),
      brushed: new T.MeshStandardMaterial(),
      structural: new T.MeshStandardMaterial(),
      crate: new T.MeshStandardMaterial(),
    } as RangeEnvironment["materials"];
    stations[0].position.set(-5.5, 0, -6);
    stations[1].position.set(5.5, 0.72, -6);
    const release = stationHardware(materials)(scene, stations, heads);
    heads[1].rotation.y = Math.PI / 2;
    const m = new T.Matrix4();
    expect(heads[0].children.length).toBeGreaterThan(0);
    expect(scene.children.length).toBeGreaterThan(0);
    for (const fixed of scene.children) {
      expect(fixed).toBeInstanceOf(T.InstancedMesh);
      const batch = fixed as T.InstancedMesh;
      expect(batch.count).toBe(2);
      stations.forEach((station, i) => {
        batch.getMatrixAt(i, m);
        const point = new T.Vector3().setFromMatrixPosition(m);
        expect(point.distanceTo(station.position)).toBeLessThan(1e-6);
      });
    }
    release();
  });

  it("keeps identical triangles, normals, texture seams and face order in packed map parts", () => {
    const g = new T.CylinderGeometry(0.28, 0.2, 1.3, 20, 3);
    const flat = g.toNonIndexed();
    const part = indexedPart(g);
    expect(part.attributes.position.count).toBeLessThan(
      flat.attributes.position.count,
    );
    for (const packed of [part, indexedPart(flat)]) {
      const unpacked = packed.toNonIndexed();
      for (const key of ["position", "uv", "normal"])
        expect(unpacked.attributes[key].array).toEqual(
          flat.attributes[key].array,
        );
    }
    expect(flat.index).toBeNull();
  });
});
