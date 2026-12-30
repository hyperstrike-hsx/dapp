import { fittedPart } from "../architecture";
import { joinery } from "../joinery";
import { wardPower, alarmBox, shadeChain } from "./switches";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { uniteParts } from "../fracture";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { SetDress } from "./expedition";
export type Light = (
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
    s.put(joinery("panel", 23.8, 9, 0.48, 6), brick, [-1.1, 4, side === 1 ? 10.3 : -31]);
  box(brick, -1.1, 7.5, -10, 23.8, 0.35, 44);
}
export function ward(s: SetDress, light: Light) {
  const { kit, box, put, photo, mat, label, rand } = s;
  const mullion = joinery("steel", 0.23, 5.51, 0.067);
  const plaster = photo("painted_plaster_wall", 0xd3cfc6),
    tile = photo("tiled_floor_001", 0x79a69d),
    metal = photo("green_metal_rust", 0x9ca99e);
  const steel = mat(0x687775, 0.34, 0.72),
    rubber = mat(0x171b1e),
    red = mat(0x923120);
  const cloth = photo("fabric_pattern_07", 0xaebbaa);
  enclosure(s, plaster);
  const curtainWall = kit.instances(
    kit.track(new T.PlaneGeometry(1.96, 4.84)),
    kit.track(
      new T.MeshStandardMaterial({
        color: 0xb9cbd5,
        transparent: true,
        opacity: 0.135,
        metalness: 0.37,
        roughness: 0.08,
        envMapIntensity: 1.9,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    ),
    Array.from({ length: 20 }, (_, i) => ({
      position: [9.92, 3.05, 9 - 2 * i],
      rotation: [0, -Math.PI / 2, 0],
    })),
    true,
    false,
  );
  curtainWall.name = "Skyline glazing";
  kit.targets.push({ parts: [curtainWall], kind: "pane" });
  const blinds = kit.instances(
    kit.track(fittedPart("screen",0.046,4.83,1.96)),
    metal,
    Array.from({ length: 20 }, (_, i) => ({
      position: [9.76, 3.05, 9 - 2 * i],
    })),
    false,
    false,
  );
  blinds.frustumCulled = false;
  blinds.userData.infrastructure = true;
  let closed = false,
    emergency = false,
    stable = false,
    shutter = 0.001;
  s.control(
    wardPower(kit),
    ["RESTORE WARD POWER", "CUT BACKUP POWER"],
    "generatorCough",
    (v) => (stable = v),
  );
  s.control(
    alarmBox(kit),
    ["LOCK DOWN WARD", "END LOCKDOWN"],
    "alarmBlip",
    (v) => {
      emergency = v;
      closed = v;
    },
  );
  const shade = s.control(
    shadeChain(kit),
    ["PULL SHUTTERS CLOSED", "RAISE SHUTTERS"],
    "shutterCreak",
    () => {
      closed = !closed;
    },
  );
  shade.label = () => (closed ? "RAISE SHUTTERS" : "PULL SHUTTERS CLOSED");
  const blindPose = new T.Matrix4();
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
    if (side > 0) {
      box(tile, x, 0.31, -10, 0.4, 0.62, 41);
      box(plaster, x, 6.45, -10, 0.42, 1.94, 41);
      for (const h of [0.65, 1.16, 5.46])
        box(steel, x, h, -10, 0.26, 0.085, 41);
      for (let j = 0; j <= 20; j++)
        put(mullion, steel, [x, 3, -30 + 2 * j]);
      for (let j = 0; j < 20; j++) {
        const z = 8.96 - 2 * j;
        box(steel, 11.44, 0.32, z, 3.04, 0.21, 2.01);
        box(steel, 10.39, 6.46, z, 1.04, 0.21, 2.01);
      }
      continue;
    }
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
  }
  // One matching slot per bed on each material. The wheels, frame and
  // mattress always leave together, even after earlier beds are compacted.
  const beds = [-25, -15, -9.5, 3, 7].map((z) => ({
    position: [-(8.4 + rand() * 0.32), 0, z] as [number, number, number],
  }));
  {
    const bx = 0,
      z = 0;
    const groups = new Map<T.Material, T.BufferGeometry[]>();
    const frame = new T.BoxGeometry();
    function put(
      g: T.BufferGeometry,
      m: T.Material,
      at: [number, number, number],
      scale: [number, number, number] = [1, 1, 1],
      turn: [number, number, number] = [0, 0, 0],
    ) {
      const group = groups.get(m) ?? [];
      const geometry = g.index ? g.toNonIndexed() : g.clone();
      geometry
        .scale(...scale)
        .applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...turn)))
        .translate(...at);
      group.push(geometry);
      groups.set(m, group);
    }
    function box(
      m: T.Material,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
    ) {
      put(frame, m, [x, y, z], [w, h, d]);
    }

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
    const parts = Array.from(groups, ([m, pieces]) => {
      const g = kit.track(mergeGeometries(pieces));
      pieces.forEach((p) => p.dispose());
      const batch = kit.track(kit.instances(g, m, beds, true, true));
      batch.name = "Ward gurney";
      batch.userData.strength = 122;
      return batch;
    });
    frame.dispose();
    gurney.dispose();
    uniteParts(parts);
  }
  // Hospital service rails, porcelain insulators and return-air louvres.
  const teal = mat(0x275958);
  const duct = photo("metal_plate", 0x67807c);
  for (const side of [-1, 1]) {
    const x = side * 9.56;
    if (side < 0) box(teal, x, 3.33, -10, 0.16, 0.41, 40.5);
    for (let i = 0; i < 10; i++) {
      const z = 8 - i * 4;
      if (side > 0) continue;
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
    box(duct, side * 2.35, 5.69, -8, 0.79, 0.63, 31.5);
    for (let j = 0; j < 16; j++)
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
    sheet.userData.cloth = true;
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
      side < 0 ? "EXIT  01" : "EXIT  02",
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
    if (z < -24) continue;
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
    "← TRAUMA   +   ISOLATION →",
    "#f4f2dc",
    "#184343",
    [0, 4.25, -8],
    0,
    6,
  );
  box(steel, 0, 4.25, -8.066, 6.12, 1.14, 0.12);
  for (const x of [-2.7, 2.7]) box(steel, x, 6, -8, 0.033, 2.7, 0.03);
  const failing = light(0xadfff2, 0, 4.85, 0.85, 72, 11);
  const alarm = light(0xff2811, -7, 2, -7, 25, 9);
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
    const q = stable ? 1 : power;
    fault.emissiveIntensity = q * 2.8;
    failing.intensity = (emergency ? 16 : 72) * q;
    alarm.intensity = emergency ? 130 + 110 * Math.sin(now * 0.009) : 25;
    lit.emissive.setHex(emergency ? 0xff3820 : 0xaefffd);
    const target = closed ? 1 : 0.04;
    if (Math.abs(shutter - target) > 0.0005) {
      shutter += (target - shutter) * 0.04;
      for (let i = 0; i < 20; i++)
        blinds.setMatrixAt(
          i,
          blindPose
            .makeScale(1, shutter, 1)
            .setPosition(9.76, 5.47 - 2.415 * shutter, 9 - 2 * i),
        );
      blinds.instanceMatrix.needsUpdate = true;
    }
  });
}
