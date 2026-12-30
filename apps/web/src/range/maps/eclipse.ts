import { fittedPart, profile } from "../architecture";
import { joinery } from "../joinery";
import * as T from "three";
import { canvasTexture } from "../kit";
import { type SetDress } from "./expedition";
import { distant, type HorizonLight, type Hardware } from "./horizons";

import { orbitalTraffic } from "./orbit";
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
  const clock = { value: 0 };
  const sky = distant(
    s,
    new T.SphereGeometry(1980, 48, 32),
    new T.ShaderMaterial({
      uniforms: { clock },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: surface,
      fragmentShader: `varying vec3 v;uniform float clock;
 ${grain}
 void main(){
 vec3 n=normalize(v);
 vec2 p=n.xz*4.+n.y*vec2(1.7,3.);
 float gal=exp(-abs(n.y-.4*n.x-.25+.15*noise(p*2.))*5.);
 vec3 col=vec3(.001,.002,.013)+gal*pow(cloud(p*2.),3.)*mix(vec3(.04,.18,.55),vec3(.34,.056,.43),noise(p*3.));
 // Eddies along the illuminated dust front and narrow, dark dust lanes.
 vec2 q=vec2(n.x-n.z,n.y+.29*n.z-.21*n.x);
 float billow=cloud(q*4.4+cloud(q*7.5)*.81), stream=exp(-abs(q.y-.29+.43*billow)*8.);
 col+=stream*mix(vec3(.015,.014,.086),vec3(.078,.39,.66),billow*billow)*(.18+cloud(q*13.));
 col+=vec3(.36,.055,.17)*pow(billow,3.)*gal;
 col*=1.-.84*pow(smoothstep(.35,.8,cloud(q*22.+billow*2.)),2.);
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
    positions.push(1850 * r * Math.cos(a), 1850 * y, 1850 * r * Math.sin(a));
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
  // Traffic is confined to the inner 125 m. The closest point of the
  // planet is over 300 m away, with stars beyond the far limb.
  const centre = new T.Vector3(-93, 454, -898);
  const radius = 692;
  const sunDir = new T.Vector3(0.94, 0.24, 0.14).normalize();
  const uniforms = {
    clock,
    centre: { value: centre },
    sunDir: { value: sunDir },
  };
  const planet = distant(
    s,
    new T.SphereGeometry(radius, 160, 100),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: surface,
      fragmentShader: `
    varying vec3 v;
    uniform float clock;
    uniform vec3 centre,sunDir;
    ${grain}
    vec2 spin(vec2 p,float a){return mat2(cos(a),sin(a),-sin(a),cos(a))*p;}
    void main(){
      vec3 n=normalize(v);
      vec3 viewDir=normalize(cameraPosition-centre-v);
      float mu=clamp(dot(n,viewDir),0.,1.);
      float cosSun=dot(n,sunDir);
      float sun=smoothstep(-.075,.37,cosSun);
      // The visible hemisphere excludes the longitude seam.
      vec2 p=vec2(atan(n.x,n.z)+clock*.00052,asin(clamp(n.y,-1.,1.)))*5.;
      vec2 ridge=p+.56*vec2(cloud(p*2.),cloud(p*2.+7.));
      float relief=cloud(ridge)+.09*cloud(ridge*16.)+.025*noise(ridge*155.);
      float land=smoothstep(.564,.572,relief);
      vec3 sea=mix(vec3(.002,.021,.093),vec3(.014,.22,.29),smoothstep(.495,.575,relief));
      float spec=pow(max(0.,dot(reflect(-sunDir,n),viewDir)),82.);
      sea+=vec3(.87,.86,.75)*spec;
      vec3 earth=mix(vec3(.043,.11,.066),vec3(.44,.265,.14),smoothstep(.51,.89,relief));
      earth*=.46+.76*cloud(p*42.);
      vec3 ground=mix(sea,earth,land);
      // Differential wind and a tightly wound, broken eyewall.
      vec2 w=p+vec2(clock*.0024+.28*sin(p.y*1.8),0.);
      vec2 eye=w-vec2(1.03+clock*.002,-1.47);
      float r=length(eye);
      w+=spin(eye,-4.2*exp(-r*1.7))-eye;
      float air=cloud(2.4*w+cloud(5.1*w)*.78);
      float fine=cloud(25.*w+air*2.7)+.21*noise(w*216.);
      float cover=smoothstep(.48,.84,air+.26*fine+.23*exp(-r*3.))*smoothstep(.028,.11,r);
      vec3 storm=mix(vec3(.28,.37,.53),vec3(1.,.98,.93),smoothstep(.28,.89,fine));
      vec3 day=mix(ground,storm,cover)*(.11+1.6*max(0.,cosSun));
      float coast=exp(-abs(relief-.592)*35.);
      float towns=smoothstep(.53,.87,cloud(p*26.)+.13*noise(p*570.));
      vec3 night=vec3(.001,.0035,.016)+vec3(2.8,1.14,.28)*towns*coast*(1.-cover)*land;
      vec3 color=mix(night,day,sun);
      float rim=pow(1.-mu,3.);
      color+=vec3(.036,.235,.89)*(.16+rim*2.)*smoothstep(-.27,.55,cosSun);
      color+=vec3(1.5,.39,.09)*exp(-abs(cosSun)*16.)*(.018+rim);
      color+=vec3(.42,.91,1.35)*exp(-mu*19.)*(.18+sun);
      gl_FragColor=vec4(color,1.);
    }`,
    }),
    ...centre.toArray(),
  );
  planet.name = "Eclipse / Pelagos";
  // Integrate an exponential density falloff along the tangent of
  // each sight line. Depth testing keeps foreground craft crisp.
  const air = distant(
    s,
    new T.SphereGeometry(radius * 1.039, 144, 90),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      side: T.BackSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: surface,
      fragmentShader: `
    uniform vec3 centre,sunDir;varying vec3 v;
    void main(){
      vec3 origin=cameraPosition-centre;
      vec3 ray=normalize(v-origin);
      vec3 tangent=origin-ray*dot(ray,origin);
      float h=max(0.,length(tangent)-${radius}.);
      float lit=smoothstep(-.44,.63,dot(normalize(tangent),sunDir));
      gl_FragColor=vec4(vec3(.16,.54,1.24),exp(-h*.23)*(.07+.93*lit));
    }`,
    }),
    ...centre.toArray(),
  );
  air.renderOrder = -2;
  const moon = distant(
    s,
    new T.SphereGeometry(13, 64, 42),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: surface,
      fragmentShader: `
    varying vec3 v;
    ${grain}
    void main(){
      vec3 n=normalize(v);float rock=cloud(n.xy*9.)+.26*cloud(n.xy*67.);
      float light=max(0.,dot(n,normalize(vec3(.87,.37,-.3))));
      gl_FragColor=vec4(vec3(.018,.021,.037)+vec3(.82,.71,.64)*light*rock,1.);
    }`,
    }),
    129,
    60,
    -154,
  );
  kit.updates.push((now) => {
    const t = (clock.value = now * 0.001);
    moon.position.set(
      145 * Math.cos(t * 0.004),
      76 + 36 * Math.sin(t * 0.004),
      -164 + 19 * Math.sin(t * 0.004),
    );
    moon.rotation.y = t * 0.009;
  });
}

export function orbital(s: SetDress, fill: HorizonLight, device: Hardware) {
  const { kit, mat, box, put, label } = s;
  system(s);
  orbitalTraffic(s);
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
  const bulkhead = joinery("panel", 20.8, 4, 0.46, 4);
  const rib = joinery("steel", 0.18, 3.7, 0.58);
  const strut = fittedPart("brace").rotateZ(Math.PI / 2),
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
    // Stiffeners and inset inspection strips between the pressure frames.
    for (let i = 0; i < 7; i++) {
      const z = 7.55 - i * 5.9;
      box(alloy, side * 9.971, 1.03, z, 0.063, 1.47, 3.72);
      box(rubber, side * 9.93, 1.15, z, 0.067, 0.75, 3.24);
      for (let j = 0; j < 14; j++) {
        box(
          j % 7 === 0 ? amber : edge,
          side * 9.88,
          1.15,
          z - 1.42 + j * 0.22,
          0.091,
          0.53,
          0.056,
        );
      }
      for (const d of [-1, 1]) {
        put(
          strut,
          alloy,
          [side * 10.08, 5.37, z + 1.91 * d],
          [0.17, 2.77, 0.17],
          [-d * 0.93, 0, 0],
        );
        box(amber, side * 9.946, 5.88, z + 1.39 * d, 0.071, 0.128, 0.26);
      }
    }
    for (let i = 0; i < 21; i++) {
      const z = 9.6 - i * 2;
      box(rubber, side * 8.92, 0.025, z, 0.21, 0.05, 1.94);
      box(i % 3 ? edge : amber, side * 8.92, 0.055, z, 0.08, 0.012, 1.22);
    }
  }
  for (const z of [10.5, -30.8]) {
    put(bulkhead, panel, [0, 2, z]);
    box(edge, 0, 4, z, 21, 0.34, 0.7);
    box(blue, 0, 4.21, z, 20.11, 0.07, 0.29);
    for (let i = -5; i <= 5; i++) put(rib, alloy, [i * 1.86, 1.85, z]);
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
  function arrayPanel(width: number, height: number, depth: number) {
    const panel = profile("array", width, height, depth, 1);
    const { position, uv } = panel.attributes;
    for (let i = 0; i < position.count; i++) {
      uv.setXY(
        i,
        position.getX(i) / width + 0.5,
        position.getY(i) / height + 0.5,
      );
    }
    return panel;
  }
  const wings: T.Mesh[] = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const z = -24 + i * 13;
      box(alloy, side * 24, 3, z, 27, 0.56, 0.52);
      for (const sign of [-1, 1]) {
        box(orange, side * 26, 3, z + sign * 1.48, 0.46, 0.39, 3.04);
        box(ceramic, side * 11.18, 3, z + sign * 0.61, 1.47, 1.03, 1.42);
        const wing = distant(
          s,
          arrayPanel(15, 4, 0.12),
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
  satellite.name = "Eclipse / Relay";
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
  unit(new T.CylinderGeometry(1.1, 1.1, 4, 48), panel, 0, 0, 0);
  for (const y of [-1.96, -1.7, -0.85, 0.85, 1.7, 1.96])
    unit(
      new T.CylinderGeometry(1.144, 1.144, 0.103, 40),
      Math.abs(y) === 1.7 ? orange : edge,
      0,
      y,
      0,
    );
  unit(new T.CylinderGeometry(0.035, 0.035, 1.6, 8), edge, 0, 2.83, 0);
  unit(
    new T.TorusGeometry(2, 0.048, 8, 48).rotateX(Math.PI / 2),
    ceramic,
    0,
    3.11,
    0,
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    unit(
      new T.CylinderGeometry(0.024, 0.024, 2.19, 6).rotateZ(-0.99).rotateY(-a),
      edge,
      1.03 * Math.cos(a),
      2.52,
      1.03 * Math.sin(a),
    );
    unit(
      new T.BoxGeometry(0.37, 1.25, 0.12).rotateY(Math.PI / 2 - a),
      ceramic,
      1.1 * Math.cos(a),
      0.04,
      1.1 * Math.sin(a),
    );
  }
  unit(
    new T.LatheGeometry(
      Array.from(
        { length: 17 },
        (_, j) => new T.Vector2(j / 8, 1.2 * (j / 16) ** 2 - 0.6),
      ),
      48,
    ),
    edge,
    0,
    2.51,
    0,
  );
  unit(new T.SphereGeometry(0.23), amber, 0, 3.6, 0);
  unit(profile("stringer", 20, 0.21, 0.28, 1), alloy, 0, 0, 0);
  for (const d of [-1, 1]) unit(arrayPanel(8, 2.4, 0.18), solar, d * 6, 0, 0);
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
    for (const [i, w] of wings.entries())
      w.rotation.x =
        Math.PI / 2 + angle + 0.16 * Math.sin(0.00037 * now + i * 0.14);
    const t = now * 0.000076;
    satellite.position.set(
      44 * Math.sin(t) * (1 - approach) + approach * 4,
      (22 + 3 * Math.sin(t * 2)) * (1 - approach) + 10 * approach,
      -86 + 41 * approach,
    );
    satellite.rotation.set(0.38, t, -0.41);
  });
  return {};
}
