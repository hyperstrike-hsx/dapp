import * as T from "three";
import { distant } from "./horizons";
import type { SetDress } from "./expedition";

const noise = `
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1231,.1123,.1753)); q+=dot(q,q.zyx+31.71);
 return fract(q.x*(q.z+q.y));
}
float grain(vec2 p){
 vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
}
float ridge(vec2 p) {
 return .51*grain(p)+.26*grain(2.42*p)+.15*grain(5.2*p)+.08*grain(11.*p);
}`;
const vertexShader = `
varying vec3 v;
void main(){
 v=position;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
}`;

// A continuous skyline behind the temple. The lower slopes fade into
// valley fog while the upper snow fields still catch direct sunlight.
export function valley(s: SetDress) {
  const { kit, rand } = s;
  const time = { value: 0 };
  const sky = distant(
    s,
    new T.SphereGeometry(360, 64, 48),
    new T.ShaderMaterial({
      uniforms: { time },
      side: T.BackSide,
      depthWrite: false,
      vertexShader,
      fragmentShader: `varying vec3 v; uniform float time;
  ${noise}
  void main(){
   vec3 n=normalize(v);
   float h=max(n.y,0.);
   vec2 uv=n.xz/(.12+h);
   float cloud=ridge(uv*vec2(1.3,4.)+vec2(.007*time,0.));
   vec3 col=mix(vec3(1.32,.48,.21),vec3(.38,.083,.176),smoothstep(.0,.48,h));
   col=mix(col,vec3(.032,.024,.137),smoothstep(.22,.85,h));
   float d=distance(n,normalize(vec3(-.57,.356,-1.)));
   col+=vec3(1.,.51,.19)*(.095/(.047+d*d*5.)+7.*(1.-smoothstep(.068,.072,d)));
   col=mix(col,mix(vec3(.085,.044,.125),vec3(1.5,.41,.19),smoothstep(.25,.68,cloud)*exp(-d*1.65)),smoothstep(.39,.73,cloud)*smoothstep(.05,.4,h)*.79);
   gl_FragColor=vec4(col,1.);
  }`,
    }),
    0,
    0,
    -10,
  );
  sky.renderOrder = -10;
  const mountain = new T.CylinderGeometry(11, 134, 91, 224, 40, true);
  const p = mountain.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / 91 + 0.5,
      a = Math.atan2(p.getX(i), p.getZ(i)),
      f = a * 19 + Math.sin(h * 6 + a * 4) * 0.36;
    const folds =
      Math.sin(f) * 0.048 +
      Math.sin(2 * f + 3 * a + 4) * 0.035 +
      Math.cos(5 * f) * 0.016;
    const radius =
      11 + 94 * (1 - h) * (1 - 0.32 * h) + folds * (6 + 81 * (1 - h));
    p.setXYZ(
      i,
      radius * Math.sin(a),
      h * 104 - 58.5 + Math.cos(9 * a) * 0.84 + Math.sin(f * 3) * 0.51,
      radius * Math.cos(a),
    );
  }
  distant(
    s,
    mountain,
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader: `
 varying vec3 v;
 ${noise}
 void main(){
   float y=v.y+45.5;
   vec2 uv=vec2(v.x*.87+v.z*.24,y*.22);
   float g=ridge(uv+ridge(uv*.57)*2.);
   float crag=ridge(uv*vec2(3.7,1.3)+g);
   float facing=clamp(.54-v.x*.014+(g-.5)*1.48+crag*.33,0.,1.);
   float snow=smoothstep(74.,78.,y+17.*(g-.5)+13.*(crag-.38)+5.*grain(uv*9.));
   vec3 stone=mix(vec3(.013,.014,.078),vec3(.35,.113,.17),facing);
   vec3 cap=mix(vec3(.28,.18,.38),vec3(2.,.98,.65),pow(facing,2.1));
   vec3 c=mix(stone,cap,snow);
   float mist=1.-smoothstep(24.,84.,y+9.*ridge(uv*vec2(.025,.75)));
   gl_FragColor=vec4(mix(c,vec3(1.12,.43,.236),mist*.94),1.);
 }`,
    }),
    -5,
    53,
    -163,
  );
  for (let layer = 0; layer < 3; layer++) {
    const r = 62 + layer * 33;
    const geo = new T.CylinderGeometry(r, r, 1, 640, 8, true);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i)),
        h = p.getY(i) + 0.5;
      const ridge =
        0.13 +
        layer * 0.044 +
        0.065 * Math.cos(8 * a + layer * 3) +
        0.038 * Math.sin(17 * a + layer) +
        0.014 * Math.cos(a * 56) +
        0.009 * Math.sin(a * 252);
      const d =
        1 + 0.1 * Math.sin(a * 11 + layer) + 0.04 * Math.sin(a * 23 + h * 3);
      p.setXYZ(i, p.getX(i) * d, h * (ridge * r + 35) - 35, p.getZ(i) * d);
    }
    distant(
      s,
      geo,
      new T.ShaderMaterial({
        side: T.BackSide,
        vertexShader,
        uniforms: { time, layer: { value: layer } },
        fragmentShader: `
    varying vec3 v; uniform float layer,time;
    ${noise}
    void main(){
     float y=v.y/length(v.xz);
     float n=ridge(vec2(v.x+v.z,.42*v.y)*.45);
     float fog=ridge(vec2((v.x+v.z)*.056+time*.012,v.y*.53));
     vec3 col=mix(vec3(.042,.014,.052),vec3(.74,.188,.161),layer*.25+n*.12);
     col=mix(col,vec3(.97,.36,.19),.73*(1.-smoothstep(-.17,.126,y+.05*layer-.19*fog)));
     gl_FragColor=vec4(col,1.);
    }`,
      }),
      0,
      -3,
      -9,
    );
  }
  // Distant procession of floating paper lanterns in the valley.
  const mesh = kit.track(
    new T.InstancedMesh(
      kit.track(new T.CylinderGeometry(0.76, 0.67, 1.7, 8, 2)),
      kit.track(
        new T.ShaderMaterial({
          uniforms: { time },
          vertexShader: `uniform float time; varying float flame;
   void main(){
    vec3 loc=instanceMatrix[3].xyz;
    float phase=loc.x*2.7+loc.z;
    float lift=mod(loc.y+time*(.54+.15*cos(phase)),49.);
    loc.x+=sin(time*.32+phase)*1.1;
    loc.y=lift-6.;
    flame=(1.-smoothstep(38.,49.,lift))*(.92+.08*sin(time*4.+phase))*(1.-.6*position.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(loc+position*(.19+.078*sin(phase)),1.);
   }`,
          fragmentShader: `varying float flame;void main(){gl_FragColor=vec4(vec3(4.,.88,.127)*flame,1.);}`,
          transparent: true,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      ),
      175,
    ),
  );
  for (let i = 0; i < mesh.count; i++) {
    const a = rand() * Math.PI * 2,
      r = 25 + rand() * 32;
    mesh.setMatrixAt(
      i,
      new T.Matrix4().makeTranslation(
        Math.cos(a) * r,
        rand() * 49,
        -10 + r * Math.sin(a),
      ),
    );
  }
  mesh.userData.infrastructure = mesh.userData.walkThrough = true;
  mesh.frustumCulled = false;
  kit.scene.add(mesh);
  kit.probeHidden.push(mesh);
  kit.updates.push((now) => {
    time.value = now * 0.001;
  });
}
