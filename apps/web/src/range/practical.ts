import * as T from "three";
import type { Cue } from "./cues";

// Keep the light count fixed. Toggling a light's visibility changes the program
// key of every lit material, which otherwise stalls the first press.
export function reflector(color: number, power: number, reach: number, angle: number, high: boolean) {
  const spot = new T.SpotLight(color, power, reach, angle, 0.66, 2);
  spot.castShadow = high;
  spot.shadow.mapSize.setScalar(512);
  spot.shadow.bias = -0.0006;
  spot.shadow.normalBias = 0.007;
  spot.shadow.camera.near = 0.04;
  spot.shadow.radius = 2.2;
  return spot;
}

export function flashlight(camera: T.Camera, renderer: T.WebGLRenderer, high: boolean, cue?: Cue) {
  const spot = reflector(0xfff3dc, 0, 34, 0.355, high);
  spot.name = "Flashlight";
  spot.penumbra = 0.83;
  spot.position.set(0.115, -0.085, -0.045);
  spot.target.position.set(0, 0, -6);
  spot.shadow.normalBias = 0.019;
  spot.shadow.bias = -0.00015;
  spot.shadow.radius = 1.65;
  spot.shadow.autoUpdate = false;
  spot.shadow.needsUpdate = true;
  camera.add(spot, spot.target);
  let on = false;
  const eye = new T.Vector3(Infinity, 0, 0),
    rotation = new T.Quaternion();
  return {
    toggle() {
      on = !on;
      cue?.("relayClack", camera.position, { gain: 0.36, pitch: on ? 1.32 : 1.04 });
      eye.x = Infinity;
    },
    update(dt: number, invalidated: boolean) {
      spot.intensity = T.MathUtils.damp(spot.intensity, on ? 128 : 0, 49, dt);
      if (!on && spot.intensity < 0.01) spot.intensity = 0;
      if (!high || !spot.intensity) return;
      if (
        invalidated ||
        eye.distanceToSquared(camera.position) > 0.000025 ||
        Math.abs(rotation.dot(camera.quaternion)) < 0.9999998
      ) {
        spot.shadow.needsUpdate = renderer.shadowMap.needsUpdate = true;
        eye.copy(camera.position);
        rotation.copy(camera.quaternion);
      }
    },
    dispose() {
      camera.remove(spot, spot.target);
      spot.shadow.dispose();
    },
  };
}
