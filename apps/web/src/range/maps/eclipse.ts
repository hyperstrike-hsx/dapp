import * as T from "three";
import { canvasTexture } from "../kit";
import { type SetDress } from "./expedition";
import { distant, type HorizonLight, type Hardware } from "./horizons";

const surface = `
varying vec3 v;
void main(){
 v=position;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const grain = `
float hash(vec2 p){
 vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float cloud(vec2 p){return .52*noise(p)+.27*noise(p*2.15+8.)+.14*noise(p*4.44)+.07*noise(p*9.67);}
`;
function system(s: SetDress) {
  const { rand, kit } = s;
  const sky = distant(
    s,
    new T.SphereGeometry(380, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: surface,
      fragmentShader: `varying vec3 v;
 ${grain}
 void main(){
 vec3 n=normalize(v);
 vec2 p=n.xz*4.+n.y*vec2(1.7,3.);
 float gal=exp(-abs(n.y-.4*n.x-.25+.15*noise(p*2.))*5.);
 vec3 col=vec3(.001,.002,.013)+gal*pow(cloud(p*2.),3.)*mix(vec3(.04,.18,.55),vec3(.34,.056,.43),noise(p*3.));
 gl_FragColor=vec4(col,1.);}`,
    }),
    0,
    0,
    -10,
  );
  sky.renderOrder = -10;
  const positions = [],
    colors = [];
  for (let i = 0; i < 4700; i++) {
    const a = rand() * 6.283,
      y = rand() * 2 - 1,
      r = Math.sqrt(1 - y * y),
      k = 0.32 + 3 * rand() ** 7;
    positions.push(319 * r * Math.cos(a), 319 * y, 319 * r * Math.sin(a));
    colors.push(0.55 * k, k * (0.61 + rand() * 0.36), k);
  }
  const stars = kit.track(new T.BufferGeometry());
  stars.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  stars.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  kit.scene.add(
    new T.Points(
      stars,
      kit.track(
        new T.PointsMaterial({
          vertexColors: true,
          size: 1.28,
          sizeAttenuation: false,
          fog: false,
        }),
      ),
    ),
  );
  const planet = distant(
    s,
    new T.SphereGeometry(52, 96, 64),
    new T.ShaderMaterial({
      vertexShader: surface,
      fragmentShader: `
 varying vec3 v;
 ${grain}
 void main(){
 vec3 n=normalize(v);
 vec2 uv=vec2(atan(n.z,n.x)*2.,n.y*7.);
 float gas=cloud(uv*vec2(4.,12.));
 float bands=cloud(uv*vec2(1.,4.)+gas*.62);
 float y=uv.y+.23*bands+.076*gas;
 float thread=cloud(vec2(uv.x*3.,y*51.));
 float striation=sin(y*11.+1.2*bands)+.42*cos(y*29.+gas*2.);
 vec3 c=mix(vec3(.034,.12,.27),vec3(.42,.87,.96),smoothstep(-1.25,1.3,striation));
 c=mix(c,vec3(.99,.52,.33),smoothstep(.59,.83,bands)*.96);
 c=mix(c,vec3(.87,.86,.75),smoothstep(.69,.9,thread));
 c*=.53+.67*thread;
 float light=dot(n,normalize(vec3(.83,.57,.17)));
 float limb=1.-clamp(dot(n,normalize(vec3(.12,-.33,1.))),0.,1.);
 vec3 col=c*(.015+1.51*smoothstep(-.15,.88,light));
 col+=vec3(.09,.57,1.4)*pow(limb,3.8)*(.06+smoothstep(-.33,.14,light));
 gl_FragColor=vec4(col,1.);
 }`,
    }),
    -13,
    41,
    -123,
  );
  planet.rotation.z = 0.24;
  const ring = distant(
    s,
    new T.RingGeometry(60, 102, 192),
    new T.ShaderMaterial({
      vertexShader: surface,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      fragmentShader: `varying vec3 v;
 ${grain}
 void main(){
 float r=length(v.xy);
 float gap=smoothstep(.15,.55,abs(r-82.))*smoothstep(.6,1.1,abs(r-77.));
 float grit=noise(vec2(r*4.,1.))*.3+noise(vec2(r*1.1,0.))*.31;
 float a=gap*smoothstep(60.,68.,r)*(1.-smoothstep(89.,102.,r))*(grit+.38);
 gl_FragColor=vec4(mix(vec3(.26,.35,.64),vec3(1.,.82,.68),grit+.33)*(.46+.78*smoothstep(-62.,-8.,v.x)),a);
 }`,
    }),
    -13,
    41,
    -123,
  );
  ring.rotation.order = "ZXY";
  ring.rotation.set(1.48, 0, 0.24);
  const moon = distant(
    s,
    new T.SphereGeometry(8, 40, 28),
    new T.ShaderMaterial({
      vertexShader: surface,
      fragmentShader: `
 varying vec3 v;
 ${grain}
 void main(){vec3 n=normalize(v);float t=max(0.,dot(n,normalize(vec3(.9,.33,.13))));
 gl_FragColor=vec4(vec3(.012,.008,.026)+vec3(1.4,.78,.46)*t*(.25+cloud(n.xy*9.)),1.);}`,
    }),
    54,
    27,
    -92,
  );
  moon.rotation.z = 0.3;
}

export function orbital(s: SetDress, fill: HorizonLight, device: Hardware) {
  const { kit, mat, box, put, label } = s;
  system(s);
  const edge = mat(0x9cadbd, 0.32, 0.6),
    alloy = mat(0x273b4d, 0.26, 0.7),
    rubber = mat(0x091421, 0.69, 0.36),
    orange = mat(0xff7431, 0.32, 0.4),
    panel = s.photo("metal_plate", 0x8798aa),
    ceramic = mat(0xe4eff5, 0.31, 0.27);
  const glow = (c: number, p: number) =>
    kit.track(
      new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(p) }),
    );
  const blue = glow(0x6eeaff, 3.4),
    amber = glow(0xff7822, 4),
    white = glow(0xc9f9ff, 2);
  const strut = new T.BoxGeometry(),
    pipe = new T.CylinderGeometry(1, 1, 1, 12).rotateX(Math.PI / 2);
  // Pressurised observation gallery. Keep the centre of the vault clear for the planet.
  for (const side of [-1, 1]) {
    const x = side * 10.26;
    box(panel, x, 1.05, -10, 0.54, 2.1, 42);
    for (const y of [0.23, 0.38, 1.94, 2.16]) {
      box(y === 1.94 ? blue : alloy, x - side * 0.32, y, -10, 0.16, 0.073, 42);
    }
    for (const y of [5.66, 6.03, 6.29])
      put(pipe, y === 6.03 ? orange : alloy, [x, y, -10], [0.111, 0.111, 42]);
    box(rubber, side * 6.86, 9.23, -10, 0.73, 0.6, 42);
    box(blue, side * 6.78, 8.91, -10, 0.11, 0.08, 42);
    for (const z of [10.5, 4.6, -1.3, -7.2, -13.1, -19, -24.9, -30.8]) {
      box(alloy, x, 4.09, z, 0.7, 5.08, 0.72);
      box(edge, x - side * 0.31, 4.2, z, 0.24, 4.57, 0.49);
      box(white, x - side * 0.442, 4.27, z, 0.025, 2.56, 0.092);
      for (const y of [2.26, 5.72, 6.4]) box(rubber, x, y, z, 1.02, 0.37, 1.18);
      for (const offset of [-0.32, 0.32]) {
        put(
          strut,
          edge,
          [side * 8.46, 7.77, z + offset],
          [4.77, 0.29, 0.26],
          [0, 0, -side * 0.67],
        );
        put(
          strut,
          alloy,
          [side * 8.46, 7.61, z + offset],
          [4.93, 0.16, 0.29],
          [0, 0, -side * 0.67],
        );
      }
      box(orange, side * 6.85, 9.13, z, 1.29, 0.83, 1.28);
      for (let i = 0; i < 5; i++)
        box(rubber, side * 6.85, 8.688, z - 0.44 + i * 0.22, 0.91, 0.06, 0.09);
      box(amber, side * 6.18, 9.14, z, 0.06, 0.13, 0.81);
      box(ceramic, x - side * 0.44, 1.16, z, 0.29, 1.37, 1.43);
      for (let k = 0; k < 6; k++)
        box(alloy, x - side * 0.603, 0.7 + k * 0.105, z, 0.08, 0.056, 0.81);
    }
    for (let i = 0; i < 21; i++) {
      const z = 9.6 - i * 2;
      box(rubber, side * 8.92, 0.025, z, 0.21, 0.05, 1.94);
      box(i % 3 ? edge : amber, side * 8.92, 0.055, z, 0.08, 0.012, 1.22);
    }
  }
  for (const z of [10.5, -30.8]) {
    box(panel, 0, 2, z, 20.8, 4, 0.46);
    box(edge, 0, 4, z, 21, 0.34, 0.7);
    box(blue, 0, 4.21, z, 20.11, 0.07, 0.29);
    for (let i = -5; i <= 5; i++)
      box(alloy, i * 1.86, 1.85, z, 0.18, 3.7, 0.58);
  }
  for (const z of [10.55, 4.65, -1.25, -7.15, -13.05, -18.95, -24.85, -30.75]) {
    box(edge, 0, 9.42, z, 13.4, 0.11, 0.16);
    box(white, 0, 9.35, z, 6.4, 0.04, 0.05);
  }
  label(
    "K E P L E R    /    2 4",
    "#eafaff",
    "#0c2139",
    [0, 3.43, -30.43],
    0,
    5,
  );
  // Photovoltaic wings outside the pressure hull, with cell grids and moving gimbals.
  const cells = kit.track(
    canvasTexture(1024, 256, (c) => {
      c.fillStyle = "#a4b0cd";
      c.fillRect(0, 0, 1024, 256);
      for (let i = 0; i < 32; i++)
        for (let j = 0; j < 8; j++) {
          c.fillStyle = i % 4 ? "#132a68" : "#29438e";
          c.fillRect(i * 32 + 1, j * 32 + 1, 30, 30);
          c.fillStyle = "#687fc4";
          c.fillRect(i * 32 + 15, j * 32 + 1, 1, 30);
        }
    }),
  );
  const solar = kit.track(
    new T.MeshStandardMaterial({
      map: cells,
      metalness: 0.65,
      roughness: 0.22,
      emissiveMap: cells,
      emissive: 0x626ec8,
    }),
  );
  const wings: T.Mesh[] = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const z = -24 + i * 13;
      box(alloy, side * 24, 3, z, 27, 0.56, 0.52);
      for (const sign of [-1, 1]) {
        const wing = distant(
          s,
          new T.BoxGeometry(15, 4, 0.12),
          solar,
          side * 26,
          3,
          z + sign * 2.8,
        );
        wing.rotation.x = Math.PI / 2;
        wings.push(wing);
      }
    }
  const satellite = new T.Group();
  kit.scene.add(satellite);
  function unit(
    g: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number,
  ) {
    const o = new T.Mesh(kit.track(g), m);
    o.position.set(x, y, z);
    satellite.add(o);
    return o;
  }
  unit(new T.CylinderGeometry(1.1, 1.1, 4, 20), ceramic, 0, 0, 0);
  unit(new T.CylinderGeometry(2, 0.37, 1.2, 24, 1, true), edge, 0, 2.51, 0);
  unit(new T.SphereGeometry(0.23), amber, 0, 3.6, 0);
  unit(new T.BoxGeometry(20, 0.21, 0.28), alloy, 0, 0, 0);
  for (const d of [-1, 1])
    unit(new T.BoxGeometry(8, 2.4, 0.18), solar, d * 6, 0, 0);
  let tilt = false,
    red = false,
    called = false;
  const lights = [
    fill(0x59dfff, 7, 3, 3, 23, 11),
    fill(0xff8731, -7, 4, -5, 25, 11),
    fill(0x89bfff, 0, 5, -18, 42, 18),
  ];
  device(
    "ARRAYS",
    -1,
    4.5,
    "craneMotor",
    ["DEPLOY SOLAR WINGS", "STOW SOLAR WINGS"],
    (on) => (tilt = on),
  );
  device(
    "CABIN",
    1,
    4.6,
    "relayClack",
    ["SET NIGHT LIGHTS", "RESTORE CABIN LIGHTS"],
    (on) => (red = on),
  );
  device(
    "UPLINK",
    1,
    -5,
    "radioSquelch",
    ["CALL SATELLITE", "RELEASE SATELLITE"],
    (on) => (called = on),
  );
  const cool = new T.Color(0x6eeaff),
    warm = new T.Color(0xff320c);
  let blend = 0,
    angle = 0,
    approach = 0,
    last = 0;
  kit.updates.push((now) => {
    const dt = Math.min(0.08, (now - last) * 0.001);
    last = now;
    blend = T.MathUtils.damp(blend, +red, 4, dt);
    angle = T.MathUtils.damp(angle, tilt ? 0.92 : 0.16, 2, dt);
    approach = T.MathUtils.damp(approach, +called, 1.25, dt);
    blue.color.copy(cool).lerp(warm, blend).multiplyScalar(3.4);
    for (const l of lights) l.color.copy(cool).lerp(warm, blend);
    for (const w of wings) w.rotation.x = Math.PI / 2 + angle;
    const t = now * 0.000076;
    satellite.position.set(
      44 * Math.sin(t) * (1 - approach) + approach * 4,
      14 + 4 * Math.sin(t * 2) - 6 * approach,
      -66 + 27 * approach,
    );
    satellite.rotation.set(0.38, t, -0.41);
  });
  return {};
}
