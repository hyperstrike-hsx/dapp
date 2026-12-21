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

// Only darken the failed prop, even when its PBR material is shared with
// a neighbouring machine. Workshop mesh vertex colours are local to a part.
function scorch(
  root: T.Object3D,
  batch: T.InstancedMesh[] | undefined,
  slot: number,
) {
  if (batch) {
    const tint = new T.Color();
    for (const mesh of batch) {
      if (!mesh.instanceColor) continue;
      mesh.getColorAt(slot, tint);
      mesh.setColorAt(slot, tint.multiplyScalar(0.19));
      mesh.instanceColor.needsUpdate = true;
    }
  } else {
    root.traverse((object) => {
      if (!(object instanceof T.Mesh)) return;
      const tint = object.geometry.attributes.color;
      if (!tint) return;
      for (let i = 0; i < tint.count; i++)
        tint.setXYZ(
          i,
          tint.getX(i) * 0.31,
          tint.getY(i) * 0.28,
          tint.getZ(i) * 0.26,
        );
      tint.needsUpdate = true;
    });
  }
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
      const parts = batches.get(mesh);
      if (
        parts &&
        parts[0] === mesh &&
        !mesh.userData.fixed &&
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
      (grouped || root !== mesh) &&
      !root.userData.fixed &&
      !root.userData.retain &&
      hazard !== "electric" &&
      hazard !== "pressure" &&
      !mesh.userData.disable;
    eligible.add(mesh);
  });
  const chips = geometryDebris(scene, "solid", "Range debris", high);
  range.mirrorHidden.push(chips.mesh);
  // Weld and partition shared prop meshes once, before the first shot.
  for (const mesh of eligible) if (mesh.userData.removable) chips.prepare(mesh);
  const hits = new WeakMap<T.Object3D, Map<number, number>>();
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
  return {
    toss: stacks.toss,
    transient: [chips.mesh, fx.mesh],
    changed() {
      const state = dirty;
      dirty = false;
      return state;
    },
    update(dt: number, light?: T.PointLight) {
      if (stacks.update(dt)) dirty = true;
      chips.update(dt);
      fx.update(dt, light);
    },
    strike(
      hit: T.Intersection,
      damage: number,
      erase: (object: T.Object3D, slot?: number, at?: T.Vector3) => void,
      trace?: (ray: T.Raycaster, hits: T.Intersection[]) => T.Intersection[],
    ) {
      const mesh = hit.object;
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
      // Never delete arbitrary pieces from merged scenery. The scene
      // builder explicitly groups loose props and fracture assemblies.
      if (!hazard && root === mesh && !part) return false;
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
      const total = (hp.get(slot) ?? 0) + damage;
      if (total < strength) {
        hp.set(slot, total);
        return false;
      }
      hp.delete(slot);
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
          scorch(
            key,
            part ?? (key instanceof T.InstancedMesh ? [key] : undefined),
            slot,
          );
        if (hazard === "electric") key.userData.collapse?.(slot);
        key.userData.onBreak?.();
        // Keep the puncture decal and normal material response.
        return false;
      }
      if (mesh instanceof T.InstancedMesh) {
        chips.burst(part ?? [mesh], slot, hit.point, wood);
      } else {
        const parts: T.Mesh[] = [];
        root.traverseVisible((obj) => {
          if (obj instanceof T.Mesh) parts.push(obj);
        });
        chips.burst(parts, slot, hit.point, wood);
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
      chips.dispose();
      fx.dispose();
    },
  };
}
