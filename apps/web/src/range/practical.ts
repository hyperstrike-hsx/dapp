import * as T from "three";
import type { Cue } from "./cues";

// Keep the light count fixed. Toggling a light's visibility changes the program
// key of every lit material, which otherwise stalls the first press.
export function reflector(
  color: number,
  power: number,
  reach: number,
  angle: number,
  high: boolean,
) {
  const spot = new T.SpotLight(color, power, reach, angle, 0.66, 2);
  spot.castShadow = high;
  spot.shadow.mapSize.setScalar(512);
  spot.shadow.bias = -0.0006;
  spot.shadow.normalBias = 0.007;
  spot.shadow.camera.near = 0.04;
  spot.shadow.radius = 2.2;
  return spot;
}

export function flashlight(
  camera: T.Camera,
  renderer: T.WebGLRenderer,
  high: boolean,
  cue?: Cue,
) {
  const spot = reflector(0xfff4df, 0, 48, 0.59, high);
  spot.name = "Flashlight";
  spot.penumbra = 0.76;
  spot.shadow.mapSize.setScalar(high ? 1024 : 512);
  // One diffuse bounce. Trace the beam into the live collision scene, then
  // re-emit a broad lobe along the surface normal. On High a second shadow
  // map tests visibility from the bounce point to each receiving surface.
  const bounce = reflector(0xffffff, 0, 8, 1.38, high);
  bounce.name = "Flashlight diffuse return";
  bounce.penumbra = 0.94;
  bounce.shadow.mapSize.setScalar(256);
  bounce.shadow.autoUpdate = false;
  bounce.shadow.needsUpdate = true;
  const ray = new T.Raycaster(undefined, undefined, 0.12, 32),
    hits: T.Intersection[] = [];
  const point = new T.Vector3(),
    normal = new T.Vector3(),
    tone = new T.Color(),
    paint = new T.Color();
  const lastPoint = new T.Vector3(Infinity, 0, 0),
    lastNormal = new T.Vector3();
  const inv = new T.Quaternion(),
    matrix = new T.Matrix4(),
    normalMatrix = new T.Matrix3();
  let elapsed = 1,
    power = 0;
  function sample(
    trace: (ray: T.Raycaster, hits: T.Intersection[]) => T.Intersection[],
  ) {
    ray.ray.origin.copy(camera.position);
    ray.ray.direction.set(0, 0, -1).applyQuaternion(camera.quaternion);
    hits.length = 0;
    const hit = trace(ray, hits)[0];
    power = 0;
    if (
      !hit?.face ||
      !(hit.object instanceof T.Mesh) ||
      hit.object.userData.lagoon
    )
      return;
    const mesh = hit.object;
    const mat = Array.isArray(mesh.material)
      ? mesh.material[hit.face.materialIndex]
      : mesh.material;
    if (!mat || mat.opacity < 0.45 || mesh.userData.penetrable) return;
    tone.copy(mat.color ?? paint.setHex(0xffffff));
    matrix.copy(mesh.matrixWorld);
    if (mesh instanceof T.InstancedMesh && hit.instanceId !== undefined) {
      mesh.getMatrixAt(hit.instanceId, matrix);
      matrix.premultiply(mesh.matrixWorld);
      if (mesh.instanceColor) {
        mesh.getColorAt(hit.instanceId, paint);
        tone.multiply(paint);
      }
    }
    normal
      .copy(hit.face.normal)
      .applyNormalMatrix(normalMatrix.getNormalMatrix(matrix));
    if (normal.dot(ray.ray.direction) > 0) normal.negate();
    const cosine = -normal.dot(ray.ray.direction);
    point.copy(hit.point).addScaledVector(normal, 0.17);
    bounce.color.copy(tone).lerp(spot.color, 0.27).multiply(spot.color);
    power =
      cosine *
      (1 - 0.65 * (mat.metalness ?? 0)) *
      Math.min(38, 280 / (3 + hit.distance ** 2));
    bounce.distance = Math.min(9, 3 + hit.distance * 0.58);
  }
  spot.position.set(0.115, -0.085, -0.045);
  spot.target.position.set(0, 0, -6);
  spot.shadow.normalBias = 0.019;
  spot.shadow.bias = -0.00015;
  spot.shadow.radius = 1.65;
  spot.shadow.autoUpdate = false;
  spot.shadow.needsUpdate = true;
  camera.add(spot, spot.target, bounce, bounce.target);
  let on = false;
  const eye = new T.Vector3(Infinity, 0, 0),
    rotation = new T.Quaternion();
  return {
    toggle() {
      on = !on;
      cue?.("relayClack", camera.position, {
        gain: 0.36,
        pitch: on ? 1.32 : 1.04,
      });
      lastPoint.x = eye.x = Infinity;
      elapsed = 1;
    },
    update(
      dt: number,
      invalidated: boolean,
      trace?: Parameters<typeof sample>[0],
    ) {
      spot.intensity = T.MathUtils.damp(spot.intensity, on ? 485 : 0, 49, dt);
      if (!on && spot.intensity < 0.01) spot.intensity = 0;
      elapsed += dt;
      if (on && trace && (elapsed > 1 / 24 || invalidated)) {
        sample(trace);
        elapsed = 0;
        if (
          high &&
          power > 0 &&
          (invalidated ||
            point.distanceToSquared(lastPoint) > 0.0004 ||
            normal.dot(lastNormal) < 0.9999)
        ) {
          bounce.shadow.needsUpdate = renderer.shadowMap.needsUpdate = true;
          lastPoint.copy(point);
          lastNormal.copy(normal);
        }
      }
      if (power > 0) {
        inv.copy(camera.quaternion).invert();
        bounce.position.copy(point).sub(camera.position).applyQuaternion(inv);
        bounce.target.position
          .copy(point)
          .add(normal)
          .sub(camera.position)
          .applyQuaternion(inv);
      }
      bounce.intensity = spot.intensity
        ? T.MathUtils.damp(bounce.intensity, on ? power : 0, 32, dt)
        : 0;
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
      camera.remove(spot, spot.target, bounce, bounce.target);
      bounce.shadow.dispose();
      spot.shadow.dispose();
    },
  };
}
