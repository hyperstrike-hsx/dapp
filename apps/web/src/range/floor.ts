import * as THREE from "three";
import type { batchVisibility } from "./batchVisibility";
import { bakeFloorShade } from "./roomLight";
import type { FloorWater } from "./puddles";

// Planar floor reflection + a "smart" floor material.
//
// The floor is the largest surface on screen, so it carries most of the
// perceived quality. The scene is rendered a second time from a camera mirrored
// about y = 0 into a mip-mapped HDR target. The floor shader then:
//   - derives standing water from world-space noise (puddles follow the slab,
//     not the texture tiling), flattening the normal and dropping roughness;
//   - samples the mirror image at a mip chosen from roughness, so dry concrete
//     gets a broad sheen and water gets a sharp reflection;
//   - paints worn lane markings procedurally so they inherit wetness too.

const SHADER_KEY = "hyperstrike-floor-v2";

export type FloorReflection = {
  bake: (scene:THREE.Scene,high:boolean)=>void;
  uniforms: {
    shade: {value:THREE.Texture|null};
    mirrorDepth:{value:THREE.Texture|null};
    clipPlanes:{value:THREE.Vector2};
    tReflection: { value: THREE.Texture | null };
    reflectionMatrix: { value: THREE.Matrix4 };
    reflectionStrength: { value: number };
  };
  render: (scene: THREE.Scene, camera: THREE.PerspectiveCamera, hidden: THREE.Object3D[], batches?: ReturnType<typeof batchVisibility>, prepare?: (camera: THREE.Camera) => void) => void;
  setSize: (width: number, height: number) => void;
  dispose: () => void;
};

export function createFloorReflection(renderer: THREE.WebGLRenderer, enabled: boolean, idleMs = 0): FloorReflection {
  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
  if(enabled)target.depthTexture=new THREE.DepthTexture(4,4,THREE.UnsignedIntType);
  let shade:THREE.WebGLRenderTarget|undefined;
  const mirror = new THREE.PerspectiveCamera();
  const uniforms = {
    shade:{value:null as THREE.Texture|null},
    mirrorDepth:{value:target.depthTexture},
    clipPlanes:{value:new THREE.Vector2(.1,110)},
    tReflection: { value: enabled ? target.texture : null },
    reflectionMatrix: { value: new THREE.Matrix4() },
    reflectionStrength: { value: enabled ? 1 : 0 },
  };
  // Reuse the previous projection and its matching texture together while the
  // eye is still. The wet shader, disturbances and specular lights stay live.
  const hiddenNow: THREE.Object3D[] = [];
  let last = -Infinity;
  const previousEye = new THREE.Vector3(), previousRotation = new THREE.Quaternion();
  const up = new THREE.Vector3(), forward = new THREE.Vector3(), lookAt = new THREE.Vector3();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  return {
    uniforms,
    bake(scene,high){
      shade=bakeFloorShade(renderer,scene,high,shade);
      uniforms.shade.value=shade.texture;
    },
    setSize(width, height) {
      last = -Infinity;
      if (enabled) target.setSize(Math.max(2, Math.floor(width)), Math.max(2, Math.floor(height)));
    },
    render(scene, camera, hidden, batches, prepare) {
      if (!enabled) return;
      if (idleMs > 0) {
        const now = performance.now();
        if (now - last < idleMs && camera.position.distanceToSquared(previousEye) < .00004
            && Math.abs(camera.quaternion.dot(previousRotation)) > .99997
            && camera.projectionMatrix.equals(mirror.projectionMatrix)) return;
        last = now;
        previousEye.copy(camera.position);
        previousRotation.copy(camera.quaternion);
      }
      // Mirror the camera about the y = 0 plane. Nothing in the range extends
      // below the slab, so no oblique clipping plane is required.
      uniforms.clipPlanes.value.set(camera.near,camera.far);
      camera.getWorldDirection(forward);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      mirror.position.set(camera.position.x, -camera.position.y, camera.position.z);
      lookAt.set(mirror.position.x + forward.x, mirror.position.y - forward.y, mirror.position.z + forward.z);
      mirror.up.set(up.x, -up.y, up.z);
      mirror.lookAt(lookAt);
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      mirror.updateMatrixWorld(true);
      uniforms.reflectionMatrix.value.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);

      prepare?.(mirror);
      for (const object of hidden) if (object.visible) {
        hiddenNow.push(object);
        object.visible = false;
      }
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(target);
        renderer.clear();
        batches?.cull(mirror);
        renderer.render(scene, mirror);
      } finally {
        batches?.restore();
        renderer.setRenderTarget(previous);
        for (const object of hiddenNow) object.visible = true;
        hiddenNow.length = 0;
      }
    },
    dispose() { target.dispose(); shade?.dispose(); },
  };
}

export type FloorPaint = {
  lane: THREE.Color;
  edge: THREE.Color;
  /** 0 leaves the ground unpainted (default 1: range lane and hazard edging). */
  markings?: number;
  /** Shifts how much standing water there is: negative dries the ground, positive floods it (default 0). */
  wet?: number;
  /** Local height offset from shelter, slope or drains, in world coordinates. */
  drainage?: (x: number, z: number) => number;
  /** Allow brief reuse of a stationary eye’s reflection. */
  idleReflectionMs?: number;
  /** Optional venue-specific GLSL before the damp layer. */
  surface?: string;
  /** Optional wetness field and time-dependent disturbances. */
  water?: FloorWater;
};

/** Adds puddles, mirror reflection and painted markings to a standard material. */
export function applyWetFloor(material: THREE.MeshStandardMaterial, reflection: FloorReflection, paint: FloorPaint) {
  material.onBeforeCompile = (shader) => {
    if (paint.water) {
      shader.uniforms.impacts = { value: paint.water.hits };
      shader.uniforms.basinMap = { value: paint.water.field.texture };
      shader.uniforms.basinTransform = { value: paint.water.field.transform };
      shader.uniforms.basinTime = paint.water.clock;
    }
    shader.uniforms.floorShade=reflection.uniforms.shade;
    shader.uniforms.mirrorDepth=reflection.uniforms.mirrorDepth;
    shader.uniforms.clipPlanes=reflection.uniforms.clipPlanes;
    shader.uniforms.tReflection = reflection.uniforms.tReflection;
    shader.uniforms.reflectionMatrix = reflection.uniforms.reflectionMatrix;
    shader.uniforms.reflectionStrength = reflection.uniforms.reflectionStrength;
    shader.uniforms.lanePaint = { value: paint.lane };
    shader.uniforms.edgePaint = { value: paint.edge };
    shader.uniforms.floorMarkings = { value: paint.markings ?? 1 };
    shader.uniforms.floorWetBias = { value: paint.wet ?? 0 };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFloorWorld;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvFloorWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", /* glsl */`#include <common>
        varying vec3 vFloorWorld;
        ${paint.water ? `#define RIPPLE_COUNT ${paint.water.hits.length}
        uniform vec4 impacts[RIPPLE_COUNT];
        uniform sampler2D basinMap;
        uniform vec3 basinTransform;
        uniform float basinTime;` : ""}
        uniform sampler2D floorShade,mirrorDepth;
        uniform vec2 clipPlanes;
        uniform sampler2D tReflection;
        uniform mat4 reflectionMatrix;
        uniform float reflectionStrength;
        uniform vec3 lanePaint;
        uniform vec3 edgePaint;
        uniform float floorMarkings;
        uniform float floorWetBias;
        float floorHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float floorNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(floorHash(i), floorHash(i + vec2(1.0, 0.0)), f.x), mix(floorHash(i + vec2(0.0, 1.0)), floorHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float floorFbm(vec2 p) {
          float sum = 0.0, amplitude = 0.5;
          for (int i = 0; i < 4; i++) { sum += floorNoise(p) * amplitude; p = p * 2.03 + 17.3; amplitude *= 0.5; }
          return sum / 0.9375;
        }
        float floorWet = 0.0;
      `)
      .replace("#include <normal_fragment_maps>", /* glsl */`#include <normal_fragment_maps>
        {
          vec2 slab = vFloorWorld.xz;
          ${material.userData.impact==="snow"||material.userData.impact==="sand" ? `
          float compression = smoothstep(.001,.055,-vFloorWorld.y);
          diffuseColor.rgb *= 1. - .24 * compression;
          roughnessFactor *= 1. - .19 * compression;
          ` : ""}
          float wornTexel = texture2D(roughnessMap, vRoughnessMapUv).g;
          float chips = floorFbm(slab * 9.0);
          // Painted markings: a worn centre lane and hazard edging along both walls.
          float lane = 1.0 - smoothstep(0.19, 0.215, abs(slab.x));
          float edge = (1.0 - smoothstep(0.045, 0.06, abs(abs(slab.x) - 8.62)));
          float hazard = step(0.5, fract((slab.x + slab.y) * 1.6)) * (1.0 - smoothstep(0.19, 0.205, abs(abs(slab.x) - 9.02)));
          float firingLine = (1.0 - smoothstep(0.05, 0.065, abs(slab.y - 4.6))) * step(abs(slab.x), 8.4);
          float coverage = smoothstep(0.30, 0.52, chips + (1.0 - wornTexel) * 0.35);
          float laneMask = lane * coverage * floorMarkings;
          float edgeMask = max(max(edge, hazard), firingLine) * smoothstep(0.24, 0.46, chips + 0.12) * floorMarkings;
          diffuseColor.rgb = mix(diffuseColor.rgb, lanePaint * (0.72 + chips * 0.4), laneMask * 0.94);
          diffuseColor.rgb = mix(diffuseColor.rgb, edgePaint * (0.72 + chips * 0.4), edgeMask * 0.92);
          float painted = max(laneMask, edgeMask);
          roughnessFactor = mix(roughnessFactor, 0.5, painted * 0.8);
          normal = normalize(mix(normal, nonPerturbedNormal, painted * 0.55));
          ${paint.surface ?? ""}
          // Standing water pools in broad low areas; damp halos surround it.
          #ifdef RIPPLE_COUNT
          float basin = texture2D(basinMap,slab*basinTransform.x + basinTransform.yz).r;
          // Keep the 50% contour at the same threshold as wet() on the CPU.
          float feather = mix(.012, .028, chips);
          floorWet = smoothstep(.635 - feather, .635 + feather, basin);
          #else
          float basin = floorFbm(slab * 0.26 + 3.1) + (floorNoise(slab * 1.9) - 0.5) * 0.06 + floorWetBias;
          floorWet = smoothstep(0.615, 0.655, basin);
          #endif
          float damp = smoothstep(0.5, 0.63, basin);
          diffuseColor.rgb *= mix(1.0, 0.56, max(floorWet, damp * 0.7));
          roughnessFactor = mix(roughnessFactor * mix(1.0, 0.62, damp), 0.035, floorWet);
          normal = normalize(mix(normal, nonPerturbedNormal, max(floorWet * 0.985, damp * 0.35)));
          #ifdef RIPPLE_COUNT
          float footprint=max(length(dFdx(slab)),length(dFdy(slab)));
          if (floorWet > .01) {
            vec2 slope = .018*vec2(sin(slab.y*38.+basinTime*2.+chips*4.),cos(slab.x*26.-basinTime*1.4+chips*6.));
            slope*=1.-smoothstep(.031,.12,footprint);
            float crest = 0.;
            for(int i=0;i<RIPPLE_COUNT;i++) {
              float age = impacts[i].z;
              if (age >= .9) continue;
              vec2 d = slab - impacts[i].xy;
              float r = length(d);
              float u = r - age * (1.42-.42*age);
              float v=r-age*.74;
              float wave=cos(u*56.)*exp(-u*u*94.)*(1.-smoothstep(.024,.081,footprint));
              wave+=.54*sin(v*92.)*exp(-v*v*180.-age*2.)*(1.-smoothstep(.014,.054,footprint));
              wave*=1.-smoothstep(.0,.9,age);
              slope += wave*d/max(.001,r)*impacts[i].w;
              crest += max(0.,wave)*impacts[i].w;
            }
            totalEmissiveRadiance += vec3(.095,.145,.165)*floorWet*crest;
            normal = normalize(normal + mat3(viewMatrix)*vec3(slope.x,0.,slope.y) * floorWet * .24);
          }
          #endif
        }
      `)
      .replace("#include <opaque_fragment>", /* glsl */`
        {
          vec2 plan=(vFloorWorld.xz+vec2(11.,30.))/vec2(22.,44.);
          float scale=log2(float(textureSize(floorShade,0).x)/512.);
          vec2 fade=smoothstep(vec2(0.),vec2(.045),min(plan,1.-plan));
          float occlusion=fade.x*fade.y*(
            .42*textureLod(floorShade,plan,.45+scale).r+
            .39*textureLod(floorShade,plan,2.35+scale).r+
            .24*textureLod(floorShade,plan,4.35+scale).r);
          outgoingLight*=1.-min(.74,occlusion)*mix(.83,1.,floorWet);
          if(reflectionStrength>0.){
            vec3 toEye = normalize(cameraPosition - vFloorWorld);
            float facing = clamp(mix(toEye.y,dot(normal,mat3(viewMatrix)*toEye),floorWet), 0.0, 1.0);
            float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
            vec4 projected = reflectionMatrix * vec4(vFloorWorld, 1.0);
            vec2 ripple = (normal.xy - nonPerturbedNormal.xy) * mix(0.09, 0.085, floorWet);
            #ifdef RIPPLE_COUNT
            // Keep the sun glint within bloom range even at grazing incidence.
            outgoingLight /= 1. + max(0.,max(outgoingLight.r,outgoingLight.b)-1.2)*.31;
            #endif
            float gloss = 1.0 - roughnessFactor;
            vec2 uv=projected.xy/projected.w;
            vec2 pixel=1./vec2(textureSize(tReflection,0));
            // A reflected foot touches its image. A distant ceiling scatters
            // across a much wider footprint on the same rough surface.
            float z=texture2D(mirrorDepth,uv).r;
            float d=clipPlanes.x*clipPlanes.y/mix(clipPlanes.y,clipPlanes.x,z);
            float gap=clamp(1.-projected.w/d,0.,1.);
            float spread=roughnessFactor*roughnessFactor*gap;
            float lod=log2(1.+.19*spread/pixel.y);
            vec2 at=uv+ripple*smoothstep(.0,.32,gap);
            vec2 edgeFade=smoothstep(vec2(0.),vec2(.023),min(at,1.-at));
            vec2 delta=pixel*exp2(lod)*vec2(.69,1.12);
            vec3 mirrored=.4*textureLod(tReflection,at,lod).rgb+
              .15*(textureLod(tReflection,at+delta,lod).rgb+textureLod(tReflection,at-delta,lod).rgb+
              textureLod(tReflection,at+vec2(delta.x,-delta.y),lod).rgb+textureLod(tReflection,at+vec2(-delta.x,delta.y),lod).rgb);
            float amount=(fresnel*gloss*gloss+floorWet*.045)*edgeFade.x*edgeFade.y*reflectionStrength;
            outgoingLight=mix(outgoingLight,min(mirrored,vec3(18.)),amount);
          }
        }
        #include <opaque_fragment>
      `);
  };
  material.customProgramCacheKey = () => SHADER_KEY + (material.userData.impact ?? "") + (paint.surface ?? "") + (paint.water?.hits.length ?? 0);
  material.needsUpdate = true;
}
