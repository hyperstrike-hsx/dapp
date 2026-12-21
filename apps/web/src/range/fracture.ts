import { fireScars } from "./fireScars";
import { geometryDebris } from "./geometryDebris";
import { releaseFootprint } from "./solids";
import { hazards, type Hazard } from "./hazards";
import * as T from "three";
import { propPhysics } from "./propPhysics";
import { beforeRemoval, removeInstance } from "./breakables";
import { impactSurface } from "./foundryFx";
import type { Cue } from "./cues";
import type { RangeEnvironment } from "./kit";

const strengths: Record<Hazard, number> = {
  vehicle: 64,
  electric: 84,
  pressure: 30,
  liquid: 18,
  fuel: 48,
};

// Multi-material props are drawn as separate instanced batches. Keep this
// association outside userData, which Three JSON-serializes on clone.
const batches = new WeakMap<T.InstancedMesh, T.InstancedMesh[]>();
export function uniteParts(parts: T.InstancedMesh[]) {
  for (const mesh of parts) batches.set(mesh, parts);
}

function rootOf(mesh: T.Object3D) {
  for (let n = mesh.parent; n; n = n.parent) if (n.userData.fracture) return n;
  return mesh;
}

// Keep damage local even when a neighbour uses the same source material.
function damageTint() {
  const local = new Set<T.Material>();
  const tint = new T.Color();
  function darken(root: T.Object3D, slot: number, amount: number) {
    const members =
      root instanceof T.InstancedMesh
        ? (batches.get(root) ?? [root])
        : undefined;
    if (members) {
      for (const mesh of members) {
        if (!mesh.instanceColor) continue;
        mesh.getColorAt(slot, tint);
        mesh.setColorAt(slot, tint.multiplyScalar(amount));
        mesh.instanceColor.needsUpdate = true;
      }
    } else
      root.traverse((obj) => {
        if (!(obj instanceof T.Mesh) || obj.userData.proxy) return;
        const paint = (source: T.Material) => {
          const mat = local.has(source) ? source : source.clone();
          if (mat !== source) {
            mat.onBeforeCompile = source.onBeforeCompile;
            mat.customProgramCacheKey = () => source.customProgramCacheKey();
            local.add(mat);
          }
          if ("color" in mat && mat.color instanceof T.Color)
            mat.color.multiplyScalar(amount);
          if (mat instanceof T.MeshStandardMaterial) {
            mat.emissive.multiplyScalar(amount);
            mat.roughness += (1 - mat.roughness) * (1 - amount);
            mat.metalness *= amount;
          }
          return mat;
        };
        obj.material = Array.isArray(obj.material)
          ? obj.material.map(paint)
          : paint(obj.material);
      });
  }
  return {
    darken,
    dispose() {
      for (const mat of local) mat.dispose();
    },
  };
}

function looseDetail(mesh: T.Mesh) {
  if (
    mesh.userData.fixed ||
    mesh.userData.proxy ||
    mesh.userData.disable ||
    mesh.children.length ||
    mesh.geometry.attributes.treeVary ||
    (mesh.geometry.attributes.position as T.BufferAttribute).usage ===
      T.DynamicDrawUsage ||
    mesh.raycast !==
      (mesh instanceof T.InstancedMesh
        ? T.InstancedMesh.prototype.raycast
        : T.Mesh.prototype.raycast)
  )
    return false;
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox!;
  const scale = new T.Vector3().setFromMatrixScale(mesh.matrixWorld);
  const size = box.getSize(new T.Vector3()).multiply(scale);
  if (mesh instanceof T.InstancedMesh) {
    if (!mesh.count || mesh.instanceMatrix.usage === T.DynamicDrawUsage)
      return false;
    const matrix = new T.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const world = size.clone().multiply(scale.setFromMatrixScale(matrix));
      if (
        Math.min(world.x, world.y, world.z) <= 0.008 ||
        world.length() < 0.035 ||
        world.length() > 1.12
      )
        return false;
    }
    return true;
  }
  // Flat signs, decals, architectural spans and merged scenery stay intact.
  return (
    Math.min(size.x, size.y, size.z) > 0.008 &&
    size.length() >= 0.035 &&
    size.length() <= 1.12
  );
}

// Take the inventory before gameplay signs, market screens or the viewmodel
// are added. Named breakables, water and animals get first refusal in struck().
export function destruction(
  scene: T.Scene,
  range: RangeEnvironment,
  high: boolean,
  cue?: Cue,
) {
  const eligible = new Set<T.Mesh>(),
    existing = new Set(range.shootable);
  const stacks = propPhysics(high);
  const tint = damageTint();
  scene.updateMatrixWorld(true);
  range.furnace.userData.infrastructure = true;
  scene.traverseVisible((mesh) => {
    if (
      !(mesh instanceof T.Mesh) ||
      mesh instanceof T.SkinnedMesh ||
      mesh.name.startsWith("life-")
    )
      return;
    for (let n: T.Object3D | null = mesh; n; n = n.parent)
      if (n.userData.infrastructure || n.userData.animal) return;
    if (mesh instanceof T.InstancedMesh) {
      let parts = batches.get(mesh);
      if (parts?.some((p) => !p.parent)) {
        parts = parts.filter((p) => p.parent);
        uniteParts(parts);
      }
      if (
        parts &&
        parts[0] === mesh &&
        !mesh.userData.fixed &&
        !mesh.geometry.attributes.treeVary &&
        (mesh.userData.looseCargo ||
          (!mesh.userData.collapse &&
            !mesh.userData.hazard &&
            !mesh.userData.walkThrough))
      ) {
        stacks.track(parts);
        beforeRemoval.set(mesh, (slot) => stacks.remove(mesh, slot));
      }
    }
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
        !(
          m instanceof T.MeshStandardMaterial ||
          m instanceof T.MeshPhongMaterial ||
          m instanceof T.MeshLambertMaterial
        )
      )
        return;
      if (
        mesh instanceof T.InstancedMesh &&
        mesh.instanceMatrix.usage === T.DynamicDrawUsage
      )
        return;
      if (
        mesh.userData.walkThrough &&
        !looseDetail(mesh) &&
        !mesh.geometry.hasAttribute("propShift") &&
        !(mesh instanceof T.InstancedMesh && batches.has(mesh))
      )
        return;
      range.shootable.push(mesh);
    }
    // Three uses the tighter local box ahead of triangle traversal only
    // when it already exists. This matters for long flat walls and beams.
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const root = rootOf(mesh);
    const grouped = mesh instanceof T.InstancedMesh && batches.has(mesh);
    const hazard = root.userData.hazard ?? mesh.userData.hazard;
    mesh.userData.removable =
      (grouped || root !== mesh || looseDetail(mesh)) &&
      !root.userData.fixed &&
      !root.userData.retain &&
      hazard !== "electric" &&
      hazard !== "pressure" &&
      !mesh.userData.disable;
    eligible.add(mesh);
  });
  const combustible = new Set<T.Mesh>();
  const white = new T.Color();
  for (const mesh of range.shootable) {
    if (!(mesh instanceof T.Mesh)) continue;
    const key =
      mesh instanceof T.InstancedMesh ? (batches.get(mesh)?.[0] ?? mesh) : mesh;
    const data = key.userData;
    const wood =
      data.impact === "wood" ||
      (!Array.isArray(key.material) && key.material.userData.impact === "wood");
    if (
      mesh instanceof T.InstancedMesh &&
      !mesh.instanceColor &&
      mesh.count &&
      (mesh.userData.removable ||
        mesh.userData.hazard ||
        mesh.userData.breakKind === "timber")
    ) {
      mesh.setColorAt(0, white);
    }
    if (
      !data.fixed &&
      (data.hazard === "fuel" ||
        data.hazard === "vehicle" ||
        data.breakKind === "timber" ||
        (!data.hazard && (data.flammable || wood) && data.removable))
    )
      combustible.add(key);
  }
  const chips = geometryDebris(scene, "solid", "Range debris", high);
  range.mirrorHidden.push(chips.mesh);
  range.shootable.push(chips.mesh);
  // Weld and partition shared prop meshes once, before the first shot.
  let largest = 0;
  for (const mesh of eligible)
    if (mesh.userData.removable) {
      chips.prepare(mesh);
      const group =
        mesh instanceof T.InstancedMesh ? batches.get(mesh) : undefined;
      if (group && group[0] !== mesh) continue;
      const count = (group ?? [mesh]).reduce(
        (n, m) =>
          n + (m.geometry.index?.count ?? m.geometry.attributes.position.count),
        0,
      );
      largest = Math.max(largest, count);
    }
  // Allocate before priming so a first canopy hit cannot invalidate and
  // reallocate every live GPU attribute while the shot is being handled.
  chips.reserve(largest);
  const hits = new WeakMap<T.Object3D, Map<number, number>>();
  const scars = range.shootable.some(
    (o) => o.userData.proxy && o.userData.hazard,
  )
    ? fireScars(scene, eligible)
    : null;
  const fx = hazards(scene, cue, range.reflection, high);
  if (!high) range.mirrorHidden.push(fx.mesh);
  const matrix = new T.Matrix4(),
    size = new T.Vector3(),
    scale = new T.Vector3();
  const below = new T.Raycaster(
    new T.Vector3(),
    new T.Vector3(0, -1, 0),
    0.001,
    0.5,
  );
  const lip = new T.Vector3();
  let dirty = false;
  type Erase = (object: T.Object3D, slot?: number, at?: T.Vector3) => void;
  type Trace = (ray: T.Raycaster, hits: T.Intersection[]) => T.Intersection[];
  type Heat = {
    source: T.Object3D;
    point: T.Vector3;
    delay: number;
    depth: number;
    erase: Erase;
    trace?: Trace;
    remaining: number;
  };
  const heat: Heat[] = [];
  const charred = new WeakMap<T.Object3D, Set<number>>();
  // Both the fragile and solid removal paths compact the same instance arrays.
  for (const mesh of combustible) {
    if (!(mesh instanceof T.InstancedMesh)) continue;
    const previous = beforeRemoval.get(mesh);
    beforeRemoval.set(mesh, (slot) => {
      previous?.(slot);
      const burned = charred.get(mesh),
        last = mesh.count - 1;
      burned?.delete(slot);
      if (burned?.delete(last) && slot !== last) burned.add(slot);
    });
  }
  function ignite(
    source: T.Object3D,
    point: T.Vector3,
    depth: number,
    erase: Erase,
    trace?: Trace,
  ) {
    if (depth >= 4 || heat.length >= 12) return;
    heat.push({
      source,
      point: point.clone(),
      delay: 0.55,
      depth,
      erase,
      trace,
      remaining: 2,
    });
  }
  const box = new T.Box3(),
    nearest = new T.Vector3(),
    probe = new T.Raycaster();
  function spread(fire: Heat) {
    let target: T.Intersection | undefined;
    let distance = fire.source.userData.hazard === "vehicle" ? 2.4 : 1.55;
    for (const object of combustible) {
      if (object.userData.broken || object.userData.failed || !object.parent)
        continue;
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
      const batch = object instanceof T.InstancedMesh ? object : null;
      for (let slot = 0; slot < (batch?.count ?? 1); slot++) {
        if (
          hits.get(object)?.get(slot) === Infinity ||
          charred.get(object)?.has(slot)
        )
          continue;
        if (batch) {
          batch.getMatrixAt(slot, matrix);
          matrix.premultiply(batch.matrixWorld);
        } else matrix.copy(object.matrixWorld);
        box.copy(object.geometry.boundingBox!).applyMatrix4(matrix);
        box.clampPoint(fire.point, nearest);
        const d = nearest.distanceTo(fire.point);
        if (d >= distance) continue;
        if (fire.trace && d > 0.08) {
          probe.ray.origin.copy(fire.point);
          probe.ray.direction.subVectors(nearest, fire.point).normalize();
          probe.near = 0.025;
          probe.far = d - 0.025;
          const blocker = fire.trace(probe, [])[0]?.object;
          if (
            blocker &&
            blocker !== object &&
            blocker !== fire.source &&
            !blocker.userData.penetrable
          )
            continue;
        }
        distance = d;
        target = { object, instanceId: slot, distance, point: nearest.clone() };
      }
    }
    if (!target) return;
    const { object, point, instanceId } = target;
    if (object.userData.hazard) {
      api.strike(target, 1e6, fire.erase, fire.trace, fire.depth + 1);
    } else {
      const slot = instanceId!;
      if (!charred.has(object)) charred.set(object, new Set());
      charred.get(object)!.add(slot);
      tint.darken(object, slot, 0.18);
      fx.start("fuel", point, 0.62, undefined, undefined, undefined, true);
      ignite(object, point, fire.depth + 1, fire.erase, fire.trace);
    }
    if (--fire.remaining > 0 && heat.length < 12) {
      fire.delay = 0.7;
      heat.push(fire);
    }
  }
  const api = {
    toss: stacks.toss,
    transient: [chips.mesh, fx.mesh],
    changed() {
      const state = dirty;
      dirty = false;
      return state;
    },
    update(dt: number, light?: T.PointLight) {
      if (stacks.update(dt)) dirty = true;
      // Resolve one delayed ignition per tick. No recursive blast traversal.
      for (const fire of heat) fire.delay -= dt;
      const due = heat.findIndex((fire) => fire.delay <= 0);
      if (due >= 0) spread(heat.splice(due, 1)[0]);
      chips.update(dt);
      fx.update(dt, light);
    },
    strike(
      hit: T.Intersection,
      damage: number,
      erase: Erase,
      trace?: Trace,
      depth = 0,
    ): boolean {
      const mesh = hit.object;
      if (mesh.userData.splitFragment) return mesh.userData.splitFragment(hit);
      // Resolve the normal before a shatter swaps the last instance into this slot.
      if (mesh.userData.hazard) {
        if (mesh instanceof T.InstancedMesh) {
          mesh.getMatrixAt(hit.instanceId ?? 0, matrix);
          matrix.premultiply(mesh.matrixWorld);
        } else matrix.copy(mesh.matrixWorld);
      }
      if (range.struck?.(mesh, hit.point, hit)) {
        if (mesh.userData.hazard === "liquid") {
          const flow =
            hit.face?.normal
              .clone()
              .transformDirection(matrix)
              .setY(0)
              .normalize() ?? new T.Vector3();
          if (!flow.lengthSq()) flow.set(0, 0, 1);
          below.ray.origin.copy(hit.point);
          const surface = trace?.(below, [])[0];
          lip.copy(hit.point);
          if (surface && surface.point.y > 0.06) {
            lip.copy(surface.point);
            // Probe out to the edge of the shelf, reusing the shot acceleration structure.
            for (const distance of [0.09, 0.19, 0.32, 0.49]) {
              below.ray.origin
                .copy(surface.point)
                .addScaledVector(flow, distance);
              below.ray.origin.y += 0.035;
              const next = trace!(below, [])[0];
              lip.copy(surface.point).addScaledVector(flow, distance);
              if (!next || next.point.y < surface.point.y - 0.05) break;
            }
          }
          fx.start(
            "liquid",
            lip,
            0.54,
            flow,
            mesh.userData.contents,
            surface && surface.point.y > 0.06 ? surface : undefined,
          );
        } else if (mesh.userData.hazard)
          fx.start(
            mesh.userData.hazard,
            hit.point,
            0.54,
            hit.face?.normal.clone().transformDirection(matrix),
          );
        return true;
      }
      if (
        !(mesh instanceof T.Mesh) ||
        (!eligible.has(mesh) && !mesh.userData.hazard)
      )
        return false;
      const root = rootOf(mesh),
        slot = hit.instanceId ?? 0;
      const part =
        mesh instanceof T.InstancedMesh ? batches.get(mesh) : undefined;
      const key = part?.[0] ?? root;
      if (
        key.userData.fixed ||
        key.userData.failed ||
        key.userData.disabled?.(slot) ||
        hits.get(key)?.get(slot) === Infinity
      )
        return false;
      const mat = Array.isArray(mesh.material)
        ? mesh.material[hit.face?.materialIndex ?? 0]
        : mesh.material;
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
      const hazard: Hazard | undefined =
        root.userData.hazard ?? key.userData.hazard;
      // Structural batches remain intact. Only isolated details, grouped
      // cargo and authored assemblies can come apart.
      if (!hazard && !mesh.userData.removable && root === mesh && !part)
        return false;
      if (!hits.has(key)) hits.set(key, new Map());
      const hp = hits.get(key)!;
      const strength =
        key.userData.strength ??
        (hazard
          ? strengths[hazard]
          : root !== mesh
            ? 98
            : Math.max(
                14,
                Math.min(140, extent * (steel ? 64 : wood ? 37 : 49)),
              ));
      const total =
        (hp.get(slot) ?? 0) + damage * (charred.get(key)?.has(slot) ? 3 : 1);
      if (total < strength) {
        tint.darken(key, slot, Math.pow(0.58, damage / strength));
        hp.set(slot, total);
        return false;
      }
      hp.delete(slot);
      if (
        key.userData.proxy &&
        (hazard === "fuel" || hazard === "vehicle" || hazard === "electric")
      )
        scars?.mark(
          hit.point,
          hazard === "vehicle" ? 1.95 : hazard === "electric" ? 0.45 : 0.74,
        );
      if (hazard === "fuel" || hazard === "vehicle")
        ignite(key, hit.point, depth, erase, trace);
      if (hazard) {
        const flow = hit.face?.normal.clone().transformDirection(matrix);
        fx.start(
          hazard,
          hit.point,
          hazard === "vehicle"
            ? 2.4
            : hazard === "liquid" && !key.userData.retain
              ? 0.65
              : 1,
          flow,
          key.userData.contents,
        );
      }
      if (
        key.userData.retain ||
        hazard === "electric" ||
        hazard === "pressure"
      ) {
        // A failed assembly remains solid and accepts further surface hits.
        // No slot swap, no repeated ignition, no expensive floor survey.
        hp.set(slot, Infinity);
        if (!(key instanceof T.InstancedMesh)) key.userData.failed = true;
        if (hazard === "electric" || hazard === "fuel" || hazard === "vehicle")
          tint.darken(key, slot, 0.14);
        if (hazard === "electric") key.userData.collapse?.(slot);
        key.userData.onBreak?.();
        // Keep the puncture decal and normal material response.
        return false;
      }
      if (mesh instanceof T.InstancedMesh) {
        chips.burst(part ?? [mesh], slot, hit.point);
      } else {
        const parts: T.Mesh[] = [];
        root.traverseVisible((obj) => {
          if (obj instanceof T.Mesh) parts.push(obj);
        });
        chips.burst(parts, slot, hit.point);
      }
      const moving = !!mesh.userData.disable;
      if (moving) {
        erase(mesh, slot);
        mesh.userData.disable(slot);
      } else if (mesh instanceof T.InstancedMesh) {
        const members = part ?? [mesh],
          last = mesh.count - 1;
        if (last !== slot && hp.has(last)) hp.set(slot, hp.get(last)!);
        hp.delete(last);
        for (const m of members) {
          releaseFootprint(m, slot);
          erase(m, slot);
          erase(m, last);
        }
        key.userData.collapse?.(slot, fx.start);
        removeInstance(members, slot);
      } else {
        stacks.supportLost(new T.Box3().setFromObject(root));
        root.userData.broken = true;
        root.traverse((obj) => {
          if (obj instanceof T.Mesh || obj instanceof T.Points) {
            if (obj instanceof T.Mesh) releaseFootprint(obj, 0);
            obj.visible = false;
            obj.userData.broken = true;
            erase(obj);
          }
        });
        root.userData.onBreak?.();
      }
      cue?.(
        wood ? "timberSnap" : steel ? "metalCreak" : "stoneChip",
        hit.point,
        {
          gain: 1.04,
          pitch: 0.7 + Math.random() * 0.25,
        },
      );
      if (
        !moving &&
        !mesh.userData.walkThrough &&
        Math.abs(hit.point.x) < 12 &&
        hit.point.z > -31 &&
        hit.point.z < 15
      )
        dirty = true;
      return true;
    },
    dispose() {
      scars?.dispose();
      heat.length = 0;
      tint.dispose();
      chips.dispose();
      fx.dispose();
    },
  };
  return api;
}
