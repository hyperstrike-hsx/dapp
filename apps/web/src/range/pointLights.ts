import { ShaderChunk } from "three";

// Three unrolls the full BRDF once per station light into every material. Keep a
// compact loop for unshadowed bulbs. The falloff is exactly zero past the cutoff.
// Shadow samplers require constant indexing, so preserve Three's path for them.
const original = ShaderChunk.lights_fragment_begin;
// Spot shadows have constant sampler indices, but an extinguished light
// (including the flashlight) need not sample its shadow or evaluate the BRDF.
const guarded = original
  .replace(
    /(spotLight = spotLights\[ i \];)([\s\S]*?RE_Direct\([^;]*;)/,
    "$1\nif (any(greaterThan(spotLight.color, vec3(0.0)))) {\n$2\n}",
  )
  .replace(
    /#pragma unroll_loop_start\s+for \( int i = 0; i < NUM_POINT_LIGHTS;[\s\S]*?#pragma unroll_loop_end/,
    `#if NUM_POINT_LIGHT_SHADOWS > 0
  $&
  #else
    for (int lightIndex = 0; lightIndex < NUM_POINT_LIGHTS; ++lightIndex) {
      pointLight = pointLights[lightIndex];
      if (all(equal(pointLight.color, vec3(0.0)))) continue;
      vec3 offsetToLight = pointLight.position - geometryPosition;
      if (pointLight.distance > 0. && dot(offsetToLight, offsetToLight) >= pointLight.distance * pointLight.distance) continue;
      // Skip the half-vector, GGX and attenuation when the source lies
      // behind the shading normal. Clearcoat may have a different normal.
      #if defined(STANDARD) && !defined(USE_CLEARCOAT) && !defined(HS_TRANSLUCENT_LEAF)
        if (dot(offsetToLight, geometryNormal) <= 0.) continue;
      #endif
      getPointLightInfo(pointLight, geometryPosition, directLight);
      if (directLight.visible) {
        RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      }
    }
  #endif`,
  );
let users = 0;
export function usePointLightCulling() {
  if (!users++ && ShaderChunk.lights_fragment_begin === original) ShaderChunk.lights_fragment_begin = guarded;
  return () => {
    if (!--users && ShaderChunk.lights_fragment_begin === guarded) ShaderChunk.lights_fragment_begin = original;
  };
}
