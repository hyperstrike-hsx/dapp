import {grains} from './grains';
import { burnSurfaces } from "./burnSurface";
import { fireScars } from "./fireScars";
import { geometryDebris } from "./geometryDebris";
import { releaseFootprint } from "./solids";
import { hazards, type Hazard } from "./hazards";
import * as T from "three";
import { propPhysics } from "./propPhysics";
import { textile } from "./textile";
import { beforeRemoval, removeInstance, timberParts } from "./breakables";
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
    const matrix = new T.Matrix4(),
      world = new T.Vector3();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      matrix.premultiply(mesh.matrixWorld);
      if (
        smallSolid(
          box.getSize(world).multiply(scale.setFromMatrixScale(matrix)),
        )
      )
        return true;
    }
    return false;
  }
  return smallSolid(size);
}

// A draw call can include both an entire wall and its small fittings.
// Test the actual pose again on impact since destruction swaps instance slots.
function smallSolid(size: T.Vector3) {
  return (
    Math.min(size.x, size.y, size.z) > 0.006 &&
    size.lengthSq() >= 0.035 ** 2 &&
    size.lengthSq() <= 1.12 ** 2
  );
}

// Take the inventory before gameplay signs, market screens or the viewmodel
// are added. Named breakables, water and animals get first refusal in struck().
export function destruction(
  scene: T.Scene,
  range: RangeEnvironment,
  high: boolean,
  cue?: Cue,
  roll = Math.random,
) {
  const eligible = new Set<T.Mesh>(),
    existing = new Set(range.shootable);
  const looseBatches = new Set<T.Mesh>();
  const stacks = propPhysics(high, scene, (mouth, direction, contents) => {
    fx.start("liquid", mouth, .38, direction, contents);
  });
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
      const timber = timberParts.get(mesh);
      if (timber && !batches.has(mesh)) uniteParts(timber);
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
        const previous = beforeRemoval.get(mesh);
        beforeRemoval.set(mesh, (slot) => {
          previous?.(slot);
          stacks.remove(mesh, slot);
        });
      }
    }
    const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (m?.userData.cloth && mesh.geometry.attributes.position) {
      mesh.userData.fabric = textile(m);
      mesh.userData.penetrable = true;
      if (!existing.has(mesh)) range.shootable.push(mesh);
      return;
    }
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
      (!root.userData.retain || root.userData.barrel) &&
      hazard !== "electric" &&
      hazard !== "pressure" &&
      !mesh.userData.disable;
    if (
      mesh instanceof T.InstancedMesh &&
      mesh.userData.removable &&
      !grouped &&
      root === mesh &&
      !hazard
    )
      looseBatches.add(mesh);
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
  const sand=Array.from(eligible).some(m=>m.userData.granular)?grains(scene,high):undefined;
  const fx = hazards(scene, cue, range.reflection, high);
  const debrisPiles=range.shootable.filter(o=>o.userData.brushFragments);
  let brushTravel=0;
  if (!high) range.mirrorHidden.push(fx.mesh, fx.smoke);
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
  function retire(mesh: T.Mesh, slot: number, erase: Erase, at: T.Vector3) {
    const root = rootOf(mesh),
      part = mesh instanceof T.InstancedMesh ? batches.get(mesh) : undefined;
    const key = part?.[0] ?? root;
    const hp = hits.get(key);
    const moving = !!mesh.userData.disable;
    if (moving) {
      erase(mesh, slot);
      mesh.userData.disable(slot);
    } else if (mesh instanceof T.InstancedMesh) {
      const members = part ?? [mesh],
        last = mesh.count - 1;
      hp?.delete(slot);
      if (last !== slot && hp?.has(last)) hp.set(slot, hp.get(last)!);
      hp?.delete(last);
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
    if (
      !moving &&
      !mesh.userData.walkThrough &&
      Math.abs(at.x) < 12 &&
      at.z > -31 &&
      at.z < 15
    )
      dirty = true;
  }
  type Heat = {
    source: T.Object3D;
    point: T.Vector3;
    delay: number;
    depth: number;
    erase: Erase;
    trace?: Trace;
    remaining: number;
    owner?: Burn;
  };
  const heat: Heat[] = [];
  const surfaces = burnSurfaces();
  const members = (mesh: T.Mesh) =>
    mesh instanceof T.InstancedMesh ? (batches.get(mesh) ?? [mesh]) : [mesh];
  type Burn = {
    mesh: T.Mesh;
    slot: number;
    local: T.Vector3;
    center: T.Vector3;
    span: number;
    elapsed: number;
    duration: number;
    tint: number;
    point: T.Vector3;
    from: Heat;
    travel: number;
    spread: boolean;
    extinguish: () => void;
  };
  const burning = new Set<Burn>();
  function burningAt(mesh: T.Object3D, slot: number) {
    for (const burn of burning)
      if (burn.mesh === mesh && burn.slot === slot) return burn;
  }
  function stop(burn: Burn) {
    for (let i = heat.length - 1; i >= 0; i--)
      if (heat[i].owner === burn) heat.splice(i, 1);
    burn.extinguish();
    burning.delete(burn);
  }
  for (const mesh of combustible) {
    if (!mesh.userData.hazard)
      for (const m of members(mesh)) surfaces.prepare(m);
    if (!(mesh instanceof T.InstancedMesh)) continue;
    const previous = beforeRemoval.get(mesh);
    beforeRemoval.set(mesh, (slot) => {
      previous?.(slot);
      for (const burn of burning) {
        if (burn.mesh !== mesh) continue;
        if (burn.slot === slot) stop(burn);
        else if (burn.slot === mesh.count - 1) burn.slot = slot;
      }
    });
  }
  const frame = new T.Matrix4(),
    localBounds = new T.Box3(),
    corner = new T.Vector3();
  function pose(mesh: T.Mesh, slot: number) {
    if (mesh instanceof T.InstancedMesh) {
      mesh.getMatrixAt(slot, frame);
      frame.premultiply(mesh.matrixWorld);
    } else frame.copy(mesh.matrixWorld);
    return frame;
  }
  function catchFire(
    mesh: T.Mesh,
    slot: number,
    point: T.Vector3,
    distance: number,
    from: Heat,
  ) {
    const local = point.clone().applyMatrix4(pose(mesh, slot).invert());
    localBounds.makeEmpty();
    for (const m of members(mesh)) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      localBounds.union(m.geometry.boundingBox!);
    }
    const center = localBounds.getCenter(new T.Vector3());
    // Travel to the farthest corner, including the torn, glowing edge.
    const span = localBounds
      .getSize(corner)
      .multiplyScalar(0.5)
      .add(
        new T.Vector3(
          Math.abs(local.x - center.x),
          Math.abs(local.y - center.y),
          Math.abs(local.z - center.z),
        ),
      )
      .length();
    // Keep flames rooted as the sides are eaten away. Props are authored
    // upright in local Y, so the ignition stays attached when cargo drops.
    center.y = localBounds.min.y + 0.012;
    const extent = localBounds
      .applyMatrix4(pose(mesh, slot))
      .getSize(corner)
      .length();
    const duration = mesh.userData.cardboard
      ? 2.8 + Math.min(2, extent) * 0.64
      : 13 + Math.min(2, extent) * 3;
    const travel = 0.25 + distance * 0.27;
    const scale = T.MathUtils.clamp(extent * 0.58, 0.32, 1.3);
    const extinguish = fx.spread(
      from.point,
      point,
      travel,
      mesh.userData.hazard ? 0 : duration,
      scale,
    );
    burning.add({
      mesh,
      slot,
      local,
      center,
      span,
      elapsed: 0,
      duration,
      tint: 1,
      point,
      from,
      travel,
      spread: false,
      extinguish,
    });
  }
  function consume(dt: number) {
    for (const burn of burning) {
      const { mesh, slot, point, from, duration } = burn;
      if (
        !mesh.parent ||
        mesh.userData.broken ||
        mesh.userData.failed ||
        hits.get(mesh)?.get(slot) === Infinity
      ) {
        stop(burn);
        continue;
      }
      burn.elapsed += dt;
      const age = burn.elapsed - burn.travel;
      const u = T.MathUtils.clamp(age / duration, 0, 1);
      point
        .copy(burn.local)
        .lerp(burn.center, T.MathUtils.smoothstep(u, 0, 0.5))
        .applyMatrix4(pose(mesh, slot));
      if (age < 0) continue;
      if (mesh.userData.hazard) {
        stop(burn);
        api.strike(
          { object: mesh, instanceId: slot, point, distance: 0 },
          1e6,
          from.erase,
          from.trace,
          from.depth + 1,
        );
        continue;
      }
      if (!burn.spread && age > Math.min(2.4, duration * 0.2)) {
        burn.spread = true;
        ignite(mesh, point, from.depth + 1, from.erase, from.trace, burn);
      }
      const radius = (burn.span + 0.29) * u;
      for (const m of members(mesh))
        surfaces.advance(m, slot, burn.local, radius);
      const shade = 1 - 0.89 * T.MathUtils.smoothstep(u, 0.08, 0.8);
      if (shade !== burn.tint) tint.darken(mesh, slot, shade / burn.tint);
      burn.tint = shade;
      if (u >= 1) {
        // Only leave ash on a real, static support. It must not hang in the
        // air if a second carton or the pallet underneath burns out later.
        if (point.y < 0.05 && point.y > -0.025) fx.ash(point, 0.007, burn.span);
        else if (from.trace) {
          below.ray.origin.copy(point);
          below.ray.origin.y += 0.018;
          below.far = 0.12;
          const surface = from.trace(below, [])[0];
          below.far = 0.5;
          if (
            surface &&
            surface.object !== mesh &&
            !surface.object.userData.removable &&
            !surface.object.userData.fragile &&
            !surface.object.userData.splitFragment &&
            !surface.object.userData.walkThrough
          )
            fx.ash(point, surface.point.y + 0.006, burn.span);
        }
        stop(burn);
        retire(mesh, slot, from.erase, point);
        cue?.("timberSnap", point, {
          gain: 0.52,
          pitch: mesh.userData.cardboard ? 1.32 : 0.76,
        });
      }
    }
  }
  function ignite(
    source: T.Object3D,
    point: T.Vector3,
    depth: number,
    erase: Erase,
    trace?: Trace,
    owner?: Burn,
  ) {
    if (depth >= 8 || heat.length >= 12) return;
    heat.push({
      source,
      owner,
      point: owner ? owner.point : point.clone(),
      delay: 0.8,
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
    for(const obj of range.shootable) obj.userData.igniteFragments?.(fire.point,fx.spread);
    let target: T.Intersection | undefined;
    let distance = fire.source.userData.hazard === "vehicle" ? 2.4 : 1.55;
    for (const object of combustible) {
      if (object.userData.broken || object.userData.failed || !object.parent)
        continue;
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
      const batch = object instanceof T.InstancedMesh ? object : null;
      for (let slot = 0; slot < (batch?.count ?? 1); slot++) {
        if (hits.get(object)?.get(slot) === Infinity || burningAt(object, slot))
          continue;
        if (batch) {
          batch.getMatrixAt(slot, matrix);
          matrix.premultiply(batch.matrixWorld);
        } else matrix.copy(object.matrixWorld);
        if (
          looseBatches.has(object) &&
          !smallSolid(
            object.geometry
              .boundingBox!.getSize(size)
              .multiply(scale.setFromMatrixScale(matrix)),
          )
        )
          continue;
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
    if (object instanceof T.Mesh)
      catchFire(object, instanceId!, point, distance, fire);
    if (--fire.remaining > 0 && heat.length < 12) {
      fire.delay = 0.7;
      heat.push(fire);
    }
  }
  // One fuse per drum. Jobs follow the live slot when removal compacts
  // a batch. Spread the pressure wave over ticks rather than recursing.
  type Fuse = {
    mesh: T.Mesh;
    slot: number;
    delay: number;
    erase: Erase;
    trace?: Trace;
  };
  type Shock = Fuse & { origin: T.Vector3 };
  const fuses = new Set<Fuse>(),
    shocks = new Set<Shock>();
  const targets = new Set<T.Mesh>();
  for (const mesh of range.shootable) {
    if (!(mesh instanceof T.Mesh) || mesh.geometry.attributes.treeVary)
      continue;
    const first = members(mesh)[0];
    const d = first.userData;
    if (
      targets.has(first) ||
      d.fixed ||
      !(d.barrel || d.removable || d.fragile)
    )
      continue;
    targets.add(first);
    if (!(first instanceof T.InstancedMesh)) continue;
    const previous = beforeRemoval.get(first);
    beforeRemoval.set(first, (slot) => {
      previous?.(slot);
      for (const queue of [fuses, shocks])
        for (const entry of queue) {
          if (entry.mesh !== first) continue;
          if (entry.slot === slot) entry.slot = -1;
          else if (entry.slot === first.count - 1) entry.slot = slot;
        }
    });
  }
  function bounds(mesh: T.Mesh, slot: number) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    return box.copy(mesh.geometry.boundingBox!).applyMatrix4(pose(mesh, slot));
  }
  function detonate({ mesh, slot, erase, trace }: Fuse) {
    const origin = bounds(mesh, slot).getCenter(new T.Vector3());
    chips.burst(members(mesh), slot, origin, undefined, 7);
    retire(mesh, slot, erase, origin);
    fx.start("fuel", origin, 1.65);
    const wave: Shock[] = [];
    for (const target of targets) {
      if (!target.parent || target.userData.broken || !target.visible) continue;
      for (
        let i = 0;
        i < (target instanceof T.InstancedMesh ? target.count : 1);
        i++
      ) {
        const d = bounds(target, i).distanceToPoint(origin);
        if (d < 3.6)
          wave.push({
            mesh: target,
            slot: i,
            delay: d / 22,
            erase,
            trace,
            origin,
          });
      }
    }
    wave.sort((a, b) => a.delay - b.delay);
    for (const entry of wave.slice(0, 32)) shocks.add(entry);
  }
  function shock({ mesh, slot, origin, erase, trace }: Shock) {
    if (!mesh.parent || !mesh.visible || mesh.userData.broken) return;
    const point = bounds(mesh, slot).getCenter(new T.Vector3());
    const direction = point.clone().sub(origin);
    const distance = direction.length();
    const blast = 8 - 1.65 * box.distanceToPoint(origin);
    if (blast < 2) return;
    direction.normalize();
    if (trace && distance > 0.1) {
      probe.set(origin, direction);
      probe.near = 0.02;
      probe.far = distance - 0.02;
      const blocker = trace(probe, []).find(
        (hit) =>
          !hit.object.userData.penetrable && !hit.object.userData.splitFragment,
      );
      if (
        blocker &&
        !members(mesh).some((m) => m === blocker.object) &&
        !blocker.object.userData.removable
      )
        return;
    }
    const hit = {
      object: mesh,
      instanceId: slot,
      point,
      distance,
      direction,
      blast,
    };
    api.strike(hit, 1e6, erase, trace);
  }
  function resolveBlasts(dt: number) {
    for (const fuse of fuses) fuse.delay -= dt;
    for (const fuse of fuses)
      if (fuse.delay <= 0) {
        fuses.delete(fuse);
        if (fuse.slot >= 0) detonate(fuse);
        break;
      }
    let budget = 1;
    for (const entry of shocks) {
      entry.delay -= dt;
      if (entry.delay > 0 || !budget) continue;
      shocks.delete(entry);
      if (entry.slot < 0) continue;
      shock(entry);
      budget--;
    }
  }
  const api = {
    toss: stacks.toss,
    brush(position:T.Vector3,dir:T.Vector3,speed:number,dt:number){
      stacks.brush(position,dir,speed,dt);
      brushTravel+=speed*dt;
      if(brushTravel<.13)return;
      brushTravel=0;
      for(const pile of debrisPiles)pile.userData.brushFragments(position,dir,speed);
    },
    transient: [chips.mesh, fx.mesh, fx.smoke],
    changed() {
      const state = dirty;
      dirty = false;
      return state;
    },
    update(dt: number, light?: T.PointLight) {
      if (stacks.update(dt)) dirty = true;
      // Resolve one delayed ignition per tick. No recursive blast traversal.
      for (const fire of heat) fire.delay -= dt;
      consume(dt);
      resolveBlasts(dt);
      const due =
        burning.size < 10 ? heat.findIndex((fire) => fire.delay <= 0) : -1;
      sand?.update(dt);
      chips.update(dt);
      fx.update(dt, light);
      if (due >= 0) spread(heat.splice(due, 1)[0]);
    },
    strike(
      hit: T.Intersection & { direction?: T.Vector3; blast?: number },
      damage: number,
      erase: Erase,
      trace?: Trace,
      depth = 0,
    ): boolean {
      const mesh = hit.object;
      Object.assign(hit,{power:damage});
      if(hit.direction && !hit.blast)stacks.strike(hit,hit.direction,damage);
      if (mesh.userData.fabric) {
        mesh.userData.fabric.add(hit.point, damage);
        range.struck?.(mesh, hit.point, hit);
        cue?.("clothSnap", hit.point, { gain: 0.52 });
        return true;
      }
      if (mesh.userData.splitFragment) return mesh.userData.splitFragment(hit);
      // Resolve the normal before a shatter swaps the last instance into this slot.
      if (mesh.userData.hazard) {
        if (mesh instanceof T.InstancedMesh) {
          mesh.getMatrixAt(hit.instanceId ?? 0, matrix);
          matrix.premultiply(mesh.matrixWorld);
        } else matrix.copy(mesh.matrixWorld);
      }
      // Capture before the breakable batch swaps the last live slot in.
      const empty = stacks.drained(mesh, hit.instanceId);
      if (range.struck?.(mesh, hit.point, hit)) {
        if(empty)return true;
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
      if(key.userData.pulp){
        retire(mesh,slot,erase,hit.point);
        return true;
      }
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
      if (looseBatches.has(mesh) && !smallSolid(size)) return false;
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
        (hp.get(slot) ?? 0) + damage * (burningAt(key, slot) ? 3 : 1);
      if(sand&&key.userData.granular&&key instanceof T.InstancedMesh){
        const normal=hit.face?.normal.clone().transformDirection(matrix)??new T.Vector3(1,0,0);
        below.ray.origin.copy(hit.point).addScaledVector(normal,.075);
        below.far=Math.max(.5,hit.point.y+.5);
        const support=trace?.(below,[]).find(h=>!part?.includes(h.object as T.InstancedMesh)&&h.point.y<hit.point.y-.015);
        below.far=.5;
        sand.puncture(key,slot,hit.point,normal,support?.point.y??0,total>=strength);
        cue?.("clothSnap",hit.point,{gain:.52});
        if(total>=strength){
          if(burningAt(key,slot))stop(burningAt(key,slot)!);
          retire(mesh,slot,erase,hit.point);
          return true;
        }
        hp.set(slot,total);
        return false;
      }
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
      if (key.userData.barrel && key instanceof T.Mesh && roll() < 0.25)
        fuses.add({ mesh: key, slot, delay: 1.6 + roll() * 1.9, erase, trace });
      if (hazard && !empty) {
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
          undefined,
          !!key.userData.barrel,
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
      const burn = burningAt(key, slot);
      if (burn && burn.elapsed > burn.travel + burn.duration * 0.5) {
        // A late hit collapses embers instead of recreating an intact crate.
        stop(burn);
      } else if (mesh instanceof T.InstancedMesh) {
        chips.burst(part ?? [mesh], slot, hit.point, hit.direction, hit.blast, damage);
      } else {
        const parts: T.Mesh[] = [];
        root.traverseVisible((obj) => {
          if (obj instanceof T.Mesh) parts.push(obj);
        });
        chips.burst(parts, slot, hit.point, hit.direction, hit.blast, damage);
      }
      if (burn && burning.has(burn)) stop(burn);
      retire(mesh, slot, erase, hit.point);
      cue?.(
        wood ? "timberSnap" : steel ? "metalCreak" : "stoneChip",
        hit.point,
        {
          gain: 1.04,
          pitch: 0.7 + Math.random() * 0.25,
        },
      );
      return true;
    },
    dispose() {
      sand?.dispose();
      surfaces.dispose();
      burning.clear();
      shocks.clear();
      fuses.clear();
      scars?.dispose();
      heat.length = 0;
      tint.dispose();
      chips.dispose();
      fx.dispose();
    },
  };
  return api;
}
