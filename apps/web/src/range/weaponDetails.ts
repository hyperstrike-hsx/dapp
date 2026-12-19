import * as THREE from "three";
import { SIGHT_HEIGHT } from "./foundryAk";
import type { Builder } from "./arsenal";
import type { WeaponId } from "./arsenalSpec";

// Dimensions are in the same local metres as the grip poses. These small
// parts are merged by finish into their parent's draw call by Builder.finish.
export const handling: Record<
  WeaponId,
  { sight: number; impulse: number; settle: number; twist: number; flash: number; duration: number; caseSize: number }
> = {
  ak47: { sight: SIGHT_HEIGHT, impulse: 1, settle: 19, twist: 1, flash: 1, duration: 22, caseSize: 1 },
  m4: { sight: 0.14, impulse: 0.72, settle: 24, twist: 0.54, flash: 0.85, duration: 17, caseSize: 0.86 },
  famas: { sight: 0.175, impulse: 0.65, settle: 28, twist: -0.48, flash: 0.78, duration: 16, caseSize: 0.86 },
  uzi: { sight: 0.098, impulse: 0.62, settle: 21, twist: 1.28, flash: 0.57, duration: 14, caseSize: 0.59 },
  rifle: { sight: 0.098, impulse: 1.65, settle: 12, twist: 0.83, flash: 1.26, duration: 29, caseSize: 1.15 },
  deagle: { sight: 0.0718, impulse: 1.54, settle: 14, twist: 1.52, flash: 1.38, duration: 31, caseSize: 0.91 },
};

function stud(b: Builder, x: number, y: number, z: number, r = 0.003) {
  b.cyl(r, 0.0022, [x, y, z], "parkerized", "x", r * 0.93, 14);
  b.cyl(r * 0.49, 0.00055, [x + Math.sign(x) * 0.00114, y, z], "rubber", "x", r * 0.48, 6);
}
export function carbineDetails(b: Builder) {
  for (const s of [-1, 1]) {
    for (const [y, z] of [
      [0.023, 0.022],
      [0.024, -0.127],
      [0.011, -0.038],
    ])
      stud(b, 0.0195 * s, y, z);
    for (let i = 0; i < 8; i++) {
      const z = -0.193 - i * 0.023;
      for (const y of [0.051, 0.081]) b.box(0.003, 0.004, 0.014, [s * 0.0208, y, z], "rubber", undefined, 0.0008);
    }
    b.box(0.002, 0.003, 0.138, [0.0201 * s, 0.038, -0.062], "blued", undefined, 0.0006);
    // Receiver reinforcement along the well and the two pins through the optic shoe.
    b.box(0.004, 0.045, 0.006, [0.018 * s, 0.002, -0.092], "parkerized", [-0.092, 0, 0]);
    for (const z of [-0.073, -0.098]) stud(b, s * 0.015, 0.114, z, 0.0037);
  }
  for (const z of [-0.123, -0.047]) {
    b.tube(0.0229, 0.0209, 0.002, [0, 0.14, z], "bright", 32);
    for (let i = 0; i < 28; i++) {
      const angle = (Math.PI * 2 * i) / 28;
      b.box(
        0.002,
        0.0016,
        0.007,
        [0.0226 * Math.sin(angle), 0.14 + 0.0226 * Math.cos(angle), z],
        "parkerized",
        [0, 0, -angle],
        0,
      );
    }
  }
  for (let i = 0; i < 4; i++) b.cyl(0.009, 0.0015, [0, 0.163 + i * 0.0022, -0.073], "blued", "y");
  b.box(0.009, 0.001, 0.0014, [0, 0.1733, -0.073], "bright", undefined, 0);
  b.cyl(0.002, 0.069, [0.022, 0.056, -0.086], "parkerized");
}
export function bullpupDetails(b: Builder) {
  for (const s of [-1, 1]) {
    for (const [y, z] of [
      [0.058, -0.197],
      [0.045, -0.125],
      [0.047, 0.063],
      [0.031, 0.16],
    ])
      stud(b, 0.0261 * s, y, z, 0.0042);
    // Recessed cooling slots, folded bipod hinge and detent.
    for (let i = 0; i < 8; i++)
      b.box(0.002, 0.009, 0.006, [0.0254 * s, 0.062, -0.067 - i * 0.013], "rubber", [-0.27, 0, 0], 0.00055);
    b.cyl(0.009, 0.011, [s * 0.031, 0.088, -0.187], "anodized", "x");
    stud(b, s * 0.036, 0.088, -0.187, 0.005);
    for (const z of [0.098, -0.174]) stud(b, s * 0.0118, 0.141, z, 0.0031);
    b.box(0.003, 0.004, 0.246, [s * 0.011, 0.15, -0.034], "blued", undefined, 0.00065);
    b.box(0.005, 0.012, 0.008, [s * 0.008, 0.168, 0.1], "blued");
  }
  for (const z of [-0.241, -0.26, -0.289]) b.cyl(0.0118, 0.002, [0, 0.05, z], "bright");
  b.cyl(0.0012, 0.003, [0, 0.173, -0.17], "brass");
}
export function machinePistolDetails(b: Builder) {
  for (const s of [-1, 1]) {
    for (const z of [-0.145, -0.113, 0.016, 0.083, 0.122]) stud(b, 0.0216 * s, 0.062, z, 0.0034);
    b.box(0.0026, 0.004, 0.28, [0.0212 * s, 0.071, -0.009], "blued", undefined, 0.0008);
    b.box(0.003, 0.014, 0.078, [s * 0.0214, 0.019, 0.082], "blued", undefined, 0.002);
    stud(b, 0.0236 * s, 0.018, 0.112, 0.005);
    for (let i = 0; i < 9; i++) b.cyl(0.0018, 0.0018, [0.022 * s, 0.039, 0.061 + i * 0.006], "bright", "x", 0.0013, 8);
  }
  b.cyl(0.003, 0.032, [0, 0.088, 0.112], "anodized", "x");
  b.tube(0.007, 0.0048, 0.004, [0, 0.098, 0.112], "blued");
  b.cyl(0.0013, 0.003, [0, 0.0967, -0.14], "brass");
  for (let i = 0; i < 18; i++) {
    const a = (2 * Math.PI * i) / 18;
    b.box(
      0.002,
      0.002,
      0.021,
      [0.0179 * Math.sin(a), 0.045 + 0.0179 * Math.cos(a), -0.179],
      "parkerized",
      [0, 0, -a],
      0,
    );
  }
}
export function magnumDetails(b: Builder) {
  for (const s of [-1, 1]) {
    for (const z of [-0.099, -0.164, -0.201]) stud(b, 0.0156 * s, 0.015, z, 0.0022);
    b.box(0.001, 0.0013, 0.115, [s * 0.01535, 0.037, -0.148], "bright", undefined, 0);
    b.cyl(0.0031, 0.001, [s * 0.0179, -0.046, 0.0108], "brass", "x", 0.0031, 12);
    for (let i = 0; i < 6; i++)
      b.box(0.0011, 0.0018, 0.031, [s * 0.0172, -0.019 - i * 0.004, 0.004 + i * 0.001], "rubber", undefined, 0.00045);
  }
  b.cyl(0.00127, 0.002, [0, 0.0705, -0.206], "brass");
}
export function slideDetails(b: Builder) {
  for (const s of [-1, 1]) {
    b.cyl(0.0015, 0.0011, [s * 0.0068, 0.067, 0.0392], "bright");
    for (let i = 0; i < 7; i++)
      b.box(0.0014, 0.012, 0.001, [s * 0.0154, 0.029, 0.001 + i * 0.0048], "blued", [0.3, 0, 0], 0);
    stud(b, 0.0156 * s, 0.039, 0.033, 0.0022);
  }
  b.box(0.012, 0.009, 0.0014, [0, 0.045, 0.0444], "blued");
  b.cyl(0.0023, 0.0018, [0, 0.045, 0.0453], "bright");
}

// Fit around the original glass axis. These rings stay on the optic while
// the authored bolt and the hand pass underneath.
export function scopeDetails(b: Builder) {
  const x = -0.0005,
    y = 0.0981;
  for (const z of [-0.185, -0.082]) {
    b.tube(0.0118, 0.0071, 0.011, [x, y, z], "blued", 36);
    b.tube(0.0121, 0.0114, 0.001, [x, y, z + 0.004], "brass", 36);
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16;
      b.box(
        0.001,
        0.001,
        0.006,
        [x + 0.01178 * Math.sin(a), y + 0.01178 * Math.cos(a), z],
        "parkerized",
        [0, 0, -a],
        0,
      );
    }
  }
  b.tube(0.012, 0.0103, 0.034, [x, y, -0.207], "parkerized", 36);
  b.tube(0.0125, 0.0104, 0.002, [x, y, -0.224], "bright", 36);
  b.cyl(0.009, 0.012, [x, 0.111, -0.134], "blued", "y");
  b.cyl(0.0097, 0.005, [x, 0.117, -0.134], "parkerized", "y");
  for (let i = 0; i < 20; i++) {
    const a = (Math.PI * i) / 10;
    b.box(
      0.0007,
      i % 5 ? 0.002 : 0.004,
      0.00075,
      [x + 0.0097 * Math.cos(a), 0.118, -0.134 + 0.0097 * Math.sin(a)],
      "bright",
      undefined,
      0,
    );
  }
}
