import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { SetDress } from "./expedition";
type Light = (
  color: number,
  x: number,
  y: number,
  z: number,
  power: number,
  reach: number,
) => T.PointLight;

function enclosure(s: SetDress, brick: T.Material) {
  const { box } = s;
  box(brick, 4, -0.01, -35, 32, 0.05, 12);
  for (const side of [-1, 1])
    box(brick, 4, 4, side === 1 ? 10.3 : -31, 36, 9, 0.48);
  box(brick, 8.6, 7.5, -10, 40, 0.35, 44);
}
export function ward(s: SetDress, light: Light) {
  const { kit, box, put, photo, mat, label, rand } = s;
  const plaster = photo("painted_plaster_wall", 0xd3cfc6),
    tile = photo("tiled_floor_001", 0x79a69d),
    metal = photo("green_metal_rust", 0x9ca99e);
  const steel = mat(0x687775, 0.34, 0.72),
    rubber = mat(0x171b1e),
    red = mat(0x923120);
  const cloth = photo("fabric_pattern_07", 0xaebbaa);
  enclosure(s, plaster);
  const pane = new T.PlaneGeometry(1.13, 0.91),
    windows = [];
  const glass = kit.track(
    new T.MeshStandardMaterial({
      color: 0x9cc8c7,
      metalness: 0.26,
      roughness: 0.21,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  );
  const exit = mat(0x71170e);
  exit.emissive.set(0xff1406);
  exit.emissiveIntensity = 2;
  const gurney = new RoundedBoxGeometry(1, 1, 1, 2, 0.095);
  const wheel = new T.CylinderGeometry(0.098, 0.098, 0.063, 14).rotateZ(
    Math.PI / 2,
  );
  const pipe = new T.CylinderGeometry(0.08, 0.08, 39, 12).rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const x = side * 9.85,
      yaw = (-side * Math.PI) / 2;
    box(metal, x + side * 2.7, 3, -10, 0.18, 6, 42);
    box(tile, x, 0.63, -10, 0.38, 1.26, 41);
    box(plaster, x, 4.8, -10, 0.38, 5.16, 41);
    for (const y of [0.15, 1.18, 2.24, 3.8])
      box(steel, x - side * 0.21, y, -10, 0.11, 0.08, 41);
    for (let j = 0; j < 4; j++)
      put(pipe, j === 1 ? red : steel, [
        side * (6 + j * 0.29),
        5.88 + j * 0.08,
        -10,
      ]);
    for (let i = 0; i < 10; i++) {
      const z = 8 - i * 4;
      if ([-16, -20, side < 0 ? -12 : -24].includes(z)) {
        box(tile, x, 1.74, z + 1.15, 0.38, 1.02, 4);
        continue;
      }
      box(plaster, x, 1.78, z, 0.4, 1.23, 1.69);
      box(metal, x - side * 0.23, 1.26, z, 0.11, 2.52, 1.42);
      box(steel, x - side * 0.31, 1.05, z + 0.52, 0.12, 0.068, 0.245);
      box(rubber, x - side * 0.3, 1.83, z, 0.07, 0.37, 0.67);
      box(exit, x - side * 0.25, 2.91, z, 0.16, 0.11, 0.35);
      label(
        "B - " + (101 + i),
        "#f6f7d8",
        "#27454b",
        [x - side * 0.32, 2.34, z],
        yaw,
        1.2,
      );
      for (const dz of [1.435, 2.565])
        windows.push({
          position: [x, 1.746, z + dz] as [number, number, number],
          rotation: [0, yaw, 0] as [number, number, number],
        });
      box(steel, x, 1.74, z + 2, 0.16, 1, 0.047);
      for (let k = 0; k < 8; k++)
        box(steel, x + side * 0.37, 1.4 + k * 0.11, z + 2, 0.07, 0.029, 2.27);
    }
    for (const z of [-25, -15, -9.5, 3, 7]) {
      const bx = side * (8.4 + rand() * 0.32);
      box(steel, bx, 0.67, z, 0.94, 0.11, 2.12);
      put(gurney, cloth, [bx, 0.81, z], [0.91, 0.22, 2.04]);
      put(
        gurney,
        plaster,
        [bx, 0.98, z - 0.69],
        [0.69, 0.16, 0.44],
        [0.12, 0.16, 0],
      );
      for (const dx of [-0.42, 0.42]) {
        for (const dz of [-0.84, 0.84]) {
          box(steel, bx + dx, 0.61, z + dz, 0.052, 1, 0.052);
          put(wheel, rubber, [bx + dx, 0.11, z + dz]);
        }
        box(steel, bx + dx, 1.1, z, 0.05, 0.05, 1.73);
        box(steel, bx + dx, 0.36, z, 0.051, 0.056, 1.78);
      }
      box(steel, bx, 0.42, z, 0.73, 0.053, 1.7);
      box(steel, bx - 0.4, 1.59, z - 0.85, 0.024, 1.38, 0.024);
      box(steel, bx - 0.4, 2.25, z - 0.85, 0.43, 0.018, 0.018);
      put(gurney, cloth, [bx - 0.25, 2.06, z - 0.85], [0.16, 0.27, 0.08]);
    }
  }
  // Hospital service rails, porcelain insulators and return-air louvres.
  const teal = mat(0x275958);
  const duct = photo("metal_plate", 0x67807c);
  for (const side of [-1, 1]) {
    const x = side * 9.56;
    box(teal, x, 3.33, -10, 0.16, 0.41, 40.5);
    for (let i = 0; i < 10; i++) {
      const z = 8 - i * 4;
      box(steel, x, 4.39, z, 0.22, 0.59, 2.14);
      box(rubber, x - side * 0.115, 4.39, z, 0.026, 0.55, 2.06);
      for (let j = -3; j <= 3; j++)
        box(duct, x - side * 0.15, 4.39 + 0.071 * j, z, 0.073, 0.032, 2);
      for (const dz of [-0.89, 0.89]) {
        box(steel, x - side * 0.12, 5.41, z + dz, 0.14, 1.53, 0.1);
        box(steel, side * 3.67, 6.5, z + dz, 0.095, 1.68, 0.095);
        box(steel, side * 6.66, 5.67, z + dz, 5.98, 0.13, 0.097);
      }
    }
    box(duct, side * 2.35, 5.69, -11, 0.79, 0.63, 37.5);
    for (let j = 0; j < 19; j++)
      box(steel, side * 2.35, 5.69, 7 - j * 2, 0.86, 0.72, 0.065);
    const drape = new T.PlaneGeometry(1, 1, 64, 5),
      pos = drape.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i),
        v = pos.getY(i);
      pos.setXYZ(
        i,
        u * 1.7,
        (v + 0.5) * 1.95 + 0.043 * Math.sin(16 * u),
        0.065 * Math.sin(u * 48) + 0.09 * (0.5 - v) * Math.sin(7 * u),
      );
    }
    drape.computeVertexNormals();
    const sheet = photo("fabric_pattern_07", 0x54a497);
    sheet.side = T.DoubleSide;
    for (const z of [5.1, -12.58, -21.5]) {
      const bx = side * 8.46;
      box(steel, bx, 2.23, z, 1.93, 0.044, 0.044);
      for (const dx of [-0.89, 0.89]) {
        box(steel, bx + dx, 1.13, z, 0.045, 2.21, 0.045);
        box(steel, bx + dx, 0.12, z, 0.051, 0.056, 0.89);
        for (const dz of [-0.39, 0.39])
          put(wheel, rubber, [bx + dx, 0.1, z + dz]);
      }
      put(drape, sheet, [bx, 0.25, z]);
    }
    const rear = side * 7.94;
    box(metal, rear, 1.58, 9.97, 2.85, 3.16, 0.19);
    for (const dx of [-0.64, 0.64]) {
      box(teal, rear + dx, 1.54, 9.844, 1.25, 3.07, 0.08);
      box(rubber, rear + dx, 1.918, 9.78, 0.76, 0.56, 0.05);
      box(steel, rear + dx, 1.172, 9.71, 1.04, 0.08, 0.14);
    }
    box(exit, rear, 3.5, 9.89, 1.22, 0.39, 0.39);
    label(
      side < 0 ? "SORTIE  01" : "SORTIE  02",
      "#e4f6e8",
      "#983b28",
      [rear, 3.5, 9.683],
      Math.PI,
      1.17,
    );
  }
  const panes = kit.instances(pane, glass, windows, true, false);
  panes.name = "Isolation windows";
  kit.targets.push({ parts: [panes], kind: "pane" });
  const lit = mat(0xb3d9d4),
    fault = mat(0x607a79);
  for (const m of [lit, fault]) {
    m.emissive.set(0xaefffd);
    m.emissiveIntensity = 2.2;
  }
  for (let i = 0; i < 11; i++) {
    const z = 7.24 - i * 3.68;
    box(plaster, 0, 6.45, z, 20, 0.65, 0.38);
    for (const x of [-4, 0, 4]) {
      for (const dx of [-0.65, 0.65])
        box(steel, x + dx, 5.92, z, 0.026, 1.22, 0.026);
      box(steel, x, 5.21, z, 2.16, 0.17, 0.47);
      for (const dz of [-0.13, 0.13])
        box(
          x === 0 && i % 2 === 0 ? fault : rand() > 0.42 ? lit : rubber,
          x,
          5.109,
          z + dz,
          1.97,
          0.055,
          0.075,
        );
    }
  }
  label(
    "← URGENCES    +    ISOLEMENT →",
    "#f4f2dc",
    "#184343",
    [0, 4.25, -8],
    0,
    6,
  );
  box(steel, 0, 4.25, -8.066, 6.12, 1.14, 0.12);
  for (const x of [-2.7, 2.7]) box(steel, x, 6, -8, 0.033, 2.7, 0.03);
  const failing = light(0xadfff2, 0, 4.85, 0.85, 72, 11);
  light(0xff2811, -7, 2, -7, 25, 9);
  light(0x94daca, 6.6, 3.3, 3.2, 30, 9);
  light(0x99dbee, 3, 4, -17, 69, 13);
  let next = 0,
    end = 0;
  kit.updates.push((now) => {
    if (now > next) {
      next = now + 3200 + rand() * 5700;
      end = now + 900;
    }
    const power =
      now < end
        ? Math.sin(now * 0.096) + Math.cos(now * 0.057) > 0.12
          ? 0.04
          : 0.82
        : 1;
    fault.emissiveIntensity = power * 2.8;
    failing.intensity = 72 * power;
  });
}

export function ossuary(s: SetDress, light: Light) {
  const { kit, box, put, photo, mat, label, rand } = s;
  const chalk = photo("sandstone_cracks", 0xafa187),
    brick = photo("brick_wall_001", 0x8b8076);
  const bone = mat(0xc8ad85),
    dark = mat(0x170f0b),
    iron = mat(0x453531, 0.47, 0.56);
  enclosure(s, brick);
  const arch = new T.TorusGeometry(3.1, 0.32, 9, 38, Math.PI);
  const skull = new T.SphereGeometry(1, 12, 9),
    socket = new T.SphereGeometry(1, 7, 5),
    jaw = new RoundedBoxGeometry(1, 1, 1, 1, 0.2);
  const femur = new T.CylinderGeometry(0.039, 0.032, 0.47, 7).rotateX(
    Math.PI / 2,
  );
  const newCandle = new T.CylinderGeometry(0.87, 1, 1, 9);
  const candle = mat(0xc08d45),
    flame = mat(0xffc15c);
  flame.emissive.set(0xff8114);
  flame.emissiveIntensity = 5;
  for (const side of [-1, 1]) {
    const x = side * 10.1;
    box(brick, x, 3, -10, 0.35, 6.4, 42);
    for (const y of [0.35, 1.35, 2.37, 3.35]) {
      box(chalk, x - side * 0.3, y, -10, 0.55, 0.19, 41);
      for (let i = 0; i < 125; i++) {
        const z = 9.6 - i * 0.321 + (rand() - 0.5) * 0.045;
        const h = y + 0.25 + rand() * 0.054,
          yaw = (-side * Math.PI) / 2;
        const cx = x - side * (0.48 + rand() * 0.061);
        // Recesses for the wall displays. Keep bones and shelf faces out of the glass.
        if (
          y > 1 &&
          y < 3.4 &&
          (Math.abs(z + 17) < 2.62 || Math.abs(z + (side < 0 ? 11 : 23)) < 2.66)
        )
          continue;
        if (rand() > 0.21) {
          put(
            skull,
            bone,
            [cx, h, z],
            [0.14, 0.136, 0.112],
            [rand() * 0.35, 0, rand() * 0.19],
          );
          put(
            jaw,
            bone,
            [cx - side * 0.069, h - 0.078, z],
            [0.114, 0.106, 0.161],
          );
          for (const d of [-0.046, 0.046]) {
            put(
              socket,
              dark,
              [cx - side * 0.126, h - 0.011, z + d],
              [0.02, 0.042, 0.037],
            );
            for (let j = 0; j < 2; j++)
              put(
                jaw,
                bone,
                [cx - side * 0.13, h - 0.13, z + d + j * 0.024 - 0.012],
                [0.035, 0.037, 0.019],
              );
          }
          put(
            socket,
            dark,
            [cx - side * 0.14, h - 0.063, z],
            [0.012, 0.025, 0.014],
          );
        } else {
          for (let k = 0; k < 4; k++)
            put(
              femur,
              bone,
              [cx, h - 0.096 + k * 0.057, z],
              [1, 1, 0.75],
              [rand() * 0.35, 0.27, 0],
            );
        }
        for (let j = 0; j < 7; j++) {
          const by = y + 0.46 + Math.floor(j / 3) * 0.14 + rand() * 0.062,
            bz = z + ((j % 3) - 1) * 0.103 + rand() * 0.042;
          put(
            femur,
            bone,
            [x - side * 0.37, by, bz],
            [1, 1, 1],
            [rand() * 0.13, yaw, 0.12],
          );
          put(
            socket,
            bone,
            [x - side * (0.587 + rand() * 0.041), by, bz],
            [0.059, 0.063, 0.058],
          );
        }
      }
    }
    for (let i = 0; i < 10; i++) {
      const z = 8 - i * 4.05;
      if (Math.abs(z + 17) < 3.05 || Math.abs(z + (side < 0 ? 11 : 23)) < 3.12)
        continue;
      box(chalk, x - side * 0.53, 2.32, z, 0.88, 4.64, 0.77);
      box(chalk, x - side * 0.53, 4.45, z, 1.2, 0.35, 1.1);
      box(chalk, x - side * 0.78, 1.23, z, 1.25, 0.25, 1.14);
      for (let j = 0; j < 5; j++) {
        const h = 0.14 + rand() * 0.22;
        put(
          newCandle,
          candle,
          [x - side * 1.28, 1.35 + h / 2, z + (j - 2) * 0.19],
          [0.06, h, 0.06],
        );
        put(
          socket,
          flame,
          [x - side * 1.28, 1.38 + h, z + (j - 2) * 0.19],
          [0.02, 0.066, 0.02],
        );
      }
      for (const y of [4.1, 4.28]) box(iron, side * 9, y, z, 0.16, 0.11, 4.1);
    }
  }
  for (const x of [-6.4, 0, 6.4]) {
    const vault = new T.CylinderGeometry(
      3.1,
      3.1,
      30,
      36,
      1,
      true,
      -Math.PI / 2,
      Math.PI,
    ).rotateX(-Math.PI / 2);
    // Half cylinder open below. The visible faces point into the passage.
    const lining = brick.clone();
    lining.side = T.DoubleSide;
    kit.track(lining);
    put(vault, lining, [x, 4.2, -10]);
    for (let i = 0; i < 8; i++) put(arch, chalk, [x, 4.16, 5 - i * 4]);
  }
  for (const x of [-3.2, 3.2]) {
    box(chalk, x, 4.19, -9, 0.7, 0.51, 28);
    {
      const z = -23;
      box(chalk, x, 2.04, z, 0.59, 4.15, 0.62);
      box(chalk, x, 3.95, z, 0.91, 0.32, 0.94);
    }
  }
  label(
    "ARRÊTE !  C’EST ICI L’EMPIRE DE LA MORT",
    "#c8b58c",
    "#25211c",
    [0, 4.14, -7],
    0,
    6,
  );
  box(iron, 0, 4.14, -7.07, 6.14, 1.12, 0.13);
  for (const x of [-2.6, 2.6]) box(iron, x, 5.22, -7, 0.038, 1.26, 0.038);
  // Spring the arches from a pair of transitional galleries at the ends.
  for (const z of [-24.95, 5.02]) {
    box(chalk, 0, 7.14, z, 19.65, 0.53, 0.77);
    // Transfer the loads over the entrance lanes to the outer piers.
    if (z > 0) box(chalk, 0, 4.23, z, 15.51, 0.52, 0.73);
    for (const x of [-7.65, 7.65]) {
      box(chalk, x, 3.54, z, 0.51, 7.08, 0.61);
      for (const y of [0.42, 6.69]) box(chalk, x, y, z, 0.92, 0.72, 0.92);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 7.91;
    const gold = mat(0xb78a47, 0.4, 0.59);
    box(chalk, x, 3.41, 9.76, 3.15, 6.81, 0.48);
    box(dark, x, 2.38, 9.496, 2.54, 4.76, 0.08);
    for (let i = -5; i <= 5; i++) {
      box(iron, x + i * 0.226, 2.39, 9.426, 0.043, 4.77, 0.061);
      box(gold, x + i * 0.226, 3.93, 9.382, 0.102, 0.107, 0.041);
    }
    for (const y of [0.47, 1.68, 3.93, 4.6])
      box(iron, x, y, 9.39, 2.59, 0.094, 0.084);
    label(
      side < 0 ? "GALERIE  •  1786" : "RUE DE LA TOMBE",
      "#d1b987",
      "#292622",
      [x, 5.1, 9.49],
      Math.PI,
      2.57,
    );
    for (let i = 0; i < 5; i++) {
      const dx = x + (i - 2) * 0.21,
        h = 0.22 + 0.22 * rand();
      put(newCandle, candle, [dx, h / 2, 9.17], [0.065, h, 0.065]);
      put(socket, flame, [dx, h + 0.03, 9.17], [0.018, 0.067, 0.018]);
    }
  }
  const lamps = [
    light(0xffa65e, -7.6, 2, 4, 38, 12),
    light(0xffae54, 7.6, 2, -4, 45, 12),
    light(0xf76629, -6.7, 2, -16, 48, 13),
  ];
  kit.updates.push((now) => {
    const pulse = Math.sin(now * 0.009) * 0.05 + Math.cos(now * 0.031) * 0.03;
    flame.emissiveIntensity = 5 + 9 * pulse;
    lamps.forEach(
      (l, i) => (l.intensity = 45 * (1 + pulse * Math.sin(i + now * 0.003))),
    );
  });
}
