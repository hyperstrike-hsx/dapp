import * as THREE from "three";
import { leanCanvas } from "./touch";

const tiles = { steel: 0, wood: 1, brick: 2, concrete: 3 };
const exposed = ["#ccd4d5", "#dea567", "#bd6947", "#c9bfb0"];

// A cutout atlas with a dark cavity, a faceted exposed rim, soot and radiating
// fractures. Transparent gutters keep adjacent impressions out of the mip chain.
export function impactAtlas() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext("2d")!;
  let seed = 31591;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 16; i++) {
    const kind = i % 4,
      wood = kind === 1,
      steel = kind === 0;
    c.save();
    c.translate(kind * 256 + 128, Math.floor(i / 4) * 256 + 128);
    const soot = c.createRadialGradient(0, 0, 9, 0, 0, 94);
    soot.addColorStop(0, "#070402e6");
    soot.addColorStop(0.52, "#241a1455");
    soot.addColorStop(1, "#110d0800");
    c.fillStyle = soot;
    c.fillRect(-120, -120, 240, 240);
    const count = steel ? 4 : wood ? 24 : 11;
    for (let n = 0; n < count; n++) {
      const a = wood
        ? (n % 2) * Math.PI + (rand() - 0.5) * 0.49
        : rand() * Math.PI * 2;
      c.save();
      c.rotate(a);
      const length = 55 + rand() * 61,
        start = wood ? (rand() - 0.5) * 54 : 0;
      c.beginPath();
      c.moveTo(12, start);
      for (let j = 2; j <= 8; j++)
        c.lineTo((length * j) / 8, start + (rand() - 0.5) * (wood ? 3 : 12));
      c.strokeStyle = wood && n % 3 === 0 ? exposed[kind] : "#150f0cc4";
      c.lineWidth = 1 + rand() * 3;
      c.stroke();
      c.restore();
    }
    const sides = steel ? 27 : 19;
    const ring = Array.from({ length: sides }, (_, n) => {
      const a = (n * Math.PI * 2) / sides,
        r = steel ? 42 + rand() * 9 : 34 + rand() * 29;
      return [Math.sin(a) * r, Math.cos(a) * r];
    });
    function facet(j: number, scale: number) {
      const [x, y] = ring[j % sides];
      c.lineTo(x * scale, y * scale);
    }
    for (let n = 0; n < sides; n++) {
      c.beginPath();
      facet(n, 1);
      facet(n + 1, 1);
      facet(n + 1, 0.4);
      facet(n, 0.4);
      c.closePath();
      c.fillStyle = exposed[kind];
      c.fill();
      c.fillStyle =
        "rgba(16,9,4," +
        (0.34 - (0.23 * ring[n][1]) / 60 + rand() * 0.28) +
        ")";
      c.fill();
    }
    c.beginPath();
    for (let n = 0; n < sides; n++) facet(n, steel ? 0.69 : 0.52);
    c.closePath();
    c.fillStyle = "#0a0705";
    c.fill();
    for (let n = 0; n < 150; n++) {
      const a = rand() * 6.28,
        r = 43 + rand() * 57;
      c.fillStyle = rand() < 0.52 ? exposed[kind] : "#150a0588";
      c.fillRect(Math.cos(a) * r, Math.sin(a) * r, rand() * 3, rand() * 2);
    }
    c.restore();
  }
  const map = new THREE.CanvasTexture(leanCanvas(canvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function scarMaterial(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    roughness: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "attribute vec2 scarTile;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        "#include <uv_vertex>\n vMapUv = (vMapUv + scarTile) * .25;",
      );
  };
  m.customProgramCacheKey = () => "impact-atlas-v1";
  return m;
}

// Recompose the few marks on moving targets from their parent transform.
// Most marks are on stationary geometry and never require another upload.
export function impactMarks(
  group: THREE.Group,
  capacity: number,
  material: THREE.Material,
  detailed: boolean,
) {
  const g = new THREE.PlaneGeometry(1, 1);
  const tile = new THREE.InstancedBufferAttribute(
    new Float32Array(capacity * 2),
    2,
  );
  if (detailed)
    g.setAttribute("scarTile", tile.setUsage(THREE.DynamicDrawUsage));
  const marks = new THREE.InstancedMesh(g, material, capacity);
  marks.name = "Impact marks";
  marks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  marks.count = 0;
  marks.frustumCulled = false;
  marks.renderOrder = 3;
  group.add(marks);
  // A chipped lip of exposed aggregate catches grazing light around the dark
  // centre of a masonry strike. Keep the underlying wall and collider intact.
  const spall = detailed ? chippedRims(capacity) : null;
  if (spall) group.add(spall);
  const moving = new Map<
    number,
    { owner: THREE.Object3D; offset: THREE.Matrix4 }
  >();
  // Store the scar in the individual item's space. Only update the decal
  // buffer when the instanced batch actually moves.
  const cargo = new Map<
    number,
    {
      mesh: THREE.InstancedMesh;
      slot: number;
      version: number;
      offset: THREE.Matrix4;
    }
  >();
  const dummy = new THREE.Object3D(),
    up = new THREE.Vector3(0, 0, 1),
    matrix = new THREE.Matrix4();
  const owners: Array<{ object: THREE.Object3D; slot?: number } | undefined> =
    [];
  let cursor = 0;
  return {
    add(
      hit: THREE.Intersection,
      normal: THREE.Vector3,
      kind: keyof typeof tiles,
    ) {
      // A compartment or a moving traffic slot has no matching stationary
      // surface for the mark to live on.
      if (hit.object.userData.disable || hit.object.userData.proxy) return;
      const index = cursor++ % capacity;
      owners[index] = { object: hit.object, slot: hit.instanceId };
      moving.delete(index);
      cargo.delete(index);
      const size = detailed
        ? (kind === "steel" ? 0.052 : kind === "wood" ? 0.076 : 0.085) *
          (0.8 + Math.random() * 0.4)
        : 0.07 + Math.random() * 0.035;
      dummy.position
        .copy(hit.point)
        .addScaledVector(normal, detailed ? 0.001 : 0.004);
      dummy.quaternion.setFromUnitVectors(up, normal);
      dummy.rotateZ(
        kind === "wood"
          ? (Math.random() - 0.5) * 0.36
          : Math.random() * 2 * Math.PI,
      );
      dummy.scale.set(size * (kind === "wood" ? 1.5 : 1), size, 1);
      dummy.updateMatrix();
      if (detailed) {
        tile.setXY(index, tiles[kind], Math.floor(Math.random() * 4));
        tile.needsUpdate = true;
        if (
          hit.object.userData.marketIndex !== undefined ||
          hit.object.userData.followMarks
        )
          moving.set(index, {
            owner: hit.object,
            offset: hit.object.matrixWorld
              .clone()
              .invert()
              .multiply(dummy.matrix),
          });
      }
      if (
        hit.object instanceof THREE.InstancedMesh &&
        hit.object.userData.cargo &&
        hit.instanceId !== undefined
      ) {
        const mesh = hit.object;
        mesh.getMatrixAt(hit.instanceId, matrix);
        cargo.set(index, {
          mesh,
          slot: hit.instanceId,
          version: mesh.instanceMatrix.version,
          offset: matrix
            .premultiply(mesh.matrixWorld)
            .invert()
            .multiply(dummy.matrix)
            .clone(),
        });
      }
      if (spall) {
        const wall =
          (kind === "brick" || kind === "concrete") &&
          Math.abs(normal.y) < 0.74 &&
          !moving.has(index) &&
          !cargo.has(index) &&
          !hit.object.userData.fragile;
        if (wall) {
          spall.setColorAt(index, new THREE.Color(exposed[tiles[kind]]));
          spall.instanceColor!.needsUpdate = true;
          matrix.copy(dummy.matrix).scale(new THREE.Vector3(1, 1, size));
          spall.count = Math.max(index + 1, spall.count);
        } else matrix.makeScale(0, 0, 0);
        spall.setMatrixAt(index, matrix);
        spall.instanceMatrix.needsUpdate = true;
      }
      marks.setMatrixAt(index, dummy.matrix);
      marks.count = Math.min(capacity, marks.count + 1);
      marks.instanceMatrix.needsUpdate = true;
    },
    erase(object: THREE.Object3D, slot?: number, at?: THREE.Vector3) {
      for (let i = 0; i < marks.count; i++) {
        const ref = owners[i];
        if (
          !ref ||
          ref.object !== object ||
          (slot !== undefined && ref.slot !== slot)
        )
          continue;
        if (at) {
          marks.getMatrixAt(i, matrix);
          if (
            dummy.position.setFromMatrixPosition(matrix).distanceToSquared(at) >
            0.87
          )
            continue;
        }
        moving.delete(i);
        cargo.delete(i);
        owners[i] = undefined;
        marks.setMatrixAt(i, matrix.makeScale(0, 0, 0));
        if (spall) {
          spall.setMatrixAt(i, matrix);
          spall.instanceMatrix.needsUpdate = true;
        }
        marks.instanceMatrix.needsUpdate = true;
      }
    },
    update() {
      for (const [index, { owner, offset }] of moving) {
        owner.updateWorldMatrix(true, false);
        marks.setMatrixAt(
          index,
          matrix.multiplyMatrices(owner.matrixWorld, offset),
        );
      }
      let changed = moving.size > 0;
      for (const [index, scar] of cargo) {
        const { mesh, slot } = scar;
        if (scar.version === mesh.instanceMatrix.version) continue;
        scar.version = mesh.instanceMatrix.version;
        mesh.getMatrixAt(slot, matrix);
        marks.setMatrixAt(
          index,
          matrix.premultiply(mesh.matrixWorld).multiply(scar.offset),
        );
        changed = true;
      }
      if (changed) marks.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      marks.dispose();
      spall?.geometry.dispose();
      spall?.material.dispose();
      spall?.dispose();
    },
  };
}

function chippedRims(capacity: number) {
  const ring = new THREE.RingGeometry(0.115, 0.36, 15, 2);
  const p = ring.attributes.position;
  const colors = [];
  for (let i = 0; i < p.count; i++) {
    const j = (i % 16) % 15,
      row = Math.floor(i / 16);
    const r = 1 + 0.17 * Math.sin(j * 13.4) + 0.09 * Math.cos(j * 2.7);
    p.setXYZ(i, p.getX(i) * r, p.getY(i) * r, row === 1 ? 0.036 * r : 0);
    const value = [0.13, 0.9, 0.51][row];
    colors.push(value, value, value);
  }
  ring.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.InstancedMesh(
    ring.toNonIndexed(),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    capacity,
  );
  mesh.geometry.computeVertexNormals();
  mesh.name = "Masonry chips";
  mesh.instanceMatrix.array.fill(0);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}
