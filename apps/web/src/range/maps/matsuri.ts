import { glazeSurface } from "../glazing";
import { surface, relief } from "./surfaces";
import { shirakawa } from "./shirakawa";
import * as section from "../sections";
import { exterior } from "./exteriors";
import { fittedPart, roof as roofStock } from "../architecture";
import { joinery } from "../joinery";
import { uniteParts } from "../fracture";
import { beforeRemoval } from "../breakables";
import { gilding } from "./sculpture";
import * as T from "three";
import { gateCraft, petalStorm } from "./sakura";
import { createWind } from "../wind";
import { createLife } from "../life";
import { createTrees, type TreeItem } from "../trees";
import type { SetDress } from "./expedition";
import { distant, type HorizonLight, type Hardware } from "./horizons";

import { valley } from "./shrineValley";
export function festival(
  s: SetDress,
  fill: HorizonLight,
  device: Hardware,
  options: import("../kit").RangeOptions,
  reflection: import("../floor").FloorReflection,
) {
  const { kit, mat, put, box, rand } = s;
  gilding(s, options);
  valley(s);
  const wash = shirakawa(s, reflection);
  const red = mat(0xc13213, 0.37),
    gold = mat(0xffbf55, 0.3, 0.67),
    coal = mat(0x171421, 0.55, 0.24);
  const timber = s.photo("lacquered_cherry_wood", 0x903626),
    stone = s.photo("sandstone_cracks", 0x817573);
  const ashlar = kit.track(surface(options, "ashlar", 0.24));
  const banks = relief(wash(mat(0xb7a798)), ashlar, 0.018);
  // Return the banks across both ends, including the pagoda approaches.
  for (const z of [-47.9, 27.3]) box(banks, 0, -0.32, z, 31.1, 1.4, 24);
  const tile = s.photo("kawara", 0x607a93, 4);
  tile.side = T.DoubleSide;
  const bronze = mat(0x9a7046, 0.37, 0.65);
  const newBeam = joinery("lintel", 1, 1, 1, 1).rotateY(Math.PI / 2),
    roof = roofStock("hip"),
    shaft = fittedPart("shrine");
  const cylinder = (
    m: T.Material,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
  ) => put(shaft, m, [x, y, z], [r, h, r]);
  const paper = kit.track(
    new T.MeshStandardMaterial({
      color: 0xff7833,
      emissive: 0xff4510,
      emissiveIntensity: 2.6,
      roughness: 0.87,
    }),
  );
  const silk = kit.track(
    new T.MeshStandardMaterial({
      color: 0xffce84,
      emissive: 0xff912e,
      emissiveIntensity: 2,
    }),
  );
  const bulb = new T.SphereGeometry(1, 14, 10);
  // Every fitting shares one slot across shell, caps, ribs and tassel.
  const lanterns: [number, number, number][][] = [[], []];
  const lampLoss = [0, 0, 0];
  // Retaining walls, vermilion rails and spaced stone lantern plinths.
  for (const d of [-1, 1]) {
    box(stone, 10.22 * d, 0.01, -10.3, 0.46, 0.22, 42);
    for (const [start, end] of [
      [-31.3, -22.94],
      [-21.06, 4.31],
      [6.19, 10.7],
    ]) {
      const bays = Math.ceil((end - start) / 2.5);
      for (const y of [0.34, 0.65])
        box(
          y > 0.5 ? coal : red,
          10.24 * d,
          y,
          (start + end) / 2,
          0.086,
          0.068,
          end - start,
        );
      for (let j = 0; j <= bays; j++) {
        const z = start + ((end - start) * j) / bays;
        cylinder(coal, d * 10.24, 0.42, z, 0.078, 0.68);
        cylinder(gold, d * 10.24, 0.78, z, 0.087, 0.05);
      }
    }
    for (const z of [1, -9, -18, -26]) {
      box(stone, d * 8.46, 0.22, z, 0.83, 0.44, 0.83);
      cylinder(stone, d * 8.46, 0.74, z, 0.22, 0.77);
      box(stone, d * 8.46, 1.18, z, 0.74, 0.17, 0.74);
      box(silk, d * 8.46, 1.54, z, 0.45, 0.58, 0.45);
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          box(coal, d * 8.46 + a * 0.24, 1.54, z + b * 0.24, 0.06, 0.65, 0.06);
      put(roof, coal, [d * 8.46, 1.82, z], [0.64, 0.72, 0.64]);
      cylinder(gold, d * 8.46, 2.34, z, 0.081, 0.21);
    }
  }
  for (const z of [8.8, -3.78, -15.8, -27.9]) {
    for (const d of [-1, 1]) {
      const x = 8.95 * d;
      cylinder(red, x, 4.27, z, 0.446, 8.48);
      cylinder(coal, x, 0.82, z, 0.51, 1.64);
      for (const y of [1.64, 6.86, 8.17]) cylinder(gold, x, y, z, 0.49, 0.115);
      box(coal, x, 8.38, z, 1.34, 0.33, 1.35);
    }
    put(newBeam, red, [0, 6.67, z], [20.5, 0.44, 0.61]);
    put(newBeam, red, [0, 8.51, z], [21, 0.58, 1.06]);
    box(coal, 0, 8.92, z, 21.4, 0.33, 1.37);
    for (const d of [-1, 1]) {
      put(
        newBeam,
        coal,
        [d * 11.35, 9.17, z],
        [2, 0.36, 1.37],
        [0, 0, d * 0.27],
      );
      put(
        newBeam,
        gold,
        [d * 11.28, 8.92, z],
        [2, 0.09, 1.38],
        [0, 0, d * 0.27],
      );
    }
    box(gold, 0, 7.54, z, 1.64, 1.95, 0.49);
    box(coal, 0, 7.54, z + 0.26, 1.49, 1.8, 0.12);
    for (let i = -7; i <= 7; i++) {
      const x = i * 1.055,
        y = 5.03 + 0.013 * i * i;
      cylinder(coal, x, (6.48 + y) / 2, z, 0.018, 6.48 - y);
      lanterns[i % 3 === 0 ? 0 : 1].push([x, y, z]);
    }
  }
  const r = 0.29,
    rib = kit.track(new T.TorusGeometry(1, 0.023, 4, 16).rotateX(Math.PI / 2));
  lanterns.forEach((at, index) => {
    const parts: T.InstancedMesh[] = [];
    const mount = (
      g: T.BufferGeometry,
      m: T.Material,
      height: number,
      radius: number,
      length: number,
    ) => {
      const mesh = kit.track(
        kit.instances(
          g,
          m,
          at.map(([x, y, z]) => ({
            position: [x, y + height, z],
            scale: [radius, length, radius],
          })),
          true,
          false,
        ),
      );
      mesh.userData.walkThrough = true;
      mesh.userData.assembly = true;
      parts.push(mesh);
    };
    mount(bulb, index ? paper : silk, 0, r, 1.34 * r);
    for (const d of [-1, 1]) {
      mount(shaft, coal, d * r * 1.26, 0.47 * r, 0.23 * r);
      mount(shaft, gold, d * r * 1.11, 0.58 * r, 0.079 * r);
    }
    for (let i = -3; i <= 3; i++)
      mount(rib, bronze, i * 0.295 * r, r * Math.sqrt(1 - (i * 0.22) ** 2), r);
    mount(shaft, red, -1.75 * r, 0.075 * r, 0.83 * r);
    Object.assign(parts[0].userData, {
      strength: 1,
      cardboard: true,
      impact: "wood",
    });
    uniteParts(parts);
    beforeRemoval.set(parts[0], (slot) => {
      const [x, , z] = at[slot];
      if (Math.abs(z + 3.78) < 0.1) lampLoss[x > 0 ? 0 : 1]++;
      if (Math.abs(z + 15.8) < 0.1) lampLoss[2]++;
      at[slot] = at[at.length - 1];
      at.pop();
    });
  });
  for (const [x, z, k] of [
    [18, -52, 1.83],
    [-26, -34, 1.58],
    [29, 5, 1.24],
    [-27.6, 25, 1.21],
    [11, 28, 1.77],
  ]) {
    box(banks, x, 1.6, z, 12 * k, 3.2, 12 * k);
    for (let i = 0; i < 5; i++) {
      const y = 3.2 + i * 3.1 * k,
        r = (6.3 - i * 0.64) * k;
      box(timber, x, y + 1.4 * k, z, 1.38 * r, 2.8 * k, 1.38 * r);
      for (const d of [-1, 1]) {
        box(silk, x, y + 1.25 * k, z + d * 0.7 * r, 1.16 * r, 1.29 * k, 0.083);
        box(silk, x + d * 0.7 * r, y + 1.25 * k, z, 0.083, 1.29 * k, 1.16 * r);
        for (let j = -5; j <= 5; j++) {
          box(
            red,
            x + j * 0.122 * r,
            y + 1.31 * k,
            z + d * 0.72 * r,
            0.13 * k,
            2.32 * k,
            0.14 * k,
          );
          box(
            red,
            x + d * 0.72 * r,
            y + 1.31 * k,
            z + j * 0.122 * r,
            0.14 * k,
            2.32 * k,
            0.13 * k,
          );
        }
      }
      for (const d of [-1, 1]) {
        for (const rise of [0, 0.28]) {
          box(
            coal,
            x,
            y + (2.19 + rise) * k,
            z + d * r * 0.81,
            1.76 * r,
            0.14 * k,
            0.23 * k,
          );
          box(
            gold,
            x + d * r * 0.81,
            y + (2.18 + rise) * k,
            z,
            0.18 * k,
            0.07 * k,
            1.76 * r,
          );
        }
        for (const dir of [-1, 1]) {
          put(
            bulb,
            paper,
            [x + d * 0.94 * r, y + 2.36 * k, z + dir * 0.94 * r],
            [0.18 * k, 0.29 * k, 0.18 * k],
          );
          cylinder(
            gold,
            x + d * 0.94 * r,
            y + 2.7 * k,
            z + dir * 0.94 * r,
            0.056 * k,
            0.48 * k,
          );
        }
      }
      put(roof, tile, [x, y + 2.42 * k, z], [r, 3.36 * k, r]);
      for (const d of [-1, 1])
        box(gold, x, y + 2.4 * k, z + d * r, r * 1.84, 0.086 * k, 0.1);
    }
    cylinder(gold, x, 3.2 + 18.19 * k, z, 0.079 * k, 5.5 * k);
    for (let j = 0; j < 10; j++)
      cylinder(
        bronze,
        x,
        3.2 + (17.95 + j * 0.23) * k,
        z,
        k * (0.61 - j * 0.046),
        0.094 * k,
      );
  }
  // Keep the projecting roof tiles and inset cedar screens on separate
  // materials. Share the shrine's texture maps but use the baked metre UVs.
  const finish = (source: T.MeshStandardMaterial) => {
    const m = kit.track(source.clone());
    m.color.setHex(0xffffff);
    return m;
  };
  const washi = s.photo("painted_plaster_wall", 0xffd5a5, 0.68);
  Object.assign(washi, {
    transparent: true,
    opacity: 0.31,
    depthWrite: false,
    roughness: 0.89,
  });
  const glass = mat(0x84a4b9, 0.085, 0.38);
  Object.assign(glass, {
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    envMapIntensity: 1.55,
  });
  glazeSurface(glass);
  const street = s.photo("cobblestone_floor_04", 0xe7d2bb, 0.37);
  street.roughness = 0.54;
  // Pools beneath the lantern brackets on the front street. The light falls
  // off across the paving and is modulated by the cobblestone albedo.
  street.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 lanePos;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n lanePos=position;",
      );
    shader.fragmentShader =
      "varying vec3 lanePos;\n" +
      shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `
      #include <emissivemap_fragment>
      vec2 q=vec2(abs(lanePos.x)-16.22,abs(mod(lanePos.z+6.,8.)-4.)-2.52);
      totalEmissiveRadiance+=vec3(.94,.26,.044)*exp(-dot(q,q)*.49)*(.04+diffuseColor.rgb);
    `,
      );
  };
  const cedar = kit.track(surface(options, "cedar", 0.47));
  const waves = kit.track(surface(options, "seigaiha", 0.62));
  const carving = mat(0xffdb94, 0.36, 0.48);
  carving.emissive.setHex(0x482308);
  const reliefBand = relief(mat(0xffffff), waves, 0.009);
  reliefBand.emissive.setHex(0x240b04);
  const crest = mat(0xffefd4, 0.42);
  crest.emissive.setHex(0x441509);
  // Approximate interior bounce in the furniture batch alone. Preserve
  // the baked contact shading in the vertex colours and the cedar grain.
  const interior = relief(mat(0xffffff), cedar, 0.003);
  const finishInterior = interior.onBeforeCompile;
  interior.onBeforeCompile = (shader, renderer) => {
    finishInterior.call(interior, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
       totalEmissiveRadiance += vec3(.51,.32,.19) * vColor.rgb * (.72+.28*transformDirectionByInverseViewMatrix(normal,viewMatrix).y);`,
    );
  };
  interior.customProgramCacheKey = () => "matsuri-room-bounce";
  exterior(kit, options.loadingManager, "lantern-quarter", undefined, {
    Interior: interior,
    Signs: crest,
    Ranma: carving,
    Waves: reliefBand,
    Washi: washi,
    Glazing: glass,
    Street: street,
    Town: s.photo("painted_plaster_wall", 0xdcc4ae, 0.46),
    Kawara: finish(tile),
    Lattice: relief(mat(0xffffff), cedar, 0.014),
    Masonry: relief(wash(mat(0xffffff)), ashlar, 0.018),
  });
  const wind = createWind({ heading: 1.3, strength: 0.26, gustiness: 0.48 });
  kit.updates.push(wind.update);
  const trees = createTrees(kit, {
    seed: 306,
    sakura: true,
    wind,
    sun: new T.Vector3(-0.58, 0.56, -0.88).normalize(),
  });
  const bank = new T.CylinderGeometry(0.87, 1.08, 0.56, 14);
  const cherries: TreeItem[] = [],
    broadleaf: TreeItem[] = [];
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (11.02 + rand() * 0.16);
    const z =
      [7.97, 1.16, -4.82, -12.24, -18.4, -25.5, -30.8][Math.floor(i / 2)] +
      rand() * 0.63;
    put(bank, stone, [x, 0.025, z], [1, 1, 1.32]);
    const green = [2, 5, 8, 11].includes(i);
    (green ? broadleaf : cherries).push({
      at: [x, 0.305, z],
      yaw: rand() * 6.28,
      variant: i % 3,
      detail: i < 4 ? "hero" : "mid",
      lean: [-side * 0.14, 0.026],
      scale: (green ? 1.18 : 0.86) + rand() * 0.22,
      tint: green ? 0xd4eab7 : [0xfffaff, 0xffeff8, 0xffffff][i % 3],
      bloom: green ? 0 : 1,
    });
  }
  trees.place("plane", cherries, { hit: false });
  // Tree wells occupy the side alleys between 8 m plots. Keep both
  // approaches to the canal crossings and their sightlines open.
  const pots: TreeItem[] = [],
    ferns: TreeItem[] = [],
    flowers: TreeItem[] = [],
    beds: TreeItem[] = [];
  for (const side of [-1, 1]) {
    for (const [i, z] of [10, 2, -6, -14, -30].entries()) {
      if (i === 4 && side < 0) continue;
      const x = side * 16.62;
      broadleaf.push({
        at: [x, 0.4, z],
        scale: [0.85, 1.08 + i * 0.065, 0.82],
        variant: i % 3,
        yaw: i * 2.39,
        bloom: 0,
        lean: [-side * 0.13, 0.02],
      });
      beds.push({ at: [x, 0.381, z], scale: 0.68, variant: 1 });
      ferns.push({
        at: [side * 16.15, 0.382, z + 0.54],
        scale: 0.76,
        yaw: i,
        variant: i % 3,
      });
    }
    for (const [i, z] of [6.68, -1.65, -9.6, -17.66, -25.72].entries()) {
      const at = (offset: number): [number, number, number] => [
        side * 16.08,
        0.382,
        z + offset,
      ];
      pots.push({
        at: at(0),
        scale: 0.67 + 0.12 * (i % 3),
        variant: 2,
        yaw: i * 1.6,
      });
      flowers.push({
        at: at(-0.92),
        yaw: (side * Math.PI) / 2,
        scale: 1.13,
        variant: i % 3,
        bloom: 0.93,
      });
      if (i % 2) ferns.push({ at: at(0.81), scale: 0.83, variant: 1 });
    }
    for (const [i, z] of [
      3.16, -2.61, -7.2, -13.66, -19.64, -28.19,
    ].entries()) {
      flowers.push({
        at: [side * 10.094, 0.12, z],
        yaw: (side * Math.PI) / 2,
        variant: i % 3,
        bloom: 1,
      });
    }
  }
  const dress = { hit: false, detail: "mid" as const };
  trees.place("orange", broadleaf, dress);
  trees.place("treePit", beds, dress);
  trees.place("potLaurel", pots, dress);
  trees.place("potFern", ferns, dress);
  trees.place("flowerBox", flowers, dress);
  trees.place(
    "spruce",
    Array.from({ length: 44 }, (_, i) => ({
      at: [(i % 2 ? -1 : 1) * (46 + rand() * 9), 10, 14 - rand() * 64],
      scale: 0.68 + rand() * 1.04,
      variant: i % 2,
      detail: "far" as const,
    })),
    { hit: false },
  );
  const life = createLife(kit, options, { wind, seed: 173 });
  life.soaring("swift", {
    centre: [0, 0, -13],
    radius: 19,
    height: 11,
    count: 7,
  });
  life.insects(
    [
      [-7, 1, 2],
      [7, 1, -7],
      [-7, 1, -16],
    ],
    { kind: "fireflies", count: 11, radius: 2.8, color: 0xffbf54 },
  );
  const storm = petalStorm(s, wind);
  gateCraft(s, wind, gold, timber, coal);
  let lit = true,
    gust = false,
    ring = -100,
    last = 0;
  const lamps = [
    fill(0xff631e, 5, 4, -3.8, 38, 10),
    fill(0xff882f, -5, 4, -3.8, 42, 10),
    fill(0xff8234, 0, 4, -15.8, 68, 13),
  ];
  const bell = distant(
    s,
    section.lathe(
      [
        [0.64, 0],
        [0.64, 0.09],
        [0.57, 0.14],
        [0.52, 0.68],
        [0.46, 0.87],
        [0.31, 0.96],
        [0, 1],
      ].map(([x, y]) => new T.Vector2(x, y)),
      28,
    ),
    bronze,
    -7.95,
    2.01,
    4.3,
  );
  for (const x of [-8.84, -7.06]) box(timber, x, 1.7, 4.3, 0.17, 3.4, 0.22);
  box(coal, -7.95, 3.36, 4.3, 2.23, 0.21, 0.42);
  cylinder(gold, -7.95, 3.1, 4.3, 0.08, 0.42);
  const bead = kit.track(new T.SphereGeometry(0.027, 8, 6));
  const trim = kit.track(new T.TorusGeometry(1, 0.026, 6, 40));
  for (const [y, r] of [
    [0.055, 0.644],
    [0.15, 0.571],
    [0.25, 0.567],
    [0.65, 0.53],
    [0.82, 0.48],
  ]) {
    const rim = new T.Mesh(trim, gold);
    rim.rotation.x = Math.PI / 2;
    rim.scale.setScalar(r);
    rim.position.y = y;
    bell.add(rim);
  }
  const studs = kit.track(new T.InstancedMesh(bead, gold, 72));
  bell.add(studs);
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < 3; j++) {
      const a = (i * Math.PI) / 12,
        r = 0.554 - 0.011 * j;
      studs.setMatrixAt(
        3 * i + j,
        new T.Matrix4().makeTranslation(
          Math.sin(a) * r,
          0.422 + 0.072 * j,
          Math.cos(a) * r,
        ),
      );
    }
  put(roof, tile, [-7.95, 3.51, 4.3], [1.53, 1.2, 0.95]);
  // Glazed kawara discs along the flared front and back edges of the bell house.
  const cap = new T.CylinderGeometry(0.062, 0.062, 0.105, 16).rotateX(
    Math.PI / 2,
  );
  const lip = new T.TorusGeometry(0.051, 0.006, 5, 16);
  const boss = new T.SphereGeometry(0.021, 8, 6);
  for (const side of [-1, 1])
    for (let i = -11; i <= 11; i++) {
      const u = i / 12,
        x = -7.95 + 1.53 * u,
        y = 3.51 + 1.2 * 0.21 * u ** 4;
      put(cap, coal, [x, y, 4.3 + side * 0.95]);
      put(lip, bronze, [x, y, 4.3 + side * 1.004]);
      put(boss, gold, [x, y, 4.3 + side * 1.004]);
    }
  for (const x of [-8.84, -7.06]) {
    for (const y of [0.23, 0.76, 2.4, 3.05])
      box(gold, x, y, 4.3, 0.235, 0.086, 0.275);
    box(stone, x, 0.17, 4.3, 0.49, 0.34, 0.52);
    put(newBeam, red, [x, 3.22, 4.3], [0.32, 0.19, 1.07]);
  }
  s.control(bell, ["RING TEMPLE BELL", "RING TEMPLE BELL"], "bellToll", () => {
    ring = last;
    life.startle(bell.position, 1);
  });
  device(
    "LANTERNS",
    1,
    5.2,
    "relayClack",
    ["DIM LANTERNS", "LIGHT LANTERNS"],
    (on) => (lit = !on),
  );
  device(
    "BLOSSOM",
    -1,
    -1.5,
    "leafRustle",
    ["RELEASE PETALS", "CALM THE WIND"],
    (on) => (gust = on),
  );
  kit.updates.push((now) => {
    const t = now * 0.001,
      dt = Math.min(0.09, t - last);
    last = t;
    storm(gust, dt);
    bell.rotation.z =
      0.12 * Math.sin(9 * (t - ring)) * Math.exp(-1.6 * (t - ring));
    paper.emissiveIntensity = T.MathUtils.damp(
      paper.emissiveIntensity,
      lit ? 2.65 : 0.07,
      4,
      dt,
    );
    silk.emissiveIntensity = paper.emissiveIntensity * 0.75;
    lamps.forEach(
      (l, i) =>
        (l.intensity =
          paper.emissiveIntensity *
          17 *
          Math.max(0, 1 - lampLoss[i] / [7, 8, 15][i])),
    );
  });
  return {
    startle: life.startle,
    struck: (obj: T.Object3D, at: T.Vector3) => life.struck(obj, at),
  };
}
