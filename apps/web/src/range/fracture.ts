import * as T from "three";
import { removeInstance } from "./breakables";
import { impactSurface } from "./foundryFx";
import type { Cue } from "./cues";
import type { RangeEnvironment } from "./kit";

// Multi-material props are drawn as separate instanced batches. Keep this
// association outside userData, which Three JSON-serializes on clone.
const batches = new WeakMap<T.InstancedMesh, T.InstancedMesh[]>();
export function uniteParts(parts: T.InstancedMesh[]) {
  for (const mesh of parts) batches.set(mesh, parts);
}

// Subdivide only the triangles near the break. Large wall faces can be just
// two triangles. Splitting their longest edges preserves all interpolants,
// including UVs, hard edge normals, vertex tint and custom material attributes.
export function breach(g: T.BufferGeometry, centre: T.Vector3, radius: number) {
  const pos = g.attributes.position;
  const attrs = Object.entries(g.attributes);
  if (attrs.some(([, a]) => !(a instanceof T.BufferAttribute) || a instanceof T.InstancedBufferAttribute)) return null;
  const points: T.Vector3[] = [];
  const splits: number[] = [];
  const out: number[] = [];
  const local = (i: number, v: T.Vector3) =>
    i < pos.count ? v.fromBufferAttribute(pos, i) : v.copy(points[i - pos.count]);
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    near = new T.Vector3();
  const tri = new T.Triangle(a, b, c);
  let removed = 0;
  function cut(i: number, j: number, k: number, depth = 0) {
    local(i, a);
    local(j, b);
    local(k, c);
    if (tri.closestPointToPoint(centre, near).distanceToSquared(centre) > radius * radius * 1.35) {
      out.push(i, j, k);
      return;
    }
    const ab = a.distanceToSquared(b),
      bc = b.distanceToSquared(c),
      ca = c.distanceToSquared(a);
    const length = Math.max(ab, bc, ca);
    if (length > radius * radius * 0.095 && depth < 20 && points.length < 3500) {
      if (length === bc) [i, j, k] = [j, k, i];
      else if (length === ca) [i, j, k] = [k, i, j];
      const mid = pos.count + points.length;
      points.push(local(i, a).clone().lerp(local(j, b), 0.5));
      splits.push(i, j);
      cut(i, mid, k, depth + 1);
      cut(mid, j, k, depth + 1);
      return;
    }
    tri.getMidpoint(near).sub(centre);
    const edge = 1 + 0.12 * Math.sin(near.x * 37 + near.y * 24 + near.z * 43);
    if (near.lengthSq() < radius * radius * edge) removed++;
    else out.push(i, j, k);
  }
  const n = g.index?.count ?? pos.count;
  const result = new T.BufferGeometry();
  for (const { start, count, materialIndex } of g.groups.length
    ? g.groups
    : [{ start: 0, count: n, materialIndex: 0 }]) {
    const from = out.length;
    for (let i = start; i < Math.min(n, start + count); i += 3) {
      if (g.index) cut(g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2));
      else cut(i, i + 1, i + 2);
    }
    if (g.groups.length) result.addGroup(from, out.length - from, materialIndex);
  }
  if (!removed) return null;
  for (const [name, attr] of attrs) {
    const source = attr as T.BufferAttribute,
      size = source.itemSize;
    const array = new (source.array.constructor as Float32ArrayConstructor)((source.count + points.length) * size);
    array.set(source.array);
    for (let n = 0; n < points.length; n++) {
      for (let d = 0; d < size; d++) {
        array[(source.count + n) * size + d] =
          (array[splits[2 * n] * size + d] + array[splits[2 * n + 1] * size + d]) * 0.5;
      }
    }
    result.setAttribute(name, new T.BufferAttribute(array, size, source.normalized));
  }
  result.setIndex(out);
  return result;
}

function rubble(scene: T.Scene, high: boolean) {
  const capacity = high ? 160 : 80;
  const geo = new T.DodecahedronGeometry(1);
  const debris = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ roughness: 0.72 }), capacity);
  debris.name = "Range debris";
  debris.count = 0;
  debris.visible = false;
  debris.userData.walkThrough = true;
  debris.receiveShadow = true;
  debris.frustumCulled = false;
  debris.setColorAt(0, new T.Color());
  debris.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(debris);
  const pool = Array.from({ length: capacity }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    size: new T.Vector3(),
    tint: new T.Color(),
    spin: 0,
    life: 0,
  }));
  let cursor = 0;
  const pose = new T.Object3D();
  return {
    mesh: debris,
    burst(point: T.Vector3, color: T.Color, wood: boolean) {
      const rand = () => Math.random() - 0.5;
      for (let i = 0; i < 24; i++) {
        const bit = pool[cursor++ % capacity];
        bit.p.copy(point);
        bit.v.set(rand() * 6, 1 + Math.random() * 3, rand() * 6);
        bit.size.set(wood ? 0.235 : 0.093, 0.024, 0.056).multiplyScalar(0.36 + Math.random());
        bit.life = 3 + Math.random() * 3;
        bit.spin = rand() * 26;
        bit.tint.copy(color).multiplyScalar(0.69 + Math.random() * 0.62);
      }
    },
    update(dt: number) {
      let n = 0;
      for (const bit of pool) {
        if (bit.life <= 0) continue;
        bit.life -= dt;
        bit.v.y -= dt * 9.81;
        bit.p.addScaledVector(bit.v, dt);
        if (bit.p.y < 0.021) {
          bit.p.y = 0.021;
          bit.v.y *= -0.39;
          bit.v.multiplyScalar(0.67);
          if (bit.v.y < 0.25) bit.v.set(0, 0, 0);
        }
        const rot = bit.life * bit.spin * T.MathUtils.smoothstep(bit.p.y, 0.021, 0.17);
        pose.position.copy(bit.p);
        pose.rotation.set(rot, bit.spin, rot * 0.75);
        pose.scale.copy(bit.size).multiplyScalar(T.MathUtils.smoothstep(bit.life, 0, 0.7));
        pose.updateMatrix();
        debris.setMatrixAt(n, pose.matrix);
        debris.setColorAt(n++, bit.tint);
      }
      debris.count = n;
      debris.visible = !!n;
      if (n) debris.instanceMatrix.needsUpdate = debris.instanceColor!.needsUpdate = true;
    },
  };
}

function rootOf(mesh: T.Object3D) {
  for (let n = mesh.parent; n; n = n.parent) if (n.userData.fracture) return n;
  return mesh;
}

// Take the inventory before gameplay signs, market screens or the viewmodel
// are added. Named breakables, water and animals get first refusal in struck().
export function destruction(scene: T.Scene, range: RangeEnvironment, high: boolean, cue?: Cue) {
  const eligible = new Set<T.Mesh>(),
    existing = new Set(range.shootable);
  range.furnace.userData.infrastructure = true;
  scene.traverseVisible((mesh) => {
    if (!(mesh instanceof T.Mesh) || mesh instanceof T.SkinnedMesh || mesh.name.startsWith("life-")) return;
    for (let n: T.Object3D | null = mesh; n; n = n.parent) if (n.userData.infrastructure || n.userData.animal) return;
    const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (
      mesh.userData.fragile ||
      !m ||
      m.userData.waterStrike ||
      m.blending === T.AdditiveBlending ||
      !m.depthWrite ||
      !mesh.geometry.attributes.position
    )
      return;
    if (!existing.has(mesh)) {
      if (
        !(m instanceof T.MeshStandardMaterial || m instanceof T.MeshPhongMaterial || m instanceof T.MeshLambertMaterial)
      )
        return;
      if (mesh instanceof T.InstancedMesh && mesh.instanceMatrix.usage === T.DynamicDrawUsage) return;
      if (
        mesh.userData.walkThrough &&
        !mesh.geometry.hasAttribute("propShift") &&
        !(mesh instanceof T.InstancedMesh && batches.has(mesh))
      )
        return;
      range.shootable.push(mesh);
    }
    // Three uses the tighter local box ahead of triangle traversal only
    // when it already exists. This matters for long flat walls and beams.
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    eligible.add(mesh);
  });
  const chips = rubble(scene, high);
  range.mirrorHidden.push(chips.mesh);
  const hits = new WeakMap<T.Object3D, Map<number, number>>();
  const changed = new Map<T.Mesh, T.BufferGeometry>();
  const matrix = new T.Matrix4(),
    size = new T.Vector3(),
    scale = new T.Vector3();
  let dirty = false;
  return {
    changed() {
      const state = dirty;
      dirty = false;
      return state;
    },
    update: chips.update,
    clay: (at: T.Vector3) => chips.burst(at, new T.Color(0xe45921), false),
    strike(hit: T.Intersection, damage: number, erase: (object: T.Object3D, slot?: number, at?: T.Vector3) => void) {
      const mesh = hit.object;
      if (!(mesh instanceof T.Mesh) || !eligible.has(mesh)) return false;
      const root = rootOf(mesh),
        slot = hit.instanceId ?? 0;
      const part = mesh instanceof T.InstancedMesh ? batches.get(mesh) : undefined;
      const key = part?.[0] ?? root;
      if (!hits.has(key)) hits.set(key, new Map());
      const hp = hits.get(key)!;
      const mat = Array.isArray(mesh.material) ? mesh.material[hit.face?.materialIndex ?? 0] : mesh.material;
      const kind = key.userData.impact ?? impactSurface(mat);
      const wood = kind === "wood",
        steel = kind === "steel";
      const g = mesh.geometry as T.BufferGeometry;
      if (!g.boundingBox) g.computeBoundingBox();
      if (mesh instanceof T.InstancedMesh) {
        mesh.getMatrixAt(slot, matrix);
        matrix.premultiply(mesh.matrixWorld);
      } else matrix.copy(mesh.matrixWorld);
      scale.setFromMatrixScale(matrix);
      g.boundingBox!.getSize(size).multiply(scale);
      const extent = Math.max(size.x, size.y, size.z);
      const large = root === mesh && !(mesh instanceof T.InstancedMesh) && extent > 3;
      const strength = large
        ? 164
        : root !== mesh
          ? 98
          : Math.max(14, Math.min(140, extent * (steel ? 64 : wood ? 37 : 49)));
      const total = (hp.get(slot) ?? 0) + damage;
      if (total < strength) {
        hp.set(slot, total);
        return false;
      }
      hp.delete(slot);
      if (mesh instanceof T.InstancedMesh) {
        const members = part ?? [mesh],
          last = mesh.count - 1;
        if (last !== slot && hp.has(last)) hp.set(slot, hp.get(last)!);
        hp.delete(last);
        for (const m of members) {
          erase(m, slot);
          erase(m, last);
        }
        key.userData.collapse?.(slot);
        removeInstance(members, slot);
      } else if (large) {
        const hole = breach(
          g,
          hit.point.clone().applyMatrix4(matrix.invert()),
          0.72 / Math.max(0.001, scale.x, scale.y, scale.z),
        );
        if (!hole) return false;
        if (!changed.has(mesh)) changed.set(mesh, g);
        else g.dispose();
        mesh.geometry = hole;
        erase(mesh, undefined, hit.point);
      } else {
        root.userData.broken = true;
        root.traverse((obj) => {
          if (obj instanceof T.Mesh || obj instanceof T.Points) {
            obj.visible = false;
            obj.userData.broken = true;
            erase(obj);
          }
        });
        root.userData.onBreak?.();
      }
      chips.burst(
        hit.point,
        wood ? new T.Color(0xb48959) : (mat.color?.clone().lerp(new T.Color(0x736d64), 0.5) ?? new T.Color(0x80776e)),
        wood,
      );
      cue?.(wood ? "timberSnap" : steel ? "metalCreak" : "stoneChip", hit.point, {
        gain: 1.04,
        pitch: 0.7 + Math.random() * 0.25,
      });
      dirty = true;
      return true;
    },
    dispose() {
      chips.mesh.dispose();
      for (const source of changed.values()) source.dispose();
    },
  };
}
