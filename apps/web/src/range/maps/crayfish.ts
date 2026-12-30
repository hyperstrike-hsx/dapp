import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Transform } from "../kit";
import type { SetDress } from "./expedition";
import { FOCUS_GLSL } from "../water";

type Point = [number, number, number];

// Model faces +X. The fourth attribute identifies which joints can move.
// Appendages share a draw call with the shell, including the moving pincers.
function carapace(compact: boolean) {
  const parts: T.BufferGeometry[] = [];
  const shell = 0xbf4522,
    edge = 0xf49c42,
    joint = 0x67271b;
  function add(g: T.BufferGeometry, color: number, part = 0, phase = 0) {
    const positions = g.attributes.position;
    const c = new T.Color(color);
    const tint = [],
      tags = [];
    for (let i = 0; i < positions.count; i++) {
      const v = 0.57 + 0.43 * Math.min(1, positions.getY(i) * 16);
      tint.push(c.r * v, c.g * v, c.b * v);
      tags.push(part, phase);
    }
    g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    g.setAttribute("motion", new T.Float32BufferAttribute(tags, 2));
    parts.push(g);
  }
  function oval(at: Point, size: Point, color: number, yaw = 0, tag = 0) {
    const g = new T.SphereGeometry(1, compact ? 8 : 12, compact ? 5 : 7);
    add(
      g
        .scale(...size)
        .rotateY(yaw)
        .translate(...at),
      color,
      tag,
    );
  }
  function segment(
    a: Point,
    b: Point,
    r: number,
    end: number,
    color: number,
    part = 0,
    phase = 0,
  ) {
    const p = new T.Vector3(...a),
      d = new T.Vector3(...b).sub(p);
    const g = new T.CylinderGeometry(
      end,
      r,
      d.length(),
      compact ? 5 : 7,
      1,
      true,
    );
    const mid = p.addScaledVector(d, 0.5);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        d.normalize(),
      ),
    );
    add(g.translate(mid.x, mid.y, mid.z), color, part, phase);
  }
  oval([0.022, 0.047, 0], [0.069, 0.037, 0.039], shell);
  segment([0.069, 0.067, 0], [0.12, 0.071, 0], 0.014, 0.001, edge);
  for (let i = 0; i < 6; i++) {
    oval(
      [-0.041 - i * 0.017, 0.043 - i * 0.0036, 0],
      [0.019, 0.027 - i * 0.002, 0.033 - i * 0.002],
      i % 2 ? 0xa63719 : 0xd05625,
    );
  }
  for (let i = -2; i <= 2; i++)
    oval(
      [-0.151, 0.014, i * 0.015],
      [0.031, 0.006, 0.012],
      i % 2 ? joint : 0xbf5128,
      i * 0.32,
    );
  for (const d of [-1, 1]) {
    oval([0.079, 0.071, d * 0.022], [0.009, 0.009, 0.009], 0x191510);
    oval([0.083, 0.076, d * 0.025], [0.003, 0.003, 0.003], 0xffedc4);
    for (let i = 0; i < 6; i++)
      oval([0.058 - 0.015 * i, 0.071, d * 0.019], [0.005, 0.004, 0.004], edge);
    for (let i = 0; i < 4; i++) {
      const x = 0.032 - i * 0.023,
        reach = 0.048 - i * 0.029,
        phase = i * Math.PI + (d > 0 ? 0 : Math.PI);
      const knee: Point = [x + reach * 0.46, 0.055, d * 0.062],
        ankle: Point = [x + reach, 0.024, d * 0.087];
      segment([x, 0.037, d * 0.023], knee, 0.007, 0.005, shell, 1, phase);
      segment(knee, ankle, 0.005, 0.004, edge, 1, phase);
      segment(
        ankle,
        [x + reach - 0.008, 0.001, d * 0.102],
        0.004,
        0.0009,
        joint,
        1,
        phase,
      );
    }
    segment(
      [0.04, 0.04, d * 0.028],
      [0.072, 0.043, d * 0.079],
      0.009,
      0.012,
      joint,
    );
    segment(
      [0.072, 0.043, d * 0.079],
      [0.105, 0.056, d * 0.092],
      0.012,
      0.013,
      edge,
    );
    oval([0.133, 0.059, d * 0.086], [0.043, 0.02, 0.025], 0xcd3217, d * 0.25);
    segment(
      [0.142, 0.059, d * 0.102],
      [0.207, 0.065, d * 0.068],
      0.015,
      0.002,
      0xec5622,
    );
    segment(
      [0.144, 0.059, d * 0.072],
      [0.195, 0.064, d * 0.057],
      0.012,
      0.002,
      edge,
      2,
      d,
    );
    segment(
      [0.081, 0.059, d * 0.012],
      [0.165, 0.102, d * 0.042],
      0.003,
      0.0019,
      edge,
      3,
      d,
    );
    segment(
      [0.165, 0.102, d * 0.042],
      [0.269, 0.07, d * 0.064],
      0.0019,
      0.0006,
      edge,
      3,
      d,
    );
  }
  const mesh = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return mesh;
}

export function poolLife(
  s: SetDress,
  time: { value: number },
  compact: boolean,
) {
  const { kit } = s;
  const bottom = -0.37;
  const bed = kit.track(
    new T.PlaneGeometry(9, 15, 54, 80)
      .rotateX(-Math.PI / 2)
      .translate(-13.5, bottom, -9),
  );
  const p = bed.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const ramp = T.MathUtils.smoothstep(
      Math.max(
        Math.abs(p.getX(i) + 13.5) - 1.75,
        Math.abs(p.getZ(i) + 9) - 4.25,
      ),
      0,
      1.25,
    );
    p.setY(i, bottom - ramp * (0.93 + 0.26 * Math.sin(i)));
  }
  bed.computeVertexNormals();
  const sand = s.photo("sandstone_cracks", 0x85988b, 0.38);
  sand.onBeforeCompile = (shader) => {
    shader.uniforms.poolTime = time;
    shader.vertexShader =
      "varying vec3 bedPoint;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n bedPoint=position;",
      );
    shader.fragmentShader =
      FOCUS_GLSL +
      "\nuniform float poolTime;varying vec3 bedPoint;\n" +
      shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `
     #include <emissivemap_fragment>
     float lit=smoothstep(-1.25,-.38,bedPoint.y);
     diffuseColor.rgb*=mix(vec3(.036,.16,.17),vec3(.31,.77,.77),lit);
     totalEmissiveRadiance+=diffuseColor.rgb*(.18+.88*wFocus(bedPoint.xz*1.17,poolTime*.78));
   `,
      );
  };
  const shelf = new T.Mesh(bed, sand);
  kit.scene.add(shelf);
  const sites: Transform[] = [];
  const stones: Transform[] = [];
  const points = [
    [-12.22, -9.6],
    [-12.57, -10.25],
    [-13.65, -9.96],
    [-12.28, -7.42],
    [-12.44, -11.99],
    [-13.7, -11.5],
    [-13.92, -8.19],
    [-14.48, -6.84],
    [-12.82, -8.47],
    [-12.56, -5.64],
  ];
  points.forEach(([x, z], i) => {
    const size = 0.74 + 0.38 * Math.cos(i * 2.45) ** 2;
    sites.push({
      position: [x, bottom + 0.004, z],
      rotation: [0, i * 2.39 + 0.6, 0],
      scale: [size, size, size],
    });
  });
  for (let i = 0; i < 170; i++) {
    const x = -13.46 + 1.57 * Math.cos(i * 5.351),
      z = -9 + 4.1 * Math.sin(i * 9.237);
    if (points.some(([a, b]) => Math.hypot(a - x, b - z) < 0.44)) continue;
    const r = 0.037 + 0.17 * Math.sin(i * 47) ** 6;
    stones.push({
      position: [x, bottom, z],
      rotation: [Math.sin(i) * 0.21, i * 3.7, 0],
      scale: [
        (1.15 + 0.52 * Math.cos(i)) * r,
        (0.63 + 0.16 * Math.sin(i)) * r,
        r,
      ],
    });
  }
  const pebbles = kit.track(
    kit.instances(
      kit.track(new T.IcosahedronGeometry(1, 1)),
      s.mat(0xa6a090),
      stones,
      false,
      false,
    ),
  );
  stones.forEach((_, i) =>
    pebbles.setColorAt(
      i,
      new T.Color([0x554b44, 0x949679, 0xc3b794, 0x504537][i % 4]),
    ),
  );
  const shell = s.mat(0xffffff, 0.34, 0.09);
  shell.vertexColors = true;
  shell.onBeforeCompile = (shader) => {
    shader.uniforms.poolTime = time;
    shader.vertexShader =
      "attribute vec2 motion; uniform float poolTime;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
    #include <begin_vertex>
    float seed=float(gl_InstanceID)*4.17;
    float phase=poolTime*.63+seed;
    float tread=sin(phase);
    transformed.x+=.105*tread;
    if(motion.x==1.){
      float foot=1.-smoothstep(.0,.056,position.y);
      float stride=5.*tread+motion.y;
      transformed.x-=foot*.021*sin(stride);
      transformed.y+=foot*.011*max(.0,-cos(stride));
    }
    if(motion.x==2.)transformed.z+=motion.y*max(.0,position.x-.144)*.17*sin(phase*3.1);
    if(motion.x==3.)transformed.z+=motion.y*max(.0,position.x-.081)*.21*sin(phase*2.3+motion.y);
  `,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*.47;",
    );
  };
  const animals = kit.track(
    kit.instances(kit.track(carapace(compact)), shell, sites, false, false),
  );
  sites.forEach((_, i) =>
    animals.setColorAt(
      i,
      new T.Color([0xffe6ce, 0xbdc3ac, 0xe29b62, 0x939e91, 0xffdac7][i % 5]),
    ),
  );
  animals.name = "Jungle / freshwater crayfish";
  const shadow = kit.track(
    new T.MeshBasicMaterial({
      color: 0x201c15,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    }),
  );
  shadow.onBeforeCompile = (shader) => {
    shader.uniforms.poolTime = time;
    shader.vertexShader =
      "uniform float poolTime; varying vec2 patchUV;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\npatchUV=uv;transformed.x+=.105*sin(poolTime*.63+float(gl_InstanceID)*4.17);",
      );
    shader.fragmentShader =
      "varying vec2 patchUV;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        "diffuseColor.a*=1.-smoothstep(.16,.5,length(patchUV-.5));\n#include <opaque_fragment>",
      );
  };
  const shadows = kit.track(
    kit.instances(
      kit.track(new T.PlaneGeometry(0.51, 0.251).rotateX(-Math.PI / 2)),
      shadow,
      sites,
      false,
      false,
    ),
  );
  shadows.renderOrder = -3;
  for (const mesh of [shelf, animals, pebbles, shadows]) {
    mesh.userData.infrastructure = mesh.userData.walkThrough = true;
    mesh.raycast = () => {};
    kit.mirrorHidden.push(mesh);
  }
}
