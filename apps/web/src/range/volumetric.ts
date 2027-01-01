import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";

// Volumetric lighting.
//
// The sun only reaches the range through three roof lights, so the air itself
// should show it. This pass ray-marches the view ray through a thin haze and,
// at every step, asks the sun's own shadow map whether that point is lit. The
// result is true light shafts that are occluded by trusses, ducts and props.
// Local emitters (furnace, lamps) add an analytic in-scatter glow that needs no
// marching. Marching runs at reduced resolution with an aperiodic jitter that the
// depth-aware upsample removes.

const MAX_GLOWS = 4;

const MARCH_SHADER = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    #define STEPS 32
    #define MAX_GLOWS ${MAX_GLOWS}
    uniform sampler2D tDepth;
    uniform sampler2DShadow tShadow;
    uniform mat4 shadowMatrix;
    uniform mat4 projectionInverse;
    uniform mat4 cameraWorld;
    uniform vec3 eye;
    uniform vec3 sunDirection;
    uniform vec3 sunColor;
    uniform vec3 hazeColor;
    uniform float density;
    uniform float skylightPitch;
    uniform float hazeTop;
    uniform float hazeFade;
    uniform float time;
    uniform vec3 glowPosition[MAX_GLOWS];
    uniform vec3 glowColor[MAX_GLOWS];
    varying vec2 vUv;

    // Mix integer pixel coordinates rather than a linear phase ramp. The
    // old ramp aligned the jitter of neighbouring rays into diagonal rows.
    float marchPhase(vec2 p) {
      uvec2 pixel = uvec2(p);
      uint h = pixel.x * 1597334677u ^ pixel.y * 3812015801u;
      h = (h ^ (h >> 16u)) * 2246822519u;
      h = (h ^ (h >> 13u)) * 3266489917u;
      return float(h >> 8u) * (1.0 / 16777216.0);
    }
    #ifdef DENSITY_VOLUME
    uniform highp sampler3D densityVolume;
    float noise(vec3 p) {
      vec3 f = fract(p);
      return texture(densityVolume,(floor(p) + f*f*(3.-2.*f) + .5)/32.).r;
    }
    #else
    float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float noise(vec3 p) {
      vec3 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
        f.z);
    }
    #endif

    void main() {
      float depth = texture2D(tDepth, vUv).x;
      vec4 view = projectionInverse * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
      view /= view.w;
      vec3 world = (cameraWorld * view).xyz;
      vec3 ray = world - eye;
      float reach = min(length(ray), 46.0);
      vec3 direction = normalize(ray);

      // Forward-scattering phase function: shafts brighten when looking toward the sun.
      float cosine = clamp(dot(direction, -sunDirection),-1.,1.);
      float g = 0.52;
      float phase = (1.0 - g * g) / (4.0 * 3.14159 * pow(1.0 + g * g - 2.0 * g * cosine, 1.5));

      if(direction.y > .001 && eye.y < hazeTop) reach=min(reach,(hazeTop-eye.y)/direction.y);
      float stride = reach / float(STEPS);
      float jitter = marchPhase(gl_FragCoord.xy);
      vec3 scatter = vec3(0.0);
      float transmittance = 1.0;
      vec3 drift = vec3(time * 0.035, time * -0.012, time * 0.02);
      for (int i = 0; i < STEPS; i++) {
        vec3 p = eye + direction * (float(i) + (.35+.3*fract(jitter + float(i)*.61803399))) * stride;
        vec4 coordinate = shadowMatrix * vec4(p, 1.0);
        coordinate.xyz /= coordinate.w;
        float lit = 0.0;
        if (coordinate.x > 0.0 && coordinate.x < 1.0 && coordinate.y > 0.0 && coordinate.y < 1.0 && coordinate.z < 1.0) {
          lit = texture(tShadow, vec3(coordinate.xy, coordinate.z - 0.0006));
        }
        // Preserve the actual sun occluders, without a second synthetic roof grid.
        float swirl = .94 + .12 * noise(p * .31 + drift);
        // The haze belongs to the venue: nothing scatters above its ceiling.
        float local = density * swirl * (1.0 + 0.5 * (1.-smoothstep(0.,2.4,p.y))) * (1.0 - smoothstep(hazeTop - max(.001,hazeFade), hazeTop, p.y));
        scatter += transmittance * (sunColor * phase * lit * 1.24 + hazeColor*.55) * local * stride;
        transmittance *= exp(-local * stride * 0.85);
      }

      // Closed-form in-scatter from point emitters along the ray.
      for (int i = 0; i < MAX_GLOWS; i++) {
        vec3 q = eye - glowPosition[i];
        float b = dot(direction, q);
        float h = sqrt(max(dot(q, q) - b * b, 0.0025));
        float integral = (atan((reach + b) / h) - atan(b / h)) / h;
        scatter += glowColor[i] * integral * density;
      }
      gl_FragColor = vec4(scatter, transmittance);
    }
  `,
};

const COMPOSITE_SHADER = {
  vertexShader: MARCH_SHADER.vertexShader,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 lens; // aperture in pixels, inspection blend
    uniform vec2 pixel;
    #ifdef RANGE_AO
      uniform sampler2D tOcclusion;
      uniform float aoStrength;
    #endif
    uniform sampler2D tVolume;
    uniform sampler2D tDepth;
    uniform vec2 texel;
    uniform float near;
    uniform float far;
    varying vec2 vUv;
    float linearDepth(float d) { return near * far / (far - d * (far - near)); }
    // Continuous cubic support reaches zero at the outer taps. A moving
    // 3x3 neighbourhood dropped nonzero weights along every texel boundary.
    vec2 cubic(vec2 x) {
      vec2 a = max(vec2(0.), 2.-abs(x)), b = max(vec2(0.), 1.-abs(x));
      return a*a*a - 4.*b*b*b;
    }
    void main() {
      float centre = linearDepth(texture2D(tDepth, vUv).x);
      vec4 sum = vec4(0.0);
      float total = 0.0;
      // Gather actual half-resolution texel centres. Comparing depth at
      // the same centres keeps roof frames and leaves out of adjacent rays.
      vec2 base=floor(vUv/texel-.5)+.5;
      for(int i=0;i<16;i++){
        vec2 tapUV=(base+vec2(i%4-1,i/4-1))*texel;
        vec2 delta=(tapUV-vUv)/texel;
        float z=linearDepth(texture2D(tDepth,tapUV).x);
        float dz=(z-centre)/max(.2,centre);
        vec2 kernel=cubic(delta);
        float weight=kernel.x*kernel.y/(1.+550.*dz*dz);
        sum+=texture2D(tVolume,tapUV)*weight;
        total+=weight;
      }
      vec4 volume = total > .00001 ? sum / total : texture2D(tVolume,vUv);
      vec4 scene = texture2D(tDiffuse, vUv);
      // Focus in diopters. A median of three rays rejects thin foreground
      // obstructions. The weapon and UI are composed after this pass.
      float leftD = texture2D(tDepth,vec2(.492,.5)).r;
      float midD = texture2D(tDepth,vec2(.5)).r;
      float rightD = texture2D(tDepth,vec2(.508,.5)).r;
      float subject = linearDepth(clamp(midD,min(leftD,rightD),max(leftD,rightD)));
      float focus = mix(1./clamp(subject,1.3,36.),1.6,lens.y);
      float coc = abs(focus - 1./max(centre,.45));
      float blur = min(5.,lens.x * max(0.,coc-.065));
      if (blur > .42) {
        vec3 radiance = scene.rgb;
        float coverage = 1.;
        vec2 axis = vec2(1.,0.);
        for(int i=0;i<10;i++){
          axis = mat2(-.73737,.67549,-.67549,-.73737)*axis;
          vec2 offsetUV = vUv + pixel*axis*blur*sqrt((float(i)+.5)*.1);
          float z = linearDepth(texture2D(tDepth,offsetUV).r);
          // Keep distant bright edges from bleeding over focused geometry.
          float weight = 1.-smoothstep(.10,.44,abs(z-centre)/max(.2,centre));
          radiance += texture2D(tDiffuse,offsetUV).rgb*weight;
          coverage += weight;
        }
        scene.rgb = mix(scene.rgb,radiance/coverage,smoothstep(.42,1.2,blur));
      }
      #ifdef RANGE_AO
        vec4 ao = texture2D(tOcclusion, vUv);
        scene.rgb *= mix(vec3(1.), clamp(ao.rgb,0.,1.), aoStrength);
      #endif
      gl_FragColor = vec4(scene.rgb * volume.a + volume.rgb, scene.a);
    }
  `,
};

export type Glow = { position: THREE.Vector3; color: THREE.Color };

export class VolumetricPass extends Pass {
  readonly glows: Glow[] = [];
  /** Fraction of display resolution along each axis for the low-frequency haze. */
  resolutionScale = 0.5;
  sunScatter = 1;
  skylightPitch = 0;
  density = 0.015;
  /** World height above which the air is clear, and how gradually it clears. */
  ceiling = 6.3;
  ceilingFade = 0.25;
  /** Ambient in-scatter colour of the haze (live: change it to restage the room). */
  readonly haze: THREE.Color;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sun: THREE.DirectionalLight;
  private readonly depth: THREE.Texture;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly march: THREE.ShaderMaterial;
  readonly lens = new THREE.Vector2(2.2,0);
  private readonly composite: THREE.ShaderMaterial;
  private readonly quad = new FullScreenQuad();
  private elapsed = 0;
  private densityVolume?: THREE.Data3DTexture;
  /** Cache the 8 hash evaluations per march step in a 32 KiB wrapping volume. */
  private resolvedColor: THREE.Texture | null = null;

  useOcclusion(texture: THREE.Texture, strength: number, sceneColor: THREE.Texture | null) {
    this.resolvedColor = sceneColor;
    this.composite.defines.RANGE_AO = 1;
    this.composite.uniforms.tOcclusion = { value: texture };
    this.composite.uniforms.aoStrength = { value: strength };
    this.composite.needsUpdate = true;
  }

  useDensityVolume() {
    if (this.densityVolume) return;
    let seed = 412;
    const values = Uint8Array.from({ length: 32 ** 3 }, () => (seed = (seed * 16807) % 2147483647) & 255);
    const volume = new THREE.Data3DTexture(values, 32, 32, 32);
    volume.format = THREE.RedFormat;
    volume.wrapS = volume.wrapT = volume.wrapR = THREE.RepeatWrapping;
    volume.minFilter = volume.magFilter = THREE.LinearFilter;
    volume.needsUpdate = true;
    this.densityVolume = volume;
    this.march.defines.DENSITY_VOLUME = 1;
    this.march.uniforms.densityVolume = { value: volume };
    this.march.needsUpdate = true;
  }

  constructor(camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight, depth: THREE.Texture, haze: THREE.Color) {
    super();
    this.camera = camera;
    this.haze = haze;
    this.sun = sun;
    this.depth = depth;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.march = new THREE.ShaderMaterial({
      ...MARCH_SHADER,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDepth: { value: depth },
        tShadow: { value: null },
        shadowMatrix: { value: new THREE.Matrix4() },
        projectionInverse: { value: new THREE.Matrix4() },
        cameraWorld: { value: new THREE.Matrix4() },
        eye: { value: new THREE.Vector3() },
        sunDirection: { value: new THREE.Vector3(0, -1, 0) },
        sunColor: { value: new THREE.Color() },
        hazeColor: { value: haze },
        density: { value: this.density },
        skylightPitch: { value: 0 },
        hazeTop: { value: this.ceiling },
        hazeFade: { value: this.ceilingFade },
        time: { value: 0 },
        glowPosition: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Vector3(0, -100, 0)) },
        glowColor: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Color(0, 0, 0)) },
      },
    });
    this.composite = new THREE.ShaderMaterial({
      ...COMPOSITE_SHADER,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        lens: { value:this.lens },
        pixel: { value:new THREE.Vector2() },
        tVolume: { value: this.target.texture },
        tDepth: { value: depth },
        texel: { value: new THREE.Vector2() },
        near: { value: camera.near },
        far: { value: camera.far },
      },
    });
  }

  setSize(width: number, height: number) {
    const w = Math.max(2, Math.floor(width * this.resolutionScale)),
      h = Math.max(2, Math.floor(height * this.resolutionScale));
    this.target.setSize(w, h);
    this.composite.uniforms.texel.value.set(1 / w, 1 / h);
  }

  render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    deltaTime: number,
  ) {
    const shadow = this.sun.shadow.map?.depthTexture ?? null;
    const u = this.march.uniforms;
    this.elapsed += deltaTime;
    u.tShadow.value = shadow;
    u.shadowMatrix.value.copy(this.sun.shadow.matrix);
    u.projectionInverse.value.copy(this.camera.projectionMatrixInverse);
    u.cameraWorld.value.copy(this.camera.matrixWorld);
    u.eye.value.setFromMatrixPosition(this.camera.matrixWorld);
    u.sunDirection.value.copy(this.sun.target.position).sub(this.sun.position).normalize();
    u.sunColor.value.copy(this.sun.color).multiplyScalar(shadow ? this.sun.intensity * this.sunScatter : 0);
    u.density.value = this.density;
    u.skylightPitch.value = this.skylightPitch;
    u.hazeTop.value = this.ceiling;
    u.hazeFade.value = this.ceilingFade;
    u.time.value = this.elapsed;
    for (let i = 0; i < MAX_GLOWS; i += 1) {
      const glow = this.glows[i];
      if (glow) {
        u.glowPosition.value[i].copy(glow.position);
        u.glowColor.value[i].copy(glow.color);
      } else u.glowColor.value[i].setScalar(0);
    }
    this.quad.material = this.march;
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);

    this.composite.uniforms.pixel.value.set(1/readBuffer.width,1/readBuffer.height);
    this.composite.uniforms.tDiffuse.value = this.resolvedColor ?? readBuffer.texture;
    this.quad.material = this.composite;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.target.dispose();
    this.densityVolume?.dispose();
    this.march.dispose();
    this.composite.dispose();
    this.quad.dispose();
  }
}
