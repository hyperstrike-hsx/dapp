import { pendingFinish } from "./finishCopies";
import * as T from "three";

// The fire front lives in prop space, so it travels with a falling crate.
// All material passes (including labels) and the sun shadow use the same cut.
const vertex = /* glsl */ `
#ifdef USE_INSTANCING
  attribute vec4 burnFront;
#else
  uniform vec4 burnFront;
#endif
varying vec4 vBurn;
`;
const fragment = /* glsl */ `
varying vec4 vBurn;
float coalNoise(vec3 p) {
  vec3 cell=floor(p);
  vec3 f=fract(p);
  f=f*f*(3.-2.*f);
  vec4 h=dot(cell,vec3(1.,57.,113.))+vec4(0.,1.,57.,58.);
  vec4 n=mix(fract(sin(h)*43758.54),fract(sin(h+113.)*43758.54),f.z);
  vec2 sides=mix(n.xz,n.yw,f.x);
  return mix(sides.x,sides.y,f.y);
}
`;
const cut = /* glsl */ `
float coalEdge=10.;
float fleck=0.;
if(vBurn.w>0.){
  vec3 p=vBurn.xyz;
  fleck=coalNoise(p*54.);
  float grain=.14*coalNoise(p*6.)+.065*coalNoise(p*18.)+.026*fleck;
  coalEdge=length(p)+grain+.035-vBurn.w;
  if(coalEdge<0.) discard;
}
`;
const char = /* glsl */ `
if(coalEdge<.30){
  float soot=(1.-smoothstep(.055,.30,coalEdge))*smoothstep(0.,.16,vBurn.w);
  vec3 ash=vec3(.013,.009,.007)*(.45+fleck);
  outgoingLight=mix(outgoingLight,ash+outgoingLight*.035,soot);
  float ember=1.-smoothstep(.002,.059,coalEdge);
  outgoingLight+=mix(vec3(2.6,.085,.002),vec3(5.,1.24,.045),ember)*ember*fleck;
}
`;

const fronts = new WeakMap<T.Mesh, T.Vector4 | T.InstancedBufferAttribute>();
const origin = new T.Vector4(),
  localHit = new T.Vector3(),
  inverse = new T.Matrix4();

// The shader frays the cut by up to 26.6 cm. Pass through the fully
// consumed core, while preserving the ragged, still solid fringe.
export function burnedThrough(
  mesh: T.Mesh,
  slot: number,
  world: T.Matrix4,
  hit: T.Vector3,
) {
  const front = fronts.get(mesh);
  if (!front) return false;
  const start =
    front instanceof T.Vector4
      ? front
      : origin.fromBufferAttribute(front, slot);
  const radius = start.w - 0.266;
  if (radius <= 0) return false;
  localHit.copy(hit).applyMatrix4(inverse.copy(world).invert());
  return (
    (localHit.x - start.x) ** 2 +
      (localHit.y - start.y) ** 2 +
      (localHit.z - start.z) ** 2 <
    radius * radius
  );
}

export function burnSurfaces() {
  const materials = new Map<T.Material, T.Material>();
  const owned = new Set<T.Material>();
  const restore: Array<() => void> = [];
  function patch(mat: T.Material, uniform?: T.Vector4) {
    const base = mat.onBeforeCompile,
      key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + "-combustible";
    mat.onBeforeCompile = (shader, renderer) => {
      base.call(mat, shader, renderer);
      if (uniform) shader.uniforms.burnFront = { value: uniform };
      shader.vertexShader =
        vertex +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvBurn=vec4(position-burnFront.xyz,burnFront.w);",
        );
      shader.fragmentShader =
        fragment +
        shader.fragmentShader
          .replace(
            "#include <clipping_planes_fragment>",
            "#include <clipping_planes_fragment>\n" + cut,
          )
          .replace(
            "#include <opaque_fragment>",
            char + "\n#include <opaque_fragment>",
          );
    };
    owned.add(mat);
    return mat;
  }
  let depth: T.Material | undefined;
  function prepare(mesh: T.Mesh) {
    if (fronts.has(mesh)) return;
    const original = mesh.material,
      originalDepth = mesh.customDepthMaterial;
    let uniform: T.Vector4 | undefined;
    if (mesh instanceof T.InstancedMesh) {
      const attr = new T.InstancedBufferAttribute(
        new Float32Array(mesh.instanceMatrix.count * 4),
        4,
      );
      const source = mesh.geometry,
        wrapper = new T.BufferGeometry();
      wrapper.attributes = { ...source.attributes, burnFront: attr };
      wrapper.index = source.index;
      wrapper.groups = source.groups;
      wrapper.userData = source.userData;
      wrapper.boundingBox = source.boundingBox;
      wrapper.boundingSphere = source.boundingSphere;
      wrapper.drawRange = { ...source.drawRange };
      mesh.geometry = wrapper;
      fronts.set(mesh, attr);
      restore.push(() => {
        mesh.geometry = source;
        wrapper.dispose();
      });
    } else {
      uniform = new T.Vector4(0, 0, 0, 0);
      fronts.set(mesh, uniform);
    }
    const coat = (source: T.Material) => {
      if (!(source instanceof T.MeshStandardMaterial)) return source;
      if (!uniform && materials.has(source)) return materials.get(source)!;
      const mat = source.clone();
      mat.defines = { ...source.defines };
      mat.onBeforeCompile = source.onBeforeCompile;
      mat.customProgramCacheKey = source.customProgramCacheKey;
      patch(mat, uniform);
      pendingFinish.get(source)?.(mat);
      if (!uniform) materials.set(source, mat);
      return mat;
    };
    mesh.material = Array.isArray(original)
      ? original.map(coat)
      : coat(original);
    if (mesh.castShadow && !originalDepth) {
      const makeDepth = () =>
        patch(
          new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }),
          uniform,
        );
      mesh.customDepthMaterial = uniform
        ? makeDepth()
        : (depth ??= makeDepth());
    }
    restore.push(() => {
      fronts.delete(mesh);
      mesh.material = original;
      mesh.customDepthMaterial = originalDepth;
    });
  }
  function advance(
    mesh: T.Mesh,
    slot: number,
    start: T.Vector3,
    radius: number,
  ) {
    const front = fronts.get(mesh);
    if (front instanceof T.Vector4)
      front.set(start.x, start.y, start.z, radius);
    else if (front) {
      front.setXYZW(slot, start.x, start.y, start.z, radius);
      front.needsUpdate = true;
    }
  }
  return {
    prepare,
    advance,
    dispose() {
      for (const reset of restore) reset();
      for (const mat of owned) mat.dispose();
    },
  };
}
