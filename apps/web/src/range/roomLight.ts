import * as THREE from "three";

const shadeMaterials = new WeakMap<THREE.WebGLRenderTarget, THREE.ShaderMaterial>();

// Photograph the undersides of static props once, looking up from the slab.
// A table top admits skylight beneath it, its feet almost none. The mip chain
// gives us progressively wider penumbras in world units, even off screen.
export function bakeFloorShade(renderer: THREE.WebGLRenderer, scene: THREE.Scene, high: boolean, existing?: THREE.WebGLRenderTarget) {
  const size = high ? 1024 : 512;
  const target = existing ?? new THREE.WebGLRenderTarget(size, size * 2, {
    format: THREE.RedFormat,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  const eye = new THREE.OrthographicCamera(-11, 11, 22, -22, 0.045, 2.4);
  eye.position.set(0, 0, -8);
  eye.up.set(0, 0, 1);
  eye.lookAt(0, 1, -8);
  eye.layers.set(8);
  const items: THREE.Mesh[] = [];
  scene.traverseVisible((mesh) => {
    if (
      !(mesh instanceof THREE.Mesh) ||
      mesh instanceof THREE.SkinnedMesh ||
      mesh.userData.walkThrough ||
      !mesh.castShadow
    )
      return;
    const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!m?.depthWrite || m.transparent || m.isShaderMaterial || mesh.layers.isEnabled(8)) return;
    mesh.layers.enable(8);
    items.push(mesh);
  });
  const shade = shadeMaterials.get(target) ?? new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: `
      varying float clearance;
      void main(){
        vec4 p=vec4(position,1.);
        #ifdef USE_INSTANCING
        p=instanceMatrix*p;
        #endif
        vec4 v=modelViewMatrix*p;
        clearance=-v.z;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `
      varying float clearance;
      void main(){
        gl_FragColor=vec4(vec3(exp(-1.65*max(clearance-.055,0.))),1.);
      }`,
  });
  if (!existing) {
    // Keep the linked shader alive for later rebakes after destruction.
    shadeMaterials.set(target, shade);
    target.addEventListener("dispose", () => shade.dispose());
  }
  const before = renderer.getRenderTarget(),
    background = scene.background,
    override = scene.overrideMaterial;
  const clear = renderer.getClearColor(new THREE.Color()),
    alpha = renderer.getClearAlpha(),
    shadows = renderer.shadowMap.needsUpdate;
  try {
    scene.background = null;
    scene.overrideMaterial = shade;
    renderer.shadowMap.needsUpdate = false;
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, eye);
  } catch (error) {
    target.dispose();
    throw error;
  } finally {
    renderer.setRenderTarget(before);
    renderer.setClearColor(clear, alpha);
    renderer.shadowMap.needsUpdate = shadows;
    scene.background = background;
    scene.overrideMaterial = override;
    items.forEach((item) => item.layers.disable(8));
  }
  return target;
}

// Reproject glossy rays to the room envelope before sampling the filtered
// probe. Keep the sky and rough, diffuse lobes at infinity. Leave custom
// shader hooks (wet floor, water, glass, displays) owned by their authors.
export function localReflections(scene: THREE.Scene, origin: THREE.Vector3, ceiling: number) {
  const max = new THREE.Vector3(10, ceiling, 10),
    min = new THREE.Vector3(-10, 0, -26);
  const code = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
    "envMapRotation * reflectVec, roughness",
    "envMapRotation * roomRay(reflectVec, roughness), roughness",
  );
  scene.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (
        !(m instanceof THREE.MeshStandardMaterial) ||
        m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
        (m.metalness < 0.25 && m.roughness > 0.42)
      )
        continue;
      m.customProgramCacheKey = () => "range-room-reflection";
      m.onBeforeCompile = (shader) => {
        shader.uniforms.roomOrigin = { value: origin };
        shader.uniforms.roomMin = { value: min };
        shader.uniforms.roomMax = { value: max };
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <envmap_physical_pars_fragment>",
          `
          uniform vec3 roomOrigin,roomMin,roomMax;
          vec3 roomRay(vec3 dir,float rough){
            vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
            vec3 toPlane=mix(roomMin,roomMax,step(vec3(0.),dir))-p;
            vec3 travel=toPlane/(mix(vec3(-1.),vec3(1.),step(vec3(0.),dir))*max(abs(dir),vec3(.0001)));
            float t=min(min(travel.x,travel.y),travel.z);
            vec3 margin=min(p-roomMin,roomMax-p);
            float inside=smoothstep(0.,.45,min(min(margin.x,margin.z),margin.y+.32));
            float weight=inside*(1.-smoothstep(.19,.67,rough));
            return normalize(mix(dir,normalize(p+dir*t-roomOrigin),weight*.87));
          }
          ${code}`,
        );
      };
    }
  });
}
