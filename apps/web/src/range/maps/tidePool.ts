import * as T from "three";
import type { Kit } from "../kit";
import type { anatomy } from "./marine";
import { shoreDistance } from "./shore";

type Skin = ReturnType<typeof anatomy>;
type V = [number, number, number];
const { sin, cos, PI } = Math;

// Pigment stays in bind space. Irregular islands of pigment and tiny flecks
// follow the skin right out to a curling tip.
const pigment = `
float mottling(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec4 a=dot(i,vec3(1.,57.,113.))+vec4(0.,1.,57.,58.);
  vec4 n=mix(fract(sin(a)*43758.54),fract(sin(a+113.)*43758.54),f.z);
  return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
}`;

// Ring sections along a Catmull-Rom backbone. All radii are local to
// the curve. A thin pearly rim and recessed centre can use the same path.
function sweep(points: V[], radii: number[], steps: number, sides: number) {
  const path = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)));
  const g = new T.TubeGeometry(path, steps, 1, sides);
  const pos = g.attributes.position;
  const v = new T.Vector3();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps,
      center = path.getPointAt(u);
    const r = u * (radii.length - 1),
      k = Math.min(radii.length - 2, Math.floor(r));
    const radius = T.MathUtils.lerp(radii[k], radii[k + 1], r - k);
    for (let j = 0; j <= sides; j++) {
      const index = i * (sides + 1) + j;
      v.fromBufferAttribute(pos, index)
        .multiplyScalar(radius)
        .addScaledVector(center, 1 - radius);
      pos.setXYZ(index, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return { path, g };
}

function shell({ skin, oval, batch }: Skin, n: number) {
  const scarlet = 0xba4623,
    gold = 0xe9954e,
    bone = 0xffdfae;
  // Broad, sloping shield with a scalloped lip and paired branchial ridges.
  const g = new T.SphereGeometry(1, 48, 20),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const lip = 1 + 0.042 * cos(22 * z) * x * x;
    p.setXYZ(
      i,
      x * 0.102 * (1 + 0.21 * z) * lip,
      0.072 + 0.041 * y + 0.007 * x * x - 0.006 * z * z,
      z * 0.078,
    );
  }
  g.computeVertexNormals();
  skin(g, (x, y, z) =>
    y < 0.064
      ? bone
      : y < 0.074
        ? gold
        : Math.abs(x) < 0.03 && z < 0.035
          ? 0xb54b24
          : 0xd66a31,
  );
  for (const d of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const z = j * 0.016 - 0.029;
      oval(
        0xffad5b,
        [d * (0.098 + 0.005 * j - 0.001 * j * j), 0.076, z],
        [0.009, 0.006, 0.007],
      );
    }
    // The folded maxillipeds cover the mouth. The shorter pair of feelers
    // rises between them and the longer antennae frame the eye stalks.
    oval(0x612b17, [d * 0.016, 0.068, 0.074], [0.023, 0.018, 0.009]);
    for (let i = 0; i < 3; i++) {
      oval(
        i === 1 ? 0xad5424 : 0xf1ad64,
        [d * (0.008 + i * 0.011), 0.067, 0.084 - i * 0.003],
        [0.006, 0.013 - i * 0.001, 0.004],
        0.24,
        d * 0.42,
      );
    }
    for (const size of [1, 0.53]) {
      skin(
        sweep(
          [
            [d * 0.024, 0.076, 0.067],
            [d * 0.029, 0.085, 0.081],
            [d * (0.017 + 0.027 * size), 0.092, 0.079 + 0.023 * size],
            [
              d * (0.012 + 0.06 * size),
              0.081 + 0.033 * size,
              0.08 + 0.056 * size,
            ],
          ],
          [0.003, 0.002, 0.001, 0.00026],
          11,
          6,
        ).g,
        0xbb662f,
      );
    }
    const stalk: V[] = [
      [0.052 * d, 0.082, 0.046],
      [0.059 * d, 0.099, 0.062],
      [0.063 * d, 0.122, 0.069],
    ];
    skin(sweep(stalk, [0.012, 0.01, 0.008], 7, 9).g, gold);
    oval(0x291e1a, [0.063 * d, 0.122, 0.069], [0.011, 0.016, 0.011]);
    oval(0xfff3d9, [0.066 * d, 0.128, 0.077], [0.003, 0.003, 0.002]);
    for (let j = 0; j < 4; j++) {
      const z = -0.064 + j * 0.032,
        w = 0.208 - 0.008 * Math.abs(j - 2);
      const points: V[] = [
        [0.067 * d, 0.061, z * 0.66],
        [d * 0.155, 0.09, z * 1.35],
        [d * w, 0.036, z * 1.98],
        [d * (w + 0.016), 0.0004, z * 2.15],
      ];
      // Weight both sides of each hinge identically so the joint cannot split.
      for (let k = 0; k < 3; k++) {
        const a = new T.Vector3(...points[k]),
          b = new T.Vector3(...points[k + 1]);
        const segment = new T.CylinderGeometry(
          [0.009, 0.005, 0.0008][k],
          [0.011, 0.009, 0.005][k],
          a.distanceTo(b),
          8,
          3,
        );
        const weights = skin(
          segment,
          k === 2 ? 0xa0391b : k === 1 ? gold : 0xd26837,
          0,
          j + 1 + (d < 0 ? 4 : 0),
        );
        const v = segment.attributes.position;
        for (let l = 0; l < v.count; l++)
          weights.setX(l, k + 0.5 + v.getY(l) / a.distanceTo(b));
        segment.applyQuaternion(
          new T.Quaternion().setFromUnitVectors(
            new T.Vector3(0, 1, 0),
            b.clone().sub(a).normalize(),
          ),
        );
        segment.translate(...a.lerp(b, 0.5).toArray());
        if (k < 2)
          oval(
            k ? scarlet : bone,
            points[k + 1],
            [0.01 - k * 0.004, 0.01 - k * 0.004, 0.01 - k * 0.004],
            0,
            0,
            k + 1,
            j + 1 + (d < 0 ? 4 : 0),
          );
      }
    }
    // Unequal chelae with separate opposing, hooked fingers.
    skin(
      sweep(
        [
          [0.064 * d, 0.058, 0.045],
          [0.132 * d, 0.056, 0.075],
          [0.118 * d, 0.066, 0.119],
        ],
        [0.018, 0.021, 0.015],
        10,
        10,
      ).g,
      scarlet,
    );
    const r = d < 0 ? 1 : 0.8;
    oval(
      0xf1813d,
      [0.099 * d, 0.066, 0.124],
      [0.043 * r, 0.033 * r, 0.024 * r],
      0,
      d * 0.42,
    );
    for (const f of [-1, 1]) {
      const arm = sweep(
        [
          [0.09 * d, 0.066 + 0.013 * f, 0.13],
          [0.066 * d, 0.071 + 0.02 * f, 0.147],
          [0.045 * d, 0.075 + 0.015 * f, 0.152],
          [0.034 * d, 0.076 + 0.006 * f, 0.15],
        ],
        [0.014 * r, 0.011 * r, 0.005, 0.001],
        11,
        8,
      );
      skin(arm.g, (x) => (Math.abs(x) < 0.047 ? 0x5c2617 : bone));
    }
  }
  return batch(
    "Shore crabs",
    n,
    `
    // The stalks retract and the claws close when a nearby impact startles it.
    if(flex.y<.5){
      transformed.y-=response*.018*smoothstep(.094,.124,position.y);
      if(position.z>.125)transformed.y-=sign(position.y-.07)*
        smoothstep(.125,.154,position.z)*(.003+.002*sin(seconds*2.7+id)+.003*response);
    }
    if(flex.y>.5){
      float leg=flex.y-1.;
      float phase=fract(tide.x+mod(leg,2.)*.5+floor(leg/4.)*.5);
      // A planted foot moves exactly against the body's displacement.
      // Swing feet recover their distance along an eased, lifted arc.
      float swing=clamp((phase-.56)/.44,0.,1.);
      float offset=.099*(.28-phase+smoothstep(0.,1.,swing));
      float lift=sin(3.14159265*swing)*.022*tide.z;
      float w=flex.x;
      transformed.x+=offset*min(1.,w*.38+.21*max(0.,w-1.));
      transformed.y+=lift*min(1.,w*.4);
    }`,
    `
    float shell=mottling(skinAt*122.);
    float dust=mottling(skinAt*538.);
    diffuseColor.rgb*=.72+.41*shell+.29*dust;
    if(skinAt.y>.08&&skinAt.y<.115){
      diffuseColor.rgb*=.62+.51*smoothstep(.18,.68,shell);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.94,.74,.46),.76*smoothstep(.69,.91,shell));
    }
    float joint=abs(skinAt.x);
    if(joint>.14)diffuseColor.rgb*=.68+.46*smoothstep(.15,.55,shell)+.15*sin(430.*skinAt.y);
    diffuseColor.rgb*=.74+.26*smoothstep(.025,.092,skinAt.y);
    `,
    0.43,
    pigment,
  );
}

function cephalopod({ skin, oval, batch }: Skin, high: boolean) {
  // The head and mantle share a continuous silhouette. The high point
  // leans away from the face and the base spreads into the arm crown.
  const skinTone = 0xb54e32;
  const mantle = new T.SphereGeometry(1, high ? 88 : 52, high ? 62 : 36);
  const v = mantle.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i),
      y = v.getY(i),
      z = v.getZ(i),
      t = (y + 1) * 0.5;
    const papillae =
      Math.max(0, cos(x * 29 + y * 9) * sin(z * 33 - x * 4)) ** 3;
    const neck =
      1 - 0.13 * Math.exp(-((t - 0.55) ** 2) / 0.013) + 0.026 * papillae;
    v.setXYZ(
      i,
      x * (0.152 - 0.025 * t) * neck,
      0.042 + t * 0.308 + 0.003 * papillae,
      z * 0.165 * neck - 0.192 * t * t + 0.029,
    );
  }
  mantle.computeVertexNormals();
  skin(mantle, skinTone);
  for (const d of [-1, 1]) {
    oval(skinTone, [d * 0.098, 0.195, 0.065], [0.05, 0.049, 0.05]);
    oval(0xe6972f, [d * 0.118, 0.2, 0.092], [0.03, 0.026, 0.027]);
    oval(
      0x221014,
      [d * 0.127, 0.203, 0.114],
      [0.024, 0.005, 0.007],
      0,
      d * 0.38,
    );
    oval(0xffe6ba, [d * 0.137, 0.211, 0.109], [0.004, 0.003, 0.003]);
    skin(
      sweep(
        [
          [d * 0.07, 0.211, 0.11],
          [d * 0.098, 0.233, 0.097],
          [d * 0.13, 0.233, 0.078],
          [d * 0.143, 0.194, 0.058],
        ],
        [0.008, 0.013, 0.012, 0.006],
        14,
        8,
      ).g,
      skinTone,
    );
  }

  for (let i = 0; i < 8; i++) {
    const a = (PI * (i + 0.33)) / 4;
    const l = 0.39 + 0.115 * cos(i * 3.75),
      curl = i % 3 === 0 ? -0.92 : 0.8;
    const radial = (r: number, y: number, da = 0): V => [
      sin(a + da) * r,
      y,
      cos(a + da) * r,
    ];
    const end = 0.035 + 0.071 * (0.5 + 0.5 * sin(i * 7.7));
    const nodes = [
      radial(0.066, 0.121),
      radial(0.165, 0.068),
      radial(0.24, 0.039, 0.08 * curl),
      radial(l, 0.027, 0.29 * curl),
      radial(l + 0.083, end * 0.68, 0.18 * curl),
      radial(l + 0.105, end, 0.01 * curl),
      radial(l + 0.077, end + 0.013, -0.092 * curl),
      radial(l + 0.049, end, -0.052 * curl),
    ];

    const { path, g } = sweep(
      nodes,
      [0.073, 0.064, 0.046, 0.035, 0.027, 0.018, 0.012, 0.007, 0.001],
      high ? 40 : 27,
      high ? 12 : 9,
    );
    skin(g, (_x, y) => (y < 0.021 ? 0xe5916f : skinTone), 1, a);
    // Paired suckers wrap the lower inner edge and stay in the same skin
    // coordinates as the arm, so there is no separate animation to drift.
    const count = high ? 13 : 8;
    for (let k = 0; k < count; k++) {
      const u = 0.29 + (k / count) * 0.59;
      const at = path.getPointAt(u),
        t = path.getTangentAt(u);
      const radius = 0.066 * (1 - u),
        side = new T.Vector3(t.z, 0, -t.x).normalize();
      for (const row of [-1, 1]) {
        const dir = side
          .clone()
          .multiplyScalar(row * 0.78)
          .setY(-0.63)
          .normalize();
        const pos = at.clone().addScaledVector(dir, radius * 0.92);
        const ring = new T.TorusGeometry(
          radius * 0.215,
          radius * 0.083,
          4,
          high ? 8 : 5,
        );
        ring.applyQuaternion(
          new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir),
        );
        skin(ring.translate(...pos.toArray()), 0xffbc8e, 1, a);
      }
    }
  }
  // Scalloped web fills the valleys between the eight muscular roots.
  const web = new T.PlaneGeometry(1, 1, 80, 10);
  const w = web.attributes.position;
  for (let i = 0; i < w.count; i++) {
    const u = (i % 81) / 10,
      t = Math.floor(i / 81) / 10;
    const a = ((u + 0.33) * PI) / 4,
      r = 0.054 + t * (0.143 + 0.04 * cos(2 * PI * u));
    w.setXYZ(
      i,
      r * sin(a),
      0.14 - 0.079 * t + 0.018 * cos(2 * PI * u) * t,
      r * cos(a),
    );
  }
  web.computeVertexNormals();
  skin(web, skinTone);
  return batch(
    "Day octopus",
    2,
    `
    float tip=flex.x*smoothstep(.19,.54,length(position.xz));
    float reach=sin(seconds*1.42+id+flex.y*3.+tip*4.);
    transformed.xz+=vec2(cos(flex.y),-sin(flex.y))*tip*reach*.038;
    transformed.y+=tip*(.5+.5*reach)*.038;
    float breath=sin(seconds*2.32+id*3.);
    transformed.xz*=1.+.037*breath*smoothstep(.23,.35,position.y);
    transformed.y+=.008*breath*smoothstep(.24,.36,position.y);
    `,
    `
    float cell=mottling(skinAt*33.+mottling(skinAt*61.)*.93);
    float grain=mottling(skinAt*213.);
    float zone=mottling(skinAt*9.+cell);
    float pigmentStrength=smoothstep(.23,.84,.64*cell+.36*zone);
    if(diffuseColor.r>.1&&diffuseColor.g<.17){
      vec3 rust=mix(vec3(.115,.021,.015),vec3(.85,.225,.063),pigmentStrength);
      vec3 mineral=mix(vec3(.036,.064,.056),vec3(.38,.31,.16),pigmentStrength);
      diffuseColor.rgb=mix(rust,mineral,clamp(.17+.16*sin(seconds*.65)+.65*response,0.,1.));
      diffuseColor.rgb+=vec3(.52,.49,.33)*smoothstep(.74,.93,cell+.14*grain);
    }
    diffuseColor.rgb*=.63+.66*grain;
    `,
    0.37,
    pigment,
  );
}

export function crabTrack(z: number, index: number) {
  const end = -shoreDistance(0, z) - 0.35;
  let x = end - 0.25,
    velocity = 0,
    alarm = 0;
  const scale = 0.73 + 0.22 * sin(7 * index);
  return {
    x,
    z,
    scale,
    lift: 0,
    scare(p: T.Vector3, strength: number) {
      const d = Math.hypot(p.x - x, p.z - z);
      alarm = Math.max(
        alarm,
        T.MathUtils.clamp((1 - d / 10) * strength * 1.6, 0, 1),
      );
    },
    step(t: number, dt: number) {
      const a = t * (0.67 + 0.12 * sin(index)) + index * 4.74;
      const target =
        end -
        0.16 -
        0.65 * T.MathUtils.smoothstep(sin(a), -0.4, 0.66) -
        0.62 * alarm;
      alarm *= Math.exp(-1.6 * dt);
      velocity = T.MathUtils.damp(
        velocity,
        T.MathUtils.clamp((target - x) * 5, -0.88, 0.75),
        13,
        dt,
      );
      x += velocity * dt;
      this.x = x;
      this.lift = T.MathUtils.damp(
        this.lift,
        Math.min(1, Math.abs(velocity) * 8),
        15,
        dt,
      );
      return alarm;
    },
  };
}

export function tidePool(kit: Kit, sculpt: Skin) {
  const tracks = [6.23, 3.54, 0.48, -3.23, -10.65, -14.5, -20.4].map(crabTrack);
  const crabs = shell(sculpt, tracks.length),
    octos = cephalopod(sculpt, kit.high);
  const pose = new T.Object3D();
  const dens = [
    [4.82, 0.38],
    [5.48, -9.6],
  ];
  const fear = [0, 0];
  const n = tracks.length + dens.length;
  const shadow = kit.track(
    new T.InstancedMesh(
      kit.track(new T.PlaneGeometry(1, 1).rotateX(-PI / 2)),
      kit.track(
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          vertexShader: `varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
          fragmentShader: `varying vec2 p;void main(){gl_FragColor=vec4(.02,.009,.005,.54*pow(max(0.,1.-dot(p,p)),2.));}`,
        }),
      ),
      n,
    ),
  );
  shadow.name = "Tide pool contact";
  shadow.frustumCulled = false;
  shadow.renderOrder = -2;
  shadow.userData.animal = true;
  kit.scene.add(shadow);
  kit.probeHidden.push(shadow);
  return {
    flee(p: T.Vector3, strength: number) {
      for (const c of tracks) c.scare(p, strength);
      dens.forEach(([x, z], i) => {
        if (Math.hypot(p.x - x, p.z - z) < 9) fear[i] = 1;
      });
    },
    update(t: number, dt: number) {
      const steps = crabs.geometry.getAttribute("tide"),
        pulse = octos.geometry.getAttribute("tide");
      tracks.forEach((c, i) => {
        const alarm = c.step(t, dt);
        const direction = i % 2 ? -1 : 1;
        pose.position.set(c.x, 0.002, c.z);
        pose.rotation.y = i % 2 ? PI : 0;
        pose.scale.setScalar(c.scale);
        pose.updateMatrix();
        crabs.setMatrixAt(i, pose.matrix);
        steps.setXYZ(i, (direction * c.x) / (c.scale * 0.099), alarm, c.lift);
        pose.scale.set(0.54 * c.scale, 1, 0.41 * c.scale);
        pose.updateMatrix();
        shadow.setMatrixAt(i, pose.matrix);
      });
      dens.forEach(([x, z], i) => {
        fear[i] *= Math.exp(-1.15 * dt);
        pose.position.set(x, 0.004, z);
        pose.rotation.y = i ? 2.54 : -0.34;
        pose.scale.setScalar(i ? 0.76 : 1);
        pose.updateMatrix();
        octos.setMatrixAt(i, pose.matrix);
        pulse.setXY(i, 0, fear[i]);
        pose.scale.set(0.89, 1, 0.91);
        pose.updateMatrix();
        shadow.setMatrixAt(i + tracks.length, pose.matrix);
      });
      steps.needsUpdate = pulse.needsUpdate = true;
      shadow.instanceMatrix.needsUpdate =
        crabs.instanceMatrix.needsUpdate =
        octos.instanceMatrix.needsUpdate =
          true;
    },
  };
}
