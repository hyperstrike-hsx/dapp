import type { MeshStandardMaterial } from "three";

// Materials cloned for per-object effects can outlive the low-res preview.
// Keep the copy subscribed to the same decode, with its own shader hooks.
export const pendingFinish = new WeakMap<
  MeshStandardMaterial,
  (copy: MeshStandardMaterial) => void
>();
