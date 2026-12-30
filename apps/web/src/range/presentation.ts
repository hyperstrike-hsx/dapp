import type { PerspectiveCamera } from "three";
import type { RangeMapId } from "./mapList";

// Short tracks inside clear lanes. The yaw and pitch are in radians.
// Cuts happen under a dip to black, never by flying through the stations.
type Shot = [
  x: number,
  height: number,
  z: number,
  yaw: number,
  pitch: number,
  pan: number,
];
const nave: Shot = [-1, 2.45, 6, 0.35, 0.19, -0.58];
const west: Shot = [-3, 2.1, 4, 1.4, 0.11, -0.67];
const east: Shot = [3, 2.4, 4, -1.58, 0.08, 0.74];
const returnView: Shot = [-2, 2.52, -1.35, 2.91, 0.09, 0.68];
const high: Shot = [1, 3.65, 6, -0.4, 0.27, 0.7];
const alley: Shot = [-4.8, 3.74, -18.4, 1.51, 0.23, -0.89];
const horizon: Shot = [3, 2.55, -16, -2.52, 0.12, 0.81];
const tours: Record<RangeMapId, Shot[]> = {
  foundry: [
    nave,
    [3, 1.98, -16, -2.61, 0.14, 0.67],
    [-2, 3.8, -19, 0.02, 0.03, -0.57],
    returnView,
  ],
  courtyard: [west, nave, horizon],
  reactor: [high, east, alley],
  piazza: [alley, high, horizon],
  rooftop: [horizon, west, returnView],
  metro: [nave, east, alley],
  docks: [east, returnView, west],
  hangar: [high, alley, horizon],
  bazaar: [west, horizon, nave],
  outpost: [alley, returnView, east],
  yard: [east, west, nave],
  vault: [nave, alley, horizon],
  canal: [west, returnView, east],
  ruin: [high, horizon, west],
  glasshouse: [high, alley, returnView],
  dam: [horizon, nave, west],
  cinema: [nave, east, returnView],
  office: [east, alley, high],
  atoll: [
    [-5.48, 1.58, -8.32, 1.26, 0.105, -0.53],
    [4.9, 1.42, 4.8, -1.75, 0.045, 0.8],
    [-4, 3.8, 5, 1.27, -0.12, -0.55],
    [1, 5.25, -21, -2.94, -0.21, 1.17],
  ],
  hospital: [[4.7, 2.4, 5.8, -1.69, 0.13, 0.86], horizon, nave],
  jungle: [[-6.24, 2.1, -9.6, 1.95, 0.19, -0.84], east, high],
  cathedral: [
    [0, 2.38, 6, 0.24, 0.53, -0.48],
    [-4, 3.3, -13, 1.88, 0.64, -0.77],
    [-1, 3, -18, 2.86, 0.46, 0.58],
  ],
  matsuri: [
    [-1, 2.1, 5, 0.31, 0.26, -0.59],
    // Between the root pockets and the quay, looking downstream.
    [-12.71, 1.45, -5.6, 0.79, 0.12, -0.72],
    horizon,
    [-2, 3.9, -19, 2.85, 0.16, 0.56],
  ],
  eclipse: [
    [-1, 2.54, 4, 0.34, 0.57, -0.78],
    [4.5, 2.75, 4, -1.8, 0.47, 0.74],
    [-4, 3.3, -15, 1.92, 0.56, -0.92],
    returnView,
  ],
};

export function present(
  camera: PerspectiveCamera,
  map: RangeMapId,
  elapsed: number,
) {
  const shots = tours[map];
  const phase = elapsed % 11000;
  const [x, y, z, yaw, pitch, pan] =
    shots[Math.floor(elapsed / 11000) % shots.length]!;
  const t = 0.5 - 0.5 * Math.cos((Math.PI * phase) / 11000);
  const mid = yaw + pan * 0.5;
  camera.position.set(
    x - 1.6 * t * Math.sin(mid),
    y + 0.32 * t,
    z - 1.6 * t * Math.cos(mid),
  );
  camera.rotation.set(pitch - 0.07 * t, yaw + pan * t, 0, "YXZ");
  camera.updateMatrixWorld(true);
  return Math.min(1, elapsed < 11000 ? 1 : phase / 550, (11000 - phase) / 550);
}
