import * as T from "three";
import type { SetDress } from "./expedition";
import type { Trees, TreeItem } from "../trees";
import { distant } from "./horizons";

// Each contour shares its boundary vertices with the next. The sinuous
// retaining banks are steep, but flooded paddies must remain horizontal.
export function riverValley(s: SetDress, trees: Trees) {
  const { kit, photo } = s;
  const compact = matchMedia("(pointer: coarse)").matches;
  const clock = { value: 0 };
  kit.updates.push((now) => (clock.value = now * 0.001));
  const { sin, cos, PI } = Math;
  const count = compact ? 192 : 352;
  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const shrubs: TreeItem[] = [];
  const rice: import("../kit").Transform[] = [];
  const palms: TreeItem[] = [];
  function contour(
    level: number,
    offset: number,
    height: number,
    color: number,
    rock = false,
  ) {
    const start = positions.length / 3,
      tint = new T.Color(color);
    for (let j = 0; j <= count; j++) {
      const a = (j / count) * 2 * PI;
      const wav =
        sin(5 * a + level * 0.24) +
        0.61 * cos(a * 8 - level * 0.08) +
        0.23 * sin(a * 22);
      const rough = 0.25 * sin(47 * a + level) + 0.16 * sin(79 * a - level);
      const r = 20 + level * 3.4 + offset + wav * (1.34 + 0.11 * level) + rough;
      const x = r * cos(a),
        z = (r + 11) * sin(a) - 10;
      const y =
        height +
        (rock
          ? (2.5 * sin(a * 5) +
              3 * cos(a * 9) +
              5 * sin(a * 3) +
              1.55 * sin(a * 26) +
              rough * 4) *
            Math.min(1, (height - 11) / 6)
          : 0);
      positions.push(x, y, z);
      if (!rock && offset === 0.19 && x < -4 && j % 2 === 0) {
        if ((j + level * 4) % 18 === 0 && level % 3 === 0)
          palms.push({
            at: [x, y - 0.16, z],
            scale: 0.62 + 0.21 * cos(j),
            yaw: j * 2.35,
          });
        if ((j + level * 2) % 10 === 0)
          shrubs.push({
            at: [x, y - 0.16, z],
            scale: 0.83 + 0.53 * sin(j + level),
            yaw: j,
          });
        const spacing = ((r + 8) * PI * 4) / count;
        rice.push({
          position: [x, y, z],
          rotation: [0, -a, 0],
          scale: [1.15, 0.22 + 0.15 * sin(j * 34 + level), spacing * 1.7],
        });
      }
      const shade = 1.12 + 0.1 * wav + rough * 0.25;
      colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
      uv.push(a * (r + 5) * 0.24, (r + y) * 0.27);
      const i = start + j;
      if (start && j)
        indices.push(
          i - count - 2,
          i - count - 1,
          i - 1,
          i - 1,
          i - count - 1,
          i,
        );
      if (
        !rock &&
        level === 0 &&
        height === 0.52 &&
        j % 3 === 0 &&
        !(x < -14 && Math.abs(z + 10) < 5)
      ) {
        shrubs.push({
          at: [x, y - 0.16, z],
          yaw: j * 2.39,
          scale: 0.76 + 0.5 * sin(j * 0.7),
        });
      }
    }
  }
  contour(0, -1.7, -1.8, 0x443630);
  contour(0, 0, 0.52, 0x557735);
  for (let i = 0; i < 10; i++) {
    const y = 0.52 + i * 1.54;
    contour(i, 0.19, y + 0.14, i % 3 ? 0xb7ac40 : 0x688332);
    contour(i, 2.52, y + 0.14, i % 3 === 0 ? 0x9dbc4e : 0xd9d450);
    contour(i, 2.72, y + 0.29, 0x7d992e);
    contour(i, 2.83, y + 0.23, 0x3e5024);
    contour(i + 1, 0, y + 1.54, i % 2 ? 0x687a24 : 0x51612c);
  }
  const split = indices.length;
  for (let k = 0; k < 12; k++)
    contour(10, k * 2.25, 16 + 1.07 * k, k % 3 ? 0x647552 : 0x667065, true);
  contour(10, 31, 16, 0x819681, true);
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.addGroup(0, split, 0);
  geo.addGroup(split, indices.length - split, 1);
  const grass = photo("grass_ground", 0xfff5bc),
    rock = photo("sandstone_cracks", 0x899282);
  grass.vertexColors = true;
  // Midday light on the far side of the valley, outside the shadow camera.
  grass.emissive.setHex(0x889533);
  grass.emissiveMap = grass.map;
  grass.emissiveIntensity = 0.12;
  // Preserve the yellow-green field edges in backlight, with darker
  // exposed earth immediately beneath each planted lip.
  grass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * (.092+.4*diffuseColor.g);",
    );
  };
  const cliff = kit.track(rock.clone());
  cliff.vertexColors = true;
  for (const m of [grass, rock, cliff]) m.side = T.DoubleSide;
  const peaks = new T.Mesh(kit.track(geo), [grass, cliff]);
  peaks.userData.infrastructure = peaks.userData.walkThrough = true;
  kit.scene.add(peaks);

  // A river wraps the playable plateau, beneath the east stilt houses.
  const flow = `
 float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float n(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 `;
  const vs = `varying vec3 world;varying vec2 st;
 void main(){st=uv;world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`;
  const water = distant(
    s,
    new T.PlaneGeometry(61, 82),
    new T.ShaderMaterial({
      uniforms: { clock },
      vertexShader: vs,
      fragmentShader: `varying vec3 world; uniform float clock;
 ${flow}
 void main(){
 vec2 q=world.xz;vec2 p=q*vec2(3.2,1.37)+vec2(0.,-clock*.92);
 float fine=n(p*5.+clock*.34);
 float h=n(p+fine*.55)+.35*n(p*2.-clock*.6);
 vec3 eye=normalize(cameraPosition-world);
 float fres=pow(max(0.,1.-abs(eye.y)),4.);
 vec3 sky=mix(vec3(.047,.14,.08),vec3(.21,.41,.38),smoothstep(.26,.88,h));
 vec3 c=mix(vec3(.009,.108,.085),sky,.1+.54*fres);
 float d=length((q+vec2(19.,10.))*vec2(1.,.72));
 float bore=sin(d*12.-clock*4.+h*3.);
 float foam=1.-smoothstep(.5,4.,d+h*1.1-.28*bore);
 c+=vec3(.38,.57,.53)*foam*(.5+.7*fine);
 c+=vec3(.68,.75,.66)*smoothstep(1.05,1.22,h)*fine;
 gl_FragColor=vec4(c,1.);}`,
    }),
    0,
    -0.17,
    -10,
  );
  water.rotation.x = -PI / 2;
  // Outcrop and a stepped spill face. Leave a slit between the buttresses.
  const shelf = kit.track(new T.IcosahedronGeometry(1, 3));
  const pos = shelf.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const wobble =
      1 + 0.09 * sin(11 * x + 4 * z) * sin(9 * y) + 0.046 * cos(21 * z + 7 * y);
    const shape = (v: number) =>
      Math.sign(v) * Math.pow(Math.abs(v), 0.63) * wobble;
    pos.setXYZ(i, shape(x), shape(y), shape(z));
  }
  shelf.computeVertexNormals();

  const banks: import("../kit").Transform[] = [];
  function bank(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    banks.push({ position: [x, y, z], scale: [w, h, d] });
  }
  // Banks support the original bamboo and the piles behind the longhouses.
  for (let sign of [-1, 1]) {
    for (let i = 0; i < 19; i++) {
      const z = 15 - i * 2.9;
      if (sign === -1 && z > -15 && z < 1) continue;
      bank(sign * 14.2, -1.23, z, 6.6, 1.42, 3.8);
    }
    for (let i = 0; i < 10; i++)
      bank(i * 3 - 13.5, -1.23, -10 + sign * 24.4, 3.1, 1.41, 4.4);
  }
  bank(-23.55, 2.64, -10, 4.35, 3.96, 3.32);
  for (const d of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const h = 0.91 + 4.8 * Math.exp(-i * 0.62) + 0.48 * cos(i * 3 + d),
        z = -10 + d * (3.46 + i * 1.46);
      bank(-21.7 - i * 0.48, h * 0.35, z, 3.54, h * 0.77, 1.79);
      for (let j = 0; j < 4; j++)
        shrubs.push({
          at: [
            -20.25 - i * 0.48 - j * 0.41,
            h * (0.91 + 0.04 * j),
            z + 0.53 * sin(i + j),
          ],
          yaw: j * 2,
          scale: 0.71 + 0.37 * cos(i + j),
        });
    }
    for (let i = 0; i < 13; i++) {
      const z = -10 + d * (1.9 + i * 0.43);
      bank(
        -18.44 + 0.72 * sin(i),
        -0.11,
        z,
        0.58 + 0.18 * sin(2 * i),
        0.46 + 0.33 * cos(i * 2),
        0.59,
      );
    }
    for (let i = 0; i < 5; i++) {
      const h = 2 + i * 0.9;
      bank(-20.18, h, -10 + d * 2.7, 0.98, 0.79, 0.69);
      shrubs.push({
        at: [-19.85, h + 0.41, -10 + d * 2.85],
        yaw: i * 1.54,
        scale: 0.68,
      });
    }
  }
  trees.place("shrub", shrubs, { detail: "far", hit: false });
  trees.place("fanPalm", palms, { detail: "far", hit: false });
  // Tufts along the edge of each paddy are one instanced draw.
  const blades: number[] = [];
  for (let i = 0; i < 48; i++) {
    const z = sin(i * 35) * 0.5,
      x = cos(i * 13.4) * 0.43;
    blades.push(
      x - 0.066,
      -0.14,
      z - 0.066,
      x + 0.074,
      -0.14,
      z + 0.062,
      x + 0.12 * sin(i),
      1 + 0.25 * sin(i * 3),
      z + 0.04,
    );
  }
  const tuft = kit.track(new T.BufferGeometry());
  tuft.setAttribute("position", new T.Float32BufferAttribute(blades, 3));
  tuft.computeVertexNormals();
  const straw = s.mat(0xd0e44a);
  straw.side = T.DoubleSide;
  straw.emissive.setHex(0x47550d);
  const fields = kit.track(kit.instances(tuft, straw, rice, false, false));
  fields.userData.walkThrough = fields.userData.infrastructure = true;
  const karst = kit.track(rock.clone());
  karst.color.setHex(0x788c88);
  karst.emissive.setHex(0x132727);
  const ridges: import("../kit").Transform[] = [];
  for (let i = 0; i < 34; i++) {
    const a = (2 * PI * i) / 34,
      r = 79 + 9 * sin(i * 3.67),
      h = 19 + 9 * sin(i * 5.42) + 4 * cos(11 * i);
    ridges.push({
      position: [cos(a) * r, h * 0.7, -10 + sin(a) * r],
      rotation: [0.05 * sin(i), i * 0.25, 0.16 * cos(i)],
      scale: [8 + cos(i) * 4, h, 11],
    });
  }
  const outcrops = kit.track(kit.instances(shelf, karst, ridges, false, false));
  outcrops.userData.infrastructure = outcrops.userData.walkThrough = true;
  for (let i = 0; i < 30; i++) {
    const z = -30 + i * 1.38;
    bank(
      -10.68 + 0.21 * sin(i * 1.76),
      -0.34,
      z,
      1.17,
      0.54 + 0.23 * cos(i * 3),
      1.2,
    );
  }
  const bankMesh = kit.track(kit.instances(shelf, rock, banks, false, false));
  bankMesh.userData.walkThrough = bankMesh.userData.infrastructure = true;
  const sheet = kit.track(
    new T.ShaderMaterial({
      uniforms: { clock },
      transparent: true,
      side: T.DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
      vertexShader: vs,
      fragmentShader: `varying vec2 st;uniform float clock;
 ${flow}
 void main(){
 float drop=1.-st.y;
 vec2 p=vec2(st.x*18.,sqrt(max(.001,drop))*5.-clock*4.);
 float f=n(p)+.42*n(p*3.)+.26*n(p*6.);
 float edge=smoothstep(.0,.13,min(st.x,1.-st.x));
 float ribbons=smoothstep(.21,.6,n(vec2(st.x*14.,clock*.6))+.3*f);
 gl_FragColor=vec4(mix(vec3(.065,.24,.21),vec3(1.,1.16,1.15),smoothstep(.1,1.55,f)),edge*ribbons*(.32+.41*f)*(.19+.81*smoothstep(.03,.13,abs(st.x-.64))));
 }`,
    }),
  );
  const curtain = new T.PlaneGeometry(1, 1, 44, 28);
  const p = curtain.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = 0.5 - p.getY(i);
    p.setXYZ(
      i,
      -22.3 + 3.9 * (1 - Math.exp(-7 * v)) + 0.58 * v + 0.13 * cos(u * 34),
      6.75 - 7.15 * v * v,
      -10 + u * (4.66 + v * 0.74),
    );
  }
  distant(s, curtain, sheet, 0, 0, 0);
  const mist = kit.track(
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { clock },
      vertexShader: `uniform float clock; varying float age;varying vec2 st;
 void main(){float id=float(gl_InstanceID);age=fract(clock*.59+id*.618);st=uv;
 vec3 q=vec3(-18.7+age*1.82+.53*cos(id*2.6),age*1.12,-10.+sin(13.*id)*(2.+age));
 vec4 p=viewMatrix*vec4(q,1.);p.xy+=position.xy*(.8+2.6*age);gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying float age;varying vec2 st;void main(){float a=max(0.,1.-2.*length(st-.5));gl_FragColor=vec4(.71,.91,.93,.24*a*a*(1.-age));}`,
    }),
  );
  const spray = kit.track(
    new T.InstancedMesh(
      kit.track(new T.PlaneGeometry()),
      mist,
      compact ? 39 : 76,
    ),
  );
  spray.frustumCulled = false;
  spray.userData.infrastructure = true;
  kit.scene.add(spray);
}
