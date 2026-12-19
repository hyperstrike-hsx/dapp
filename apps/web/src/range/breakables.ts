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
      const a = i / 8,
        b = (i + 1) / 8;
      const t = a + 0.0625 + 0.06 * Math.sin((edge * 8 + i) * 25.9);
      const depth = i === 0 || i === 7 ? 0.65 : 0.91 + 0.08 * Math.sin(i * 31.7 + edge * 2);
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
  kit.scene.add(edges);
  return edges;
}

// Swap the last live prop into the slot that broke. This updates raycasting as
// well as rendering, including every submesh and the prop library's atlas offsets.
export function removeInstance(parts: THREE.InstancedMesh[], index: number) {
  const last = parts[0].count - 1;
  if (index < 0 || index > last) return;
  for (const mesh of parts) {
    const shifts = Object.values(mesh.geometry.attributes).filter(a => a instanceof THREE.InstancedBufferAttribute);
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
  const dummy = new THREE.Object3D(),
    tint = new THREE.Color();
  function fragments(kind: "wood" | "glass" | "clay") {
    const wood = kind === "wood",
      clay = kind === "clay";
    const shape = wood
      ? new THREE.BoxGeometry(1, 1, 1)
      : clay
        ? new THREE.OctahedronGeometry(1)
        : new THREE.TetrahedronGeometry(1);
    const mat = new THREE.MeshStandardMaterial(
      wood || clay
        ? { roughness: clay ? 0.68 : 0.89 }
        : {
            roughness: 0.09,
            metalness: 0.65,
            envMapIntensity: 2.6,
            transparent: true,
            opacity: 0.77,
            depthWrite: false,
          },
    );
    const capacity = kit.high ? 144 : 68;
    const mesh = kit.track(new THREE.InstancedMesh(shape, mat, capacity));
    mesh.name = wood ? "Broken boards" : clay ? "Ceramic chips" : "Glass shards";
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.setColorAt(0, tint);
    mesh.userData.walkThrough = true;
    kit.scene.add(mesh);
    kit.mirrorHidden.push(mesh);
    kit.probeHidden.push(mesh);
    let next = 0;
    const pieces = Array.from({ length: capacity }, () => ({
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      size: new THREE.Vector3(),
      life: 0,
      spin: 0,
    }));
    return {
      burst(kind: Kind, centre: THREE.Vector3, point: THREE.Vector3, chipOnly = false, paneMatrix?: THREE.Matrix4) {
        const pane = kind === "pane";
        const amount = chipOnly ? 8 : wood ? 22 : pane ? 47 : 23;
        for (let i = 0; i < amount; i++) {
          const piece = pieces[next++ % capacity],
            { p, v, size } = piece;
          const rand = () => Math.random() - 0.5;
          p.copy(centre);
          if (pane && paneMatrix) p.set(rand() * paneSize.x, rand() * paneSize.y, 0).applyMatrix4(paneMatrix);
          else
            p.lerp(point, 0.38).addScaledVector(
              dummy.position.set(rand(), rand(), rand()),
              chipOnly ? 0.05 : wood ? 0.29 : 0.063,
            );
          v.set(rand() * 4, pane ? -Math.random() * 1.5 : Math.random() * 2.9, rand() * 4);
          v.addScaledVector(dummy.position.copy(p).sub(point), 1.9);
          piece.spin = rand() * 28;
          piece.life = 2.7 + Math.random() * 1.7;
          if (chipOnly) size.set(0.081, 0.007, 0.015);
          else if (wood) size.set(i < 6 ? 0.26 : 0.092, 0.013, 0.047);
          else if (clay) size.set(0.046, 0.016, 0.067);
          else size.set(0.053, 0.009, 0.088).multiplyScalar(pane ? 1 : 0.4);
          size.multiplyScalar(0.5 + Math.random());
        }
      },
      update(dt: number) {
        let count = 0;
        for (const piece of pieces) {
          if (piece.life <= 0) continue;
          piece.life -= dt;
          const { p, v, spin, life, size } = piece;
          v.y -= 9.81 * dt;
          p.addScaledVector(v, dt);
          if (p.y < 0.01) {
            p.y = 0.01;
            v.y *= -0.28;
            v.multiplyScalar(0.67);
            if (Math.abs(v.y) < 0.22) v.set(0, 0, 0);
          }
          dummy.position.copy(p);
          const roll = Math.min(1, (p.y - 0.01) * 18);
          dummy.rotation.set(roll * spin * life, spin * (roll * life + 1), roll * spin * 0.7 * life);
          dummy.scale.copy(size).multiplyScalar(THREE.MathUtils.smoothstep(life, 0, 0.7));
          dummy.updateMatrix();
          mesh.setMatrixAt(count, dummy.matrix);
          mesh.setColorAt(
            count,
            tint.setHex(wood ? 0xaf794a : clay ? 0xb76136 : 0xc2ece9).multiplyScalar(0.7 + Math.abs(spin) * 0.055),
          );
          count++;
        }
        mesh.visible = count > 0;
        mesh.count = count;
        if (count) mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
      },
    };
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
  const matrix = new THREE.Matrix4(),
    centre = new THREE.Vector3(),
    paneSize = new THREE.Vector3();
  return {
    add(parts: THREE.InstancedMesh[], kind: Kind) {
      if (!parts.length) return;
      if (kind === "ceramic") clay ??= fragments("clay");
      if (!kit.shootable?.includes(parts[0])) kit.shootable?.push(parts[0]);
      const batch = {
        parts,
        kind,
        health: Array(parts[0].count).fill(kind === "timber" ? 2 : 1),
        remnants: kind === "pane" ? fracturedEdges(kit, parts[0]) : undefined,
      };
      for (const mesh of parts) {
        kit.track(mesh);
        mesh.userData.walkThrough = true;
        mesh.castShadow = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.userData.fragile = true;
        batches.set(mesh, batch);
      }
    },
    strike(hit: THREE.Intersection) {
      const batch = batches.get(hit.object),
        index = hit.instanceId;
      if (!batch || index === undefined || index >= batch.health.length) return false;
      const { parts, kind, health } = batch;
      const body = parts[0];
      body.getMatrixAt(index, matrix);
      if (!body.geometry.boundingBox) body.geometry.computeBoundingBox();
      body.geometry.boundingBox!.getCenter(centre).applyMatrix4(matrix).applyMatrix4(body.matrixWorld);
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
      if (--health[index] === 0) {
        health[index] = health[health.length - 1];
        health.pop();
        const edges = batch.remnants;
        if (edges) {
          body.geometry.boundingBox!.getSize(paneSize);
          edges.setMatrixAt(edges.count++, matrix.premultiply(body.matrixWorld));
          edges.instanceMatrix.needsUpdate = true;
          edges.visible = true;
        }
        removeInstance(parts, index);
        (kind === "timber" ? boards : kind === "ceramic" ? clay! : glass).burst(kind, centre, hit.point, false, matrix);
      } else {
        // First hit darkens the boards before the box gives way.
        if (body.instanceColor) {
          body.getColorAt(index, tint);
          body.setColorAt(index, tint.multiplyScalar(0.57));
          body.instanceColor.needsUpdate = true;
        }
        boards.burst(kind, hit.point, hit.point, true);
      }
      return true;
    },
  };
}
