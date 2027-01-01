import { relief, submerged, type Reef } from "./surfaces";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { waterMaterial } from "../water";
import { STATIONS } from "../../markets";
import type { SetDress } from "./expedition";

export const shoreDistance = (x: number, z: number) =>
  x - 1.18 - 0.58 * Math.sin(z * 0.47) - 0.24 * Math.sin(z * 1.17);
export const waterLine = (x: number, z: number) =>
  0.86 * T.MathUtils.smoothstep(shoreDistance(x, z), 0, 4.4);

export function lagoon({ kit, rand, mat, put }: SetDress, sun: T.Vector3, tiles: Reef) {
  // Mask the HDR panorama's inland horizon while retaining the sky and sun
  // in the reflection probe. Fade to a bank of low maritime clouds.
  const sky = kit.track(
    new T.ShaderMaterial({
      uniforms:{seconds:tiles.time},
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
    void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 dir;uniform float seconds;
    float hash(vec2 p){return fract(sin(dot(mod(p, 421.),vec2(57.,113.)))*43758.54);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    void main(){
      vec3 d=normalize(dir);float h=max(d.y,0.);
      vec2 uv=d.xz/(h+.08)*1.6+seconds*vec2(.014,.006);
      float cloud=.55*noise(uv)+.26*noise(uv*2.15)+.13*noise(uv*4.5)+.06*noise(uv*9.);
      vec3 color=mix(vec3(1.48,2.1,2.27),vec3(.09,.53,1.24),pow(smoothstep(0.,.66,h),.41));
      float air=1.;
      vec3 scatter=vec3(0.);
      for(int i=0;i<5;i++){
        float l=float(i)*.25;
        vec2 q=uv*(1.+l*.19)+vec2(.04,l*.07);
        float mass=.51*cloud+.31*noise(q)+.12*noise(q*4.)+.06*noise(q*18.);
        float alpha=.47*smoothstep(.52,.685,mass-.32*(l-.5)*(l-.5));
        scatter+=air*alpha*mix(vec3(.79,1.03,1.25),vec3(3.24,3.04,2.73),l);
        air*=1.-alpha;
      }
      color=mix(color,color*air+scatter,smoothstep(.01,.12,h));
      color+=vec3(8.,6.5,4.)*pow(max(0.,dot(d,normalize(vec3(-.72,1.,.34)))),220.);
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  const dome = new T.Mesh(kit.track(new T.SphereGeometry(184, 40, 20)), sky);
  dome.renderOrder = -100;
  dome.userData.infrastructure = true;
  kit.scene.add(dome);

  const time = tiles.time;
  kit.updates.push((now) => (time.value = now * 0.001));
  const water = kit.track(
    waterMaterial({
      time,
      toSun: sun,
      key: "surf",
      deep: 0x00899c,
      bed: 0xfff1cf,
      envMapIntensity: 1.04,
      wind: [-1, 0.21],
      steep: 0.048,
      span: 3.85,
      rate: 0.86,
      ripple: 0.018,
      caustics: 1.85,
      causticSize: 0.84,
      clarity: 1.65,
      shoreReach: 1.5,
      shoreFoam: 0.75,
      driftFoam: 0.08,
      lean: !kit.high,
      field: `
  void wField(vec2 p,float t,out float depth,out float shore,out vec2 flow,out float churn){
    float d=p.x-1.18-.58*sin(p.y*.47)-.24*sin(p.y*1.17);
    shore=max(.0,d+.21*sin(p.y*.88+t*1.74)+.12*sin(t*2.7+p.y*.27));
    depth=.86*smoothstep(.0,4.4,d)+(.65+4.4*smoothstep(19.,33.,d))*smoothstep(7.,19.,d)+.31*wNoise(p*.21)*smoothstep(5.,12.,d);
    flow=vec2(-.37,.11);
    float roller=sin(d*3.1+t*2.8+.41*sin(p.y*.77));
    churn=.54*smoothstep(.62,.95,roller)*(1.-smoothstep(.2,4.8,d));
  }`,
      finish: `
   if(shore<=.001) discard;
   float lace=wNoise(p*6.+t*.32);
   float shelf=smoothstep(.35,2.4,depth)*(1.-smoothstep(2.4,5.2,depth));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.73,.65),.37*shelf*(.54+.46*wNoise(.41*p)));
   float lip=1.-smoothstep(.0,.13+.24*lace,shore);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,1.,1.),lip);
   diffuseColor.a=smoothstep(0.,.065,shore)*clamp(.15+.085*depth+.49*foam+.4*lip+.41*(1.-toEye.y),.21,1.);
  `,
    }),
  );
  water.transparent = true;
  water.depthWrite = false;
  const shader = water.onBeforeCompile;
  water.onBeforeCompile = (program, renderer) => {
    shader.call(water, program, renderer);
    program.vertexShader =
      "uniform float waterTime;\n" +
      program.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
   float swell=sin(position.x*1.64+waterTime*1.84+position.z*.24);
   transformed.y+=smoothstep(.03,.48,position.y)*(.066*swell+.027*sin(position.z*1.6-position.x*.81+waterTime*2.2));`,
      );
  };
  // Mesh and shot query share the same shoal profile. The smaller capillary
  // waves stay on the GPU. Use a denser grid along the walkable waterline.
  const sea = new T.PlaneGeometry(1, 1, 112, 192).rotateX(-Math.PI / 2);
  const pos = sea.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5,
      v = pos.getZ(i) * 2;
    const x = -0.6 + u * 12 + Math.pow(u, 10) * 136,
      z = -10 + v * 35 + Math.pow(v, 9) * 105;
    pos.setXYZ(i, x, 0.024 + waterLine(x, z), z);
  }
  sea.computeVertexNormals();
  const surface = kit.place(new T.Mesh(sea, water), 0, 0, 0, false, true);
  surface.userData.walkThrough = true;
  surface.userData.lagoon = true;
  surface.userData.waveHeight = ({x,y,z}: T.Vector3) => y +
    T.MathUtils.smoothstep(y,.03,.48) * (.066*Math.sin(x*1.64 + time.value*1.84 + z*.24)
      + .027*Math.sin(z*1.6-x*.81+time.value*2.2));
  // Match the visible wet edge, including the shader's discard.
  surface.userData.wet = (p: T.Vector3) =>
    shoreDistance(p.x, p.z) +
      0.21 * Math.sin(p.z * 0.88 + time.value * 1.74) +
      0.12 * Math.sin(time.value * 2.7 + p.z * 0.27) >
    0.001;
  kit.mirrorHidden.push(surface);
  // Fluted scallops along the high-water mark, each crest catching the sun.
  const shell = new T.PlaneGeometry(1, 1, 32, 6),
    ribs = shell.attributes.position;
  for (let i = 0; i < ribs.count; i++) {
    const a = 2.14 * ribs.getX(i),
      r = 0.51 - ribs.getY(i);
    const lip = Math.cos(a * 47);
    ribs.setXYZ(
      i,
      r * Math.sin(a),
      0.31 * (1 - r * r) + 0.034 * lip * r,
      -r * Math.cos(a),
    );
  }
  shell.computeVertexNormals();
  const nacre = mat(0xffdfae, 0.4);
  nacre.side = T.DoubleSide;
  for (let i = 0; i < 192; i++) {
    const z = 9 - 39 * rand(),
      x = -shoreDistance(0, z) + 2.5 * rand() ** 2 - 0.86,
      size = 0.019 + rand() ** 3 * 0.068;
    put(shell, nacre, [x, 0.004, z], [size, size, size], [0, 6.28 * rand(), 0]);
  }
  // Branching staghorn fans with light tips and flat shelves of plate coral.
  const twigs: T.BufferGeometry[] = [];
  function branch(p: T.Vector3, dir: T.Vector3, w: number, n: number) {
    const q = p.clone().add(dir);
    const bone = new T.CylinderGeometry(w * 0.63, w, dir.length() + w * 0.5, 6);
    bone.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        dir.clone().normalize(),
      ),
    );
    bone.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
    twigs.push(bone);
    if (n)
      for (const side of [-1, 1])
        branch(
          q,
          dir
            .clone()
            .multiplyScalar(0.52)
            .add(new T.Vector3(side * 0.48, 0.31, rand() * 0.45 - 0.23))
            .normalize()
            .multiplyScalar(dir.length() * 0.78),
          w * 0.73,
          n - 1,
        );
  }
  for (let i = 0; i < 4; i++)
    branch(
      new T.Vector3(),
      new T.Vector3((i - 1.5) * 0.11, 0.22, rand() * 0.19 - 0.1),
      0.044,
      3,
    );
  const coral = mergeGeometries(twigs),
    plate = new T.SphereGeometry(1, 24, 10),
    base = new T.DodecahedronGeometry(1, 2);
  twigs.forEach((g) => g.dispose());
  const tones = [0xff663e, 0xffbb53, 0xab598f, 0xf5c18b].map((c) => submerged(relief(mat(c), tiles.polyps, .005), tiles)),
    reef = submerged(relief(mat(0xa6a086), tiles.limestone, .022), tiles);
  for (let i = 0; i < 70; i++) {
    const x = 4.4 + rand() * 8,
      z = 12 - rand() * 45,
      size = 0.49 + rand() * 0.53;
    // Leave room for the ray's wings as it turns in the reef channel.
    if ((Math.abs(x - 6.88) < 2.65 && Math.abs(z - 1) < 5) || (x>7 && z>-5.5 && z<6) || Math.hypot(x-5.48,z+9.6)<1.8) {
      // Keep downstream prop placement deterministic.
      for (let j = 0; j < 6; j++) rand();
      continue;
    }
    put(
      base,
      reef,
      [x, 0.04, z],
      [size, 0.42 * size, size],
      [0.1, rand() * 6, 0.22],
    );
    put(
      coral,
      tones[i % 4],
      [x, size * 0.29, z],
      [size, size, size],
      [0.12, rand() * 6, 0.08],
    );
    for (let j = 0; j < 4; j++)
      put(
        plate,
        tones[(i + 1) % 4],
        [x + 0.28 * Math.sin(j), 0.13 + j * 0.095, z + 0.37 * Math.cos(j)],
        [0.38, 0.05, 0.31],
        [0.13, rand() * 6, 0.15],
      );
  }
}

export function reedBed(
  { kit, rand }: SetDress,
  camp: { gust: number; clear: number },
) {
  // Keep the original seeded field. The last six footfalls push blades away and
  // leave a short recovering trail independent of the ambient wind.
  const count = 34000,
    time = { value: 0 },
    bounds = new T.Vector4(1, 1, -1, -1),
    trail = Array.from({ length: 6 }, () => new T.Vector4(0, 0, -10, 0));
  const force = new T.Vector2(1, 0);
  const animal = new T.Vector2(100,100);
  const geo = new T.PlaneGeometry(1, 1, 1, 3).translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++)
    pos.setX(i, pos.getX(i) * (1 - 0.99 * pos.getY(i)));
  const material = kit.track(
    new T.MeshStandardMaterial({ roughness: 0.83, side: T.DoubleSide }),
  );
  material.onBeforeCompile = (shader) => {
    shader.uniforms.reedTime = time;
    shader.uniforms.force = { value: force };
    shader.uniforms.forager = { value: animal };
    shader.uniforms.trail = { value: trail };
    shader.uniforms.trailBounds = { value: bounds };
    shader.vertexShader =
      "uniform vec2 forager; uniform vec2 force; uniform float reedTime; uniform vec4 trail[6]; uniform vec4 trailBounds;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
     vec3 grass=(instanceMatrix*vec4(transformed,1.)).xyz;
     vec2 root=instanceMatrix[3].xz;
     float f=position.y*position.y;
     vec2 bend=vec2(.17+.11*sin(root.x*.81+root.y*.64+reedTime*2.),.09*cos(root.y+reedTime*2.7));
     if(f>0. && all(greaterThanEqual(root,trailBounds.xy)) && all(lessThanEqual(root,trailBounds.zw)))
     for(int i=0;i<6;i++){
       vec2 delta=root-trail[i].xy;
       float age=reedTime-trail[i].z;
       float strength=(1.-smoothstep(.08,.98,age))*(1.-smoothstep(.0,.88,length(delta)));
       bend+=delta*strength*trail[i].w*3.1;
     }
     bend*=force.x;
     vec2 separation=root-forager;
     float contact=1.-smoothstep(.38,1.08,length(separation));
     bend+=separation*contact*1.6;
     grass.y*=1.-.84*contact;
     float path=1.-smoothstep(.75,2.,abs(root.x));
     grass.y*=1.-force.y*path*.85;
     grass.xz+=bend*f;
     grass.y-=min(.6,dot(bend,bend)*.64)*f;
     vColor*=.31+.78*position.y;
     vec4 mvPosition=modelViewMatrix*vec4(grass,1.);
     gl_Position=projectionMatrix*mvPosition;
   `,
      );
  };
  // Stage in authored order, then partition once. A single 42 m batch
  // would submit every blade even when looking out of the clearing.
  const mesh = new T.InstancedMesh(geo, material, count);
  const cells = Array.from({ length: 28 }, () => [] as number[]);
  const pose = new T.Object3D(),
    color = new T.Color();
  for (let i = 0; i < count; i++) {
    const x = rand() * 20 - 10,
      z = rand() * 42 - 31;
    cells[Math.floor((x + 10) / 5) + 4 * Math.floor((z + 31) / 6)].push(i);
    pose.position.set(x, 0, z);
    pose.rotation.set(
      rand() * 0.52 - 0.26,
      rand() * 6.28,
      rand() * 0.52 - 0.26,
    );
    // A tamped skirt at each pedestal keeps grass from piercing the trim.
    let clearance = 1;
    for (const [sx, , sz] of STATIONS) {
      const dx = x - sx,
        dz = z - sz;
      clearance = Math.min(
        clearance,
        T.MathUtils.smoothstep(dx * dx + dz * dz, 3.8, 7.4),
      );
    }
    const height =
      (0.32 + 0.68 * clearance) *
      (1.09 + 0.18 * Math.sin(x * 1.62 + z * 0.82) + rand() * 0.33);
    pose.scale.set(0.045 + rand() * 0.085, height, 1);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    mesh.setColorAt(
      i,
      color.setHSL(
        0.19 + rand() * 0.091,
        0.37 + rand() * 0.33,
        0.21 + rand() * 0.19,
      ),
    );
  }
  const field = new T.Group();
  field.name = "Elephant grass";
  field.userData.softCover = true;
  field.userData.walkThrough = field.userData.infrastructure = true;
  const tiles = cells.map((slots, index) => {
    const part = kit.track(new T.InstancedMesh(geo, material, slots.length));
    for (let i = 0; i < slots.length; i++) {
      mesh.getMatrixAt(slots[i], pose.matrix);
      part.setMatrixAt(i, pose.matrix);
      mesh.getColorAt(slots[i], color);
      part.setColorAt(i, color);
    }
    part.computeBoundingSphere();
    // Includes maximum fan gust, path flattening and boar contact.
    // The stronger trail impulses are handled independently below.
    part.boundingSphere!.radius += 2.65;
    part.userData.walkThrough = part.userData.infrastructure = true;
    part.receiveShadow = true;
    field.add(part);
    return { part, x: (index % 4) * 5 - 10, z: Math.floor(index / 4) * 6 - 31 };
  });
  mesh.dispose();
  kit.scene.add(field);
  kit.mirrorHidden.push(field);
  kit.probeHidden.push(field);
  kit.updates.push(() => {
    force.set(camp.gust, camp.clear);
    const p = field.userData.forager;
    for (const { part, x, z } of tiles) {
      part.frustumCulled = !trail.some(
        (step) =>
          step.w &&
          time.value - step.z < 1 &&
          step.x >= x - 0.89 &&
          step.x <= x + 5.89 &&
          step.y >= z - 0.89 &&
          step.y <= z + 6.89,
      );
    }
    if (p) animal.set(p.x, p.z);
  });
  let next = 0;
  kit.updates.push((now) => (time.value = now * 0.001));
  return (p: T.Vector3, e: number) => {
    trail[next++ % trail.length].set(p.x, p.z, time.value, 0.72 + e);
    // Outside this rectangle every trail weight is exactly zero.
    bounds.set(Infinity, Infinity, -Infinity, -Infinity);
    for (const step of trail) {
      if (!step.w || time.value - step.z > 1) continue;
      bounds.x = Math.min(bounds.x, step.x - 0.89);
      bounds.y = Math.min(bounds.y, step.y - 0.89);
      bounds.z = Math.max(bounds.z, step.x + 0.89);
      bounds.w = Math.max(bounds.w, step.y + 0.89);
    }
  };
}
