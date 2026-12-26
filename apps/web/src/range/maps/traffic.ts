import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Kit } from "../kit";
import type { Cue } from "../cues";

type Model = "fastback" | "wagon" | "van";
type Section = [z: number, halfWidth: number, sill: number, top: number, taper: number];

// Loft cross sections from the tail towards +Z. Split the caps so that the
// bumper doesn't bend the reflections along the flanks.
function loft(rows: Section[]) {
  const pos: number[] = [],
    index: number[] = [];
  for (const [z, w, b, t, r] of rows) {
    const bevel = Math.min(0.09, (t - b) * 0.26);
    for (const s of [1, -1]) {
      const flank = [
        [w - 0.08, b],
        [w, b + bevel],
        [w - r * 0.8, t - bevel],
        [w - r - 0.055, t - 0.015],
        [w - r - 0.15, t],
      ];
      for (const [x, y] of s > 0 ? flank : flank.reverse()) pos.push(x * s, y, z);
    }
  }
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < 10; j++) {
      const a = 10 * i + j,
        b = 10 * i + ((j + 1) % 10);
      index.push(a, b, a + 10, b, b + 10, a + 10);
    }
  for (const end of [0, rows.length - 1]) {
    const a = pos.length / 3;
    pos.push(...pos.slice(30 * end, 30 * end + 30));
    for (let i = 1; i < 9; i++) index.push(a, a + i + (end ? 0 : 1), a + i + (end ? 1 : 0));
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

export function vehicle(model: Model) {
  const parts: T.BufferGeometry[] = [];
  // finish 0 = rubber, 1 = lacquer, 2 = glass, 3 = alloy, 4/5 = lights.
  function part(geo: T.BufferGeometry, finish: number) {
    geo.deleteAttribute("uv");
    geo.setAttribute(
      "finish",
      new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count).fill(finish), 1),
    );
    parts.push(geo);
  }
  function box(f: number, x: number, y: number, z: number, w: number, h: number, l: number) {
    part(new T.BoxGeometry(w, h, l).translate(x, y, z), f);
  }
  const van = model === "van",
    estate = model === "wagon";
  const l = van ? 2.64 : estate ? 2.36 : 2.22,
    w = van ? 1 : 0.925,
    h = van ? 1.12 : estate ? 1 : 0.9,
    roof = van ? 2.31 : estate ? 1.66 : 1.415;
  const rear = van ? -l + 0.035 : estate ? -l + 0.14 : -1.84;
  const crown = van ? -l + 0.14 : estate ? -1.98 : -0.97;
  const nose = van ? 1.99 : 1.45,
    brow = van ? 1.32 : 0.55;
  part(
    loft([
      [-l, w - 0.075, 0.32, h - 0.11, 0.04],
      [-l + 0.18, w, 0.23, h, 0.036],
      [-1.42, w, 0.215, h + 0.02, 0.03],
      [0.65, w - 0.012, 0.204, h - 0.013, 0.03],
      [l - 0.57, w, 0.21, h - 0.04, 0.065],
      [l - 0.12, w - 0.042, 0.245, h - 0.1, 0.08],
      [l, w - 0.12, 0.31, h - 0.19, 0.05],
    ]),
    1,
  );
  part(
    loft([
      [rear, w - 0.062, h - 0.06, h + 0.038, 0.025],
      [crown, w - 0.065, h - 0.04, roof - 0.045, 0.116],
      [brow, w - 0.065, h - 0.04, roof - 0.05, 0.123],
      [nose, w - 0.074, h - 0.078, h + 0.02, 0.02],
    ]),
    2,
  );
  part(
    loft([
      [crown - 0.03, w - 0.19, roof - 0.087, roof - 0.02, 0.02],
      [(crown + brow) * 0.5, w - 0.172, roof - 0.07, roof + 0.012, 0.02],
      [brow + 0.06, w - 0.206, roof - 0.091, roof - 0.036, 0.018],
    ]),
    1,
  );
  if (van) {
    part(
      loft([
        [rear - 0.01, w - 0.045, h - 0.05, roof - 0.045, 0.1],
        [crown, w - 0.032, h - 0.05, roof, 0.1],
        [0.46, w - 0.042, h - 0.05, roof - 0.015, 0.1],
      ]),
      1,
    );
    box(0, 0, (h + roof) / 2, rear - 0.025, 0.025, roof - h, 0.025);
  }
  for (const side of [-1, 1]) {
    const x = (w - 0.08) * side;
    for (const z of [-l * 0.64, l * 0.635]) {
      for (const [radius, depth, offset, finish] of [
        [0.365, 0.218, 0, 0],
        [0.244, 0.026, 0.113, 3],
        [0.202, 0.02, 0.133, 6],
        [0.067, 0.02, 0.146, 3],
      ]) {
        part(
          new T.CylinderGeometry(radius, radius, depth, 20).rotateZ(Math.PI / 2).translate(x + side * offset, 0.365, z),
          finish,
        );
      }
    }
    const mid = van ? 0.5 : -0.285;
    for (const z of [mid, ...(estate ? [-1.35] : [])])
      box(0, (w - 0.147) * side, (h + roof) / 2, z, 0.135, roof - h - 0.1, 0.095);
    for (const [a, b] of [
      [brow, nose],
      [crown, rear],
    ]) {
      const strut = new T.Vector3(side * 0.115, h - roof + 0.06, b - a);
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), strut.clone().normalize());
      part(
        new T.BoxGeometry(0.091, strut.length(), 0.094)
          .applyQuaternion(q)
          .translate(side * (w - 0.123), (h + roof) / 2, (a + b) / 2),
        1,
      );
    }
    if (estate) {
      box(3, side * 0.585, roof + 0.025, -0.67, 0.05, 0.058, 2.1);
      for (const z of [-1.57, 0.23]) box(0, side * 0.585, roof - 0.008, z, 0.062, 0.105, 0.094);
    }
    box(1, side * (w + 0.025), h + 0.04, nose - 0.33, 0.235, 0.114, 0.16);
    for (const z of van ? [mid] : estate ? [mid, -1.27] : [mid]) {
      box(3, side * (w - 0.019), h - 0.142, z + 0.18, 0.036, 0.035, 0.18);
      box(0, side * (w - 0.014), h * 0.63, z, 0.019, h * 0.54, 0.017);
    }
    box(3, side * (w - 0.06), h - 0.034, van ? 0.995 : -0.12, 0.043, 0.028, van ? 1.32 : estate ? 3.7 : 3.16);
    if (van) {
      box(3, side * (w - 0.053), 1.39, -0.99, 0.034, 0.049, 2.77);
      box(0, side * (w - 0.044), 1.42, 0.373, 0.027, 1.19, 0.022);
      box(5, side * 0.764, roof - 0.172, -l + 0.025, 0.076, 0.061, 0.084);
    }
    box(0, side * (w - 0.005), 0.288, 0, 0.033, 0.091, 2.05);
    box(4, side * (w - 0.29), h - 0.246, l - 0.016, 0.354, 0.096, 0.082);
    box(4, side * (w - 0.113), h - 0.255, l - 0.126, 0.06, 0.082, 0.226);
    box(5, side * (w - 0.285), h - 0.186, -l, 0.39, 0.093, 0.05);
    box(5, side * (w - 0.103), h - 0.211, -l + 0.08, 0.047, 0.143, 0.212);
    if (van) box(5, side * 0.826, 1.34, rear - 0.034, 0.091, 0.54, 0.052);
  }
  if (van) {
    for (const side of [-1, 1]) box(2, side * 0.415, 1.787, -l + 0.005, 0.724, 0.602, 0.044);
    box(3, 0.13, 1.145, -l, 0.16, 0.046, 0.069);
  }
  box(0, 0, 0.45, l - 0.022, 1.06, 0.155, 0.066);
  box(3, 0, 0.43, l + 0.022, 0.416, 0.105, 0.031);
  box(0, 0, h - 0.245, l, 0.74, 0.116, 0.024);
  box(3, 0, 0.535, -l - 0.015, 0.438, 0.133, 0.034);
  for(let i=0;i<5;i++) box(3,0,h-.291+i*.021,l+.013,.71,.006,.014);
  for(const d of [-1,1]){
    box(4,d*.69,h-.162,l+.006,.43,.018,.052);
    box(5,d*.62,h-.099,-l-.011,.51,.02,.031);
    part(new T.CylinderGeometry(.053,.054,.149,12).rotateX(Math.PI/2).translate(d*.637,.298,-l),3);
  }
  const merged = mergeGeometries(parts);
  const pos=merged.attributes.position;
  const radial=new T.Float32BufferAttribute(new Float32Array(pos.count*2),2);
  for(let j=0;j<pos.count;j++)if(merged.attributes.finish.getX(j)===6){
    const z=pos.getZ(j);
    radial.setXY(j,pos.getY(j)-.365,z-(z>0?.635:-.64)*l);
  }
  merged.setAttribute("radial",radial);
  parts.forEach((p) => p.dispose());
  return merged;
}

// Match the viaduct's 28 m sodium pools. The reflected skyline is analytic
// here: the range's room probe would put the rooftop bar in every windscreen.
function lacquer() {
  return new T.ShaderMaterial({
    fog: true,
    uniforms: T.UniformsUtils.clone(T.UniformsLib.fog),
    vertexShader: `
      #include <fog_pars_vertex>
      attribute float finish;
      attribute vec2 radial;
      attribute float spin;
      varying vec3 paint,N,P;
      varying float surface;
      varying vec2 rotor;
      void main(){
        vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
        P=world.xyz; N=mat3(modelMatrix*instanceMatrix)*normal;
        paint=instanceColor; surface=finish;
        rotor=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*radial;
        vec4 mvPosition=viewMatrix*world;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec3 paint,N,P;
      varying float surface;
      varying vec2 rotor;
      void main(){
        vec3 n=normalize(N), eye=normalize(cameraPosition-P);
        vec3 r=reflect(-eye,n);
        float pool=exp(-pow(abs(mod(P.z,28.)-14.)/8.,2.));
        vec3 sun=vec3(1.,.53,.21)*pool;
        vec3 sky=mix(vec3(.026,.013,.047),vec3(.17,.18,.39),smoothstep(.0,.45,r.y));
        float fres=.06+.82*pow(clamp(1.-dot(eye,n),0.,1.),4.);
        float spec=pow(max(0.,dot(r,normalize(vec3(-.4,.9,0.)))),24.);
        float ribbon=pow(max(0.,1.-abs(r.y-.11)),21.)*(.6+.4*sin(24.*r.x+13.*r.z));
        sky+=ribbon*vec3(.69,.38,.26);
        vec3 sheen=sky*(.36+fres)+sun*(.04+2.6*spec);
        vec3 colour=paint*(vec3(.22,.23,.39)+sun*(.38+max(n.y,0.)))+sheen;
        if(surface<.5)colour=.007+sheen*.063;
        if(surface>1.5)colour=sheen*.72+vec3(.007,.013,.026);
        if(surface>2.5)colour=.13+sun*.47+sheen*1.6;
        if(surface>3.5)colour=vec3(9.,8.5,7.);
        if(surface>4.5)colour=vec3(5.,.054,.016);
        if(surface>5.5) {
          float spoke=abs(sin(4.*atan(rotor.y,rotor.x+.00001)));
          colour=mix(.013+.13*sheen,.18+sun*.4+sheen*1.68,1.-smoothstep(.19,.36,spoke));
        }
        // Zero paint marks a wreck, including soot over the lamp lenses.
        if (dot(paint,paint)<.000001) colour=.009+sheen*.11;
        gl_FragColor=vec4(colour,1.);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function expressway(kit: Kit, y: number, pick: () => number, cue?: Cue) {
  const { track, scene } = kit;
  const loop = 720,
    slots = kit.high ? 26 : 15;
  const lanes = [47.12, 50.38, 53.62, 56.88];
  const colours = [0xf1eddd, 0x577699, 0x242731, 0xac3022, 0xe09926, 0x33474c, 0xa7aeb7, 0x393042];
  const fleet = Array.from({ length: slots * 4 }, (_, i) => {
    const lane = i % 4,
      draw = pick();
    return {
      x: lanes[lane],
      distance: 0,
      wreck: false,
      moving: true,
      way: lane < 2 ? 1 : -1,
      start: ((Math.floor(i / 4) + pick() * 0.62) * loop) / slots,
      // One speed per lane preserves headway, including at the wrap.
      speed: [17, 23, 21, 16][lane],
      model: draw < 0.16 ? "van" : draw < 0.49 ? "wagon" : "fastback",
      tint: colours[Math.floor(pick() * colours.length)],
      scale: 0.96 + pick() * 0.08,
    };
  });
  // The models draw in separate batches, but share a lane simulation. Work
  // backwards from the first wreck in unwrapped coordinates so the queue
  // cannot drive through it, even when it crosses the loop seam.
  const streams = lanes.map((x) => fleet.filter((car) => car.x === x));
  kit.updates.push((now) => {
    for (const lane of streams) {
      const stop = lane.findIndex((car) => car.wreck);
      for (let j = 0; j < lane.length; j++) {
        const i = (stop - j + lane.length) % lane.length;
        const car = lane[i];
        if (car.wreck) continue;
        const next = car.start + now * 0.001 * car.speed;
        const ahead = lane[(i + 1) % lane.length];
        const limit = ahead.distance - 7.4 + (i === lane.length - 1 ? loop : 0);
        car.distance = stop < 0 ? next : Math.min(next, limit);
        car.moving = car.distance === next;
      }
    }
  });
  const enamel = track(lacquer());
  const roadLight = track(
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 v;
      void main(){v=position.xz;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;
      void main(){
        float z=abs(v.y),s=abs(v.x);
        float shadow=(1.-smoothstep(.73,1.33,s))*(1.-smoothstep(1.7,2.65,z));
        float falloff=smoothstep(1.85,2.55,z)*(1.-smoothstep(2.2,v.y>0.?14.:6.,z));
        float cone=(s-.63)/(.22+max(z-2.,0.)*.16);
        vec3 lamp=v.y>0.?vec3(.8,.71,.55):vec3(.61,.018,.008);
        gl_FragColor=vec4(lamp,falloff*exp(-cone*cone)*.48);
        if(z<2.2) gl_FragColor=vec4(0.,0.,0.,.76*shadow);
        #include <colorspace_fragment>
      }`,
    }),
  );
  const pools = track(new T.PlaneGeometry(5.4, 20).rotateX(-Math.PI / 2).translate(0, 0.026, 4));
  const transform = new T.Matrix4();
  let nextPass = 0;
  for (const model of ["fastback", "wagon", "van"] as const) {
    const row = fleet.filter((c) => c.model === model);
    if (!row.length) continue;
    const cars = track(new T.InstancedMesh(track(vehicle(model)), enamel, row.length));
    const spin=new T.InstancedBufferAttribute(new Float32Array(row.length),1);
    cars.geometry.setAttribute("spin",spin);
    const lights = track(new T.InstancedMesh(pools, roadLight, row.length));
    const dark = new T.Matrix4().makeScale(0, 0, 0);
    cars.userData.hazard = "vehicle";
    cars.userData.disabled = (slot: number) => row[slot].wreck;
    cars.userData.disable = (slot: number) => {
      row[slot].wreck = true;
      row[slot].moving = false;
      cars.setColorAt(slot, new T.Color(0));
      cars.instanceColor!.needsUpdate = true;
    };
    kit.shootable?.push(cars);
    cars.name = "Nightline / " + model;
    row.forEach((car, i) => cars.setColorAt(i, new T.Color(car.tint)));
    for (const m of [cars, lights]) {
      m.frustumCulled = false;
      scene.add(m);
      kit.mirrorHidden.push(m);
      kit.probeHidden.push(m);
    }
    const motor=new T.Object3D();motor.userData.motor="traffic";scene.add(motor);
    kit.updates.push((now) => {
      let nearest=Infinity;
      row.forEach((car, i) => {
        const along = (car.distance % loop) - loop / 2;
        const k = car.scale;
        spin.setX(i,-car.distance/(.365*k));
        if(car.moving&&Math.abs(along)<nearest){
          nearest=Math.abs(along);motor.position.set(car.x,y+1,along*car.way);
        }
        transform.makeScale(car.way * k, k, car.way * k).setPosition(car.x, y, along * car.way);
        cars.setMatrixAt(i, transform);
        lights.setMatrixAt(i, car.wreck ? dark : transform);
        if (car.moving && model === "van" && now > nextPass && Math.abs(along + car.speed * 3 + 8 * car.way) < 2) {
          nextPass = now + 6800;
          cue?.("carPass", new T.Vector3(car.x, y + 1, -8), {
            gain: 0.53,
            pitch: 0.94,
            travel: [0, car.way * car.speed * 6],
          });
        }
      });
      motor.visible=Number.isFinite(nearest);
      spin.needsUpdate=true;
      cars.instanceMatrix.needsUpdate = lights.instanceMatrix.needsUpdate = true;
    });
  }
}
