import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { coat } from "./animalCoats";
import type { Cue } from "./cues";
import type { Kit } from "./kit";
import type { RangeMapId } from "./mapList";
import type { Solids } from "./solids";

type Point = [number, number, number];
const tau = 2 * Math.PI;
// Group by joint, sharing one feather/fur material. +Z points towards the nose.
function forms() {
  const parts: T.BufferGeometry[] = [];
  function oval(c: number, at: Point, r: Point, tilt = 0) {
    const g = new T.SphereGeometry(1, 22, 14)
      .scale(...r)
      .rotateX(tilt)
      .translate(...at);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * Math.max(1, r[2] * 18), uv.getY(i) * Math.max(1, r[1] * 18));
    }
    const rgb = new T.Color(c),
      shades = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) {
      const light = 0.84 + 0.16 * g.attributes.normal.getY(i);
      shades.set([light * rgb.r, light * rgb.g, light * rgb.b], i * 3);
    }
    g.setAttribute("color", new T.BufferAttribute(shades, 3));
    parts.push(g);
  }
  function finish(mat: T.MeshStandardMaterial) {
    const m = new T.Mesh(mergeGeometries(parts), mat);
    parts.forEach((p) => p.dispose());
    parts.length = 0;
    m.userData.animal = true;
    m.receiveShadow = true;
    m.userData.walkThrough = true;
    return m;
  }
  // Elliptical sections run along the animal's long axis. UVs follow
  // the nap of the fur, with a warmer transition down the flanks.
  function profile(rows:number[][],back:number,belly:number){
    const g=new T.PlaneGeometry(1,1,24,rows.length-1);
    const p=g.attributes.position,uv=g.attributes.uv;
    const colour=new T.Float32BufferAttribute(new Float32Array(p.count*3),3);
    const dark=new T.Color(back),pale=new T.Color(belly),c=new T.Color();
    rows.forEach(([z,y,w,h],j)=>{
      for(let k=0;k<=24;k++){
        const a=-k*tau/24,i=j*25+k;
        p.setXYZ(i,w*Math.cos(a),y+h*Math.sin(a),z);
        uv.setXY(i,k/8,j/(rows.length-1)*1.6);
        c.copy(dark).lerp(pale,T.MathUtils.smoothstep(-Math.sin(a),.21,.84));
        colour.setXYZ(i,c.r,c.g,c.b);
      }
    });
    g.setAttribute("color",colour);g.computeVertexNormals();parts.push(g);
  }
  return { oval, finish,profile };
}

function mallard(drake: boolean, map: T.Texture) {
  const plumage = new T.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.72 });
  const { oval, finish,profile } = forms();
  profile([[-.32,.109,0,0],[-.26,.084,.085,.046],[-.19,.056,.117,.086],[-.025,.046,.138,.119],[.089,.053,.136,.128],[.179,.09,.11,.11],[.23,.09,.071,.081],[.258,.106,0,0]],drake?0x897d6d:0x684b32,drake?0xe1d7bc:0xc39163);
  oval(drake ? 0x643726 : 0xb38a5b, [0, 0.084, 0.128], [0.122, 0.13, 0.14]);
  const torso = finish(plumage);
  oval(0x282222, [0, 0.113, -0.256], [0.096, 0.037, 0.119], 0.23);
  const tail = finish(plumage);
  torso.add(tail);
  const wings = [-1, 1].map((s) => {
    oval(drake ? 0x756d62 : 0x543823, [s * 0.072, 0.125, -0.072], [0.072, 0.068, 0.218], 0.08);
    for (let j = 0; j < 7; j++) {
      oval(
        drake ? 0x9d9383 : j % 2 ? 0xce9b64 : 0x9e744f,
        [s * (0.113 - 0.003 * j), 0.137, -0.123 + j * 0.033],
        [0.029, 0.036, 0.078],
        0.32,
      );
    }
    oval(0xe5dfcf, [s * 0.126, 0.121, -0.132], [0.016, 0.031, 0.087], 0.19);
    oval(0x243b80, [s * 0.134, 0.122, -0.132], [0.015, 0.026, 0.067], 0.19);
    for (let j = 0; j < 9; j++)
      oval(
        j % 2 ? 0x3e382f : 0x57534c,
        [s * (0.064 + j * 0.008), 0.139 - j * 0.002, -0.21 + j * 0.009],
        [0.011, 0.016, 0.106 - j * 0.004],
        0.25,
      );
    const wing = finish(plumage);
    torso.add(wing);
    return wing;
  });
  const body = torso,
    green = drake ? 0x114135 : 0xa2784f;
  oval(green, [0, 0.061, 0.012], [0.064, 0.099, 0.063], 0.18);
  if (drake) oval(0xfaf4dd, [0, 0.038, 0.007], [0.068, 0.015, 0.069], 0.16);
  oval(green, [0, 0.142, 0.043], [0.082, 0.083, 0.093]);
  oval(drake ? 0xe9a528 : 0xab6f37, [0, 0.11, 0.152], [0.049, 0.021, 0.082], 0.105);
  oval(0x322118, [0, 0.104, 0.167], [0.047, 0.005, 0.056], 0.105);
  for (const s of [-1, 1]) oval(0x341e11, [0.018 * s, 0.127, 0.148], [0.004, 0.003, 0.009], 0.105);
  oval(0x37291b, [0, 0.102, 0.225], [0.019, 0.011, 0.011]);
  for (const s of [-1, 1]) {
    if (!drake) oval(0x342622, [s * 0.071, 0.155, 0.05], [0.011, 0.013, 0.067]);
    oval(0x0d0806, [s * 0.078, 0.152, 0.067], [0.011, 0.012, 0.013]);
    oval(0xfdf6ce, [s * 0.087, 0.157, 0.068], [0.002, 0.003, 0.003]);
  }
  const head = finish(plumage);
  head.position.set(0, 0.15, 0.147);
  body.name = drake ? "Mallard drake" : "Mallard hen";
  body.add(head);
  const feet = [-1, 1].map((side) => {
    oval(0xc3681a, [0, -0.038, -0.012], [0.035, 0.012, 0.062]);
    const foot = finish(plumage);
    foot.position.set(0.079 * side, -0.036, -0.1);
    body.add(foot);
    return foot;
  });
  return { body, head, wings, tail, feet };
}

// The open reach between the bridge and the two moored hulls, in world metres.
export function canalBirds(
  kit: Kit,
  level: number,
  ripple: (x: number, z: number, strength: number) => void,
  cue?: Cue,
) {
  const map = kit.track(coat("plumes"));
  const birds = [mallard(true, map), mallard(false, map)];
  for (const { body } of birds) {
    kit.scene.add(body);
    kit.mirrorHidden.push(body);
    kit.probeHidden.push(body);
  }
  let phase = 0,
    alarm = 0,
    last = 0,
    call = 8,
    wake = 0;
  kit.updates.push((now) => {
    const dt = last ? T.MathUtils.clamp((now - last) * 0.001, 0, 0.12) : 0;
    last = now;
    alarm *= Math.exp(-dt * 0.68);
    phase += dt * (0.196 + 0.42 * alarm);
    call -= dt;
    wake -= dt;
    birds.forEach(({ body, head, wings, tail, feet }, i) => {
      const a = phase - i * 0.43,
        t = now * 0.001 + i * 7;
      body.position.set(
        -16.54 + (1.96 - i * 0.41) * Math.cos(a),
        level + 0.012 * Math.sin(2.94 * t),
        2.52 + 3.68 * Math.sin(a),
      );
      body.rotation.y = Math.atan2(-(1.96 - i * 0.41) * Math.sin(a), 3.68 * Math.cos(a));
      body.rotation.z = 0.05 * Math.sin(3 * t);
      const dip = (1 - alarm) * Math.pow(Math.max(0, Math.sin(t * 0.58)), 18);
      body.rotation.x = 0.44 * dip + 0.03 * Math.sin(t * 4);
      head.rotation.x = 1.28 * dip + 0.063 * Math.sin(t * 4);
      const preen = (1 - alarm) * Math.pow(Math.max(0, Math.sin(0.36 * t - 0.8)), 16) * (1 - dip);
      head.rotation.y = 0.42 * Math.sin(t * 1.22) + preen * 2.35;
      head.rotation.z = 0.26 * preen + 0.06 * Math.sin(t * 2.4);
      head.rotation.x += preen * (0.54 + 0.14 * Math.sin(t * 12));
      head.position.y = 0.15 + 0.024 * alarm - 0.029 * preen;
      tail.rotation.y = 0.09 * Math.sin(t * 11) * Math.pow(Math.max(0, Math.sin(t * 1.7)), 6);
      tail.rotation.x = 0.15 * dip + 0.03 * Math.sin(t * 4.4);
      wings.forEach((wing, j) => {
        const sign = j === 0 ? -1 : 1;
        wing.rotation.z = sign * (0.09 * preen + 0.052 * alarm * Math.sin(t * 19));
        wing.rotation.x = 0.04 * Math.sin(t * 3.1) + 0.09 * preen;
        feet[j].rotation.x = -0.64 + sign * 0.91 * Math.sin(phase * 36 + i);
      });
      if (wake <= 0)
        ripple(
          body.position.x - 0.26 * Math.sin(body.rotation.y),
          body.position.z - 0.26 * Math.cos(body.rotation.y),
          0.056 + alarm * 0.054,
        );
    });
    if (wake <= 0) wake = 0.79 - alarm * 0.39;
    if (call <= 0) {
      call = 14 + Math.random() * 18;
      cue?.("mallard", birds[1].body.position, { gain: 0.69 });
    }
  });
  return (at: T.Vector3) => {
    if (at.distanceToSquared(birds[0].body.position) > 420) return;
    if (alarm < 0.12) cue?.("splash", birds[0].body.position, { gain: 0.38 });
    alarm = 1;
    call = Math.max(9, call);
  };
}

// A closed loop around the planters. Banded fore- and hindwings share a
// single instanced mesh, with separate strokes and a pause at each flower.
function butterflies(scene: T.Scene, count: number, tropical: boolean) {
  const points: number[] = [],
    uv: number[] = [],
    colours: number[] = [];
  // A scalloped forewing and a cupped hindwing. Polar UVs follow the veins,
  // with separate cell sizes and a distinct ocellus on each lobe.
  for (const fore of [true, false]) {
    function vertex(radius: number, v: number) {
      const a = v * tau;
      const r = radius * (1 + 0.028 * Math.sin(a * 13) * radius);
      const x = (fore ? 0.032 : 0.025) * (1 + Math.cos(a)) * r;
      const z = (fore ? 0.008 : -0.009) + (fore ? 0.027 : 0.023) * r * Math.sin(a) + (fore ? 0.39 : -0.54) * x;
      points.push(x, 0.006 * r * r + 0.002 * Math.sin(a * 2) * r + (fore ? 0.001 : 0), z);
      uv.push(radius, v);
      colours.push(1, 1, 1);
    }
    for (let i = 0; i < 78; i++)
      for (let row = 0; row < 5; row++) {
        const a = i / 78,
          b = (i + 1) / 78,
          u = row / 5,
          r = (row + 1) / 5;
        vertex(u, a);
        vertex(r, a);
        vertex(r, b);
        if (row) {
          vertex(u, a);
          vertex(r, b);
          vertex(u, b);
        }
      }
  }
  // Body, segmented abdomen and clubbed antennae, mirrored with the wing.
  function stem(x: number, z: number, r: number, dx: number, dz: number, R: number) {
    points.push(x - r, 0, z, x + r, 0, z, dx + R, 0, dz, x - r, 0, z, dx + R, 0, dz, dx - R, 0, dz);
    for (let i = 0; i < 6; i++) {
      colours.push(0.027, 0.019, 0.016);
      uv.push(0.55, 0.41);
    }
  }
  stem(0, -0.029, 0.001, 0, 0.009, 0.0037);
  stem(0, 0.009, 0.0037, 0, 0.021, 0.0021);
  stem(0, 0.019, 0.0006, 0.012, 0.038, 0.00039);
  stem(0.012, 0.038, 0.0012, 0.013, 0.041, 0.00063);
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colours, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  const map = coat("scales");
  geo.addEventListener("dispose", () => map.dispose());
  geo.computeVertexNormals();
  const wings = new T.InstancedMesh(
    geo,
    new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.56, vertexColors: true }),
    count * 2,
  );
  wings.material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      float rim=1.-abs(dot(normalize(vViewPosition),normalize(vNormal)));
      diffuseColor.rgb*=1.+.42*rim;
      diffuseColor.rgb+=.09*rim*rim*vec3(.18,.56,1.);
    `);
  };
  geo.addEventListener("dispose", () => wings.dispose());
  wings.userData.walkThrough = true;
  wings.frustumCulled = false;
  wings.name = "Garden butterflies";
  scene.add(wings);
  for (let i = 0; i < count * 2; i++)
    wings.setColorAt(i, new T.Color((tropical?[0x13cfff,0xff9836,0x47e9bc,0xffec6c,0x6763e4]:[0xffedb5,0xffb337,0xfffaeb,0xe27538,0xc0cdf4])[(i>>1)%5]));
  const joint = new T.Object3D();
  let flee = 0;
  return (dt: number, t: number, at: T.Vector3, alarm: boolean) => {
    if (alarm) flee = 1;
    flee *= Math.exp(-dt * 0.67);
    for (let i = 0; i < count; i++) {
      const phase = i * 2.39 + t * (0.57 + i * 0.026);
      const p = phase + 0.31 * Math.sin(3 * phase);
      const patch=i%3;
      const x = [3.79,-4.76,6.12][patch] + Math.cos(p) * 1.13,
        z = [2.52,-2.16,-12.84][patch] + Math.sin(p) * 1.03;
      const lift = Math.max(flee, 1 - T.MathUtils.smoothstep(Math.hypot(x - at.x, z - at.z), 0.65, 2.1));
      joint.position.set(
        x,
        1.52 + 0.31 * Math.sin(p * 2) + 0.18 * Math.sin(p * 4.5) + 0.058 * Math.sin(7 * t + i) + lift * 1.46,
        z,
      );
      for (const side of [-1, 1]) {
        const glide = (1 - lift) * Math.pow(Math.max(0, Math.sin(t * 2.9 + i)), 6);
        const flap = (0.37 + 0.95 * Math.sin(t * (36 + i) + p * 3)) * (1 - 0.88 * glide);
        joint.rotation.set(0.22 * Math.sin(3 * p), -p, side * flap + 0.24 * Math.cos(p * 3), "YXZ");
        joint.scale.setScalar(1.13 + 0.14 * Math.sin(i));
        if (side < 0) joint.rotateZ(Math.PI);
        joint.updateMatrix();
        wings.setMatrixAt(2 * i + (side > 0 ? 1 : 0), joint.matrix);
      }
    }
    wings.instanceMatrix.needsUpdate = true;
  };
}

export function mouseRun(solids: Solids) {
  // Search from cover at the edge for a clear strip across a side aisle.
  for (const z of [4.8, 5.7, 1.4, -3.3, -10.7, -17.4]) {
    for (const side of [-1, 1]) {
      let n = 0;
      for (let j = 0; j <= 60; j++) {
        const x = side * (8.3 - j * 0.1);
        n = solids.blocked(x, z) ? 0 : n + 1;
        if (n === 33) return { x: x + side * 3, z, side };
      }
    }
  }
  return null;
}

function fieldMouse(scene: T.Scene, path: NonNullable<ReturnType<typeof mouseRun>>, cue: Cue) {
  const map = coat("guard hairs");
  const mat = new T.MeshStandardMaterial({ map, bumpMap:map,bumpScale:.0013,roughness: 0.84, vertexColors: true });
  const { oval, finish,profile } = forms();
  profile([[-.137,.052,0,0],[-.123,.062,.032,.039],[-.095,.071,.048,.054],[-.058,.077,.055,.061],[-.012,.07,.052,.056],[.024,.065,.044,.049],[.049,.07,.04,.043],[.082,.071,.034,.033],[.094,.068,0,0]],0x684632,0xddc7a6);
  for (const s of [-1, 1]) oval(0x76513a, [s * 0.033, 0.057, -0.068], [0.028, 0.04, 0.055]);
  const body = finish(mat);
  body.name = "Field mouse";
  body.geometry.addEventListener("dispose", () => map.dispose());
  profile([[-.027,.007,0,0],[-.011,.008,.035,.038],[.011,.012,.042,.044],[.033,.008,.041,.039],[.051,.002,.033,.031],[.068,-.007,.023,.023],[.081,-.012,.015,.013],[.09,-.014,.006,.005]],0x866044,0xe3c7a0);
  oval(0xd18875, [0, -0.014, 0.09], [0.009, 0.007, 0.006]);
  const whiskers: number[] = [];
  for (const s of [-1, 1]) {
    oval(0x150d09, [s * 0.032, 0.017, 0.047], [0.009, 0.01, 0.011]);
    oval(0xffffff, [s * 0.039, 0.021, 0.051], [0.0018, 0.002, 0.002]);
    oval(0x62402d, [s * 0.033, 0.043, 0.004], [0.021, 0.028, 0.011], -0.29);
    oval(0xe09886, [s * 0.034, 0.044, 0.011], [0.016, 0.022, 0.005], -0.29);
    for (let i = 0; i < 9; i++) {
      const z = 0.061 + i * 0.002;
      whiskers.push(
        s * 0.016,
        -0.015,
        z,
        s * 0.041,
        -0.015 + i * 0.002,
        z + 0.002,
        s * 0.041,
        -0.015 + i * 0.002,
        z + 0.002,
        s * 0.071,
        -0.034 + i * 0.004,
        z + 0.008 - i * 0.004,
      );
    }
  }
  const head = finish(mat);
  head.position.set(0, 0.065, 0.063);
  head.add(
    new T.LineSegments(
      new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(whiskers, 3)),
      new T.LineBasicMaterial({ color: 0xc2b09b, transparent: true, opacity: 0.46 }),
    ),
  );
  body.add(head);
  const paws: T.Mesh[] = [];
  for (const s of [-1, 1])
    for (const z of [-0.08, 0.056]) {
      oval(0xb78a78, [0, 0.013, 0], [0.012, 0.011, 0.024]);
      for (let j = -1; j < 2; j++) oval(0xd69f8c, [j * 0.005, 0.008, 0.02], [0.003, 0.003, 0.011]);
      const paw = finish(mat);
      paw.position.set(s * 0.036, 0, z);
      body.add(paw);
      paws.push(paw);
    }
  const tail = new T.Mesh(
    new T.TubeGeometry(
      new T.CatmullRomCurve3([
        new T.Vector3(),
        new T.Vector3(0.025, -0.019, -0.082),
        new T.Vector3(-0.021, -0.021, -0.19),
        new T.Vector3(0.012, -0.021, -0.25),
      ]),
      14,
      0.006,
      5,
      false,
    ),
    new T.MeshStandardMaterial({ color: 0x986955 }),
  );
  const verts = tail.geometry.attributes.position;
  const bindTail = verts.array.slice();
  tail.position.set(0, 0.032, -0.099);
  body.add(tail);
  scene.add(body);
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.11, 16).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x110e0d, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  shadow.scale.set(0.74, 1, 1.47);
  scene.add(shadow);
  let progress = 0,
    sign = 1,
    rest = 3,
    flight = 0;
  body.position.set(path.x, 0, path.z);
  const centre = new T.Vector3(path.x - path.side * 1.4, 0.05, path.z);
  return (dt: number, t: number, eye: T.Vector3, alarm: boolean) => {
    const close = Math.hypot(eye.x - body.position.x, eye.z - body.position.z) < 2.1;
    if (alarm || close) flight = 1;
    flight = Math.max(0, flight - dt * 0.42);
    rest -= dt;
    if (progress > 0 || rest <= 0 || (flight > 0 && rest < 5 && (eye.x - body.position.x) * path.side * sign > 0)) {
      if (progress === 0) cue("scurry", centre, { gain: 0.63, travel: [-path.side * sign * 2.8, 0] });
      progress = Math.min(1, progress + dt * (0.79 + flight * 0.47));
      body.position.x = path.x - 2.8 * path.side * (sign === 1 ? progress : 1 - progress);
      const gait = t * 54;
      body.position.y = 0.008 * Math.abs(Math.sin(gait));
      body.rotation.y = -Math.PI * 0.5 * path.side * sign + 0.05 * Math.sin(gait);
      tail.rotation.y = 0.25 * Math.sin(t * 19);
      if (progress === 1) {
        progress = 0;
        rest = 7 + Math.random() * 10;
        sign *= -1;
      }
    } else {
      body.position.y = 0;
      body.scale.y = 1 + 0.045 * Math.sin(t * 8);
      body.rotation.y = Math.PI * 0.5 * path.side * sign + 0.23 * Math.sin(t * 2.6);
      tail.rotation.y = 0.13 * Math.sin(t * 2);
    }
    const moving = progress > 0;
    body.scale.z=moving?1+.046*Math.sin(t*54):1;
    body.scale.x=moving?1-.035*Math.sin(t*54):1;
    head.position.y=.065+.0025*Math.sin(t*(moving?54:15));
    for (let j = 0; j < 4; j++) {
      const gait = t * 54 + (j === 0 || j === 3 ? Math.PI : 0);
      paws[j].position.z = (j % 2 ? 0.056 : -0.08) + (moving ? 0.034 * Math.sin(gait) : 0);
      paws[j].position.y = moving ? 0.016 * Math.max(0, Math.cos(gait)) - body.position.y : 0;
    }
    head.rotation.x = moving ? 0.12 * Math.sin(t * 26) : 0.28 + 0.18 * Math.sin(t * 3.8) + 0.045 * Math.sin(t * 29);
    head.rotation.y = moving ? 0 : 0.45 * Math.sin(t * 2.7) + 0.09 * Math.sin(t * 7);
    head.rotation.z = 0.085 * Math.sin(t * 5.2);
    for (let j = 0; j < verts.count; j++) {
      const u = Math.floor(j / 6) / 14;
      verts.setXYZ(
        j,
        bindTail[j * 3] * (1 - 0.8 * u) + u * 0.034 * Math.sin(t * (moving ? 19 : 3) - u * 5),
        -0.021 * u + (bindTail[j * 3 + 1] + 0.021 * u) * (1 - 0.8 * u),
        bindTail[j * 3 + 2],
      );
    }
    verts.needsUpdate = true;
    shadow.position.set(body.position.x, 0.005, path.z);
    shadow.rotation.y = body.rotation.y;
  };
}

// Created after the static probe and collision survey. Scenery animals never
// become invisible obstacles, targets or baked silhouettes in the floor.
export function localWildlife(scene: T.Scene, id: RangeMapId, solids: Solids | null, cue: Cue, high: boolean) {
  if (["glasshouse", "ruin", "jungle", "matsuri", "courtyard", "piazza", "bazaar"].includes(id)) {
    return butterflies(scene, high ? 10 : 6, id === "glasshouse" || id === "ruin" || id === "jungle");
  }
  if (solids && ["foundry", "reactor", "metro", "hangar", "docks", "yard", "vault", "cinema", "office", "hospital", "cathedral"].includes(id)) {
    const path = mouseRun(solids);
    if (path) return fieldMouse(scene, path, cue);
  }
  return null;
}
