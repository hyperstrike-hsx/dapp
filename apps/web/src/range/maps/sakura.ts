import * as T from "three";
import { canvasTexture } from "../kit";
import { WIND_GLSL, type Wind } from "../wind";
import type { SetDress } from "./expedition";

// One draw, no per-frame particle uploads. The same wind front shakes the
// canopy, lifts fallen petals off the paving and pulls the silk banners.
export function petalStorm({ kit, rand }: SetDress, wind: Wind) {
  const count = 10900,
    data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const j = i * 4;
    if (i < 2600) {
      const bank = i % 2 ? 1 : -1;
      const z = rand() * 41 - 30;
      data[j] = bank * (8.92 - 6 * rand() ** 3 + 0.78 * Math.sin(z * 0.75));
      data[j + 1] = -rand() - 0.01;
      data[j + 2] = z;
    } else if (i>=9200) {
      // A radius and an initial arc-length fraction along the return canal.
      data[j]=4.65+rand()*1.64;
      data[j+1]=-2;
      data[j+2]=rand();
    } else {
      data[j] = rand() * 28 - 14;
      data[j + 1] = rand();
      data[j + 2] = rand() * 50 - 35;
    }
    data[j + 3] = rand();
  }
  const g = kit.track(new T.InstancedBufferGeometry());
  g.setAttribute("petal", new T.InstancedBufferAttribute(data, 4));
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [
        0, -1, 0.18, -0.56, -0.11, 0, -0.54, 0.55, 0.09, -0.24, 0.94, 0.13, 0,
        0.71, 0.22, 0.24, 0.94, 0.15, 0.54, 0.56, 0.14, 0.56, -0.1, 0.05, 0,
        0.12, -0.2,
      ],
      3,
    ),
  );
  g.setIndex([
    0, 1, 8, 1, 2, 8, 2, 3, 8, 3, 4, 8, 4, 5, 8, 5, 6, 8, 6, 7, 8, 7, 0, 8,
  ]);
  g.instanceCount = count;
  const gust = { value: 0 },
    travel = { value: 0 };
  const mesh = new T.Mesh(
    g,
    kit.track(
      new T.ShaderMaterial({
        uniforms: { ...wind.uniforms, gust, travel },
        side: T.DoubleSide,
        vertexShader: `${WIND_GLSL}
  attribute vec4 petal;uniform float gust,travel; varying vec3 tint;
  mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
  void main(){
   float seed=petal.w, phase=seed*87.,t=windTime;
   vec2 xz=petal.xz;
   float w=windAt(xz),lift=0.,size=.012+seed*.014;
   vec3 q=position;
   if(petal.y<-1.5){
    // Two symmetric half-laps, tangent to the current on the straights
    // and around the two quarter circles. Stay outside the stone roots.
    float r=petal.x, bend=1.57079633*r, halfLap=54.2+2.*bend;
    float arc=mod(petal.z*2.*halfLap+t*(.29+.045*seed),2.*halfLap);
    float side=arc<halfLap?1.:-1.;
    arc=mod(arc,halfLap);
    vec2 p;
    if(arc<38.) p=vec2(8.1+r,arc-19.);
    else if(arc<38.+bend){
      float a=(arc-38.)/r;
      p=vec2(8.1,19.)+r*vec2(cos(a),sin(a));
    }else if(arc<54.2+bend) p=vec2(8.1-(arc-38.-bend),19.+r);
    else {
      float a=(arc-54.2-bend)/r;
      p=vec2(-8.1,19.)+r*vec2(-sin(a),cos(a));
    }
    xz=side*p+vec2(0.,-10.3)+.085*vec2(sin(t*.43+phase),cos(t*.32+phase));
    lift=.009+.002*sin(phase+t*2.);
    q.yz=rot(1.57+.09*sin(t+phase))*q.yz;
    q.xz=rot(phase+t*.31)*q.xz;
    size*=1.34;
   }else if(petal.y<0.){
    float sweep=smoothstep(.35,1.05,w)*(.2+.8*gust);
    lift=sweep*(.35+.35*sin(t*4.+phase));
    xz+=normalize(windVector)*sweep*2.;
    q.yz=rot(1.571+lift*7.)*q.yz;
    q.xz=rot(phase+t*lift)*q.xz;
    lift+=.013+.011*seed;
   }else{
    float life=fract(petal.y-t*(.05+.042*seed));
    float cycle=phase+t*(1.9+seed);
    xz+=normalize(windVector)*travel*(.7+.55*seed);
    xz+=vec2(sin(cycle*.61),cos(cycle*.38))*(.45+w);
    xz=mod(xz+vec2(14.,35.),vec2(28.,50.))-vec2(14.,35.);
    float vortex=cos(t*1.65+xz.y*.41+xz.x*.58);
    lift=life*9.+(.5*w*vortex+.15*sin(cycle))*smoothstep(0.,.16,life);
    size*=smoothstep(.0,.04,life)*(1.-smoothstep(.83,1.,life));
    q.yz=rot(cycle+vortex*1.2)*q.yz;
    q.xy=rot(cycle*.63)*q.xy;
    q.xz=rot(phase+cycle*.5)*q.xz;
   }
   vec3 root=vec3(xz.x,lift,xz.y);
   size*=smoothstep(.26,1.2,distance(root,cameraPosition));
   tint=mix(vec3(.96,.078,.22),vec3(1.76,1.03,1.22),fract(seed*23.))*(.77+.22*position.y+.22*q.z);
   tint*=mix(.56,1.15,smoothstep(.0,1.4,lift));
   gl_Position=projectionMatrix*viewMatrix*vec4(root+q*size,1.);
  }`,
        fragmentShader: `varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}`,
      }),
    ),
  );
  mesh.name = "Blossom drift";
  mesh.frustumCulled = false;
  mesh.userData.walkThrough = mesh.userData.infrastructure = true;
  kit.scene.add(mesh);
  kit.probeHidden.push(mesh);
  kit.mirrorHidden.push(mesh);
  return (on: boolean, dt: number) => {
    gust.value = T.MathUtils.damp(gust.value, +on, 1.7, dt);
    wind.set({ strength: 0.49 + gust.value * 0.58 });
    travel.value += dt * (1.02 + gust.value * 3.1);
  };
}

export function gateCraft(
  s: SetDress,
  wind: Wind,
  gold: T.Material,
  wood: T.Material,
  dark: T.Material,
) {
  const { kit, put, box } = s;
  // Enamel chrysanthemum medallions. The fluted border and raised
  // petals catch the same highlights as the gilded roof mouldings.
  const crest = kit.track(
    canvasTexture(512, 512, (c) => {
      c.fillStyle = "#151432";
      c.fillRect(0, 0, 512, 512);
      c.translate(256, 256);
      for (let i = 0; i < 24; i++) {
        c.rotate(Math.PI / 12);
        c.strokeStyle = "#bd6a27";
        c.lineWidth = 4;
        c.beginPath();
        c.arc(0, -201, 32, 0, Math.PI * 2);
        c.stroke();
        const grad = c.createLinearGradient(-18, 0, 18, 0);
        grad.addColorStop(0, "#a85013");
        grad.addColorStop(0.35, "#fff3a7");
        grad.addColorStop(1, "#e98a25");
        c.fillStyle = grad;
        c.beginPath();
        c.ellipse(0, -101, 12, 71, 0, 0, Math.PI * 2);
        c.fill();
      }
      for (const r of [33, 45, 177, 185, 231, 242]) {
        c.strokeStyle = "#ffcc5e";
        c.lineWidth = 6;
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.stroke();
      }
    }),
  );
  const crestMat = kit.track(
    new T.MeshStandardMaterial({
      map: crest,
      emissiveMap: crest,
      emissive: 0xd08b41,
      metalness: 0.42,
      roughness: 0.27,
    }),
  );
  const silk = kit.track(
    canvasTexture(256, 768, (c) => {
      c.fillStyle = "#440c29";
      c.fillRect(0, 0, 256, 768);
      c.strokeStyle = "#d9a14b";
      c.lineWidth = 3;
      for (let j = 0; j < 20; j++)
        for (let i = -1; i < 5; i++) {
          for (let k = 1; k <= 5; k++) {
            c.beginPath();
            c.arc(
              64 * i + (j % 2) * 32,
              760 - j * 25,
              6 * k,
              Math.PI,
              Math.PI * 2,
            );
            c.stroke();
          }
        }
      c.drawImage(crest.image as HTMLCanvasElement, 25, 76, 206, 206);
      c.lineWidth = 7;
      c.strokeRect(12, 6, 232, 752);
    }),
  );
  const cloth = kit.track(
    new T.MeshStandardMaterial({
      map: silk,
      emissive: 0x894327,
      emissiveMap: silk,
      roughness: 0.61,
      side: T.DoubleSide,
    }),
  );
  cloth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, wind.uniforms);
    shader.vertexShader =
      WIND_GLSL +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
    vec3 transformed=position;
    vec2 root=instanceMatrix[3].xz;
    float f=1.-uv.y,front=windAt(root),a=windTime*3.3+root.y+f*6.;
    transformed.x-=front*f*f*.44;
    transformed.z+=.038*cos(uv.x*21.)+f*(.081*sin(a*1.4+uv.x*3.)+.23*front*cos(a));
    transformed.y+=.13*front*f*f;
   `,
      );
  };
  const banner = new T.PlaneGeometry(1, 1, 12, 24);
  const disc = new T.CircleGeometry(1, 48),
    plank = new T.BoxGeometry();
  const collar = new T.CylinderGeometry(0.51, 0.51, 1, 32);
  const tie = new T.CylinderGeometry(1, 1, 1, 8);
  const knot = new T.TorusGeometry(0.673, 0.046, 8, 48);
  const cord = new T.CatmullRomCurve3(
    Array.from(
      { length: 31 },
      (_, i) =>
        new T.Vector3((i - 15) * 0.59, -0.84 + 0.84 * ((i - 15) / 15) ** 2, 0),
    ),
  );
  const twist = new T.TubeGeometry(cord, 144, 0.073, 8, false);
  const fiber = new T.TubeGeometry(
    new T.CatmullRomCurve3(
      Array.from({ length: 501 }, (_, i) => {
        const p = cord.getPoint(i / 500);
        p.z = 0.075 * Math.cos(i * 0.91);
        p.y += 0.075 * Math.sin(i * 0.91);
        return p;
      }),
    ),
    500,
    0.027,
    4,
    false,
  );
  const ivory = s.mat(0xffedc9);
  for (const z of [8.8, -3.78, -15.8, -27.9]) {
    for (const [dy, w, h] of [
      [6.37, 20.56, 0.075],
      [6.88, 20.32, 0.08],
      [8.24, 21, 0.11],
      [8.77, 21.32, 0.09],
    ]) {
      box(gold, 0, dy, z, w, h, dy > 8 ? 1.12 : 0.69);
    }
    put(twist, wood, [0, 6.43, z + 0.45]);
    put(fiber, gold, [0, 6.43, z + 0.45]);
    for (let n = -4; n <= 4; n++) {
      const x = n * 1.87,
        y = 5.59 + 0.84 * (x / 8.85) ** 2;
      for (let k = 0; k < 4; k++)
        put(
          plank,
          ivory,
          [x + 0.06 * (k % 2), y - 0.105 - k * 0.145, z + 0.48],
          [0.126, 0.21, 0.019],
          [0, 0.3, k % 2 ? 0.54 : -0.54],
        );
    }
    for (const d of [-1, 1]) {
      const x = d * 8.95;
      for (const y of [1.71, 2.1, 5.92, 6.26, 7.88, 8.15]) {
        put(collar, gold, [x, y, z], [1, 0.064, 1]);
        put(collar, dark, [x, y - 0.087, z], [0.995, 0.087, 0.995]);
      }
      for (let k = 0; k < 3; k++) {
        box(dark, x, 7.66 + k * 0.22, z, 1.54 + k * 0.78, 0.18, 1.26);
        box(gold, x, 7.57 + k * 0.22, z, 1.47 + k * 0.78, 0.055, 1.32);
      }
      for (let f = -1; f <= 1; f += 2) {
        put(
          plank,
          wood,
          [x - 1.42 * d, 7.51, z + 0.24 * f],
          [3.3, 0.24, 0.25],
          [0, 0, -0.52 * d],
        );
        put(
          plank,
          gold,
          [x - 1.42 * d, 7.49, z + 0.39 * f],
          [3.15, 0.048, 0.045],
          [0, 0, -0.52 * d],
        );
        put(
          disc,
          crestMat,
          [x, 6.66, z + f * 0.48],
          [0.353, 0.353, 1],
          [0, f === 1 ? 0 : Math.PI, 0],
        );
        if (d === 1)
          put(
            disc,
            crestMat,
            [0, 7.54, z + f * 0.414],
            [0.697, 0.697, 1],
            [0, f === 1 ? 0 : Math.PI, 0],
          );
        if (d === 1) put(knot, gold, [0, 7.54, z + f * 0.418]);
      }
      put(banner, cloth, [d * 9.67, 4.52, z + 0.36], [0.81, 3.8, 1]);
      put(
        tie,
        gold,
        [d * 9.67, 6.38, z + 0.36],
        [0.041, 1.11, 0.041],
        [0, 0, 1.57],
      );
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6;
        put(
          tie,
          gold,
          [x + Math.sin(a) * 0.452, 1.88, z + Math.cos(a) * 0.452],
          [0.026, 0.3, 0.026],
        );
      }
    }
  }
}
