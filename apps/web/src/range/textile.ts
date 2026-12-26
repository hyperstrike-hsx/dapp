import * as T from "three";
// Keep tears in the cloth's rest space. The graphics shader deforms that
// same point in the wind and the CPU ray test sees the undeformed mesh.
const fabrics = new WeakMap<T.Material, ReturnType<typeof perforate>>();
function perforate(mat: T.Material) {
  const holes = Array.from({ length: 32 }, () => new T.Vector4(0, 0, 0, 0));
  let cursor = 0;
  const active = { value: 0 },
    previous = mat.onBeforeCompile,
    key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|frayed";
  mat.onBeforeCompile = (shader, renderer) => {
    previous.call(mat, shader, renderer);
    shader.uniforms.punctures = { value: holes };
    shader.uniforms.punctureCount = active;
    shader.vertexShader =
      "varying vec3 threadPoint;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
      vec4 threadLocal=vec4(position,1.);
      #ifdef USE_INSTANCING
        threadLocal=instanceMatrix*threadLocal;
      #endif
      threadPoint=(modelMatrix*threadLocal).xyz;
      #include <project_vertex>`,
      );
    shader.fragmentShader =
      "varying vec3 threadPoint; uniform vec4 punctures[32]; uniform int punctureCount;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      for(int i=0;i<32;i++){
        if(i>=punctureCount)break;
        vec3 delta=threadPoint-punctures[i].xyz;
        float r=punctures[i].w;
        if(dot(delta,delta)>r*r*2.9)continue;
        float d=length(delta)/r+.095*sin(dot(delta,vec3(561.,477.,319.)))+.09*sin(delta.y*832.);
        if(d<1.)discard;
        diffuseColor.rgb*=mix(.18,1.,smoothstep(1.,1.61,d));
        diffuseColor.rgb+=vec3(.62,.42,.18)*(1.-smoothstep(1.,1.12,d));
      }`,
      );
  };
  return {
    add(point: T.Vector3, energy: number) {
      const h = holes[cursor++ % holes.length];
      h.set(
        point.x,
        point.y,
        point.z,
        T.MathUtils.clamp(0.018 + 0.00034 * energy, 0.022, 0.064),
      );
      active.value = Math.min(cursor, holes.length);
    },
    open(point: T.Vector3) {
      for (let i = 0; i < active.value; i++) {
        const h = holes[i];
        if (
          (h.x - point.x) ** 2 + (h.y - point.y) ** 2 + (h.z - point.z) ** 2 <
          h.w * h.w
        )
          return true;
      }
      return false;
    },
  };
}

export function textile(m: T.Material) {
  let cloth = fabrics.get(m);
  if (!cloth) {
    cloth = perforate(m);
    fabrics.set(m, cloth);
  }
  return cloth;
}
