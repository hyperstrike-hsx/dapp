import * as T from "three";
import type { Kit } from "../kit";
import type { Cue } from "../cues";
import type { anatomy } from "./marine";

type Sculpt = ReturnType<typeof anatomy>;
const { sin, cos, PI } = Math;
const smooth = T.MathUtils.smoothstep;

// A continuous oval section, including the beak, melon, back and peduncle.
// Each row gives distance along the spine, half width, belly and dorsal line.
function sculpt({ skin, oval, batch }: Sculpt, large: boolean) {
  const sections = large
    ? [
        [-1.12, 0.01, 0.005, 0.024],
        [-1.056, 0.118, -0.09, 0.088],
        [-0.875, 0.183, -0.146, 0.121],
        [-0.627, 0.209, -0.187, 0.165],
        [-0.385, 0.216, -0.204, 0.185],
        [-0.166, 0.201, -0.196, 0.203],
        [0.064, 0.164, -0.143, 0.195],
        [0.284, 0.133, -0.085, 0.152],
        [0.46, 0.096, -0.059, 0.124],
        [0.7, 0.048, -0.044, 0.086],
        [0.89, 0.033, -0.041, 0.039],
        [1, 0.048, -0.013, 0.018],
      ]
    : [
        [-1.12, 0.008, -0.064, -0.048],
        [-1.08, 0.034, -0.077, -0.033],
        [-0.971, 0.05, -0.083, -0.022],
        [-0.918, 0.075, -0.094, -0.016],
        [-0.879, 0.112, -0.117, 0.068],
        [-0.789, 0.146, -0.149, 0.141],
        [-0.66, 0.183, -0.181, 0.178],
        [-0.48, 0.204, -0.214, 0.201],
        [-0.21, 0.211, -0.214, 0.221],
        [0.05, 0.181, -0.156, 0.194],
        [0.29, 0.138, -0.114, 0.14],
        [0.57, 0.073, -0.073, 0.078],
        [0.79, 0.037, -0.053, 0.042],
        [0.97, 0.055, -0.017, 0.014],
      ];
  const head = large ? 0x223543 : 0x416577,
    light = large ? 0xb7cbce : 0xc9dce1;
  const body = new T.PlaneGeometry(1, 1, 24, sections.length - 1);
  const p = body.attributes.position;
  sections.forEach(([z, r, y, h], i) => {
    for (let j = 0; j <= 24; j++) {
      const a = (PI * j) / 12;
      p.setXYZ(i * 25 + j, r * cos(a), (y + h + (h - y) * sin(a)) / 2, z);
    }
  });
  const ends = sections.length - 1;
  const indices = Array.from(body.index!.array);
  for (let j = 2; j < 24; j++)
    indices.push(0, j, j - 1, 25 * ends, 25 * ends + j - 1, 25 * ends + j);
  body.setIndex(indices);
  body.computeVertexNormals();
  skin(body, (_, y, z) =>
    y < -0.11 + 0.036 * sin(z * 7)
      ? light
      : y < 0.018 + 0.046 * sin(z * 5) && !large
        ? 0x7299a4
        : head,
  );
  // Foils taper in chord and thickness independently toward a swept tip.
  function foil(rows: number[][], side: number, dorsal = false) {
    const g = new T.PlaneGeometry(1, 1, 12, rows.length - 1);
    rows.forEach(([x, y, z, chord, thickness], i) => {
      for (let j = 0; j < 13; j++) {
        const a = (j * PI) / 6,
          o = cos(a) * thickness;
        g.attributes.position.setXYZ(
          i * 13 + j,
          side * x + (dorsal ? o : 0),
          y + (dorsal ? 0 : o),
          z + sin(a) * chord,
        );
      }
    });
    g.computeVertexNormals();
    skin(g, (_, y, z) => (large && y < -0.19 && z < 0.7 ? light : head));
  }
  foil(
    large
      ? [
          [0, 0.163, 0.189, 0.149, 0.032],
          [0, 0.195, 0.211, 0.085, 0.025],
          [0, 0.248, 0.251, 0.032, 0.011],
          [0, 0.271, 0.293, 0.002, 0.001],
        ]
      : [
          [0, 0.179, -0.009, 0.187, 0.041],
          [0, 0.222, 0.022, 0.112, 0.031],
          [0, 0.29, 0.066, 0.059, 0.022],
          [0, 0.366, 0.129, 0.027, 0.014],
          [0, 0.393, 0.178, 0.002, 0.001],
        ],
    1,
    true,
  );
  for (const d of [-1, 1]) {
    foil(
      [
        [0, 0, 0.941, 0.064, 0.021],
        [0.055, 0, 0.967, 0.102, 0.026],
        [0.146, -0.006, 0.981, 0.095, 0.023],
        [0.259, -0.011, 1.02, 0.049, 0.016],
        [large ? 0.366 : 0.333, 0.018, 1.117, 0.002, 0.001],
      ],
      d,
    );
    foil(
      [
        [0.135, -0.094, -0.417, 0.109, 0.032],
        [0.225, -0.139, -0.358, 0.089, 0.027],
        [0.31, -0.178, -0.256, 0.063, 0.021],
        [large ? 0.479 : 0.345, -0.211, large ? -0.019 : -0.131, 0.045, 0.013],
        [large ? 0.556 : 0.368, -0.246, large ? 0.18 : -0.061, 0.002, 0.002],
      ],
      d,
    );
    oval(
      0x0b1620,
      [d * (large ? 0.209 : 0.166), -0.025, large ? -0.577 : -0.714],
      [0.012, 0.013, 0.022],
    );
    if (large)
      for (let k = 0; k < 6; k++)
        oval(
          0x46525b,
          [d * (0.102 + k * 0.012), 0.082 + 0.013 * k, -1.03 + 0.072 * k],
          [0.011, 0.016, 0.018],
        );
  }
  return batch(
    large ? "Humpback" : "Spinner dolphins",
    large ? 1 : 2,
    large
      ? `
    float aft=smoothstep(.02,1.02,position.z);
    transformed.y+=aft*(.059*sin(seconds*1.8-3.*position.z)+.037);
  `
      : `
    float aft=smoothstep(-.18,1.02,position.z);
    transformed.y+=aft*.127*sin(seconds*6.2+id*2.7-position.z*3.);
  `,
    `
    float mottle=sin(176.*skinAt.y+43.*skinAt.z)*sin(153.*skinAt.x+81.*skinAt.z);
    diffuseColor.rgb*=.95+.087*mottle;
    diffuseColor.rgb+=.021*smoothstep(.72,.98,mottle);
  `,
    0.245,
  );
}

// One brief crossing per pass. The return happens below the water.
// Never turn a full-size whale inside the channel or loop it in place.
export function whalePass(t: number) {
  const u = (t + 6) % 51;
  const rise = smooth(u, 1, 6.6),
    dive = smooth(u, 10.5, 17.4);
  const pitch = 0.115 * Math.sin(PI * rise) - 0.635 * Math.sin(PI * dive);
  return {
    x: 38.2 + 2.35 * sin(0.099 * u),
    z: 5.7 - u * 1.53,
    y: -3 + 3.16 * rise - 3.98 * dive,
    pitch,
    blow: u - 6.49,
    fluke: u - 15.93,
  };
}

export function dolphinPass(t: number, i: number) {
  const phase = (t + 3) % 56;
  const second = phase >= 26;
  const u = phase - (second ? 26 : 0) - i * 0.68;
  const leap = i === (second ? 1 : 0);
  const flight = u - (second ? 5.3 : 3.85);
  const up = leap ? Math.max(0, 1.81 - 4.905 * flight * flight) : 0;
  const glide = smooth(u, 0.1, 1.72) * (1 - smooth(u, 7.3, 9.12));
  const z = (second ? -1 : 1) * (u * 4.83 - 27);
  const dir = second ? -1 : 1;
  return {
    x: 30.3 + i * 1.74 + 0.66 * sin(u),
    z,
    y: -1.6 + glide * (1.97 + 0.19 * sin(2.4 * u + i)) + up,
    yaw: Math.atan2(-0.66 * cos(u), -4.83 * dir),
    pitch:
      up > 0
        ? Math.atan2(-9.81 * flight, 4.83) * smooth(up, 0, 0.48)
        : 0.062 * cos(u * 2.4),
    landing: leap ? flight - 0.535 : -1,
  };
}

export function offshore(
  kit: Kit,
  time: { value: number },
  model: Sculpt,
  cue?: Cue,
) {
  const whale = sculpt(model, true),
    pod = sculpt(model, false),
    pose = new T.Object3D();
  const mist = kit.track(
    new T.InstancedMesh(
      kit.track(new T.IcosahedronGeometry(1, 0)),
      kit.track(
        new T.MeshBasicMaterial({
          color: 0xe9fbff,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        }),
      ),
      96,
    ),
  );
  mist.name = "Blow and spray";
  mist.userData.animal = true;
  mist.frustumCulled = false;
  kit.scene.add(mist);
  const last = [0, 0],
    blow = new T.Vector3();
  return () => {
    const t = time.value;
    let n = 0;
    function spray(
      x: number,
      z: number,
      k: number,
      age: number,
      scale: number,
      jet = false,
    ) {
      if (age < 0 || age > 2.6) return;
      for (let j = 0; j < k; j++) {
        const u = (age - j * 0.009) * (jet ? 0.61 : 1.55);
        if (u <= 0 || u >= 1 || n >= 96) continue;
        const arc = jet ? Math.sin(u * 1.76) : u * (1 - u) * 3;
        pose.position.set(
          x + sin(j * 3.42) * u * scale * 0.43 + u * 0.44,
          0.89 + arc * scale * (0.78 + 0.22 * sin(j * 9)),
          z + cos(j * 2.37) * u * 0.5 * scale,
        );
        pose.scale.setScalar(
          (1 - u) * scale * (jet ? 0.039 + 0.161 * u : 0.103),
        );
        pose.updateMatrix();
        mist.setMatrixAt(n++, pose.matrix);
      }
    }
    for (let i = 0; i < 2; i++) {
      const { x, y, z, yaw, pitch, landing } = dolphinPass(t, i);
      pose.position.set(x, y, z);
      pose.rotation.set(pitch, yaw, 0.12 * sin(t + i), "YXZ");
      pose.scale.setScalar(1.09 - i * 0.15);
      pose.updateMatrix();
      pod.setMatrixAt(i, pose.matrix);
      if (last[i] < 0 && landing >= 0 && landing < 0.1)
        cue?.("splash", pose.position.clone(), { gain: 0.53 });
      last[i] = landing;
      spray(x, z - Math.sign(cos(yaw)) * -4.83 * landing, 24, landing, 1.13);
    }
    pod.instanceMatrix.needsUpdate = true;
    const w = whalePass(t);
    pose.position.set(w.x, w.y, w.z);
    pose.rotation.set(w.pitch, -0.086, 0.034 * sin(0.79 * t), "YXZ");
    pose.scale.setScalar(5.83);
    pose.updateMatrix();
    whale.setMatrixAt(0, pose.matrix);
    whale.instanceMatrix.needsUpdate = true;
    blow.set(0, 0.162, -0.43).applyMatrix4(pose.matrix);
    spray(blow.x, blow.z, 64, w.blow, 3.8, true);
    spray(w.x, w.z + 5.88, 36, w.fluke, 1.25);
    mist.count = n;
    mist.visible = n > 0;
    mist.instanceMatrix.needsUpdate = true;
  };
}
