import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { canvasTexture, projectUv, type Kit, type Transform } from "../kit";
import type { Life } from "../life";
import type { PropItem, PropKind, Props } from "../props";

// Locations correspond to the four deck centres in scripts/scenery/village.py.
const shops = [
  {
    z: -25,
    name: "Trade Winds",
    line: "ISLAND RUM   /   COLD BEER",
    ink: "#972f21",
    goods: ["bottleSpirits", "bottleBeer", "bottleWine", "lemon"],
  },
  {
    z: -12,
    name: "Coral & Coal",
    line: "LAGOON   /   GRILL",
    ink: "#113d43",
    goods: ["bottleBeer", "bottleSauce", "pepper", "bottleSoda", "lemon"],
  },
  {
    z: 1,
    name: "Sunripe",
    line: "FRESH FRUIT   /   JUICE BAR",
    ink: "#a74714",
    goods: ["orange", "bottleSoda", "lemon", "melon", "bottleSoda"],
  },
  {
    z: 14,
    name: "Blue Current",
    line: "SURF RENTALS   /   COOLERS",
    ink: "#123d64",
    goods: ["bottleSoda", "jarCeramic", "bottleBeer", "bottleSoda"],
  },
] as const;
const cream = "#fff1cd";

function sun(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.fillStyle = "#ff9750";
  c.beginPath();
  c.arc(0, 0, 1, Math.PI, 2 * Math.PI);
  c.fill();
  c.strokeStyle = cream;
  c.lineWidth = 0.055;
  for (let i = 0; i < 13; i++) {
    const a = (-Math.PI * (i + 0.5)) / 13;
    c.beginPath();
    c.moveTo(1.09 * Math.cos(a), 1.09 * Math.sin(a));
    c.lineTo(1.32 * Math.cos(a), 1.32 * Math.sin(a));
    c.stroke();
  }
  for (let i = 0; i < 4; i++) {
    c.strokeStyle = i % 2 ? "#47cfbf" : cream;
    c.lineWidth = 0.105;
    c.beginPath();
    for (let j = -50; j <= 50; j++)
      c.lineTo(
        j * 0.024,
        0.16 + 0.22 * i + 0.074 * Math.sin(0.17 * j + i * 0.45),
      );
    c.stroke();
  }
  c.restore();
}

function painted(
  kit: Kit,
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D) => void,
) {
  const map = kit.track(
    canvasTexture(w, h, (c) => {
      draw(c);
      // Faded varnish and salt flecks, seeded so the artwork never changes on reload.
      for (let i = 1; i < (w * h) / 125; i++) {
        c.fillStyle = i % 3 ? "#130b0521" : "#fff7dd41";
        c.fillRect(
          (i * 521.87) % w,
          (i * i * 1.173) % h,
          1 + 7 * Math.sin(i),
          1.3,
        );
      }
    }),
  );
  map.anisotropy = kit.anisotropy;
  return map;
}

function fascia(kit: Kit, shop: (typeof shops)[number]) {
  const map = painted(kit, 2048, 352, (c) => {
    c.fillStyle = shop.ink;
    c.fillRect(0, 0, 2048, 352);
    c.strokeStyle = "#ffbd6a";
    c.lineWidth = 7;
    c.strokeRect(17, 17, 2014, 318);
    c.lineWidth = 2;
    c.strokeRect(30, 30, 1988, 292);
    c.fillStyle = cream;
    c.textAlign = "center";
    c.font = "italic bold 174px Georgia, serif";
    c.fillText(shop.name, 1024, 197, 1300);
    c.fillStyle = "#ffcf83";
    c.font = "bold 50px monospace";
    c.fillText(shop.line.split("").join(" "), 1024, 284, 1300);
    for (const x of [193, 1855]) sun(c, x, 187, 94);
  });
  const geo = kit.track(new T.BoxGeometry(3.21, 0.552, 0.075));
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < 16; i++) uv.setXY(i, 0.005, 0.5);
  const sign = kit.instances(
    geo,
    kit.track(new T.MeshStandardMaterial({ map, roughness: 0.58 })),
    [
      {
        position: [
          shop.z === -12 ? -11.294 : -10.914,
          shop.z === -12 ? 3.126 : 2.994,
          shop.z,
        ],
        rotation: [0, Math.PI / 2, 0],
      },
    ],
    true,
    true,
  );
  sign.name = "Shore / " + shop.name;
  kit.targets.push({ parts: [sign], kind: "timber" });
}

function pennant(
  kit: Kit,
  life: Life,
  shop: (typeof shops)[number],
  heading: number,
) {
  const map = painted(kit, 1024, 416, (c) => {
    c.fillStyle = shop.ink;
    c.fillRect(0, 0, 1024, 416);
    c.fillStyle = cream;
    c.fillRect(0, 0, 26, 416);
    for (const y of [15, 392]) c.fillRect(0, y, 1024, 9);
    sun(c, 350, 230, 138);
    for (let i = 0; i < 3; i++) {
      c.fillStyle = ["#f69a47", cream, "#46b8ba"][i];
      c.beginPath();
      c.moveTo(580 + 130 * i, 0);
      c.lineTo(670 + 130 * i, 0);
      c.lineTo(845 + 130 * i, 416);
      c.lineTo(755 + 130 * i, 416);
      c.fill();
    }
  });
  const material = kit.track(
    new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.84 }),
  );
  const mesh = new T.Mesh(
    kit.track(new T.PlaneGeometry(1.84, 0.75, 32, 12).translate(0.92, 0, 0)),
    material,
  );
  mesh.name = "Shore / Signal flag";
  mesh.position.set(-17.06, 9.075, shop.z);
  mesh.rotation.y = heading + Math.PI / 2;
  mesh.userData.walkThrough = true;
  kit.scene.add(mesh);
  life
    .cloth(material, { pin: "left", amplitude: 0.19, flutter: 1.35 })
    .snap([-17.06, 9.075, shop.z]);
}

// The cross-section, outline, tail lift and nose rocker are independent.
// Project the ink from the deck so stripes wrap across the rounded rails.
export function surfShape(style: number, compact: boolean) {
  const n = compact ? 20 : 36,
    m = compact ? 36 : 68;
  const h = [2.19, 1.94, 2.38][style],
    w = [0.275, 0.29, 0.315][style];
  const pos: number[] = [],
    uv: number[] = [],
    faces: number[] = [];
  for (let j = 0; j <= m; j++) {
    const t = j / m;
    const radius =
      j === 0 || j === m
        ? 0
        : Math.pow(
            Math.max(0, Math.sin(t * Math.PI)),
            [0.56, 0.39, 0.29][style],
          ) *
          (1 + 0.12 * Math.sin(5 * t));
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n;
      const x = Math.cos(a) * radius;
      const rocker = 0.132 * t ** 5 + 0.052 * (1 - t) ** 5;
      const depth = 0.043 * Math.pow(radius, 0.6) * Math.sin(a);
      pos.push(x * w, (t - 0.5) * h, rocker + depth);
      uv.push(0.5 + 0.445 * x, t);
      if (j < m) {
        const p = j * n + i,
          q = j * n + ((i + 1) % n);
        if (j > 0) faces.push(p, p + n, q);
        if (j < m - 1) faces.push(q, p + n, q + n);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return { geo, h };
}

function surfRental(kit: Kit, style: number) {
  const compact = globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;
  const { geo, h } = surfShape(style, compact);
  const map = painted(kit, 512, 2048, (c) => {
    const base = ["#104352", "#fa693d", "#edc485"][style];
    const g = c.createLinearGradient(0, 0, 0, 2048);
    g.addColorStop(0, cream);
    g.addColorStop(0.26, base);
    g.addColorStop(1, ["#10b6ae", "#7a1e2c", "#814527"][style]);
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 2048);
    for (let i = 0; i < 240; i++) {
      c.strokeStyle = i % 2 ? "#ffffff19" : "#24130019";
      c.beginPath();
      for (let j = 0; j <= 64; j++)
        c.lineTo(i * 2.15 + 1.6 * Math.sin(i * 3 + j * 0.26), 32 * j);
      c.stroke();
    }
    for (let i = 0; i < 7; i++) {
      c.fillStyle = [cream, "#012a36", "#ffb043", "#009788"][i % 4];
      const y = 1130 + i * 66;
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(256, y - 130 + style * 115);
      c.lineTo(512, y - 190 + style * 190);
      c.lineTo(512, y - 141 + style * 190);
      c.lineTo(256, y - 81 + style * 115);
      c.lineTo(0, y + 49);
      c.fill();
    }
    c.fillStyle = "#54291e";
    c.fillRect(249, 0, 14, 2048);
    c.fillStyle = cream;
    c.fillRect(253, 0, 6, 2048);
    c.fillStyle = "#102e38";
    c.beginPath();
    c.arc(256, 584, 135, 0, Math.PI * 2);
    c.fill();
    sun(c, 256, 602, 100);
    c.font = "bold 38px Georgia";
    c.textAlign = "center";
    c.fillStyle = cream;
    c.fillText(["TIDELINE", "REEF RUN", "MAHÉ"][style], 256, 786);
    for (let i = 0; i < 11; i++) {
      c.fillStyle = "#162630dc";
      c.fillRect(184, 1580 + i * 28, 144, 21);
    }
  });
  const material = kit.track(
    new T.MeshStandardMaterial({ map, roughness: 0.24, metalness: 0.08 }),
  );
  const sites: Transform[] = [];
  for (const { z } of shops) {
    if (
      (style === 2 && z !== 14 && z !== -25) ||
      (style === 1 && z === -25) ||
      (style === 0 && z === -12)
    )
      continue;
    const sign = style === 2 && z === 14 ? -1 : 1;
    const turn = Math.PI / 2 + 0.065 * (style - 1),
      tilt = -0.164;
    const e = new T.Euler(tilt, turn, 0, "YXZ").reorder("XYZ");
    sites.push({
      position: [
        -11.035,
        h * 0.5 - 0.035,
        z + sign * (style === 1 || (z === -25 && style === 2) ? 1.98 : 1.28),
      ],
      rotation: [e.x, e.y, e.z],
    });
  }
  const board = kit.instances(kit.track(geo), material, sites, true, true);
  board.name = "Shore / Surf " + style;
  kit.targets.push({ parts: [board], kind: "timber" });
}

export function beachShops(
  kit: Kit,
  props: Props,
  life: Life,
  heading: number,
  wood: T.MeshStandardMaterial,
) {
  const stock = new Map<PropKind, PropItem[]>();
  const shelves: Transform[] = [],
    tops: Transform[] = [],
    slats: Transform[] = [];
  const timber = (
    name: string,
    size: [number, number, number],
    sites: Transform[],
  ) => {
    const geo = kit.track(
      projectUv(new RoundedBoxGeometry(...size, 1, 0.009), 1),
    );
    const mesh = kit.instances(geo, wood, sites, true, true);
    mesh.name = "Shore / " + name;
    mesh.userData.looseCargo = true;
    for (let i = 0; i < sites.length; i++)
      mesh.setColorAt(
        i,
        new T.Color().setScalar(0.9 + 0.095 * Math.sin(i * 42)),
      );
    kit.targets.push({ parts: [mesh], kind: "timber" });
    return mesh;
  };
  for (const shop of shops) {
    const { z, goods } = shop;
    fascia(kit, shop);
    if (z === -25 || z === 14) pennant(kit, life, shop, heading);
    // Keeping supports in the initial scene lets cargo physics release the
    // correct bottles even when a shelf breaks before the GLB is loaded.
    for (let k = 0; k < 3; k++) {
      shelves.push({ position: [-15.06, 1.66 + 0.48 * k, z] });
      tops.push({ position: [-12.36, 1.55, z + (k - 1) * 1.32] });
    }
    for (let i = 0; i < 27; i++)
      slats.push({ position: [-12.52, 1.173, z + (i - 13) * 0.146] });
    for (let row = 0; row < 4; row++) {
      const front = row === 3,
        count = front ? 9 : 10;
      for (let i = 0; i < count; i++) {
        const key = row * count + i;
        const kind = goods[(key + row * 2 + Math.floor(i / 4)) % goods.length];
        const info = props.get(kind);
        const scale = Math.min(
          0.31 / Math.max(info.size[0], info.size[2]),
          (front ? 1.73 : 1.52) + 0.12 * Math.sin(key * 5),
          0.423 / info.size[1],
        );
        const floor = front ? 1.595 : 1.7 + 0.48 * row;
        const bottom = Math.min(
          ...info.parts.map((part) => part.geometry.boundingBox!.min.y),
        );
        const items = stock.get(kind) ?? [];
        items.push({
          position: [
            front
              ? Math.abs(i - 4) >= 3
                ? -12.235
                : -12.3 + 0.075 * Math.cos(i * 4)
              : -15.02,
            floor - bottom * scale,
            z + (i - (count - 1) / 2) * (front ? 0.428 : 0.346),
          ],
          scale: [scale, scale, scale],
          rotation: [0, 1.57 + 0.47 * Math.sin(i * 27 + row), 0],
          variant: key + row + Math.floor(i / 3),
        });
        stock.set(kind, items);
      }
    }
  }
  timber("Back shelf", [0.42, 0.08, 3.53], shelves);
  timber("Countertop", [0.57, 0.09, 1.315], tops);
  const facing = timber("Counter slat", [0.14, 0.664, 0.14], slats);
  // The face boards are cladding. Their removal must not release the bar above.
  facing.userData.looseCargo = false;
  facing.userData.walkThrough = true;
  for (let i = 0; i < slats.length; i++)
    facing.setColorAt(
      i,
      new T.Color(i % 6 ? shops[Math.floor(i / 27)].ink : cream).lerp(
        new T.Color(cream),
        0.13,
      ),
    );
  // Short ground stakes cradle the boards. Keep the centre stairs clear.
  const rack: Transform[] = [],
    rests: Transform[] = [];
  for (const { z } of shops)
    for (const side of z === 14 ? [1, -1] : [1]) {
      for (const d of [1.12, 2.14])
        rack.push({ position: [-11.26, 0.62, z + d * side] });
      rests.push({ position: [-11.17, 1.19, z + side * 1.63] });
    }
  timber("Board stand", [0.09, 1.24, 0.088], rack);
  timber("Board rest", [0.095, 0.092, 1.18], rests);
  for (const [kind, items] of stock) {
    const parts = props.place(kind, items, { hit: true, shadow: true });
    for (const part of parts) part.name = "Shore / " + kind;
  }
  for (let i = 0; i < 3; i++) surfRental(kit, i);
}
