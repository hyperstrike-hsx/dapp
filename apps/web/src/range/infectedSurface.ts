import * as THREE from "three";

// The material ID is baked per panel. Noise and wounds are projected before skinning,
// so a tear stays on the same thread while the animation or a detached part moves.
export function infectionMap() {
  const size = 256,
    data = new Uint8Array(size * size * 4);
  let seed = 5701;
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < data.length; i++) data[i] = noise() * 256;
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function infectedSurface(
  map: THREE.Texture,
  maps: {
    face: THREE.Texture;
    gear: THREE.Texture;
    legs: THREE.Texture;
    detail: THREE.Texture;
    normal?: THREE.Texture;
    shirtNormal?: THREE.Texture;
  },
  eyeCenter?: [number, number],
) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, envMapIntensity: 0.91 });
  if (maps.normal) {
    material.normalMap = maps.normal;
    material.normalScale.setScalar(0.87);
    material.side = THREE.DoubleSide;
  }
  const eyes = new THREE.Color(1.9, 1.05, 0.17);
  const gaze = new THREE.Vector3();
  const hits = Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 0));
  const ages = new Float32Array(hits.length);
  let next = 0;
  material.customProgramCacheKey = () => (maps.normal ? "infected-sculpt" : "infected-crew");
  material.onBeforeCompile = (shader) => {
    shader.uniforms.infNoise = { value: map };
    shader.uniforms.infFace = { value: maps.face };
    shader.uniforms.infGear = { value: maps.gear };
    if (maps.normal) shader.uniforms.infClothNormal = { value: maps.shirtNormal ?? maps.normal };
    shader.uniforms.infLeg = { value: maps.legs };
    shader.uniforms.infDetail = { value: maps.detail };
    shader.uniforms.infCenter = { value: new THREE.Vector2(...(eyeCenter ?? [0, 0])) };
    shader.uniforms.infGaze = { value: gaze };
    shader.uniforms.infEyes = { value: eyes };
    shader.uniforms.infAge = { value: ages };
    shader.uniforms.infHits = { value: hits };
    const varyings = "varying vec4 vArt; varying float vEye; varying vec3 vBind; varying float vFinish;\n";
    shader.vertexShader =
      varyings +
      "attribute vec4 _finish;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      vArt=vec4(uv,_finish.y/255.,_finish.z); vEye=_finish.w/255.;vBind=position;vFinish=_finish.x;
    `,
      );
    shader.fragmentShader =
      varyings +
      `
      uniform sampler2D infNoise,infFace,infGear,infLeg,infDetail;
      #ifdef USE_NORMALMAP_TANGENTSPACE
      uniform sampler2D infClothNormal;
      #endif
      uniform vec2 infCenter;
      uniform vec3 infEyes,infGaze;
      uniform vec4 infHits[5];
      uniform float infAge[5];
    ` +
      shader.fragmentShader
        .replace(
          "#include <metalnessmap_fragment>",
          `
      #include <metalnessmap_fragment>
      // Fabric, epidermis, leather, steel, tissue, iris and enamel.
      vec3 p=vBind;
      vec2 uvCrew=vec2(p.x+.62*p.z,p.y+.31*p.z)/256.;
      vec2 crossCrew=vec2(p.z-.68*p.x,p.x+p.y*.53)/256.;
      vec4 grime=.56*texture2D(infNoise,uvCrew*.18)+.44*texture2D(infNoise,crossCrew*.211);
      vec4 pits=.6*texture2D(infNoise,uvCrew*1.12)+.4*texture2D(infNoise,crossCrew*1.43);
      vec4 grainCrew=.6*texture2D(infNoise,uvCrew*6.)+.4*texture2D(infNoise,crossCrew*7.);
      float fibre=sin((p.x+p.z)*23.)*sin((p.y-p.z*.7)*26.);
      fibre*=1.-smoothstep(.012,.13,length(fwidth(p)));
      float fleck=.47*grime.r+.31*pits.g+.22*grainCrew.a;
      float cloth=1.-step(.5,vFinish),skin=1.-step(.48,abs(vFinish-1.));
      float wet=1.-step(.48,abs(vFinish-4.));
      float iron=1.-step(.48,abs(vFinish-3.));
      float eye=smoothstep(.23,.82,vEye);
      float hairCrew=1.-step(.48,abs(vFinish-7.));
      float throat=smoothstep(7.1,7.96,vFinish);
      float enamel=1.-step(.48,abs(vFinish-6.));
      float veins=1.-smoothstep(.018,.069,abs(.72*grime.b+.28*pits.a-.57));
      vec3 base=diffuseColor.rgb;
      base*=.69+.56*fleck+.19*grainCrew.g+cloth*fibre*.18;
      base=mix(base,base*vec3(.69,.85,.82),skin*(.5+.48*grime.a));
      base=mix(base,base*vec3(.63,.39,.59),skin*(.44*veins+.48*smoothstep(.57,.84,fleck)));
      // Oxide at cuffs, dragged mud on boots, soaked canvas at the throat.
      float mud=1.-smoothstep(3.,43.,p.y+12.*grime.g);
      float neckStain=length((p-vec3(-3.,144.,7.))*vec3(1.,.51,1.));
      float streak=texture2D(infNoise,uvCrew*vec2(1.6,.083)).b;
      float soaked=(1.-smoothstep(2.,11.,neckStain+10.*(.5-fleck)+6.*(.5-streak)))*step(1.,p.z);
      float rust=smoothstep(.64,.77,fleck+.15*grime.b);
      float stained=clamp(.65*soaked+.88*rust+.3*mud,0.,1.)*(1.-eye)*(1.-enamel)*(.22+.78*cloth);
      base=mix(base,vec3(.064,.009,.006)*(.5+grime.g),stained);
      // Projected UVs are baked in centimetre bind space. Explicit gradients
      // keep the mip choice stable across atlas branches and gear boundaries.
      vec2 dx=dFdx(vArt.xy),dy=dFdy(vArt.xy);
      vec4 art=vec4(0.);
      if(vArt.w>.5){
        if(vArt.w>6.5){
          art=vArt.w>7.5?textureGrad(infGear,vArt.xy,dx,dy):textureGrad(infFace,vArt.xy,dx,dy);
          // Dried blood around the mouth and along exposed tendons. Keep
          // this in bind space so injury decals can still be layered on top.
          float lipsCrew=length(vec3(p.x*.87,(p.y-infCenter.y+6.6)*1.32,(p.z-9.)*1.04));
          float smearCrew=(1.-smoothstep(3.,7.4,lipsCrew+5.*(fleck-.5)))*step(4.,p.z);
          float runoffCrew=(1.-smoothstep(0.,19.,infCenter.y-7.-p.y))*step(p.y,infCenter.y-7.)*
            (1.-smoothstep(1.7,5.,abs(p.x)))*step(4.,p.z)*smoothstep(.38,.72,streak);
          float bruisesCrew=smoothstep(.57,.74,fleck+.14*grime.a+.11*veins);
          float necrosisCrew=max(smearCrew,max(runoffCrew,smoothstep(52.,76.,abs(p.x))*.53));
          art.rgb*=mix(vec3(1.),vec3(.5,.32,.39),skin*bruisesCrew);
          art.rgb=mix(art.rgb,vec3(.135,.011,.008)*(.31+1.4*pits.r),skin*necrosisCrew*(.43+.56*bruisesCrew));
          wet=max(wet,skin*necrosisCrew*.62);
          art.rgb*=mix(vec3(.82,.89,.92),vec3(.59,.68,.67),skin)*(.78+.36*fleck);
        }
        else if(vArt.w<1.5){
          art=textureGrad(infFace,vArt.xy,dx,dy);
          art.rgb=mix(art.rgb,vec3(dot(art.rgb,vec3(.26,.65,.09))),.16)*vec3(.93,1.,1.);
        }
        else if(vArt.w<2.5)art=textureGrad(infGear,vArt.xy,dx,dy);
        else if(vArt.w<3.5)art=textureGrad(infLeg,vArt.xy,dx,dy);
        else art=textureGrad(infDetail,vArt.xy,dx,dy);
      }
      float coverage=vArt.z*art.a;
      if(vArt.w>5.5 && vArt.w<6.5){
        float strand=sin(vArt.x*1901.+sin(vArt.y*35.)*.79);
        float widthCrew=length(vec2(dx.x,dy.x));
        art.rgb*=.72+.29*strand*(1.-smoothstep(.0006,.002,widthCrew));
      }
      // Use the vein and hair swatches across the uncovered scalp, neck,
      // knuckles and forearms. Mirror the swatch at every tile boundary.
      vec2 patchUV=vec2(p.x+.49*p.z,p.y+.21*p.z)*.056;
      vec2 detailUV=.02+.29*abs(fract(patchUV*.5)*2.-1.);
      float hideCrew=1.-step(.45,abs(vFinish-2.));
      if(abs(vFinish-7.)<.48)detailUV.x+=.333;
      if(hideCrew>.5)detailUV.y=.887+.27*detailUV.y;
      vec4 detail=texture2D(infDetail,detailUV);
      if(abs(vFinish-7.)<.48)base=mix(base,detail.rgb,detail.a*.46);
      if(hideCrew>.5)base=mix(base,detail.rgb*vec3(.69,.75,.86),detail.a*.53);
      if(skin>.5){
        float vascular=clamp(dot(detail.rgb,vec3(.85,1.45,1.2)),.24,1.26);
        base*=mix(vec3(1.),vec3(.96,.95,1.)*vascular,detail.a);
        float dried=smoothstep(.57,.72,fleck+.15*grime.b+.16*smoothstep(69.,81.,abs(p.x)));
        base=mix(base,vec3(.084,.009,.006)*(.52+pits.g),dried*.86);
      }
      art.rgb*=1.14+(.5-grainCrew.r)*.15;
      art.rgb=mix(art.rgb,vec3(.055,.006,.003),.6*stained);
      base=mix(base,art.rgb,coverage);
      base=mix(base,vec3(.014,.0018,.003)*(.47+.74*grime.r),throat);
      base=mix(base,base*vec3(.91,.97,1.08)+vec3(.042,.039,.037),eye);
      // Cornea in bind space so the iris moves underneath the deforming lids.
      // Fade the small features out before they become subpixel highlights.
      float pixelCrew=length(fwidth(p.xy));
      if(eye>0. && infCenter.x>0.){
        vec2 centre=vec2(sign(p.x)*infCenter.x,infCenter.y);
        vec2 iris=p.xy-centre-infGaze.xy;
        float radiusCrew=length(iris);
        float irisMask=eye*(1.-smoothstep(.38,.57,radiusCrew))*(1.-smoothstep(.32,.93,pixelCrew));
        float haze=.55+.19*grainCrew.a+.06*sin(28.*atan(iris.y,iris.x+.0001)+9.*radiusCrew);
        float pupil=1.-smoothstep(.09,.21,radiusCrew);
        vec3 cloud=vec3(.29,.335,.325)*haze*(1.-.72*pupil);
        cloud*=1.-.59*smoothstep(.33,.46,radiusCrew);
        vec2 catchLight=iris-vec2(-.19,.15);
        cloud+=vec3(.89,.97,1.)*exp(-dot(catchLight,catchLight)/.005);
        base=mix(base,cloud,irisMask*.89);
        base*=1.-.78*infGaze.z*eye;
        eye*=1.-infGaze.z;
      }
      float heightCrew=dot(art.rgb,vec3(.26,.65,.09))*coverage+hideCrew*detail.r*.66;
      float depthCrew=0.;
      for(int i=0;i<5;i++){
        vec4 h=infHits[i];
        if(h.w<.01)continue;
        vec3 woundVec=(p-h.xyz)/h.w;
        float r=length(woundVec);
        float edge=r+.55*(.5-fleck)+.17*(.5-pits.a);
        float bruise=(1.-smoothstep(.56,1.42,edge))*step(.01,h.w);
        float core=(1.-smoothstep(.18,.47,edge))*step(.01,h.w);
        // Narrow runs grow away from the impact before the cloth darkens.
        float run=length(woundVec.xz);
        float extent=3.35*smoothstep(0.,2.2,infAge[i])*(.45+.84*streak);
        float drip=(1.-smoothstep(.18,.63,run))*smoothstep(.51,.68,streak+.16*pits.g)
          *step(woundVec.y,0.)*(1.-smoothstep(extent,extent+.32,-woundVec.y));
        float splash=(1.-smoothstep(1.05,1.84,r))*smoothstep(.59,.72,pits.b+.12*grainCrew.a);
        float bloodMask=max(bruise,max(drip,splash));
        float fresh=1.-smoothstep(.8,6.,infAge[i]);
        vec3 bloodTone=mix(vec3(.085,.003,.001),vec3(.32,.008,.003),fresh);
        base=mix(base,bloodTone*(.31+.93*pits.r),bloodMask);
        base=mix(base,vec3(.019,.0007,.001),core);
        wet=max(wet,bloodMask*(.45+.55*fresh));
        depthCrew+=.61*bruise-1.2*core+.28*drip;
      }
      metalnessFactor=.77*iron;
      roughnessFactor=clamp(.53+.32*cloth+.09*skin-.19*iron-.24*enamel+.18*(pits.r-.5)-.12*stained,.17,.94);
      roughnessFactor=mix(roughnessFactor,.24+.11*pits.a,wet);
      roughnessFactor=mix(roughnessFactor,.17,eye);
      roughnessFactor=mix(roughnessFactor,.57+.2*grainCrew.a,hairCrew*(1.-wet));
      roughnessFactor=mix(roughnessFactor,.87,throat);
      diffuseColor.rgb=base;
      totalEmissiveRadiance+=infEyes*eye*.021;
      float reliefCrew=heightCrew*.82+(fleck-.5)*.35+(grainCrew.r-.5)*.13+.135*cloth*fibre+.081*skin*veins+depthCrew;
    `,
        )
        .replace(
          "#include <lights_fragment_end>",
          `
      #include <lights_fragment_end>
      // Cool sky bounce keeps the darkest uniforms readable in furnace light.
      float dusk=1.-smoothstep(.0,.13,dot(reflectedLight.indirectDiffuse+reflectedLight.directDiffuse,vec3(.23,.66,.11)));
      float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      reflectedLight.indirectDiffuse+=dusk*(diffuseColor.rgb*vec3(.19,.245,.31)+vec3(.009,.013,.019)*rim);
    `,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `
      #ifdef USE_NORMALMAP_TANGENTSPACE
      vec3 mapCrew=(vArt.w>7.5?textureGrad(infClothNormal,vArt.xy,dx,dy):textureGrad(normalMap,vArt.xy,dx,dy)).xyz*2.-1.;
      normal=normalize(tbn*vec3(mapCrew.xy*normalScale,mapCrew.z));
      #else
      #include <normal_fragment_maps>
      #endif
      vec3 slopeCrew=vec3(dFdx(reliefCrew),dFdy(reliefCrew),0.);
      normal=normalize(normal-slopeCrew+normal*dot(slopeCrew,normal));
    `,
        );
  };
  return {
    material,
    eyes,
    gaze,
    hits,
    update(dt: number) {
      for (let i = 0; i < hits.length; i++) if (hits[i].w > 0) ages[i] += dt;
    },
    reset() {
      ages.fill(0);
      for (const h of hits) h.w = 0;
      gaze.set(0, 0, 0);
      next = 0;
    },
    mark(position: THREE.Vector3, radius: number) {
      const i = next++ % hits.length;
      ages[i] = 0;
      hits[i].set(position.x, position.y, position.z, radius);
    },
  };
}
