import * as THREE from "three";

// A single invalid half-float would otherwise spread across the five
// successive bloom blurs, obscuring even the separately lit weapon.
export function protectBloom(bright: THREE.ShaderMaterial) {
  bright.fragmentShader = bright.fragmentShader.replace("float v = luminance", `
    if (any(isnan(texel)) || any(isinf(texel))) texel = vec4(0.);
    texel = clamp(texel, 0., 128.);
    float v = luminance`);
}

// Linear-light grade before the shared ACES output. Multiply shadows to keep
// black neutral and preserve dark leather, especially on the entrance side.
export const FOUNDRY_GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    shutter: { value: new THREE.Vector2() },
    toneMappingExposure: { value: 1 },
    shadowTint: { value: new THREE.Color(0.968, 0.99, 1.055) },
    lightTint: { value: new THREE.Color(1.058, 1.009, 0.961) },
  },
  vertexShader: `varying vec2 vUv;
    void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `
    #ifndef TONE_MAPPING
    #include <tonemapping_pars_fragment>
    #endif
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform vec3 shadowTint, lightTint;
    uniform vec2 shutter;
    void main(){
      vec3 rgb = texture2D(tDiffuse,vUv).rgb;
      // Recover small-scale contrast after bloom and multisampling, without dark HDR halos.
      vec2 px = 1. / vec2(textureSize(tDiffuse,0));
      vec3 blur = (texture2D(tDiffuse,vUv + px.xy).rgb + texture2D(tDiffuse,vUv - px.xy).rgb
                 + texture2D(tDiffuse,vUv + vec2(px.x,-px.y)).rgb + texture2D(tDiffuse,vUv - vec2(px.x,-px.y)).rgb)*.25;
      if (any(isnan(blur)) || any(isinf(blur))) blur = vec3(0.);
      if (any(isnan(rgb)) || any(isinf(rgb))) rgb = blur;
      rgb = clamp(rgb, 0., 512.);
      rgb += clamp((rgb-blur)*.36,-.22*rgb,.26*rgb);
      float y = dot(rgb,vec3(.2126,.7152,.0722));
      vec2 uv = 2. * vUv - 1.;
      if(dot(shutter,shutter)>1.e-7){
        vec2 offset=shutter*smoothstep(.22,1.,dot(uv,uv));
        rgb=mix(rgb,(texture2D(tDiffuse,vUv+offset).rgb+texture2D(tDiffuse,vUv-offset).rgb)*.5,.38);
        if (any(isnan(rgb)) || any(isinf(rgb))) rgb = blur;
        y=dot(rgb,vec3(.2126,.7152,.0722));
      }
      rgb = mix(vec3(y),rgb,1.099);
      rgb *= mix(shadowTint,lightTint,smoothstep(.0,.28,y));
      rgb *= .917 + .11*smoothstep(.0,.28,y);
      rgb *= 1. - .13*smoothstep(.5,1.95,dot(uv,uv));
      // Same ACES and output transfer as OutputPass, before FXAA. Avoid an
      // intermediate full-resolution HDR store and read between the two.
      gl_FragColor = sRGBTransferOETF(vec4(ACESFilmicToneMapping(max(rgb,vec3(0.))),1.));
    }`,
};

// The arms share one atlas. Its lower-left island is the sleeve. Separate
// leather, skin and twill before lights, so even the muzzle flash respects them.
export function finishArms(material: THREE.MeshStandardMaterial) {
  material.normalScale.setScalar(1.46);
  material.aoMapIntensity = 0.78;
  material.customProgramCacheKey = () => "foundry-twill";
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <roughnessmap_fragment>",
        `
      #include <roughnessmap_fragment>
      vec2 st = vMapUv;
      float flesh = smoothstep(.024,.08,diffuseColor.r - diffuseColor.b);
      float cloth = (1. - smoothstep(.545,.65,st.x)) * smoothstep(.31,.43,st.y) * (1.-flesh);
      vec2 weave = st*vec2(182.,227.);
      float fibre = sin(6.283*weave.x)*sin(6.283*weave.y);
      fibre *= 1.-smoothstep(.2,.6,max(fwidth(weave.x),fwidth(weave.y)));
      float pores = fract(sin(dot(floor(st*1024.),vec2(17.37,58.31)))*471.19)-.5;
      vec3 leather = (diffuseColor.rgb * 1.75 + vec3(.008,.009,.011)) * (1.+.2*pores);
      float cuff = smoothstep(.445,.45,st.y) * (1.-smoothstep(.493,.5,st.y));
      vec3 twill = (vec3(.014,.02,.031) + diffuseColor.rgb * vec3(2.4,2.9,3.2)) * (1. + fibre*.4);
      float seam = abs(st.y-.458);
      float binding=1.-smoothstep(.016,.017,seam);
      float rib = sin(st.x*682.) * (1.-smoothstep(.006,.011,fwidth(st.x)));
      twill *= 1. - cuff*(.34+.16*rib);
      twill=mix(twill,vec3(.008,.015,.017)*(1.2+fibre*.34),binding*.91);
      float stitch = (1.-smoothstep(.001,.002,abs(seam-.009))) * smoothstep(-.7,.1,sin(st.x*526.));
      twill *= 1. - .45*(1.-smoothstep(.002,.006,seam));
      twill += vec3(.245,.115,.038)*stitch;
      diffuseColor.rgb = mix(mix(leather,twill,cloth),diffuseColor.rgb * vec3(.87,.75,.68),flesh);
      roughnessFactor = mix(mix(.31+.19*roughnessFactor, .66+.12*fibre,cloth), .56,flesh);
    `,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `
      #include <normal_fragment_maps>
      float relief = cloth * (.018*fibre+.28*stitch+.115*binding+.13*cuff) + .035*pores*(1.-flesh);
      normal = normalize(normal - vec3(dFdx(relief),dFdy(relief),0.));
    `,
      );
  };
}

// A single, camera-relative bounce source representing the closest lit station
// and the furnace. Its light is composited in linear space to avoid colour pops.
export function foundryBounce(scene: THREE.Scene, stations: THREE.PointLight[]) {
  const bounce = new THREE.PointLight(0xffffff, 0, 0, 2);
  scene.add(bounce);
  const position = new THREE.Vector3(),
    direction = new THREE.Vector3(),
    to = new THREE.Vector3();
  const fire = new THREE.Color(0xff631d);
  return (eye: THREE.Vector3, inverseView: THREE.Quaternion, mood: number) => {
    direction.set(0, 0, 0);
    bounce.color.setRGB(0, 0, 0);
    const add = (color: THREE.Color, power: number) => {
      const d = to.subVectors(position, eye);
      const weight = power / (1 + d.lengthSq());
      direction.addScaledVector(d.normalize(), weight);
      bounce.color.r += color.r * weight;
      bounce.color.g += color.g * weight;
      bounce.color.b += color.b * weight;
    };
    for (const light of stations) {
      light.getWorldPosition(position);
      add(light.color, light.intensity * 0.59);
    }
    position.set(9.3, 1.45, -11.6);
    add(fire, 16 * (1 - mood));
    bounce.position.copy(direction).normalize().applyQuaternion(inverseView).multiplyScalar(3);
    bounce.position.z -= 1.4;
    bounce.intensity = 9;
  };
}

// Tiny fasteners, mesh guards and cables contribute little in a rough mirror
// or a half-resolution normal buffer. Keep emitters and moving groups intact.
// Evaluate once, after the room's world transforms and instances are final.
export function classifyFoundryDetails(scene: THREE.Scene, mirrorHidden: THREE.Object3D[]) {
  const hidden = new Set(mirrorHidden);
  const omit = new Set<THREE.Object3D>();
  const transform = new THREE.Matrix4();
  scene.updateMatrixWorld(true);
  scene.traverseVisible((object) => {
    if (
      !(object instanceof THREE.Mesh) ||
      object.children.length ||
      object instanceof THREE.SkinnedMesh ||
      (hidden.has(object) && !object.userData.trim)
    )
      return;
    const m = object.material;
    if (Array.isArray(m) || !m.isMeshStandardMaterial || m.emissiveMap || m.emissive.getHex() || m.transparent) return;
    const bounds = object.geometry;
    if (!bounds.boundingSphere) bounds.computeBoundingSphere();
    // Bound a single instance, not the distance between the first and last fitting.
    let scale = 1;
    if (object instanceof THREE.InstancedMesh) {
      scale = 0;
      for (let i = 0; i < object.count; i++) {
        object.getMatrixAt(i, transform);
        scale = Math.max(scale, transform.getMaxScaleOnAxis());
      }
    }
    const radius = bounds.boundingSphere!.radius * object.matrixWorld.getMaxScaleOnAxis() * scale;
    if (!hidden.has(object) && (radius < 0.43 || object.userData.trim)) mirrorHidden.push(object);
    if (radius < 0.23 || object.userData.trim) omit.add(object);
  });
  return omit;
}

// Slab cuts, traffic polish, oil-darkened tyre tracks and scuffed safety
// markings. Work in metres, under the water and reflection layers.
export const FOUNDRY_FLOOR = `
  // Bare aggregate catches grazing light between the dark, polished wheel ruts.
  float grit = floorNoise(slab * 83.) - .5;
  float abrasion = floorNoise(slab * vec2(29.,.83) + chips*.9);
  float etch = smoothstep(.47,.73, chips + grit*.35 + .17*abrasion);
  float bare = smoothstep(.42,.85, chips + .37*grit + .14*abrasion);
  diffuseColor.rgb *= (.67+.43*etch+.22*abrasion+grit*.34);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.113,.108,.103),.59*bare*painted);
  roughnessFactor = clamp(roughnessFactor*(.74+.28*etch)+.092*grit,.21,.97);
  normal = normalize(normal + vec3(dFdx(grit),dFdy(grit),0.)*.13);
  vec2 panel = slab + vec2(2.4,1.);
  vec2 cell = vec2(3.2,3.8);
  vec2 dist = abs(fract(panel/cell+.5)-.5)*cell;
  float width = max(.001, min(.07,dist.x<dist.y?fwidth(slab.x):fwidth(slab.y)));
  float joint = min(dist.x,dist.y) + (chips-.5)*.021;
  float cut = 1.-smoothstep(.005,.012+width,joint);
  float lip = 1.-smoothstep(.013,.031+width,joint);
  float wheel = abs(abs(abs(slab.x+.32*sin(slab.y*.44))-3.55)-.69);
  float rubber = (1.-smoothstep(.055,.122,wheel)) * smoothstep(.3,.72,chips);
  float tire = rubber*(.55+.45*sin(slab.y*49.+wheel*82.));
  float end = abs(slab.y-4.28);
  float line = 1.-smoothstep(.10,.12+width,end);
  float stripes = smoothstep(-.12,.12,sin((abs(slab.x)-slab.y)*14.));
  float paintZone = line * smoothstep(.52,.59,abs(slab.x)) * (1.-smoothstep(5.3,5.4,abs(slab.x)));
  float edgeTicks = (1.-smoothstep(.035,.05,abs(abs(slab.x)-2.34))) * (1.-smoothstep(.16,.18,abs(fract(slab.y)-.5)));
  float flake = smoothstep(.18,.56,chips+.24*(1.-wornTexel)-grit*.42);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.018),lanePaint,stripes),paintZone*flake*.89);
  diffuseColor.rgb = mix(diffuseColor.rgb,edgePaint,edgeTicks*flake*.64);
  diffuseColor.rgb *= (1. + .2*lip - .82*cut) * (1.-.52*tire);
  roughnessFactor = mix(roughnessFactor, .43, max(paintZone*.6,rubber));
  roughnessFactor = mix(roughnessFactor,.97,cut);
  normal = normalize(normal + vec3(dFdx(lip),dFdy(lip),0.)*.29);
`;
