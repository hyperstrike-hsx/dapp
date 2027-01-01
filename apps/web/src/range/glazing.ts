import * as T from "three";

const panes = new WeakSet<T.Material>();

// Sample the scene's prefiltered environment on both optical paths.
// The interior ray bends through soda-lime glass (IOR 1.52). Two closely
// spaced highlights and the green rim suggest the polished edge of a slab.
export function glazeSurface(m: T.MeshStandardMaterial) {
  if (panes.has(m)) return;
  panes.add(m);
  m.userData.fixtureKind = "pane";
  const old = m.onBeforeCompile,
    key = m.customProgramCacheKey();
  m.forceSinglePass = true;
  m.customProgramCacheKey = () => key + "|laminated";
  m.onBeforeCompile = (shader, renderer) => {
    old.call(m, shader, renderer);
    shader.vertexShader =
      "varying vec2 paneUV;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\npaneUV=uv;",
      );
    shader.fragmentShader =
      "varying vec2 paneUV;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      vec3 eyeRay=normalize(-vViewPosition);
      float rim=pow(1.-clamp(abs(dot(eyeRay,normal)),0.,1.),4.);
      vec2 band=abs(fract(paneUV+.5)-.5)/max(fwidth(paneUV),vec2(.0001));
      // Unwrapped Blender panes can have no UVs. Never tint the entire face as an edge.
      float bevel=step(1e-8,length(fwidth(paneUV)))*(1.-smoothstep(.0,1.35,min(band.x,band.y)));
      #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
        vec3 insideRay=refract(eyeRay,normal,1./1.52);
        vec3 transmit=textureCubeUV(envMap,envMapRotation*normalize(insideRay*mat3(viewMatrix)),.085).rgb;
        vec3 mirrorRay=reflect(eyeRay,normal);
        vec3 sky=textureCubeUV(envMap,envMapRotation*normalize(mirrorRay*mat3(viewMatrix)),.07).rgb;
        outgoingLight=mix(outgoingLight,transmit*vec3(.69,.91,.94),.17)+min(sky,vec3(3.))*(.08+.39*rim);
      #endif
      outgoingLight+=bevel*vec3(.11,.35,.29);
      diffuseColor.a=clamp(diffuseColor.a+.08+.33*rim+.17*bevel,0.,.86);
      #include <opaque_fragment>`,
      );
  };
}
