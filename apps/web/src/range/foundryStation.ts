import {targetE8} from "@hyperstrike/market-types";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { projectUv, type RangeEnvironment } from "./kit";
import { shortLabel } from "../markets";
import type { IndexMarket } from "../types";

// One shared casting per material, split at the swivel. Keep hardware behind
// the interactive faces and out of the dial and screen's swept volumes.
export function stationHardware(materials: RangeEnvironment["materials"]) {
  const patina = materials.machine.clone();
  patina.color.setRGB(7.5, 2.45, 0.44);
  const fixed = new THREE.Group(),
    moving = new THREE.Group();
  const batches = new Map<THREE.Group, Map<THREE.Material, THREE.BufferGeometry[]>>();
  function add(parent: THREE.Group, mat: THREE.Material, geo: THREE.BufferGeometry, x: number, y: number, z: number) {
    if (!batches.has(parent)) batches.set(parent, new Map());
    const batch = batches.get(parent)!;
    if (!batch.has(mat)) batch.set(mat, []);
    const mesh = geo.index ? geo.toNonIndexed() : geo;
    if (mesh !== geo) geo.dispose();
    batch.get(mat)!.push(mesh.translate(x, y, z));
  }
  const { darkMetal, structural, brushed } = materials;
  // The posts, stays and exhibit are rigid parts of the casting. Use the same
  // authored UVs for these parts while merging the other trim by material.
  function support(geometry: THREE.BufferGeometry, material: THREE.Material) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.castShadow = mesh.receiveShadow = true;
    fixed.add(mesh);
  }
  support(new RoundedBoxGeometry(3.12,1.62,.07,2,.02).translate(0,1.3,.16),materials.machine);
  for (const sign of [-1,1]) {
    support(new THREE.CylinderGeometry(.045,.055,1.62,12).translate(sign*1.42,1.21,-.42),brushed);
    support(new THREE.CylinderGeometry(.03,.03,.2,10).translate(sign*1.2,.5,.16),brushed);
    support(new THREE.BoxGeometry(.035,.035,.74).rotateX(-.72).translate(sign*1.42,.74,-.74),structural);
  }
  const box = (w: number, h: number, d: number, r = 0.014) => new RoundedBoxGeometry(w, h, d, 1, r);
  const bolt = () => new THREE.CylinderGeometry(0.026, 0.026, 0.024, 6).rotateX(Math.PI / 2);
  for (const s of [-1, 1]) {
    // Orange guards and split cooling fins flank the upper display.
    add(moving, patina, box(0.117, 2.1, 0.29, 0.03), 1.743 * s, 0, 0);
    for (const y of [-0.968, 0.968]) {
      add(moving, structural, box(0.38, 0.16, 0.33), 1.634 * s, y, 0);
      for (const x of [1.52, 1.76]) add(moving, brushed, bolt(), x * s, y, 0.17);
    }
    for (let i = 0; i < 8; i++)
      add(moving, darkMetal, new THREE.BoxGeometry(0.091, 0.027, 0.02), 1.743 * s, 0.54 - i * 0.088, 0.147);
    add(fixed, structural, box(0.16, 1.23, 0.38, 0.04), 1.52 * s, 1.42, 0.045);
    add(fixed, patina, box(0.105, 0.89, 0.12), 1.526 * s, 1.55, 0.198);
    for (const y of [1.21, 1.87]) add(fixed, brushed, bolt(), 1.526 * s, y, 0.266);
    add(fixed, darkMetal, box(1.55, 0.66, 0.28, 0.04), 0.88 * s, 0.73, 0.302);
    add(fixed, brushed, box(1.5, 0.034, 0.141), 0.88 * s, 1.039, 0.435);
    add(fixed, structural, box(0.16, 0.71, 0.18), 0.88 * s, 0.746, 0.055);
    // Flexible conduit runs from the pedestal to the rear of the panel.
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.6, 0.36, -0.72),
      new THREE.Vector3(s * 0.8, 0.58, -0.87),
      new THREE.Vector3(s * 1.25, 1.1, -0.77),
      new THREE.Vector3(s * 1.28, 1.36, -0.34),
      new THREE.Vector3(s * 1.17, 1.41, 0.14),
    ]);
    add(fixed, darkMetal, new THREE.TubeGeometry(curve, 16, 0.049, 8), 0, 0, 0);
    for (let i = 0; i < 8; i++) {
      const t = (i + 1) / 10,
        point = curve.getPointAt(t);
      const rib = new THREE.CylinderGeometry(0.059, 0.059, 0.025, 10);
      rib.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangentAt(t)));
      add(fixed, brushed, rib, point.x, point.y, point.z);
    }
  }
  add(moving, structural, box(3.55, 0.07, 0.45), 0, 1.081, 0.04);
  add(moving, darkMetal, box(3.28, 0.04, 0.055), 0, 0.907, 0.113);
  add(fixed, brushed, box(3.13, 0.052, 0.17), 0, 2.077, 0.16);
  for (let i = 0; i < 24; i++) {
    const t = (i * Math.PI) / 12;
    add(
      fixed,
      structural,
      new THREE.CylinderGeometry(0.045, 0.048, 0.045, 6),
      1.8 * Math.sin(t),
      0.163,
      1.8 * Math.cos(t),
    );
    if (i % 3 === 0)
      add(
        fixed,
        patina,
        new THREE.BoxGeometry(0.23, 0.042, 0.049).rotateY(t),
        1.984 * Math.sin(t),
        0.067,
        1.984 * Math.cos(t),
      );
  }
  for (const [parent, batch] of batches)
    for (const [material, pieces] of batch) {
      const shell = new THREE.Mesh(projectUv(mergeGeometries(pieces), 1.4), material);
      // The full-size opaque shells beneath these thin details carry the
      // shadow and ambient occlusion silhouette.
      shell.userData.trim = material === brushed || material === patina;
      shell.castShadow = !shell.userData.trim;
      shell.receiveShadow = true;
      parent.add(shell);
      pieces.forEach((p) => p.dispose());
    }
  // All stations share the same casting. Preserve position-only interaction
  // meshes in the station group and keep swivelling parts in head space.
  return (scene: THREE.Scene, stations: THREE.Group[], heads: THREE.Group[]) => {
    const hardware: THREE.InstancedMesh[] = [];
    for (const child of fixed.children) {
      const shell = child as THREE.Mesh;
      const batch = new THREE.InstancedMesh(shell.geometry,shell.material,stations.length);
      batch.castShadow = shell.castShadow;
      batch.receiveShadow = true;
      batch.userData.trim = shell.userData.trim;
      stations.forEach((group,i) => {
        group.updateMatrix();
        batch.setMatrixAt(i,group.matrix);
      });
      scene.add(batch);
      hardware.push(batch);
    }
    for (const head of heads) head.add(moving.clone());
    return () => hardware.forEach((mesh) => mesh.dispose());
  };
}

export function paintFoundryPanel(
  canvas: HTMLCanvasElement,
  market: IndexMarket,
  slot: number,
  total: number,
  lower = false,
) {
  const c = canvas.getContext("2d")!;
  const live = market.provenance === "CANONICAL";
  const mint = "#91f5dd",
    cream = "#f4f4e7",
    amber = "#ffb267",
    dim = "#93afa9";
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  function text(value: string, x: number, y: number, size: number, color: string, width: number, large = false) {
    c.font = large ? `900 ${size}px Arial` : `bold ${size}px monospace`;
    c.fillStyle = color;
    c.fillText(value, x, y, width);
  }
  c.save();
  c.scale(canvas.width / 1024, canvas.height / 512);
  const shade = c.createLinearGradient(0, 0, 0, 512);
  shade.addColorStop(0, "#102d31");
  shade.addColorStop(1, "#041216");
  c.fillStyle = shade;
  c.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 512; i += 5) rect(0, i, 1024, 1, "#00000033");
  if (lower) {
    text(live ? "LIVE MARKET   /   USDC" : "PAPER RANGE   /   DEMO", 38, 60, 35, live ? amber : mint, 917);
    text(shortLabel(market), 32, 181, 106, cream, 953, true);
    rect(38, 213, 950, 3, "#376561");
    text("EXPIRY  " + market.resolves, 40, 265, 30, dim, 913);
    const d=market.definition;
    const opening=d.template==="MOVE"?"OPEN  "+(Number(d.creationReferenceValueE8)/1e8).toFixed(2)+"   /   ":"";
    text(opening+"TARGET  "+(Number(targetE8(d))/1e8).toFixed(2), 40, 307, 23, dim, 925);
  } else {
    rect(0, 0, 1024, 82, "#143939");
    rect(0, 0, 14, 82, amber);
    text(live ? "LIVE  /  USDC" : "PAPER  /  INDEX", 40, 57, 38, live ? amber : mint, 570);
    text(`MKT  ${slot + 1} / ${total}`, 705, 57, 38, cream, 280);
    text(market.name, 31, 225, 137, cream, 952, true);
    rect(38, 260, 948, 3, "#376561");
    text(live ? "REVIEW" : "YES", 40, 308, 30, dim, 255);
    text(market.stale?"STALE":"INDICATIVE", 366, 308, 30, dim, 310);
    text("24H", 795, 308, 30, dim, 190);
    text(live ? "E  TICKET" : market.yes + "¢", 35, 391, 79, mint, 290, true);
    text(market.currentPrice, 362, 391, 60, amber, 393, true);
    text(market.change==null?"—":(market.change>0?"+":"")+market.change.toFixed(2)+"%", 795, 391, 54, market.change==null?cream:market.change<0?"#ff887d":mint, 191, true);
    text("EXPIRY  " + market.resolves, 40, 479, 32, dim, 920);
  }
  c.restore();
}
