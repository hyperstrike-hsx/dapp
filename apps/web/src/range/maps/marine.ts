import { offshore } from "./offshore";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Kit } from "../kit";
import type { Cue } from "../cues";
import { shoreDistance } from "./shore";

const { PI, sin, cos, abs } = Math;
type V = [number, number, number];
type Clock = { value: number };
const ink = 0x101324,
  ivory = 0xffefca;

// Each species shares one indexed skin and one swimming cycle. Per-vertex
// weights isolate the flexible fins, legs, sucker rows and muscular tail.
export function anatomy(kit: Kit, time: Clock) {
  const parts: T.BufferGeometry[] = [];
  function skin(
    g: T.BufferGeometry,
    c: number | ((x: number, y: number, z: number) => number),
    weight = 0,
    phase = 0,
  ) {
    const p = g.attributes.position,
      rgb = new T.Color(),
      cols = new T.Float32BufferAttribute(new Float32Array(p.count * 3), 3),
      motion = new T.Float32BufferAttribute(new Float32Array(p.count * 2), 2);
    for (let i = 0; i < p.count; i++) {
      rgb.setHex(
        typeof c === "number" ? c : c(p.getX(i), p.getY(i), p.getZ(i)),
      );
      cols.setXYZ(i, rgb.r, rgb.g, rgb.b);
      motion.setXY(i, weight, phase);
    }
    g.setAttribute("color", cols);
    g.setAttribute("flex", motion);
    parts.push(g);
  }
  function oval(c: number, p: V, r: V, rx = 0, ry = 0, w = 0, phase = 0) {
    skin(
      new T.SphereGeometry(1, 10, 7)
        .scale(...r)
        .rotateX(rx)
        .rotateY(ry)
        .translate(...p),
      c,
      w,
      phase,
    );
  }
  function arm(
    c: number,
    nodes: V[],
    radius: number,
    w: number,
    phase: number,
    taper = 0.76,
  ) {
    const path = new T.CatmullRomCurve3(nodes.map((p) => new T.Vector3(...p)));
    const g = new T.TubeGeometry(path, 15, radius, 7);
    const pos = g.attributes.position;
    for (let j = 0; j <= 15; j++) {
      const v = path.getPointAt(j / 15);
      for (let k = 0; k <= 7; k++) {
        const i = j * 8 + k;
        const p = new T.Vector3()
          .fromBufferAttribute(pos, i)
          .lerp(v, (taper * j) / 15);
        pos.setXYZ(i, p.x, p.y, p.z);
      }
    }
    skin(g, c, w, phase);
    return path;
  }
  function batch(
    name: string,
    n: number,
    bend: string,
    detail = "",
    rough = 0.34,
  ) {
    const g = kit.track(mergeGeometries(parts));
    parts.forEach((p) => p.dispose());
    parts.length = 0;
    const m = kit.track(
      new T.MeshStandardMaterial({
        roughness: rough,
        vertexColors: true,
        metalness: 0.09,
        side: T.DoubleSide,
      }),
    );
    m.customProgramCacheKey = () => bend + detail;
    m.onBeforeCompile = (shader) => {
      shader.uniforms.seconds = time;
      shader.vertexShader =
        "uniform float seconds;attribute vec2 flex;varying vec3 skinAt;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
        #include <begin_vertex>
        skinAt=position;
        float id=float(gl_InstanceID);
        float beat=seconds*(8.+fract(id*.37)*4.)+id*2.4;
        ${bend}
      `,
        );
      shader.fragmentShader =
        "varying vec3 skinAt;uniform float seconds;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `
        #include <color_fragment>
        ${detail}
      `,
        );
    };
    const mesh = kit.track(new T.InstancedMesh(g, m, n));
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.name = name;
    mesh.userData.animal = true;
    mesh.frustumCulled = false;
    kit.probeHidden.push(mesh);
    kit.scene.add(mesh);
    return mesh;
  }
  return { skin, oval, arm, batch };
}

function tidePool(kit: Kit, time: Clock) {
  const { oval, arm, batch, skin } = anatomy(kit, time);
  // Ghost crabs, staggered supporting tripods with hinged walking legs.
  const coral = 0xea5920;
  oval(coral, [0, 0.068, 0], [0.105, 0.056, 0.076]);
  oval(0xffc674, [0, 0.045, 0.009], [0.092, 0.039, 0.068]);
  for (const d of [-1, 1]) {
    oval(coral, [0.043 * d, 0.119, 0.052], [0.012, 0.037, 0.011]);
    oval(ink, [0.043 * d, 0.15, 0.052], [0.014, 0.016, 0.014]);
    for (let j = 0; j < 4; j++) {
      const z = -0.076 + j * 0.037;
      arm(
        j % 2 ? 0xd14f1b : 0xfea039,
        [
          [d * 0.053, 0.052, z * 0.5],
          [d * 0.124, 0.072, z],
          [d * (0.176 - 0.01 * j), 0.097, z * 1.41],
          [d * 0.209, 0.006, z * 1.91],
        ],
        0.014,
        0.9,
        d * 1.57 + j * PI,
      );
    }
    arm(
      0xf57721,
      [
        [d * 0.067, 0.043, 0.039],
        [d * 0.13, 0.059, 0.084],
        [d * 0.1, 0.081, 0.13],
      ],
      0.022,
      0,
      0,
      0.24,
    );
    oval(coral, [d * 0.091, 0.086, 0.129], [0.045, 0.027, 0.027], 0, d * 0.37);
    oval(
      ivory,
      [d * 0.063, 0.116, 0.14],
      [0.012, 0.009, 0.038],
      -0.37,
      d * -0.5,
      0.2,
      d,
    );
    oval(
      0xffc375,
      [d * 0.064, 0.083, 0.15],
      [0.014, 0.012, 0.038],
      0.24,
      d * -0.53,
    );
  }
  const crabs = batch(
    "Shore crabs",
    7,
    `
    float stride=beat*1.53+flex.y;
    float move=flex.x*smoothstep(.08,.2,abs(position.x))*smoothstep(-.1,.4,sin(seconds*1.2+id));
    transformed.x+=.028*move*cos(stride);
    transformed.y+=.028*move*max(0.,sin(stride));`,
    `
    diffuseColor.rgb*=.91+.15*sin(skinAt.z*325.)*sin(skinAt.x*245.);`,
    0.54,
  );
  const ochre = 0xc4512b;
  skin(
    new T.SphereGeometry(1, 26, 18)
      .scale(0.136, 0.17, 0.186)
      .translate(0, 0.229, -0.087),
    ochre,
  );
  oval(0xa43925, [0, 0.147, 0.05], [0.156, 0.098, 0.139]);
  for (const d of [-1, 1]) {
    oval(0xe46233, [d * 0.093, 0.212, 0.076], [0.062, 0.062, 0.059]);
    oval(0xffb354, [d * 0.109, 0.218, 0.116], [0.033, 0.032, 0.029]);
    oval(ink, [d * 0.116, 0.22, 0.141], [0.022, 0.008, 0.008]);
  }
  for (let i = 0; i < 8; i++) {
    const a = (PI * i) / 4,
      l = 0.42 + 0.17 * sin(i * 8.1);
    const radial = (r: number, y: number, da = 0): V => [
      sin(a + da) * r,
      y,
      cos(a + da) * r,
    ];
    const path = arm(
      i % 2 ? ochre : 0xd96835,
      [
        radial(0.066, 0.14),
        radial(0.19, 0.084),
        radial(l * 0.77, 0.048, 0.29),
        radial(l, 0.051, 0.15),
        radial(l + 0.035, 0.092, -0.09),
        radial(l, 0.129, -0.14),
      ],
      0.058,
      1,
      a,
      0.9,
    );
    for (let k = 0; k < 11; k++) {
      const v = path.getPointAt(0.23 + k * 0.067),
        r = 0.012 - k * 0.00077;
      oval(
        0xffc495,
        [
          v.x + 0.026 * cos(a) * (1 - k / 14),
          v.y - 0.017,
          v.z - 0.026 * sin(a) * (1 - k / 14),
        ],
        [r, r, r],
        0,
        0,
        1,
        a,
      );
    }
  }
  const octopus = batch(
    "Day octopus",
    2,
    `
    float tip=flex.x*smoothstep(.11,.47,length(position.xz));
    float wave=sin(seconds*2.6+flex.y*4.+tip*4.);
    transformed.xz+=vec2(cos(flex.y),-sin(flex.y))*tip*wave*.051;
    transformed.y+=tip*(.5+.5*wave)*.069;
    transformed.xz*=1.+.037*sin(seconds*3.1)*smoothstep(.15,.26,position.y);
  `,
    `
    float spot=sin(skinAt.x*91.+skinAt.y*52.)*cos(skinAt.z*95.-skinAt.y*45.);
    diffuseColor.rgb*=.72+.35*smoothstep(-.5,.4,spot)+.72*smoothstep(.71,.95,spot);
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.31,.77,1.1),.5+.5*sin(seconds*.73));`,
  );
  let alarm = 0;
  const pose = new T.Object3D();
  return {
    flee() {
      alarm = 1;
    },
    update(dt: number) {
      const t = time.value;
      alarm *= Math.exp(-2 * dt);
      for (let i = 0; i < 7; i++) {
        const a = t * 1.2 + i,
          z = 6.9 - 4.1 * i + 0.27 * cos(0.5 * a);
        const x =
          1.18 -
          shoreDistance(1.18, z) -
          0.48 +
          0.38 * Math.max(0, sin(a)) -
          alarm * 0.46;
        pose.position.set(x, 0.001, z);
        pose.rotation.set(0, 0.16 * sin(a * 2) + i * PI, 0);
        pose.scale.setScalar(0.76 + 0.3 * sin(7 * i));
        pose.updateMatrix();
        crabs.setMatrixAt(i, pose.matrix);
      }
      crabs.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 2; i++) {
        pose.position.set(
          4.84 + 0.47 * sin(0.29 * t + i),
          0.012,
          2.52 - i * 11 + 0.46 * cos(0.32 * t + i),
        );
        pose.rotation.y = 0.72 * sin(t * 0.4 + i) + i * PI;
        pose.scale.setScalar(i ? 0.76 : 1.04);
        pose.updateMatrix();
        octopus.setMatrixAt(i, pose.matrix);
      }
      octopus.instanceMatrix.needsUpdate = true;
    },
  };
}

export function marineLife(kit: Kit, time: Clock, cue?: Cue) {
  const pool = tidePool(kit, time),
    sea = offshore(kit, time, anatomy(kit, time), cue);
  return {
    scare: pool.flee,
    update(dt: number) {
      pool.update(dt);
      sea();
    },
  };
}
