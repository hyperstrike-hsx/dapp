import * as T from "three";
import type { Cue, CueName } from "../cues";
import type { Kit } from "../kit";
import { apparatus } from "../apparatus";
import type { RoomAction } from "./workshop";

// The interaction belongs to the prop. The same meshes take the player's
// focus and stop a shot, including the moving parts of a working machine.
export function actions(kit: Kit, cue?: Cue) {
  return (
    target: T.Object3D | ReturnType<typeof apparatus>,
    labels: [string, string],
    sound: CueName,
    change: (on: boolean) => void,
  ) => {
    const root = target instanceof T.Object3D ? target : target.root;
    const source = new T.Vector3();
    let on = false;
    const action: RoomAction = {
      label: () => labels[+on],
      use() {
        on = !on;
        root.getWorldPosition(source);
        cue?.(sound, source, { gain: 0.86 });
        change(on);
      },
    };
    if (!(target instanceof T.Object3D)) target.finish(action);
    root.traverse((o) => {
      if (o instanceof T.Mesh) o.userData.rangeAction = action;
    });
    return action;
  };
}

const iron = 0x26373b,
  brass = 0xcb8d40,
  red = 0xc6321f,
  ivory = 0xe6d6ad;
export function bellPull(kit: Kit) {
  const rope = apparatus(kit.scene, "Bell pull", -7, 5.3, 1.4);
  rope.barrel(0xb78d57, 0, 1.85, 0, 0.032, 1.12, true);
  rope.ring(brass, 0, 1.17, 0, 0.16, 0.032);
  for (let i = 0; i < 11; i++)
    rope.barrel(i % 2 ? red : ivory, 0, 1.37 + i * 0.043, 0, 0.06, 0.044, true);
  return rope;
}
export function winch(kit: Kit) {
  const wheel = apparatus(kit.scene, "Blind winch", -8.99, -4.47, Math.PI / 2);
  wheel.box(iron, 0, 1.51, -0.24, 0.43, 0.69, 0.45, 0.05);
  wheel.barrel(brass, 0, 1.56, 0, 0.093, 0.37);
  wheel.ring(brass, 0, 1.56, 0.16, 0.32, 0.034);
  for (let i = 0; i < 4; i++)
    wheel.box(brass, 0, 1.56, 0.16, 0.034, 0.63, 0.023, 0, (i * Math.PI) / 4);
  wheel.barrel(iron, 0.26, 1.75, 0.263, 0.036, 0.21);
  for (const d of [-1, 1])
    wheel.barrel(0xb9a57c, d * 0.15, 7.02, -0.18, 0.023, 10.38, true);
  return wheel;
}
export function wardPower(kit: Kit) {
  const cart = apparatus(kit.scene, "Emergency power unit", -8.36, 1.16, 1.24);
  cart.box(ivory, 0, 0.73, 0, 1.1, 1.09, 0.67, 0.085);
  for (const side of [-1, 1]) {
    cart.barrel(iron, side * 0.4, 0.13, 0, 0.13, 0.61);
    cart.barrel(0x758186, side * 0.4, 0.13, 0.31, 0.08, 0.04);
    cart.box(iron, side * 0.495, 1.29, -0.23, 0.058, 0.34, 0.058);
  }
  cart.box(iron, 0, 1.452, -0.23, 1.055, 0.052, 0.059);
  cart.box(iron, 0, 0.96, 0.33, 0.94, 0.46, 0.082, 0.026);
  for (let i = 0; i < 5; i++)
    cart.box(iron, 0, 0.37 + 0.062 * i, 0.34, 0.84, 0.026, 0.018);
  cart.barrel(red, 0.33, 0.95, 0.416, 0.098, 0.08);
  kit.track(
    cart.display(-0.135, 0.967, 0.377, 0.55, 0.177, (c) => {
      c.fillStyle = "#072325";
      c.fillRect(0, 0, 768, 224);
      c.fillStyle = "#98f3b4";
      c.font = "bold 80px monospace";
      c.fillText("UPS  /  240 V", 31, 95);
      for (let j = 0; j < 20; j++) c.fillRect(32 + 35 * j, 135, 23, 58);
    }),
  );
  return cart;
}
export function alarmBox(kit: Kit) {
  const alarm = apparatus(kit.scene, "Ward alarm", -9.45, -11.35, Math.PI / 2);
  alarm.box(red, 0, 1.57, 0, 0.42, 0.58, 0.21, 0.036);
  alarm.box(ivory, 0, 1.47, 0.112, 0.29, 0.26, 0.025);
  alarm.barrel(red, 0, 1.47, 0.15, 0.106, 0.07);
  alarm.barrel(red, 0, 2.14, -0.018, 0.207, 0.19);
  alarm.barrel(iron, 0, 2.14, 0.086, 0.038, 0.06);
  alarm.barrel(iron, 0, 3.55, -0.055, 0.024, 3.58, true);
  kit.track(
    alarm.display(0, 1.741, 0.107, 0.345, 0.098, (c) => {
      c.fillStyle = "#990e08";
      c.fillRect(0, 0, 768, 224);
      c.fillStyle = "white";
      c.font = "bold 146px sans-serif";
      c.fillText("ALARM", 100, 170);
    }),
  );
  return alarm;
}
export function shadeChain(kit: Kit) {
  const pull = apparatus(kit.scene, "Shutter chain", 9.57, -1.98, -Math.PI / 2);
  for (const d of [-1, 1]) {
    pull.barrel(iron, 0.095 * d, 3.42, 0, 0.011, 4.01, true);
    for (let i = 0; i < 34; i++)
      pull.barrel(ivory, 0.095 * d, 1.44 + i * 0.112, 0, 0.022, 0.035, true);
  }
  pull.barrel(iron, 0, 5.35, 0, 0.124, 0.23);
  pull.box(iron, 0, 1.49, 0, 0.253, 0.31, 0.092, 0.021);
  pull.box(ivory, 0, 1.5, 0.046, 0.213, 0.235, 0.04, 0.012);
  for (const d of [-1, 1])
    pull.box(iron, d * 0.036, 1.49, 0.07, 0.092, 0.02, 0.012, 0, d * 0.66);
  return pull;
}
export function feedPail(kit: Kit) {
  const bucket = apparatus(kit.scene, "Reef feed", 3.9, 5.12, -1.23);
  bucket.barrel(0x865337, 0, 0.43, 0, 0.178, 0.86, true);
  bucket.barrel(0x976640, 0, 0.87, 0, 0.346, 0.081, true);
  bucket.part(
    new T.CylinderGeometry(0.278, 0.225, 0.421, 28),
    0x298190,
    0,
    1.121,
    0,
  );
  bucket.ring(ivory, 0, 1.322, 0, 0.27, 0.021, true);
  bucket.barrel(0xaf6b32, 0, 1.33, 0, 0.246, 0.018, true);
  for (let i = 0; i < 64; i++) {
    const r = 0.027 * Math.sqrt(i);
    bucket.part(
      new T.IcosahedronGeometry(0.025, 0),
      i % 2 ? 0xa55729 : 0xe9a456,
      r * Math.sin(i * 2.4),
      1.346 + 0.05 * (0.26 - r),
      r * Math.cos(i * 2.4),
    );
  }
  bucket.ring(iron, 0, 1.225, 0, 0.29, 0.013);
  bucket.box(ivory, 0, 1.51, 0, 0.184, 0.049, 0.043, 0.012);
  return bucket;
}
export function radio(kit: Kit) {
  const set = apparatus(kit.scene, "Marine VHF", 9.73, -7.77, -1.64);
  set.box(iron, 0, 1.185, 0, 0.72, 0.24, 0.49);
  set.box(0xea652a, 0, 1.49, 0, 0.644, 0.423, 0.337, 0.044);
  set.barrel(iron, -0.213, 2.15, 0, 0.017, 0.924, true);
  set.barrel(iron, -0.213, 1.741, 0, 0.043, 0.17, true);
  for (let i = 0; i < 6; i++)
    set.box(iron, -0.158, 1.386 + i * 0.043, 0.17, 0.201, 0.015, 0.013);
  for (const d of [-0.012, 0.202]) set.barrel(iron, d, 1.39, 0.18, 0.063, 0.06);
  kit.track(
    set.display(0.101, 1.567, 0.172, 0.315, 0.094, (c) => {
      c.fillStyle = "#072429";
      c.fillRect(0, 0, 768, 224);
      c.fillStyle = "#90ffd9";
      c.font = "bold 152px monospace";
      c.fillText("CH   16", 70, 167);
    }),
  );
  return set;
}
export function signalFlare(kit: Kit) {
  const flare = apparatus(kit.scene, "Rescue beacon", -6.6, -12.1, 1.08);
  flare.barrel(red, 0, 0.5, 0, 0.315, 1, true);
  for (const h of [0.1, 0.25, 0.78, 0.9])
    flare.barrel(ivory, 0, h, 0, 0.323, 0.078, true);
  flare.barrel(iron, 0, 1.08, 0, 0.23, 0.186, true);
  flare.barrel(0xff9339, 0, 1.29, 0, 0.162, 0.29, true);
  flare.ring(iron, 0, 1.406, 0, 0.166, 0.018, true);
  const lamp = kit.track(new T.MeshBasicMaterial({ color: 0xff6611 }));
  const lens = new T.Mesh(kit.track(new T.SphereGeometry(0.162, 18, 12)), lamp);
  lens.position.y = 1.42;
  flare.root.add(lens);
  return { flare, lamp };
}
export function scythe(kit: Kit) {
  const tool = apparatus(kit.scene, "Grass sickle", 7.59, -2.62, -1.35);
  for (let j = 0; j < 12; j++) {
    const a = j * 2.4,
      r = Math.sqrt(j) * 0.074;
    tool.barrel(
      0x988449,
      r * Math.sin(a),
      0.58,
      r * Math.cos(a),
      0.076,
      1.07 + 0.15 * Math.sin(j),
      true,
    );
  }
  for (const y of [0.29, 0.88])
    tool.ring(0x4f3424, 0, y, 0, 0.284, 0.029, true);
  tool.barrel(0x71381c, 0, 1.24, 0.135, 0.046, 0.74, true);
  tool.part(
    new T.TorusGeometry(0.24, 0.054, 8, 24, Math.PI * 1.24).scale(1, 1, 0.19),
    0xbfc4c1,
    -0.215,
    1.63,
    0.135,
  );
  tool.barrel(brass, 0, 1.55, 0.135, 0.051, 0.065, true);
  return tool;
}
