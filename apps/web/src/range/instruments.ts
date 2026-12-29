import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as T from "three";
import { apparatus } from "./apparatus";
import { fieldsOfView, onRangeFov, rangeFov, setRangeFov } from "./fov";
import { onRangeVolume, rangeVolume, setRangeVolume } from "./volume";
import {
  families,
  finishArtUrl,
  getCollection,
  subscribeFinishes,
} from "./families";
import type { RangeMapId } from "./mapList";
import { touchControls } from "./touch";

export type Device = "optics" | "sound" | "finishes";
const black = 0x141b20,
  steel = 0x9ca9a8,
  bronze = 0xd39445,
  enamel = 0x294345,
  caseGreen = 0x3e5646;
export function instruments(
  scene: T.Scene,
  map: RangeMapId,
  open: (id: Device) => void,
) {
  const glass = apparatus(scene, "Spotting scope", -3.12, 7.83, 1.93);
  const deck = apparatus(scene, "Audio monitor", -1.38, 8.96, 2.66);
  const shop = apparatus(scene, "Finish bench", 3.1, 8.14, -2.13);
  const stands = [glass, deck, shop];
  const touch = touchControls();
  for (const a of stands) a.root.userData.instrument = true;
  // Survey tripod with rubber feet and a focusing collar
  for (let i = 0; i < 3; i++) {
    const yaw = (2 * Math.PI * i) / 3;
    const x = Math.sin(yaw),
      z = Math.cos(yaw);
    glass.part(
      new T.CylinderGeometry(0.036, 0.024, 1.38, 12),
      steel,
      x * 0.235,
      0.65,
      z * 0.235,
      -0.35,
      yaw,
    );
    glass.barrel(black, x * 0.47, 0.055, z * 0.47, 0.063, 0.11, true);
    glass.barrel(black, x * 0.23, 0.66, z * 0.23, 0.043, 0.09, true);
  }
  glass.barrel(black, 0, 1.29, 0, 0.148, 0.165, true);
  glass.box(enamel, 0, 1.435, 0, 0.23, 0.21, 0.32, 0.035);
  for (const [z, r, d, c] of [
    [-0.31, 0.198, 0.32, enamel],
    [-0.1, 0.164, 0.18, black],
    [0.115, 0.12, 0.34, enamel],
    [0.33, 0.092, 0.13, steel],
    [0.41, 0.104, 0.09, black],
    [0.46, 0.079, 0.023, 0x337bbe],
  ]) {
    glass.barrel(c, 0, 1.625, z, r, d);
    glass.ring(bronze, 0, 1.625, z + d * 0.44, r, 0.009);
  }
  for (let i = 0; i < 7; i++)
    glass.ring(0x41494b, 0, 1.625, -0.17 + i * 0.021, 0.163, 0.007);
  glass.barrel(black, 0, 1.798, 0.046, 0.057, 0.128, true);
  glass.box(black, 0, 1.127, 0.106, 0.78, 0.255, 0.077, 0.022);
  // Captive eyecup, multilayer objective and engraved focus scale.
  glass.ring(black, 0, 1.625, 0.466, 0.084, 0.013);
  glass.ring(0x5bcacf, 0, 1.625, 0.475, 0.067, 0.0028);
  glass.barrel(0x07203b, 0, 1.625, 0.475, 0.065, 0.01);
  const lens = new T.Mesh(
    new T.SphereGeometry(1, 28, 14).scale(0.062, 0.062, 0.015),
    new T.MeshPhysicalMaterial({
      color: 0x144576,
      roughness: 0.08,
      metalness: 0.37,
      iridescence: 0.91,
      clearcoat: 1,
      envMapIntensity: 2.6,
    }),
  );
  lens.position.set(0, 1.625, 0.477);
  glass.root.add(lens);
  glass.barrel(0x153648, 0, 1.625, -0.48, 0.173, 0.035);
  glass.ring(black, 0, 1.625, -0.496, 0.185, 0.021);
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    glass.box(
      i % 4 ? steel : bronze,
      0.12 * Math.sin(a),
      1.625 + 0.12 * Math.cos(a),
      0.209,
      0.004,
      0.01,
      i % 4 ? 0.012 : 0.029,
      0,
      -a,
    );
  }
  glass.barrel(bronze, 0, 1.867, 0.046, 0.054, 0.016, true);
  for (const s of [-1, 1]) {
    glass.box(steel, s * 0.292, 1.127, 0.059, 0.03, 0.19, 0.037);
    glass.barrel(steel, s * 0.367, 1.231, 0.149, 0.008, 0.01);
    glass.barrel(steel, s * 0.367, 1.023, 0.149, 0.008, 0.01);
    glass.box(black, s * 0.128, 1.452, 0, 0.03, 0.18, 0.118, 0.012);
  }
  // Rack-mounted audio monitor, twin woofers and a brushed master knob
  deck.box(caseGreen, 0, 0.454, 0, 1.3, 0.91, 0.69, 0.048);
  for (const y of [0.08, 0.66, 0.885])
    deck.box(black, 0, y, 0, 1.33, 0.052, 0.72, 0.01);
  for (const x of [-0.56, 0.56])
    deck.box(steel, x, 0.46, 0.345, 0.042, 0.86, 0.021);
  deck.box(black, 0, 1.235, 0, 1.46, 0.648, 0.56, 0.052);
  for (const x of [-0.482, 0.482]) {
    deck.barrel(0x313840, x, 1.222, 0.286, 0.217, 0.022);
    deck.ring(steel, x, 1.222, 0.31, 0.217, 0.008);
    deck.ring(black, x, 1.222, 0.313, 0.178, 0.028);
    deck.part(new T.SphereGeometry(0.082, 20, 12), black, x, 1.222, 0.322);
    for (const y of [1.01, 1.46])
      for (const offset of [-0.185, 0.185])
        deck.barrel(steel, x + offset, y, 0.294, 0.012, 0.02);
  }
  deck.barrel(steel, 0, 1.153, 0.325, 0.112, 0.096);
  deck.ring(bronze, 0, 1.153, 0.377, 0.09, 0.009);
  for (const x of [-0.188, 0.188])
    deck.barrel(enamel, x, 1.14, 0.322, 0.042, 0.051);
  for (let i = 0; i < 19; i++)
    deck.box(0x485356, 0.023 * (i - 9), 0.98, 0.282, 0.012, 0.048, 0.009);
  for (const s of [-1, 1]) {
    const x = s * 0.48;
    deck.box(black, x, 0.66, 0.371, 0.12, 0.204, 0.043, 0.018);
    deck.box(steel, x, 0.66, 0.396, 0.083, 0.167, 0.019, 0.008);
    deck.box(black, x, 0.68, 0.407, 0.056, 0.055, 0.009);
    deck.box(bronze, x, 0.63, 0.417, 0.093, 0.027, 0.014);
    for (let i = -6; i <= 6; i++) {
      const dz = i * 0.027;
      deck.box(
        0x434a50,
        x + dz,
        1.222,
        0.409,
        0.006,
        2 * Math.sqrt(0.038 - dz * dz),
        0.007,
      );
    }
    deck.ring(black, x, 1.222, 0.404, 0.2, 0.012);
    for (let i = 0; i < 9; i++)
      deck.box(
        black,
        s * 0.264,
        0.24 + i * 0.034,
        0.348,
        0.337,
        0.014,
        0.017,
        0.005,
      );
  }
  const pointer = new T.Mesh(
    new T.BoxGeometry(0.012, 0.049, 0.008).translate(0, 0.065, 0),
    new T.MeshBasicMaterial({ color: 0xffe6a3 }),
  );
  pointer.position.set(0, 1.153, 0.392);
  pointer.rotation.z = (0.5 - rangeVolume()) * 4.62;
  deck.root.add(pointer);
  for (let i = -10; i <= 10; i++) {
    const a = i * 0.231;
    deck.box(
      i > 7 ? bronze : steel,
      0.129 * Math.sin(a),
      1.153 + 0.129 * Math.cos(a),
      0.291,
      0.005,
      i % 5 ? 0.011 : 0.022,
      0.009,
      0,
      -a,
    );
  }
  // Coating bench, sample cans and a backlit print of the current finish.
  const lift = map === "atoll" ? 0.33 : 0;
  for (const x of [-0.91, 0.91])
    for (const z of [-0.36, 0.36])
      shop.box(steel, x, 0.49 + lift / 2, z, 0.085, 0.98 + lift, 0.085);
  for (const y of [0.19, 1])
    shop.box(black, 0, y + lift, 0, 2.13, 0.098, 0.95, 0.021);
  shop.box(enamel, 0, 1.51 + lift, -0.285, 2.09, 0.98, 0.12, 0.048);
  for (const x of [-0.97, 0.97]) {
    shop.box(steel, x, 1.51 + lift, -0.207, 0.024, 0.91, 0.026);
    for (const y of [1.12, 1.89])
      shop.barrel(bronze, x, y + lift, -0.175, 0.021, 0.065);
  }
  const stock = document.createElement("canvas");
  stock.width = 768;
  stock.height = 6 * 240;
  const ink = stock.getContext("2d")!,
    sleeves: T.BufferGeometry[] = [];
  const paints = [0xe88543, 0x60b5bb, 0xb63b3e, 0xead6ac, 0x425999, 0x279676];
  for (let i = 0; i < 6; i++) {
    const x = -0.82 + i * 0.135,
      y = 1.181 + lift;
    shop.barrel(paints[i], x, y, 0.18, 0.059, 0.245, true);
    shop.ring(steel, x, y - 0.119, 0.18, 0.059, 0.004, true);
    shop.ring(steel, x, y + 0.12, 0.18, 0.059, 0.004, true);
    shop.part(
      new T.LatheGeometry(
        [
          [0.058, 0.122],
          [0.056, 0.129],
          [0.045, 0.141],
          [0.032, 0.145],
          [0.027, 0.149],
          [0.026, 0.155],
          [0.009, 0.155],
        ].map(([r, h]) => new T.Vector2(r, h)),
        32,
      ),
      steel,
      x,
      y,
      0.18,
    );
    shop.ring(bronze, x, y + 0.153, 0.18, 0.026, 0.003, true);
    shop.barrel(black, x, y + 0.16, 0.18, 0.009, 0.012, true);
    shop.barrel(0xf6eee0, x, y + 0.174, 0.18, 0.018, 0.024, true);
    shop.barrel(black, x, y + 0.174, 0.198, 0.005, 0.004);
    shop.ring(steel, x, y + 0.041, 0.18, 0.059, 0.0016, true);
    ink.save();
    ink.translate(0, i * 240);
    ink.fillStyle = "#101c1f";
    ink.fillRect(0, 0, 768, 240);
    ink.fillStyle = "#" + paints[i].toString(16);
    for (let k = 0; k < 8; k++) ink.fillRect(259 + k * 33, 18, 26, 10);
    ink.textAlign = "center";
    ink.font = "italic 900 40px sans-serif";
    ink.fillStyle = "#fff6df";
    ink.fillText("HYPER", 384, 78);
    ink.font = "900 48px sans-serif";
    ink.fillText("COAT", 384, 122);
    ink.font = "bold 21px monospace";
    ink.fillText(
      "0" +
        (i + 1) +
        " / " +
        ["EMBER", "TIDAL", "OXIDE", "BONE", "INDIGO", "JADE"][i],
      384,
      157,
    );
    ink.font = "bold 15px monospace";
    ink.fillText("SATIN   •   400 ML", 384, 204);
    for (let j = 0; j < 36; j++) ink.fillRect(90 + j * 3, 98, 1 + (j % 2), 52);
    for (let j = 0; j < 11; j++)
      ink.fillRect(552, 42 + j * 14, 154 - (j % 3) * 17, 4);
    ink.restore();
    const sleeve = new T.CylinderGeometry(
      0.0597,
      0.0597,
      0.114,
      48,
      1,
      true,
      Math.PI,
    );
    const uv = sleeve.attributes.uv;
    for (let j = 0; j < uv.count; j++)
      uv.setY(j, (5 - i + 0.006 + 0.988 * uv.getY(j)) / 6);
    sleeves.push(sleeve.translate(x, y - 0.023, 0.18));
  }
  const print = new T.CanvasTexture(stock);
  print.colorSpace = T.SRGBColorSpace;
  print.anisotropy = 4;
  const labels = new T.Mesh(
    mergeGeometries(sleeves),
    new T.MeshStandardMaterial({
      map: print,
      roughness: 0.36,
      metalness: 0.16,
    }),
  );
  shop.root.add(labels);
  for (const g of sleeves) g.dispose();
  shop.box(caseGreen, 0.56, 1.124 + lift, 0.125, 0.73, 0.147, 0.45, 0.035);
  for (const x of [0.33, 0.77])
    shop.box(steel, x, 1.137 + lift, 0.346, 0.065, 0.09, 0.024);
  // Powder-coated tool chest, steel drawer runners and a tabletop airbrush.
  shop.box(0x203235, 0, 0.598 + lift, 0, 1.74, 0.708, 0.77, 0.027);
  for (const x of [-0.424, 0.424])
    for (let i = 0; i < 3; i++) {
      const y = 0.365 + lift + i * 0.223;
      shop.box(enamel, x, y, 0.388, 0.831, 0.205, 0.05, 0.012);
      shop.box(black, x, y + 0.027, 0.42, 0.49, 0.068, 0.018, 0.009);
      shop.box(steel, x, y + 0.041, 0.437, 0.46, 0.022, 0.032, 0.006);
      shop.box(
        i === 2 ? bronze : 0xd9d4c2,
        x - 0.322,
        y + 0.018,
        0.42,
        0.083,
        0.039,
        0.011,
      );
    }
  shop.box(0x36726b, 0, 1.053 + lift, 0.105, 1.97, 0.012, 0.647, 0.005);
  for (let i = 0; i < 59; i++)
    shop.box(
      steel,
      -0.91 + i * 0.031,
      1.061 + lift,
      0.398,
      0.002,
      0.003,
      i % 5 ? 0.018 : 0.04,
    );
  shop.box(black, 0.56, 1.201 + lift, 0.12, 0.68, 0.012, 0.366, 0.005);
  for (let i = 0; i < 6; i++)
    shop.box(
      steel,
      -0.82 + i * 0.135,
      1.156 + lift,
      0.238,
      0.076,
      0.059,
      0.006,
      0.003,
    );
  for (const x of [0.37, 0.76])
    shop.box(bronze, x, 1.24 + lift, 0.12, 0.032, 0.083, 0.12, 0.009);
  shop.part(
    new T.CylinderGeometry(0.026, 0.019, 0.6, 16),
    steel,
    0.56,
    1.294 + lift,
    0.12,
    0,
    0,
    Math.PI / 2,
  );
  shop.part(
    new T.CylinderGeometry(0.066, 0.025, 0.113, 16),
    steel,
    0.433,
    1.365 + lift,
    0.12,
  );
  shop.ring(bronze, 0.433, 1.421 + lift, 0.12, 0.063, 0.005, true);
  shop.box(black, 0.564, 1.344 + lift, 0.12, 0.018, 0.07, 0.023);
  shop.box(steel, 0.564, 1.38 + lift, 0.12, 0.063, 0.009, 0.034);
  for (const y of [1.25, 1.924])
    shop.box(bronze, 0, y + lift, -0.216, 1.851, 0.011, 0.015);
  shop.box(black, 0, 1.984 + lift, -0.146, 1.95, 0.067, 0.187, 0.013);
  shop.box(0xffedc2, 0, 1.951 + lift, -0.093, 1.85, 0.012, 0.052);
  const lcd =
    (title: string, value: string, pct: number) =>
    (c: CanvasRenderingContext2D) => {
      c.fillStyle = "#06171a";
      c.fillRect(0, 0, 768, 224);
      c.font = "bold 60px monospace";
      c.fillStyle = "#96eee0";
      c.fillText(title, 26, 84);
      c.fillStyle = "#fff6d8";
      c.fillText(value, 515, 84);
      for (let i = 0; i < 26; i++) {
        c.fillStyle =
          i / 26 < pct ? (i > 21 ? "#ffbb51" : "#5ee1bb") : "#223637";
        c.fillRect(29 + i * 27.5, 124, 20, 65);
      }
    };
  const optics = () =>
    lcd("FIELD OF VIEW", rangeFov() + "°", (rangeFov() - 55) / 45);
  const volume = () =>
    lcd("MASTER", Math.round(rangeVolume() * 100) + "%", rangeVolume());
  const f = glass.display(0, 1.127, 0.149, 0.738, 0.211, optics());
  const v = deck.display(0, 1.397, 0.286, 0.475, 0.149, volume());
  const art = shop.display(0, 1.588 + lift, -0.219, 1.81, 0.632, () => {});
  let retired = false,
    serial = 0;
  function refresh() {
    const id = getCollection().equipped ?? map,
      n = ++serial,
      image = new Image();
    const c = (art.image as HTMLCanvasElement).getContext("2d")!;
    c.fillStyle = "#0a1318";
    c.fillRect(0, 0, 768, 224);
    c.fillStyle = "#f1b668";
    c.font = "bold 30px monospace";
    c.fillText("FINISH LAB", 15, 214);
    c.fillStyle = "#f1fff8";
    c.fillText(families[id][0].toUpperCase(), 318, 214);
    art.needsUpdate = true;
    image.onload = () => {
      if (!retired && n === serial) {
        c.drawImage(image, 0, 0, 768, 177);
        art.needsUpdate = true;
      }
    };
    image.src = finishArtUrl(id);
  }
  refresh();
  const off = [
    subscribeFinishes(refresh),
    onRangeFov(() => {
      optics()(f.image.getContext("2d")!);
      f.needsUpdate = true;
    }),
    onRangeVolume(() => {
      pointer.rotation.z = (0.5 - rangeVolume()) * 4.62;
      volume()(v.image.getContext("2d")!);
      v.needsUpdate = true;
    }),
  ];
  const hint = touch ? "" : "  ·  SCROLL TO ADJUST";
  glass.finish({
    label: () => "OPTICS  /  " + rangeFov() + "°" + hint,
    use: () => open("optics"),
    adjust: (dir: number) =>
      setRangeFov(
        fieldsOfView[
          T.MathUtils.clamp(
            fieldsOfView.indexOf(rangeFov()) + dir,
            0,
            fieldsOfView.length - 1,
          )
        ],
      ),
  });
  deck.finish({
    label: () =>
      "MASTER VOLUME  /  " + Math.round(rangeVolume() * 100) + "%" + hint,
    use: () => open("sound"),
    adjust: (dir: number) => setRangeVolume(rangeVolume() + dir * 0.05),
  });
  shop.finish({
    label: () => "FINISH LAB  /  EQUIP OR MINT",
    use: () => open("finishes"),
  });
  const spans = stands.map(({ root }) =>
    new T.Box3().setFromObject(root).expandByScalar(0.24),
  );
  return {
    collide(pos: T.Vector3) {
      for (const { min, max } of spans) {
        if (pos.x < min.x || pos.x > max.x || pos.z < min.z || pos.z > max.z)
          continue;
        const d = Math.min(
          pos.x - min.x,
          max.x - pos.x,
          pos.z - min.z,
          max.z - pos.z,
        );
        if (d === pos.x - min.x) pos.x = min.x;
        else if (d === max.x - pos.x) pos.x = max.x;
        else if (d === pos.z - min.z) pos.z = min.z;
        else pos.z = max.z;
      }
    },
    dispose() {
      retired = true;
      off.forEach((fn) => fn());
      [f, v, art, print, labels.geometry, labels.material].forEach((t) =>
        t.dispose(),
      );
    },
  };
}
