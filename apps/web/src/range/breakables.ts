import { detachFixture } from "./fixtureParts";
import { isSheet, laminate } from "./paneFracture";
import { glazeSurface } from "./glazing";
import { geometryDebris } from "./geometryDebris";
import * as THREE from "three";
import type { Kit } from "./kit";
import type { Cue } from "./cues";

export type BreakableKind = "glass" | "timber" | "pane" | "ceramic" | "bulb";
type Kind = BreakableKind;
type Batch = { parts: THREE.InstancedMesh[]; kind: Kind; health: number[]; remnants?: THREE.InstancedMesh };

// Jagged remnants stay in their frame after the loose glass has settled.
// One buffer covers every pane and is populated only as they break.
function fracturedEdges(kit: Kit, source: THREE.InstancedMesh) {
  const box = source.geometry.boundingBox;
  if (!box) source.geometry.computeBoundingBox();
  const half = source.geometry.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const corners = [
    [-half.x, -half.y],
    [half.x, -half.y],
    [half.x, half.y],
    [-half.x, half.y],
  ];
  const points: number[] = [],
    colors: number[] = [];
  for (let edge = 0; edge < 4; edge++) {
    const [x, y] = corners[edge],
      [ex, ey] = corners[(edge + 1) % 4];
    for (let i = 0; i < 8; i++) {
      const cut = (n: number) => n === 0 || n === 8 ? n / 8 : (n + .38 * Math.sin(n * 7.92 + edge)) / 8;
      const a = cut(i), b = cut(i+1);
      const t = THREE.MathUtils.lerp(a, b, .5 + .43 * Math.sin((edge * 8 + i) * 25.9));
      const depth = 1 - (.03 + .21 * Math.pow(Math.min(1, Math.abs(t - .5) * 2), 3)) * (.6 + .5 * Math.sin(i * 31.7 + edge * 2));
      points.push(
        x + (ex - x) * a,
        y + (ey - y) * a,
        0,
        x + (ex - x) * b,
        y + (ey - y) * b,
        0,
        (x + (ex - x) * t) * depth,
        (y + (ey - y) * t) * depth,
        0.009,
      );
      colors.push(0.23, 0.36, 0.4, 0.45, 0.56, 0.58, 1.8, 2.1, 2.2);
      // A broken edge exposes the green laminated core between the faces.
      const start = points.length - 9;
      for(const [j,k] of [[0,6],[6,3]]){
        for(const [off,dz] of [[j,0],[k,0],[k,-.024],[j,0],[k,-.024],[j,-.024]]){
          const q=start+off;
          points.push(points[q],points[q+1],points[q+2]+dz);
          if(dz) colors.push(.06,.46,.39);
          else colors.push(.79,1.39,1.21);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const edges = kit.track(
    new THREE.InstancedMesh(
      geo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.77,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      source.count,
    ),
  );
  edges.name = "Broken glazing";
  edges.frustumCulled = false;
  edges.count = 0;
  edges.visible = false;
  edges.userData.prime = true;
  kit.scene.add(edges);
  return edges;
}

const edgeBatches = new WeakMap<THREE.InstancedMesh, THREE.InstancedMesh>();
// Remove both freshly fractured rims and older ones when a case loses its frame.
export function clearPaneEdges(mesh: THREE.InstancedMesh, origin: THREE.Vector3, radius: number) {
  const edges = edgeBatches.get(mesh);
  if (!edges) return;
  const transform = new THREE.Matrix4(), point = new THREE.Vector3();
  for (let i = edges.count - 1; i >= 0; i--) {
    edges.getMatrixAt(i, transform);
    point.setFromMatrixPosition(transform);
    if (Math.hypot(point.x - origin.x, point.z - origin.z) <= radius) removeInstance([edges], i);
  }
  edges.visible = edges.count > 0;
}

export const timberParts = new WeakMap<THREE.InstancedMesh, THREE.InstancedMesh[]>();
export const beforeRemoval = new WeakMap<THREE.InstancedMesh, (slot: number) => void>();

// Swap the last live prop into the slot that broke. This updates raycasting as
// well as rendering, including every submesh and the prop library's atlas offsets.
export function removeInstance(parts: THREE.InstancedMesh[], index: number) {
  const last = parts[0].count - 1;
  if (index < 0 || index > last) return;
  beforeRemoval.get(parts[0])?.(index);
  for (const mesh of parts) {
    const shifts = Object.values(mesh.geometry.attributes).filter((a) => a instanceof THREE.InstancedBufferAttribute);
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor, ...shifts]) {
      if (!(attr instanceof THREE.BufferAttribute)) continue;
      if (index !== last) {
        attr.copyAt(index, attr, last);
        attr.needsUpdate = true;
      }
    }
    mesh.count = last;
  }
}

// Only freestanding targets or cargo on solid bases belong here. The static
// collision plan and sun shadow never include a piece that can disappear.
export function createBreakables(kit: Kit, cue?: Cue) {
  const batches = new Map<THREE.Object3D, Batch>();
  const tint = new THREE.Color();
  function fragments(kind: "wood" | "glass" | "clay") {
    const name = kind === "wood" ? "Broken boards" : kind === "glass" ? "Glass shards" : "Ceramic chips";
    const debris = kit.track(geometryDebris(kit.scene, kind, name, kit.high));
    kit.shootable?.push(debris.mesh);
    kit.mirrorHidden.push(debris.mesh);
    kit.probeHidden.push(debris.mesh);
    return debris;
  }
  const boards = fragments("wood"),
    glass = fragments("glass");
  let clay: ReturnType<typeof fragments> | undefined;
  let previous = 0;
  kit.updates.push((now) => {
    const dt = Math.min(0.06, Math.max(0, (now - previous) / 1000));
    previous = now;
    boards.update(dt);
    glass.update(dt);
    clay?.update(dt);
  });
  const matrix = new THREE.Matrix4();
  return {
    add(parts: THREE.InstancedMesh[], kind: Kind) {
      if (!parts.length) return;
      if (kind === "ceramic") clay ??= fragments("clay");

      if(kind==="pane" && !parts[0].geometry.boundingBox) parts[0].geometry.computeBoundingBox();
      const batch = {
        parts,
        kind,
        health: Array(parts[0].count).fill(kind === "timber" ? 2 : 1),
        remnants: kind === "pane" && !(parts[0].geometry instanceof THREE.ShapeGeometry || parts[0].geometry instanceof THREE.CircleGeometry) && (parts[0].geometry.boundingBox?.max.y ?? 0) > .001 ? fracturedEdges(kit, parts[0]) : undefined,
      };
      if (batch.remnants) edgeBatches.set(parts[0], batch.remnants);
      // Burnout and bullets both compact the batch. Health must follow the
      // surviving instance even when no bullet shatters the missing case.
      const previous = beforeRemoval.get(parts[0]);
      beforeRemoval.set(parts[0], (slot) => {
        previous?.(slot);
        batch.health[slot] = batch.health[batch.health.length - 1];
        batch.health.pop();
      });
      for (const mesh of parts) {
        if (kind === "timber") timberParts.set(mesh, parts);
        if (!kit.shootable?.includes(mesh)) kit.shootable?.push(mesh);
        mesh.userData.breakKind = kind;
        if(kind==="pane"){
          if(isSheet(mesh.geometry)) {
            mesh.geometry=kit.track(laminate(mesh.geometry));
            // Each side now has its own face. Drawing both surfaces twice
            // over-darkens the view through clear curtain walls.
            if(mesh.material instanceof THREE.MeshStandardMaterial)mesh.material.side=THREE.FrontSide;
          }
          if(mesh.material instanceof THREE.MeshStandardMaterial) glazeSurface(mesh.material);
        }
        mesh.userData.penetrable = kind === "glass" || kind === "pane" || kind === "bulb";
        kit.track(mesh);
        (kind === "timber" ? boards : kind === "ceramic" ? clay! : glass).prepare(mesh);
        mesh.userData.walkThrough = true;
        mesh.castShadow = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.userData.fragile = true;
        batches.set(mesh, batch);
      }
    },
    strike(hit: THREE.Intersection & {direction?: THREE.Vector3; blast?: number; power?: number}) {
      const batch = batches.get(hit.object),
        index = hit.instanceId;
      if (hit.object.userData.cityPane) {
        const part = hit.object.userData.cityPane(hit);
        if (!part) return false;
        glass.burst([part], 0, hit.point, hit.direction, hit.blast, hit.power);
        cue?.(part.userData.breakKind === "bulb" ? "sparkZap" : "glassBreak", hit.point, {gain:1});
        return true;
      }
      if (!batch && hit.object instanceof THREE.Mesh && hit.object.userData.fixtureKind && hit.faceIndex != null) {
        const part = detachFixture(hit.object, hit.faceIndex);
        if (!part) return false;
        part.geometry.computeBoundingBox();
        hit.object.userData.extinguish?.(part.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(part.matrixWorld));
        glass.burst([part], 0, hit.point, hit.direction, hit.blast, hit.power);
        cue?.(hit.object.userData.fixtureKind === "bulb" ? "sparkZap" : "glassBreak", hit.point, {gain:1});
        return true;
      }
      if (!batch || index === undefined || index >= batch.health.length) return false;
      const { parts, kind, health } = batch;
      const body = parts[0];
      body.getMatrixAt(index, matrix);
      cue?.(
        kind === "timber"
          ? "timberSnap"
          : kind === "ceramic"
            ? "stoneChip"
            : kind === "bulb"
              ? "sparkZap"
              : "glassBreak",
        hit.point,
        {
          gain: 1.04,
          pitch: 0.87 + Math.random() * 0.24,
        },
      );
      if (hit.blast || --health[index] === 0) {
        const edges = batch.remnants;
        if (edges) {
          edges.setMatrixAt(edges.count++, matrix.premultiply(body.matrixWorld));
          edges.instanceMatrix.needsUpdate = true;
          edges.visible = true;
        }
        // The smalls atlas draws the drink and label separately from the glass.
        // Capture the shell before the last live instance is moved into its slot.
        const shells =
          kind === "glass" ? parts.filter((p) => p.material instanceof THREE.Material && p.material.transparent) : [];
        (kind === "timber" ? boards : kind === "ceramic" ? clay! : glass).burst(
          shells.length ? shells : parts,
          index,
          hit.point,
          hit.direction, hit.blast, hit.power,
        );
        removeInstance(parts, index);
      } else {
        Object.assign(hit,{scar:true});
        // First hit darkens the boards before the box gives way.
        if (body.instanceColor) {
          body.getColorAt(index, tint);
          body.setColorAt(index, tint.multiplyScalar(0.57));
          body.instanceColor.needsUpdate = true;
        }
      }
      return true;
    },
  };
}
