import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { leanCanvas } from "./touch";
import type { Builder, Built } from "./arsenal";
import { AK_SKINS, type Skin } from "./skins";
import type { FinishKit } from "./weapon";

// The Foundry rifle. Dimensions here are in millimetres. The authored grip frame,
// magazine pivot, port and sights are shared with the animation and camera.
export const SIGHT_HEIGHT = 0.116;
export const MAG_HOLD: [number, number, number] = [-0.027, -0.084, -0.176];

const enamel: Skin = {
  key: "foundry-enamel",
  coats: [
    { color: 0x126052, roughness: 0.35, metalness: 0.39 },
    { color: 0xd79c50, roughness: 0.36, metalness: 0.92 },
    { color: 0xe9dfbd, roughness: 0.5, metalness: 0.08 },
  ],
  paint: `
    float wave = skinFlow(p * 1.65);
    coatA *= .47 + wave * .96;
    a = 1.;
    b = .65 * skinLines(wave, 6., .032) + skinIn(p.z,-.408,-.403) + skinIn(p.z,-.274,-.271);
    c = skinIn(p.z,-.413,-.410);
  `,
};

export function buildFoundryAk(b: Builder, kit: FinishKit): Built {
  type Pair = [number, number];
  const mm = (x: number, y: number, z: number): [number, number, number] => [x / 1000, y / 1000, z / 1000];
  const oxide = "blued",
    steel = "parkerized",
    black = "anodized",
    polish = "bright";
  const box = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    finish = oxide,
    bevel = 0.7,
    tilt = 0,
  ) => b.box(w / 1000, h / 1000, d / 1000, mm(x, y, z), finish, [tilt, 0, 0], bevel / 1000);
  const pin = (
    r: number,
    l: number,
    x: number,
    y: number,
    z: number,
    finish = oxide,
    axis: "x" | "y" | "z" = "x",
    segments = 16,
  ) => b.cyl(r / 1000, l / 1000, mm(x, y, z), finish, axis, r / 1000, segments);
  const side = (points: Pair[], w: number, finish: string, x = 0, bevel = 1) =>
    b.profile(
      points.map(([z, y]) => [z / 1000, y / 1000]),
      w / 1000,
      finish,
      x / 1000,
      bevel / 1000,
    );
  const crown = (w: number, base: number, axis: number, rise: number, front: number, rear: number, finish: string) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w, base);
    shape.lineTo(w, base);
    shape.lineTo(w, axis);
    shape.absellipse(0, axis, w, rise, 0, Math.PI, false, 0);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: rear - front - 1,
      bevelThickness: 0.5,
      bevelSize: 0.5,
      bevelOffset: -0.5,
      bevelSegments: 2,
      curveSegments: 12,
    });
    const positions = g.attributes.position,
      normals = g.attributes.normal;
    for (let i = 0; i < positions.count; i++) {
      const y = positions.getY(i) - axis;
      if (y < 0 || Math.abs(normals.getZ(i)) > 0.01) continue;
      const nx = positions.getX(i) / (w * w),
        ny = y / (rise * rise),
        l = Math.hypot(nx, ny);
      if (l > 0) normals.setXYZ(i, nx / l, ny / l, 0);
    }
    b.solid(g.translate(0, 0, front + 0.5).scale(0.001, 0.001, 0.001), finish);
  };
  b.root.name = "Foundry AK";
  // Stamped housing with a rolled edge, raised beads, release and a separate sliding carrier.
  side(
    [
      [48, 4],
      [48, 56],
      [-226, 56],
      [-226, 13],
      [-200, 3],
      [-108, 3],
      [-94, 0],
      [-16, 0],
    ],
    38,
    "lacquer",
  );
  box(40, 5, 273, 0, 52, -89, black);
  crown(19.8, 53, 69, 18, -215, 42, oxide);
  for (const z of [-194, -132, -83, -34, 33]) crown(20.8, 54, 69, 19.5, z - 2.1, z + 2.1, steel);
  for (const s of [-1, 1]) {
    box(2, 3, 242, 20 * s, 55, -86, steel);
    box(2, 3, 128, 19.3 * s, 10, -33, oxide);
    for (const [z, y] of [
      [34, 39],
      [15, 18],
      [-18, 34],
      [-53, 23],
      [-99, 38],
      [-191, 39],
      [-210, 23],
      [-208, 42],
    ]) {
      pin(3.9, 1.8, 19.6 * s, y, z, black, "x", 12);
      pin(2.6, 1.3, 20.7 * s, y, z, steel, "x", 12);
    }
    side(
      [
        [-124, 32],
        [-127, 37],
        [-167, 37],
        [-172, 31],
        [-167, 25],
        [-129, 25],
      ],
      2.5,
      oxide,
      s * 19.7,
    );
  }
  // Hemmed rear plate, pressed side flutes and the two ends of the retaining pin.
  crown(20.24, 54, 69, 18.3, 39, 43, steel);
  for (const s of [-1, 1]) {
    for (const z of [-165, -109, -58, -1]) {
      box(1.7, 1.15, 32, s * 19.68, 62, z, steel, 0.47);
      box(1.36, 0.74, 31, s * 19.64, 60.9, z, black, 0.19);
    }
    pin(3.2, 1.6, s * 20, 64, 24, steel);
    pin(1.35, 1.7, s * 20.1, 64, 24, black);
  }
  box(20, 14, 9, 0, 68, 43, steel, 2);
  for (let i = 0; i < 5; i++) box(16, 0.65, 1, 0, 63 + i * 2.35, 47.5, polish, 0);
  side(
    [
      [-5, 46],
      [-9, 39],
      [-143, 26],
      [-151, 34],
      [-116, 39],
    ],
    3,
    steel,
    22,
  );
  pin(8, 5, 21, 42, -7, oxide);
  box(9, 5, 19, 25, 33, -142, steel);
  box(2, 18, 98, 20, 61, -154, "rubber");
  b.part("bolt", [0.022, 0.063, -0.176]);
  box(4, 15, 68, 21, 62, -173, polish);
  side(
    [
      [-190, 68],
      [-184, 57],
      [-174, 56],
      [-170, 66],
    ],
    23,
    oxide,
    32,
  );
  pin(6.6, 12, 43, 62, -179, steel);
  b.part("body");

  // Stock, ribbed grip, swept trigger and open guard.
  side(
    [
      [41, 50],
      [97, 44],
      [231, 46],
      [292, 39],
      [300, -71],
      [266, -72],
      [132, -10],
      [74, 0],
      [40, 4],
    ],
    39,
    "enamel",
    0,
    5,
  );
  box(43, 54, 18, 0, 27, 50, oxide, 2);
  box(42, 112, 12, 0, -16, 297, "rubber", 3, 0.07);
  side(
    [
      [-24, 4],
      [28, 4],
      [52, -101],
      [47, -112],
      [6, -112],
      [3, -83],
      [-18, -38],
    ],
    33,
    "polymer",
    0,
    4,
  );
  for (let i = 0; i < 8; i++) box(34, 2, 34, 2, -33 - i * 9, -1 + i * 3.1, "grey", 0.5);
  side(
    [
      [-63, 1],
      [-45, 1],
      [-48, -18],
      [-41, -28],
      [-50, -24],
      [-55, -14],
    ],
    9,
    steel,
  );
  side(
    [
      [-23, 0],
      [-16, -25],
      [-25, -38],
      [-91, -38],
      [-102, -29],
      [-102, 3],
      [-96, 3],
      [-96, -27],
      [-89, -33],
      [-26, -33],
      [-22, -24],
      [-30, 0],
    ],
    14,
    black,
  );
  side(
    [
      [-112, 7],
      [-99, 1],
      [-97, -24],
      [-92, -33],
      [-103, -32],
      [-114, -7],
    ],
    19,
    steel,
  );

  // The pressings on both faces follow the magazine's curved centreline.
  b.part("mag", [0, MAG_HOLD[1], MAG_HOLD[2]]);
  const arc = (inner: number, outer: number, from: number, to: number, w: number, finish: string, x = 0) => {
    const points: Pair[] = [];
    for (const radius of [inner, outer])
      for (let i = 0; i <= 16; i++) {
        const a = from + ((to - from) * (radius === inner ? i : 16 - i)) / 16;
        points.push([-432 + radius * Math.cos(a), 8 - radius * Math.sin(a)]);
      }
    side(points, w, finish, x, 0.65);
  };
  arc(229, 316, 0, 0.849, 25, steel);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) arc(237 + i * 16, 244 + i * 16, 0.139, 0.79, 3.8, oxide, 12.6 * s);
    arc(233, 312, 0.08, 0.105, 3, oxide, 12.8 * s);
  }
  arc(226, 319, 0.816, 0.856, 32, black);
  arc(228, 317, 0.772, 0.794, 30, "brass");
  box(29, 22, 88, 0, 3, -159, oxide);
  pin(5.5, 39, 0, 16, -146, "brass", "z");
  b.cyl(0.001, 0.018, [0, 0.016, -0.174], "brass", "z", 0.004);
  b.part("body");

  // Gas tube, laminated fore-end, steel retainers, open space below the gas block.
  pin(10, 409, 0, 65, -432, oxide, "z", 24);
  pin(10.8, 201, 0, 87, -374, steel, "z");
  crown(23, 16, 45, 17, -423, -261, "enamel");
  crown(20, 69, 82, 16, -415, -274, "enamel");
  for (const z of [-421, -265]) {
    crown(24, 16, 45, 19, z - 4, z + 4, oxide);
    crown(21, 62, 82, 17, z - 5, z + 5, steel);
    pin(3, 51, 0, 27, z, steel);
  }
  for (const s of [-1, 1]) {
    side(
      [
        [-402, 44],
        [-388, 49],
        [-292, 49],
        [-281, 44],
        [-289, 39],
        [-392, 39],
      ],
      2,
      black,
      s * 23,
      0.5,
    );
    for (let i = 0; i < 4; i++) box(5, 11, 8, s * 17, 65, -296 - i * 34, oxide);
  }
  side(
    [
      [-495, 64],
      [-479, 93],
      [-462, 96],
      [-454, 82],
      [-469, 62],
    ],
    23,
    steel,
  );
  for (const [z, r, l] of [
    [-481, 14, 24],
    [-440, 12, 22],
    [-573, 12, 12],
    [-604, 14, 32],
    [-631, 13, 9],
  ])
    pin(r, l, 0, 65, z, steel, "z");
  pin(3.1, 203, 0, 44, -524, oxide, "z");
  b.tube(0.014, 0.006, 0.031, [0, 0.065, -0.6445], steel);
  b.tube(0.0147, 0.006, 0.003, [0, 0.065, -0.659], oxide);

  // Sight leaf, indexed slider and open notch. Both reference points are on the optical axis.
  side(
    [
      [-266, 30],
      [-253, 19],
      [-224, 16],
      [-219, 64],
      [-265, 64],
    ],
    36,
    steel,
  );
  crown(20, 48, 76, 19, -268, -212, steel);
  box(26, 7, 82, 0, 98, -230, oxide);
  box(14, 2, 59, 0, 102, -232, steel, 0.45);
  box(35, 12, 12, 0, 102, -243, black);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) box(i % 2 ? 4 : 6, 0.4, 1, 5.5 * s, 103.2, -206 - i * 4, polish, 0);
    for (let i = 0; i < 4; i++) box(2, 1.1, 10, 17.7 * s, 98 + i * 2.4, -243, steel, 0);
    box(10, 10, 6, 9 * s, 111, -193, oxide);
    pin(1.35, 1, 7 * s, 113, -189.8, "brass", "z");
    side(
      [
        [-617, 68],
        [-611, 103],
        [-602, 107],
        [-583, 69],
      ],
      5,
      steel,
      8 * s,
    );
    box(3, 20, 10, 11.5 * s, 114, -605, oxide, 0.55, 0.06);
  }
  box(29, 12, 9, 0, 105, -194, black);
  pin(5, 28, 0, 102, -605, oxide);
  pin(1.8, 10, 0, 110, -605, steel, "y");
  pin(1.85, 2, 0, SIGHT_HEIGHT * 1000 - 1, -605, "brass", "y");

  // Recessed sling socket, top tang, fasteners and windage screw.
  box(16, 3, 44, 0, 49, 71, steel, 1, 0.08);
  for (const z of [62, 84]) {
    const y = 51 - (z - 52) * 0.08;
    pin(4.2, 1.3, 0, y, z, oxide, "y", 18);
    box(6.6, 0.38, 1.2, 0, y + 0.73, z, polish, 0);
  }
  pin(3.2, 38, 0, 101, -243, steel);
  for (const s of [-1, 1]) {
    pin(4.1, 1.7, s * 19.4, 101, -243, polish, "x", 8);
    pin(7, 3, s * 20, 24, 85, black);
    pin(4, 3.8, s * 20, 24, 85, steel);
  }
  // An inset orange bead is legible even with the post in shadow.
  const beadGeo = new THREE.SphereGeometry(0.00198, 12, 8);
  const bead = new THREE.MeshStandardMaterial({
    color: 0xff9a28,
    emissive: 0xff6524,
    emissiveIntensity: 3.2,
    roughness: 0.48,
  });
  b.raw(new THREE.Mesh(beadGeo, bead), [0, SIGHT_HEIGHT - 0.00198, -0.6031]);
  const stamp = receiverStamp();
  b.raw(stamp, [0, 0, 0]);
  const finishes = {
    ...kit.finishes,
    enamel: {
      ...kit.finishes.grey,
      options: {
        ...kit.finishes.grey.options,
        clearcoat: 0.31,
        clearcoatRoughness: 0.36,
        normalScale: new THREE.Vector2(0.11, 0.11),
      },
    },
    lacquer: {
      ...kit.finishes.anodized,
      options: { ...kit.finishes.anodized.options, clearcoat: 0.56, clearcoatRoughness: 0.23 },
    },
    blued: {
      ...kit.finishes.blued,
      options: {
        ...kit.finishes.blued.options,
        color: new THREE.Color(2.62, 2.85, 3.24),
        metalness: 0.81,
        roughness: 0.76,
        clearcoat: 0.25,
        clearcoatRoughness: 0.31,
        normalScale: new THREE.Vector2(0.36, 0.36),
      },
    },
  };
  const paint = b.finish(
    { ...kit, finishes },
    {
      enamel,
      blued: { ...enamel, key: "foundry-cover", paint: "" },
      parkerized: { ...enamel, key: "foundry-mag", paint: "" },
      lacquer: {
        ...AK_SKINS.Material_1,
        key: "foundry-receiver",
        coats: [
          { color: 0x105444, roughness: 0.31, metalness: 0.37 },
          { color: 0xffbc53, roughness: 0.3, metalness: 0.72 },
          AK_SKINS.Material_1.coats[2],
        ],
      },
    },
  );
  // Secondary broad reflections from the two rows of roof lights. The narrow
  // specular from the directional source alone clips on the top of the stock.
  const tuned = new Set<THREE.Material>();
  b.root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.userData.finish || tuned.has(object.material)) return;
    const m = object.material as THREE.MeshPhysicalMaterial;
    tuned.add(m);
    const original = m.onBeforeCompile,
      key = m.customProgramCacheKey();
    const blued = object.userData.finish === oxide;
    m.customProgramCacheKey = () => key + "-foundry-light-" + blued;
    m.onBeforeCompile = (shader, renderer) => {
      original.call(m, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
        ${
          blued
            ? `
          vec3 reflected = reflect(-normalize(vViewPosition),normal);
          float panel = 1. - smoothstep(.015,.16,abs(reflected.x+.08));
          float edge = 1. - smoothstep(.015,.095,abs(reflected.x-.36));
          float grazing = 1. - max(0.,dot(normal,normalize(vViewPosition)));
          outgoingLight += (vec3(.16,.27,.46)*panel + vec3(.63,.31,.095)*edge) *
            smoothstep(.02,.24,reflected.y) * grazing * (1.-.6*roughnessFactor);
        `
            : ""
        }
        float hot = max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
        outgoingLight /= 1. + max(0.,hot-.56)*.58;
        #include <opaque_fragment>
      `,
      );
    };
  });
  const parts = new Map<string, THREE.Object3D[]>();
  b.parts.forEach((g, k) => {
    if (k !== "body") parts.set(k, [g]);
  });
  return {
    root: b.root,
    parts,
    muzzle: [0, 0.065, -0.661],
    port: [0.027, 0.065, -0.155],
    dispose() {
      paint.dispose();
      beadGeo.dispose();
      bead.dispose();
      stamp.material.map?.dispose();
      stamp.geometry.dispose();
      stamp.material.dispose();
    },
  };
}

// One atlas and one draw for the proof marks on both flats of the dust cover.
function receiverStamp() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#dfdac2";
  c.font = "bold 60px monospace";
  c.fillText("HS   /   01-762", 126, 75, 495);
  c.fillRect(127, 90, 493, 4);
  c.fillStyle = "#eba549";
  c.translate(62, 63);
  c.rotate(Math.PI * 0.25);
  c.strokeStyle = c.fillStyle;
  c.lineWidth = 7;
  c.strokeRect(-29, -29, 58, 58);
  c.fillRect(-10, -10, 20, 20);
  c.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 36; i++) c.fillRect(686 + i * 8, 32, i % 3 === 0 ? 6 : 3, 61);
  const map = new THREE.CanvasTexture(leanCanvas(canvas));
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;
  const ink = new THREE.MeshStandardMaterial({ map, alphaTest: 0.32, roughness: 0.63, metalness: 0.27 });
  const planes = [-1, 1].map((s) =>
    new THREE.PlaneGeometry(0.041, 0.005125).rotateY((s * Math.PI) / 2).translate(s * 0.01994, 0.063, -0.058),
  );
  const result = new THREE.Mesh(mergeGeometries(planes), ink);
  for (const g of planes) g.dispose();
  return result;
}
