import * as T from "three";

// The rig has its own BRDF, independent of Three's lights_fragment_begin.
// Avoid duplicating the full hair shader for every market lamp. Keep its
// backlighting and transmission even for surfaces facing away from a light.
export function localAnimalLights(root: T.Object3D) {
  const materials = new Set<T.ShaderMaterial>();
  root.traverse((object) => {
    if (object instanceof T.Mesh && object.material instanceof T.ShaderMaterial)
      materials.add(object.material);
  });
  for (const material of materials) {
    const source = material.fragmentShader;
    if (
      !source.includes(
        "getPointLightInfo( pointLight, geoPos, directLight )",
      ) ||
      !source.includes(
        "shadeLight( toWorld( directLight.direction ), directLight.color, shP )",
      )
    )
      continue;
    material.fragmentShader = source
      .replace(
        /#pragma unroll_loop_start\s+for \( int i = 0; i < NUM_POINT_LIGHTS;[\s\S]*?#pragma unroll_loop_end/,
        `#if NUM_POINT_LIGHT_SHADOWS > 0
         $&
       #else
         for (int lamp = 0; lamp < NUM_POINT_LIGHTS; lamp++) {
           pointLight = pointLights[lamp];
           if (all(equal(pointLight.color, vec3(0.)))) continue;
           vec3 offset = pointLight.position - geoPos;
           if (pointLight.distance > 0. && dot(offset,offset) >= pointLight.distance * pointLight.distance) continue;
           getPointLightInfo(pointLight, geoPos, directLight);
           if (directLight.visible) shadeLight(toWorld(directLight.direction), directLight.color, 1.);
         }
       #endif`,
      )
      .replace(
        /(spotLight = spotLights\[ i \];)([\s\S]*?shadeLight\([^;]+shT \);)/,
        "$1\nif(any(greaterThan(spotLight.color,vec3(0.)))) {\n$2\n}",
      );
  }
}
