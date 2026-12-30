import { builtForm } from "../sections";
import type { RangeMapId } from "../mapList";
import { clearPaneEdges } from "../breakables";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { canvasTexture, projectUv, type Kit, type RangeEnvironment, type Transform } from "../kit";
import { paintedSteel, pbrMaterial, timber } from "../pbr";
import { uniteParts } from "../fracture";
import type { BreakableKind } from "../breakables";

export type Fixture =
  | "amphora cart"
  | "coolant manifold"
  | "cafe"
  | "air handler"
  | "ticket gate"
  | "mooring spool"
  | "tool trolley"
  | "spice stall"
  | "rescue sled"
  | "switch signal"
  | "bullion case"
  | "delivery rack"
  | "offering altar"
  | "potting bench"
  | "sluice control"
  | "concessions"
  | "quote terminal";
type Site = [number, number, number];
const half = Math.PI / 2;

// Build one piece of street furniture per venue. Merge by finish, then place
// the whole assembly on each site. Only the removable parts have separate IDs.
export function buildFixtures(
  id: RangeMapId,
  type: Fixture,
  sites: Site[],
  enamel: number,
  light: number,
  kit: Kit,
  range: RangeEnvironment,
) {
  const { brushed, darkMetal: iron } = range.materials;
  const { r, g, b } = new THREE.Color(enamel);
  const paint = pbrMaterial(kit.keep(paintedSteel(kit.anisotropy, [r, g, b], 37, 0.31, 256)));
  const brass = new THREE.MeshStandardMaterial({ color: 0xc19652, metalness: 0.84, roughness: 0.31 });
  const glaze = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.43 });
  const bottle = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0.13, clearcoat: 0.6 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0xa1deea,
    roughness: 0.13,
    metalness: 0.44,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const lens = new THREE.MeshStandardMaterial({
    color: light,
    emissive: light,
    emissiveIntensity: type === "coolant manifold" ? 0.92 : 1.82,
    roughness: 0.22,
  });
  let stock: THREE.MeshStandardMaterial | undefined;
  function wood() {
    stock ??= pbrMaterial(kit.keep(timber(kit.anisotropy, [0.12, 0.056, 0.019], [0.47, 0.263, 0.102], 5, 97, 256)));
    stock.userData.impact = "wood";
    return stock;
  }
  type Builder = () => THREE.BufferGeometry;
  const batches = new Map<THREE.Material, Builder[]>();
  const pieces: { material: THREE.Material; geometry: THREE.BufferGeometry; kind: BreakableKind; at: Site[] }[] = [];
  const add = (m: THREE.Material, make: Builder, x: number, y: number, z: number) => {
    const list = batches.get(m) ?? [];
    list.push(() => make().translate(x, y, z));
    batches.set(m, list);
  };
  function bar(m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, r = 0) {
    add(m, () => r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d), x, y, z);
  }
  function rod(
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    r: number,
    length: number,
    axis: "x" | "y" | "z" = "y",
    r2 = r,
  ) {
    add(m, () => {
      const g = new THREE.CylinderGeometry(r2, r, length, kit.high ? 18 : 10);
      if (axis === "x") g.rotateZ(half);
      if (axis === "z") g.rotateX(half);
      return g;
    }, x, y, z);
  }
  function turn(m: THREE.MeshStandardMaterial, kind: BreakableKind, points: number[][], at: Site[]) {
    const geometry = new THREE.LatheGeometry(
      points.map(([x, y]) => new THREE.Vector2(x, y)),
      kit.high ? 24 : 12,
    );
    // Profile points cluster around the rolled lip. Keep the bands level in metres.
    const height = Math.max(...points.map((p) => p[1]));
    const { uv, position } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setY(i, position.getY(i) / height);
    if (m === glaze || m === bottle) {
      m.map = kit.track(
        canvasTexture(512, 256, (c) => {
          const clay = m === glaze;
          const body = clay ? (type === "offering altar" ? "#367166" : "#b95d38") : "#14503e";
          const gradient = c.createLinearGradient(0, 0, 0, 256);
          gradient.addColorStop(0, body);
          gradient.addColorStop(0.83, body);
          gradient.addColorStop(1, "#301c1a");
          c.fillStyle = gradient;
          c.fillRect(0, 0, 512, 256);
          c.fillStyle = "#e9c98e";
          c.fillRect(0, 6, 512, 5);
          if (clay) {
            c.fillRect(0, 75, 512, 59);
            c.fillRect(0, 69, 512, 3);
            c.fillRect(0, 138, 512, 2);
            c.fillRect(0, 209, 512, 7);
            for (let i = 0; i < 16; i++) {
              c.save();
              c.translate(i * 32 + 16, 104);
              c.scale(1, 1.9);
              c.rotate(Math.PI / 4);
              c.fillStyle = "#282e30";
              c.fillRect(-10, -10, 20, 20);
              c.fillStyle = body;
              c.fillRect(-6, -6, 12, 12);
              c.restore();
            }
            for (let y = 0; y < 256; y += 2) {
              c.fillStyle = "rgba(45,16,5," + (0.08 + 0.07 * Math.sin(y * 43.2)) + ")";
              c.fillRect(0, y, 512, 1);
            }
          } else {
            c.fillRect(0, 123, 512, 78);
            for (const x of [128, 384]) {
              c.fillStyle = "#77241a";
              c.fillRect(x - 91, 134, 182, 55);
              c.fillStyle = "#fff6d0";
              c.font = "bold 29px serif";
              c.textAlign = "center";
              c.fillText("STRIKE", x, 172);
            }
          }
        }),
      );
      m.map.anisotropy = kit.anisotropy;
    }
    pieces.push({ material: m, kind, geometry, at });
  }
  function jars(y: number, width = 0.38) {
    turn(
      glaze,
      "ceramic",
      [
        [0, 0],
        [0.105, 0],
        [0.124, 0.024],
        [0.16, 0.19],
        [0.156, 0.264],
        [0.095, 0.335],
        [0.084, 0.376],
        [0.106, 0.394],
        [0.106, 0.413],
        [0.077, 0.413],
        [0.068, 0.373],
        [0.137, 0.25],
        [0.08, 0.036],
        [0, 0.036],
      ],
      [
        [-width, y, 0],
        [0, y, -0.04],
        [width, y, 0.018],
      ],
    );
  }
  function drinks(y: number) {
    turn(
      bottle,
      "glass",
      [
        [0, 0],
        [0.05, 0],
        [0.054, 0.02],
        [0.052, 0.221],
        [0.045, 0.243],
        [0.021, 0.28],
        [0.017, 0.345],
        [0.022, 0.35],
        [0.022, 0.363],
        [0, 0.363],
      ],
      [-0.23, -0.09, 0.076, 0.24].map((x, i) => [x, y, i % 2 ? 0.056 : -0.035]),
    );
  }
  function pane(w: number, h: number, at: Site[]) {
    pieces.push({ material: glass, kind: "pane", geometry: new THREE.PlaneGeometry(w, h), at });
  }
  function beacon(x: number, y: number, z: number) {
    rod(iron, x, y + 0.042, z, 0.112, 0.084);
    rod(brushed, x, y + 0.092, z, 0.102, 0.018);
    turn(
      lens,
      "bulb",
      [
        [0.089, 0],
        [0.089, 0.116],
        [0.078, 0.155],
        [0.047, 0.17],
        [0, 0.175],
      ],
      [[x, y + 0.102, z]],
    );
  }
  function wheels() {
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        rod(iron, i * 0.51, 0.13, j * 0.244, 0.123, 0.078, "x");
        rod(brushed, i * 0.554, 0.13, j * 0.244, 0.064, 0.018, "x");
        bar(iron, i * 0.467, 0.19, j * 0.244, 0.033, 0.195, 0.09);
      }
  }
  function trunk(y: number, w = 1.16) {
    bar(paint, 0, y + 0.34, 0, w, 0.68, 0.65, 0.028);
    bar(iron, 0, y + 0.03, 0, w + 0.022, 0.062, 0.676, 0.008);
    bar(brushed, 0, y + 0.695, 0, w + 0.04, 0.03, 0.69, 0.006);
    for (const sign of [-1, 1]) {
      bar(iron, sign * (w / 2 - 0.068), y + 0.355, 0.328, 0.04, 0.62, 0.019);
      for (const dy of [0.09, 0.601]) rod(brushed, sign * (w / 2 - 0.068), y + dy, 0.346, 0.012, 0.014, "z");
    }
    for (let i = 0; i < 5; i++) bar(iron, 0, y + 0.128 + i * 0.035, 0.331, w * 0.53, 0.015, 0.022);
  }
  function table(y: number) {
    for (const x of [-0.54, 0.54]) for (const z of [-0.26, 0.26]) bar(paint, x, y / 2, z, 0.06, y, 0.06);
    for (const z of [-0.24, -0.08, 0.08, 0.24]) bar(wood(), 0, y - 0.029, z, 1.32, 0.058, 0.156, 0.006);
    for (const z of [-0.27, 0.27]) bar(iron, 0, 0.24, z, 1.13, 0.052, 0.044);
  }
  function crate(x: number, y: number, z: number) {
    const stock = wood();
    const planks = [];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++)
        planks.push(new THREE.BoxGeometry(0.63, 0.095, 0.023).translate(0, 0.098 * (i - 1.5), s * 0.25));
      for (const j of [-1, 1])
        planks.push(new THREE.BoxGeometry(0.046, 0.43, 0.031).translate(j * 0.264, 0, s * 0.269));
      planks.push(new THREE.BoxGeometry(0.035, 0.41, 0.476).translate(s * 0.299, 0, 0));
    }
    for (let i = 0; i < 5; i++)
      planks.push(new THREE.BoxGeometry(0.119, 0.021, 0.5).translate(0.123 * (i - 2), 0.205, 0));
    const geometry = projectUv(mergeGeometries(planks), 0.94);
    planks.forEach((g) => g.dispose());
    pieces.push({ material: stock, geometry, kind: "timber", at: [[x, y + 0.215, z]] });
  }
  switch (type) {
    case "amphora cart":
      table(0.73);
      for (const x of [-0.672, 0.672]) {
        add(iron, () => new THREE.TorusGeometry(0.35, 0.028, 7, 28).rotateY(half), x, 0.38, 0);
        for (let i = 0; i < 6; i++)
          add(wood(), () => new THREE.BoxGeometry(0.03, 0.69, 0.027).rotateX((i * Math.PI) / 6), x, 0.38, 0);
        rod(brass, x, 0.38, 0, 0.062, 0.12, "x");
      }
      jars(0.73);
      break;
    case "cafe":
      rod(iron, 0, 0.04, 0, 0.373, 0.08, "y", 0.26);
      rod(paint, 0, 0.43, 0, 0.069, 0.78);
      rod(brass, 0, 0.823, 0, 0.526, 0.049);
      rod(wood(), 0, 0.857, 0, 0.519, 0.024);
      drinks(0.869);
      break;
    case "spice stall":
      table(0.83);
      for (const x of [-0.59, 0.59]) rod(wood(), x, 1.36, -0.28, 0.031, 1.15);
      for (let i = 0; i < 9; i++) {
        const m = i % 2 ? paint : brass;
        add(m, () => new THREE.BoxGeometry(0.16, 0.036, 0.86).rotateX(0.19), 0.16 * (i - 4), 1.85, 0.042);
        bar(m, 0.16 * (i - 4), 1.702, 0.46, 0.159, 0.147, 0.024);
      }
      jars(0.83);
      break;
    case "offering altar": {
      const stone = kit.wall("castStained", 1);
      const block = new THREE.MeshStandardMaterial({ ...stone, color: 0x827960, roughness: 0.89 });
      for (let i = 0; i < 4; i++) bar(block, 0, 0.095 + 0.19 * i, 0, 1.53 - 0.11 * i, 0.188, 0.89 - 0.09 * i, 0.023);
      for (let i = -4; i <= 4; i++)
        add(brass, () => new THREE.BoxGeometry(0.071, 0.071, 0.032).rotateZ(0.78), i * 0.128, 0.664, 0.317);
      jars(0.76);
      break;
    }
    case "potting bench":
      table(0.91);
      bar(paint, 0, 1.029, -0.308, 1.31, 0.24, 0.036);
      for (let i = 0; i < 7; i++) rod(brass, 0.16 * (i - 3), 1.09, -0.28, 0.015, 0.052, "z");
      turn(
        glaze,
        "ceramic",
        [
          [0, 0],
          [0.102, 0],
          [0.144, 0.2],
          [0.163, 0.2],
          [0.163, 0.259],
          [0.136, 0.259],
          [0.084, 0.025],
          [0, 0.025],
        ],
        [
          [-0.37, 0.91, 0],
          [0, 0.91, 0],
          [0.37, 0.91, 0],
        ],
      );
      break;
    case "delivery rack":
      wheels();
      table(0.69);
      for (const x of [-0.62, 0.62]) bar(paint, x, 0.813, 0, 0.05, 0.27, 0.68);
      crate(-0.26, 0.69, 0);
      crate(0.38, 0.69, 0);
      break;
    case "mooring spool":
      for (const y of [0.054, 0.73]) rod(wood(), 0, y, 0, 0.58, 0.108);
      for (let i = 0; i < 12; i++) rod(i % 3 ? iron : brushed, 0, 0.134 + 0.051 * i, 0, 0.436, 0.05);
      for (let i = 0; i < 8; i++)
        rod(brass, 0.49 * Math.cos(i * 0.785), 0.793, 0.49 * Math.sin(i * 0.785), 0.018, 0.02);
      crate(-0.1, 0.784, 0);
      beacon(0.382, 0.784, 0);
      break;
    case "tool trolley":
      wheels();
      trunk(0.22);
      for (let i = 0; i < 4; i++) {
        bar(paint, 0, 0.54 + i * 0.089, 0.345, 0.922, 0.083, 0.045, 0.009);
        bar(brushed, 0, 0.56 + i * 0.089, 0.379, 0.832, 0.014, 0.028);
      }
      crate(-0.163, 0.93, 0);
      beacon(0.405, 0.93, 0.12);
      break;
    case "rescue sled":
      for (const x of [-0.46, 0.46]) {
        bar(iron, x, 0.033, 0, 0.114, 0.066, 1.28);
        add(brushed, () => new THREE.BoxGeometry(0.105, 0.047, 0.31).rotateX(-0.56), x, 0.11, 0.73);
        bar(iron, x, 0.133, 0, 0.064, 0.197, 0.62);
      }
      trunk(0.21);
      bar(brushed, 0, 0.69, 0.332, 0.32, 0.094, 0.03);
      bar(brushed, 0, 0.69, 0.334, 0.094, 0.31, 0.03);
      crate(-0.16, 0.92, 0);
      beacon(0.398, 0.92, 0);
      break;
    case "bullion case":
    case "concessions": {
      const gold = type === "bullion case";
      if (!gold) wheels();
      const top = gold ? 0.71 : 0.93;
      trunk(top - 0.71);
      for (const x of [-0.56, 0.56]) for (const z of [-0.29, 0.29]) bar(brass, x, top + 0.32, z, 0.029, 0.64, 0.029);
      bar(paint, 0, top + 0.663, 0, 1.21, 0.067, 0.69, 0.013);
      bar(brass, 0, top + 0.626, 0, 1.22, 0.016, 0.69);
      pane(1.09, 0.61, [
        [0, top + 0.315, 0.29],
        [0, top + 0.315, -0.29],
      ]);
      if (gold)
        for (let j = 0; j < 4; j++)
          for (let i = 0; i < 5 - j; i++)
            bar(brass, (i - 2 + j / 2) * 0.182, top + 0.048 + j * 0.096, 0, 0.177, 0.095, 0.35, 0.013);
      else {
        drinks(top);
        for (let i = -4; i <= 4; i++) bar(brass, i * 0.121, top - 0.24, 0.334, 0.05, 0.19, 0.018);
      }
      break;
    }
    case "ticket gate":
      trunk(0, 0.58);
      bar(paint, 0, 0.87, 0, 0.58, 0.34, 0.65, 0.038);
      bar(iron, 0, 0.891, 0.319, 0.353, 0.197, 0.045, 0.015);
      bar(brushed, 0, 0.884, 0.35, 0.197, 0.03, 0.026);
      for (let i = 0; i < 3; i++) {
        const a = (i * 2 * Math.PI) / 3;
        add(
          brushed,
          () => new THREE.CylinderGeometry(0.019, 0.019, 0.61, 10).rotateZ(a),
          -0.346,
          0.62 - 0.3 * Math.cos(a),
          0.3 * Math.sin(a),
        );
      }
      rod(iron, -0.338, 0.62, 0, 0.095, 0.142, "x");
      beacon(0, 1.04, 0);
      break;
    case "air handler":
      trunk(0, 1.32);
      for (const x of [-0.315, 0.315]) {
        rod(iron, x, 0.383, 0.359, 0.282, 0.076, "z");
        for (let i = 1; i <= 6; i++) add(brushed, () => new THREE.TorusGeometry(0.043 * i, 0.006, 5, 24), x, 0.383, 0.406);
        for (let i = 0; i < 4; i++)
          add(brushed, () => new THREE.BoxGeometry(0.011, 0.547, 0.012).rotateZ(i * 0.785), x, 0.383, 0.411);
        rod(paint, x, 0.383, 0.42, 0.085, 0.029, "z");
      }
      beacon(0.47, 0.71, 0.18);
      crate(-0.189, 0.71, 0);
      break;
    case "switch signal":
      trunk(0, 0.58);
      rod(iron, 0, 1.11, 0, 0.055, 0.82);
      for (const y of [0.94, 1.21, 1.48]) {
        rod(iron, 0, y, 0.034, 0.127, 0.21, "z");
        rod(brushed, 0, y, 0.14, 0.12, 0.021, "z");
      }
      pieces.push({
        material: lens,
        kind: "bulb",
        geometry: new THREE.SphereGeometry(0.102, 16, 10).scale(1, 1, 0.38),
        at: [[0, 1.48, 0.158]],
      });
      for (const y of [0.94, 1.21]) rod(paint, 0, y, 0.153, 0.102, 0.01, "z");
      break;
    case "quote terminal":
      table(0.773);
      bar(iron, 0, 0.977, -0.144, 0.082, 0.398, 0.088);
      const quotes = kit.track(
        canvasTexture(512, 320, (c) => {
          c.fillStyle = "#06131a";
          c.fillRect(0, 0, 512, 320);
          c.fillStyle = "#22414c";
          for (let i = 0; i < 8; i++) {
            c.fillRect(16, 54 + i * 32, 480, 1);
            c.fillRect(16 + i * 49, 54, 1, 224);
          }
          c.fillStyle = "#95e5f4";
          c.font = "bold 22px monospace";
          c.fillText("HSX  /  INDEX      •   DEMO", 16, 33);
          let last = 192;
          for (let i = 0; i < 46; i++) {
            const y = 188 - 1.6 * i + 28 * Math.sin(0.28 * i) + 16 * Math.cos(23 * i);
            c.fillStyle = y < last ? "#43e4b4" : "#fe775a";
            c.fillRect(19 + i * 8, y - 18, 1, 35);
            c.fillRect(17 + i * 8, last, 5, y - last);
            c.fillRect(17 + i * 8, 295, 5, -12 - Math.abs(y - last) * 1.4);
            last = y;
          }
          for (let i = 0; i < 20; i++) {
            c.fillStyle = i < 10 ? "#ba5147" : "#248d86";
            c.fillRect(395, 60 + i * 12, 56 + 40 * Math.cos(i * 13.9), 8);
          }
        }),
      );
      glass.transparent = false;
      glass.depthWrite = true;
      glass.emissiveMap = quotes;
      glass.emissive.set(0xffffff);
      glass.emissiveIntensity = 1.6;
      glass.color.set(0x051213);
      for (const x of [-0.315, 0.315]) {
        bar(iron, x, 1.183, -0.098, 0.626, 0.434, 0.063, 0.017);
        for (let j = 0; j < 8; j++)
          bar(j % 3 ? brushed : paint, x, 1.038 + j * 0.038, -0.062, 0.45 - 0.103 * Math.sin(j), 0.014, 0.011);
      }
      bar(iron, 0, 0.793, 0.172, 0.606, 0.04, 0.185);
      pane(0.594, 0.392, [
        [-0.315, 1.183, -0.041],
        [0.315, 1.183, -0.041],
      ]);
      break;
    case "coolant manifold":
      trunk(0);
      for (const x of [-0.37, 0, 0.37]) {
        rod(brushed, x, 0.838, 0, 0.075, 0.257);
        for (const y of [0.729, 0.936]) rod(iron, x, y, 0, 0.123, 0.037);
        rod(paint, x, 1.073, 0.017, 0.142, 0.133, "z");
        rod(brass, x, 1.073, 0.091, 0.101, 0.016, "z");
        add(iron, () => new THREE.BoxGeometry(0.009, 0.099, 0.009).rotateZ(x * 2 + 0.4), x, 1.073, 0.102);
      }
      pieces.push({
        material: lens,
        kind: "bulb",
        geometry: new THREE.SphereGeometry(0.112, 16, 10).scale(1, 1, 0.28),
        at: [
          [-0.37, 1.073, 0.118],
          [0, 1.073, 0.118],
          [0.37, 1.073, 0.118],
        ],
      });
      break;
    case "sluice control":
      trunk(0, 0.93);
      rod(brushed, 0, 0.95, 0, 0.085, 0.48);
      rod(iron, 0, 1.126, 0, 0.065, 0.37, "z");
      add(paint, () => new THREE.TorusGeometry(0.307, 0.024, 8, 32), 0, 1.126, 0.165);
      for (let i = 0; i < 3; i++)
        add(paint, () => new THREE.BoxGeometry(0.035, 0.62, 0.023).rotateZ((i * Math.PI) / 3), 0, 1.126, 0.165);
      beacon(0.321, 0.71, 0.225);
      break;
  }
  const mounts: Transform[] = sites.map(([x, z, yaw]) => ({ position: [x, 0, z], rotation: [0, yaw, 0] }));
  const frames: THREE.InstancedMesh[] = [],
    contents: THREE.InstancedMesh[] = [];
  // The frame is rigid. Defer the Three.js authoring geometry until an
  // offline capture or a missing pack. Keep independent breakable contents.
  for (const [material, list] of batches) {
    const geometry = builtForm(id + "/fixture", [type, frames.length, kit.high], () => {
      const parts = list.map((make) => {
        const g = make();
        if (!g.index) return g;
        const flat = g.toNonIndexed();
        g.dispose();
        return flat;
      });
      const merged = projectUv(mergeGeometries(parts), 1.24);
      for (const g of parts) g.dispose();
      return merged;
    });
    const mesh = kit.track(kit.instances(geometry, material, mounts, true, true));
    frames.push(mesh);
    mesh.name = type;
  }
  uniteParts(frames);
  if (["coolant manifold","air handler","ticket gate","switch signal","sluice control","quote terminal"].includes(type))
    for (const mesh of frames) {
      mesh.userData.hazard = "electric";
      // Reserve per-site tint before compilation for scorched housings.
      for (let i=0;i<mesh.count;i++) mesh.setColorAt(i, new THREE.Color(1,1,1));
    }
  // A collapsing frame also breaks any stock still attached to that site.
  // Removable pieces may already have swapped indices, so match by location.
  const transform = new THREE.Matrix4(),
    origin = new THREE.Vector3(),
    point = new THREE.Vector3();
  frames[0].userData.collapse = (slot: number, spill?: (kind: "liquid", at: THREE.Vector3, scale: number, normal?: THREE.Vector3, drink?: "water" | "beer" | "wine") => void) => {
    frames[0].getMatrixAt(slot, transform);
    origin.setFromMatrixPosition(transform);
    for (const mesh of contents) {
      for (let i = mesh.count - 1; i >= 0; i--) {
        mesh.getMatrixAt(i, transform);
        point.setFromMatrixPosition(transform);
        if (Math.hypot(point.x - origin.x, point.z - origin.z) > 1.65) continue;
        const hit = { object: mesh, point, distance: 0, instanceId: i };
        const before = mesh.count;
        range.struck?.(mesh, point, hit);
        // A wooden case takes two hits.
        if (mesh.count === before) range.struck?.(mesh, point, hit);
        if (mesh.count < before && mesh.userData.hazard === "liquid") spill?.("liquid", point, 0.54, undefined, mesh.userData.contents);
      }
      clearPaneEdges(mesh, origin, 1.65);
    }
  };
  let emitter: THREE.InstancedMesh | undefined;
  const lamp = new THREE.PointLight(light, 0, 3.8, 2);
  for (const { geometry, at, kind, material } of pieces) {
    const transforms = sites.flatMap(([x, z, a]) =>
      at.map(
        ([dx, y, dz]): Transform => ({
          position: [x + dx * Math.cos(a) + dz * Math.sin(a), y, z + dz * Math.cos(a) - dx * Math.sin(a)],
          rotation: [0, a, 0],
        }),
      ),
    );
    const mesh = kit.instances(geometry, material, transforms, true, false);
    if (material === bottle || type === "amphora cart") {
      mesh.userData.hazard = "liquid";
      mesh.userData.contents = type === "amphora cart" ? "wine" : "beer";
    }
    if (kind === "bulb" || type === "quote terminal") mesh.userData.hazard = "electric";
    contents.push(mesh);
    mesh.name = type + " / " + kind;
    if (kind === "timber" || kind === "ceramic") {
      const tint = new THREE.Color();
      for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, tint.setScalar([0.87, 1.15, 0.66][i % 3]));
    }
    kit.targets.push({ parts: [mesh], kind });
    if (kind === "bulb") {
      emitter = mesh;
      lamp.position.set(...transforms[0].position);
      lamp.position.y += 0.21;
      lamp.position.z += 0.2;
      lamp.intensity = 2.4;
      range.fills.push(lamp);
      kit.scene.add(lamp);
    }
  }
  // The first illuminated fitting casts a pool onto its surroundings. Preserve
  // the light count when its lens shatters to avoid a whole-scene recompile.
  let powered = !!emitter;
  return {
    breakLight(hit: THREE.Intersection) {
      if (powered && hit.object === emitter && hit.instanceId === 0) {
        powered = false;
        lamp.color.set(0);
        lamp.intensity = 0;
      }
    },
  };
}
