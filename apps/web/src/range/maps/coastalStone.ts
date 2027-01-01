import type { MeshStandardMaterial } from "three";

// Meter-scale projections follow the shore in world space. Blend at changes
// in slope, including across UV islands and differently scaled instances.
export function coastalStone(m: MeshStandardMaterial) {
  m.userData.impact = "concrete";
  m.customProgramCacheKey = () => "coastal-stone-1";
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 coastAt, coastAxis;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
 #include <project_vertex>
 vec4 coastPoint=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 coastPoint=instanceMatrix*coastPoint;
 #endif
 coastAt=(modelMatrix*coastPoint).xyz;
 coastAxis=inverseTransformDirection(transformedNormal,viewMatrix);
 `,
      );
    shader.fragmentShader =
      "varying vec3 coastAt, coastAxis;\n" +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
 vec3 weight=pow(abs(normalize(coastAxis)),vec3(5.));
 weight/=max(dot(weight,vec3(1.)),.001);
 vec3 q=coastAt*.61;
 vec3 mineral=texture2D(map,q.zy).rgb*weight.x+texture2D(map,q.xz).rgb*weight.y+texture2D(map,q.xy).rgb*weight.z;
 float strata=texture2D(map,vec2(q.x+q.z,q.y*2.7)*.33).g;
 float tide=1.-smoothstep(.06,.68,coastAt.y+.24*(strata-.5));
 diffuseColor.rgb*=mineral*(.86+.32*strata)*mix(vec3(1.),vec3(.46,.51,.51),tide);
 `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
 #include <roughnessmap_fragment>
 roughnessFactor=mix(roughnessFactor,.24,tide*.81);
 `,
        );
  };
}
