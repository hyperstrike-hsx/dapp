import * as T from "three";
import { beforeRemoval } from "./breakables";
import type { RangeEnvironment } from "./kit";

// Run before the weapon, market UI and transient effects enter the scene.
// Movement collision and ballistic contact are independent.
export function practicals(scene: T.Scene, range: RangeEnvironment) {
  const known = new Set(range.shootable);
  const lights: (T.SpotLight | T.PointLight)[] = [];
  const disabled = new Set<T.PointLight | T.SpotLight>();
  const at = new T.Vector3(),
    matrix = new T.Matrix4(),
    centre = new T.Vector3();
  function extinguish(point: T.Vector3) {
    for (const light of lights)
      if (light.getWorldPosition(at).distanceToSquared(point) < 0.65 ** 2)
        disabled.add(light);
    for (const glow of range.glows ?? [])
      if (glow.position.distanceToSquared(point) < 0.65 ** 2)
        glow.color = new T.Color(0);
  }
  scene.updateMatrixWorld(true);
  const scanned = new WeakSet<T.Object3D>();
  const roots = [...scene.children];
  function inspect(o: T.Object3D) {
    if (scanned.has(o)) return;
    scanned.add(o);
    if (o instanceof T.PointLight || o instanceof T.SpotLight) lights.push(o);
    if (
      !(o instanceof T.Mesh) ||
      o instanceof T.SkinnedMesh ||
      o.raycast === null
    )
      return;
    for (let p: T.Object3D | null = o; p; p = p.parent) {
      const d = p.userData;
      if (
        d.softCover ||
        d.animal ||
        d.proxy ||
        d.rangeAction ||
        d.hazard ||
        d.fabric ||
        d.assembly
      )
        return;
    }
    if (o.userData.cityPane) {
      if (!known.has(o)) range.shootable?.push(o);
      return;
    }
    const instances = o instanceof T.InstancedMesh;
    if (instances && !o.count) return;
    const m = o.material;
    if (Array.isArray(m)) {
      if (
        !known.has(o) &&
        m.some(
          (mat) =>
            mat.depthWrite &&
            !mat.transparent &&
            mat.blending !== T.AdditiveBlending,
        )
      ) {
        range.shootable?.push(o);
        known.add(o);
        o.userData.fixed = true;
      }
      return;
    }
    if (
      !m ||
      m.userData.waterStrike ||
      m.blending === T.AdditiveBlending ||
      !o.geometry.attributes.position
    )
      return;
    const luminous =
      m instanceof T.MeshStandardMaterial
        ? !m.emissiveMap &&
          m.emissiveIntensity *
            Math.max(m.emissive.r, m.emissive.g, m.emissive.b) >
            0.65
        : m instanceof T.MeshBasicMaterial &&
          !m.map &&
          Math.max(m.color.r, m.color.g, m.color.b) > 1.05;
    const kind =
      o.userData.breakKind ??
      o.userData.fixtureKind ??
      m.userData.fixtureKind ??
      (luminous && !m.transparent ? "bulb" : undefined);
    if (
      !kind &&
      (o.userData.fragile ||
        !m.depthWrite ||
        m.transparent ||
        m.alphaTest ||
        m.isShaderMaterial ||
        m.side === T.BackSide ||
        m.polygonOffset ||
        m.isSpriteMaterial ||
        o.userData.water ||
        o.userData.treeVary)
    )
      return;
    if (instances && !kind && o.instanceMatrix.usage === T.DynamicDrawUsage)
      return;
    if (!known.has(o) && !o.userData.fragile) {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      range.shootable?.push(o);
      known.add(o);
      if (!kind && o.userData.infrastructure) o.userData.fixed = true;
    }
    if (kind !== "bulb" && kind !== "pane") return;
    if (instances) {
      if (kind === "bulb") {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const previous = beforeRemoval.get(o);
        beforeRemoval.set(o, (i) => {
          o.getMatrixAt(i, matrix);
          o.geometry
            .boundingBox!.getCenter(centre)
            .applyMatrix4(matrix)
            .applyMatrix4(o.matrixWorld);
          extinguish(centre);
          previous?.(i);
        });
      }
      if (!o.userData.fragile) range.registerBreakable?.([o], kind);
    } else {
      o.userData.fixtureKind = kind;
      o.userData.fragile = o.userData.penetrable = true;
      if (kind === "bulb") o.userData.extinguish = extinguish;
    }
  }
  scene.traverseVisible(inspect);
  return Object.assign(
    () => {
      for (const light of disabled) light.intensity = 0;
    },
    {
      // Scenery loaders complete after the initial survey. Only revisit
      // authored scene roots, never newly attached HUD or transient effects.
      refresh() {
        for (const o of range.shootable) known.add(o);
        for (const root of roots)
          if (root.parent === scene) root.traverseVisible(inspect);
      },
    },
  );
}
