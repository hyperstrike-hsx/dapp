import * as T from "three";
import type { Kit } from "../kit";
import { FOCUS_GLSL } from "../water";

// Two half-laps, with constant arc speed into and out of each bend.
export const canalPath = /* glsl */ `
 vec2 loopPoint(float r,float fraction,float distanceAlong){
   float bend=1.57079633*r, halfLap=54.2+2.*bend;
   float arc=mod(fraction*2.*halfLap+distanceAlong,2.*halfLap);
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
   return side*p+vec2(0.,-10.3);
 }
`;

// Lengthwise sections. Geometry is in lengths from the mouth, with
// independent dorsal and lateral radii and a narrow caudal peduncle.
function swimmer(eel: boolean, compact: boolean) {
  const vertex: number[] = [],
    tags: number[] = [],
    index: number[] = [];
  const { sin, cos, PI } = Math;
  function panel(
    nx: number,
    ny: number,
    kind: number,
    point: (u: number, v: number) => number[],
  ) {
    const base = vertex.length / 3;
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= ny; j++) {
        vertex.push(...point(i / nx, j / ny));
        tags.push(kind, i / nx, j / ny);
        if (i && j) {
          const k = base + i * (ny + 1) + j;
          index.push(k - ny - 2, k - 1, k, k - ny - 2, k, k - ny - 1);
        }
      }
  }
  const widths = eel
    ? [
        0.008, 0.042, 0.044, 0.043, 0.041, 0.039, 0.037, 0.033, 0.026, 0.016,
        0.001,
      ]
    : [
        0.017, 0.074, 0.102, 0.107, 0.099, 0.085, 0.064, 0.043, 0.027, 0.02,
        0.004,
      ];
  function width(t: number) {
    const k = Math.min(9, Math.floor(t * 10));
    return T.MathUtils.lerp(widths[k], widths[k + 1], t * 10 - k);
  }
  const end = eel ? 1 : 0.8;
  panel(compact ? 24 : 40, compact ? 12 : 20, 0, (u, v) => {
    const a = v * PI * 2,
      r = width(u);
    return [u * end, r * sin(a) * (eel ? 1 : 1.13), r * cos(a)];
  });
  for (const sign of [-1, 1]) {
    // Iris and pupil, and the paired fan of pectoral rays.
    const x = eel ? 0.064 : 0.092,
      y = eel ? 0.012 : 0.029,
      z = width(x / end) * 0.93;
    panel(8, 6, 2, (u, v) => {
      const a = u * PI * 2,
        b = (v - 0.5) * PI,
        r = eel ? 0.008 : 0.015;
      return [
        x + r * cos(a) * cos(b),
        y + r * sin(b),
        sign * (z + r * cos(b) * sin(a)),
      ];
    });
    panel(5, 7, 1, (u, v) => [
      0.21 + u * (0.12 + v * 0.108),
      -0.016 - u * 0.043,
      sign *
        ((eel ? 0.036 : 0.085) +
          u * (eel ? 0.042 : 0.112) * (0.5 + sin(PI * v) * 0.5)),
    ]);
    if (!eel)
      panel(7, 6, 1, (u, v) => [
        0.766 + u * (0.151 + 0.096 * v),
        sign * (0.01 + 0.12 * v * u + 0.018 * sin(u * PI)),
        0.012 * sin(v * PI),
      ]);
  }
  panel(14, 3, 1, (u, v) => {
    const t = 0.3 + u * (eel ? 0.7 : 0.45);
    return [
      t * end,
      width(t) * (eel ? 0.82 : 1.03) +
        v * sin(PI * u) ** 0.58 * (eel ? 0.026 : 0.072),
      0,
    ];
  });
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertex, 3));
  geo.setAttribute("part", new T.Float32BufferAttribute(tags, 3));
  geo.setIndex(index);
  return geo;
}

export function canalLife(kit: Kit, time: { value: number }) {
  const compact = matchMedia("(pointer: coarse)").matches;
  for (const eel of [false, true]) {
    const g = kit.track(swimmer(eel, compact));
    const count = eel ? 10 : 60;
    const data = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const lane = i % 3,
        school = Math.floor(i / 3);
      data.set(
        [
          eel ? 5.84 : 4.71 + lane * 0.65,
          eel ? (i + 0.31) / count : (school + 0.15 * lane) / 20,
          i * 1.717 + 1,
          eel ? 1.06 + 0.21 * Math.sin(i) : 0.73 + 0.16 * Math.cos(i * 3.47),
        ],
        i * 4,
      );
    }
    g.instanceCount = count;
    g.setAttribute("fish", new T.InstancedBufferAttribute(data, 4));
    const mat = kit.track(
      new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: { time },
        defines: { EEL: eel ? 1 : 0 },
        vertexShader: `
    ${canalPath}
    uniform float time;
    attribute vec3 part;
    attribute vec4 fish;
    varying vec3 local,tag,point;
    varying float seed;
    void main(){
      seed=fish.z;tag=part;local=position;
      float eel=float(EEL);
      // Never modulate the path radius with time. That changes both the
      // circumference and the distance corresponding to the initial fraction.
      float speed=mix(.157+.012*sin(seed),-.19,eel);
      float travel=time*speed+.048*sin(time*.27+seed);
      float r=fish.x;
      vec2 center=loopPoint(r,fish.y,travel);
      vec2 tangent=normalize(loopPoint(r,fish.y,travel+.13)-loopPoint(r,fish.y,travel-.13));
      vec2 lateral=vec2(-tangent.y,tangent.x);
      float lanePhase=seed+time*.156;
      center+=lateral*.155*sin(lanePhase);
      vec2 dir=normalize(tangent*speed+lateral*.02418*cos(lanePhase));
      float u=position.x;
      float beat=mix(2.84,3.54,eel)*time+seed-u*mix(5.1,10.6,eel);
      float sway=sin(beat)*mix(.093*u*u,.009+.067*u,eel);
      if(part.x==1. && u<.48)sway+=.013*sin(beat)*part.y;
      vec2 pos=center+fish.w*((.4-u)*dir+vec2(-dir.y,dir.x)*(position.z+sway));
      float depth=mix(.243+.045*sin(seed*4.+time*.45),.39,eel);
      point=vec3(pos.x,fish.w*position.y-depth,pos.y);
      // Apparent lift viewed through an air-water interface.
      vec3 eye=normalize(cameraPosition-point);
      float lift=1.-.75*eye.y/sqrt(.4375+.5625*eye.y*eye.y);
      vec3 image=point;
      image.y+=min(.54,lift)*(-point.y);
      image.xz+=.004*sin(pos.yx*7.+time*1.6);
      gl_Position=projectionMatrix*viewMatrix*vec4(image,1.);
    }`,
        fragmentShader: `
    ${FOCUS_GLSL}
    uniform float time;
    varying vec3 local,tag,point;
    varying float seed;
    void main(){
      float x=local.x,z=local.z;
      float pattern=sin(x*21.+seed+sin(z*39.))+.57*cos(x*38.-z*37.+seed)+.29*sin(62.*x+41.*z);
      vec3 vermilion=vec3(1.58,.087,.009);
      vec3 base=mix(vec3(1.38,1.27,1.12),vermilion,smoothstep(.04,.18,pattern));
      if(fract(seed*.713)<.23)base=mix(vec3(1.74,.65,.025),vec3(1.63,1.31,.45),.35+.3*pattern);
      if(fract(seed*.713)>.55 && pattern<-.54)base=vec3(.014,.019,.027);
      vec2 scale=vec2(x*52.,tag.z*27.);
      scale.x+=.5*mod(floor(scale.y),2.);
      float rim=smoothstep(.35,.52,length(fract(scale)-.5));
      base*=1.-.21*rim*smoothstep(.13,.21,x);
      #if EEL
       base=mix(vec3(.045,.072,.054),vec3(.57,.48,.21),(1.-smoothstep(-.021,.007,local.y)))+.04*pattern;
      #endif
      if(tag.x>1.5)base=mix(vec3(.005),vec3(.98,.64,.19),smoothstep(.045,.12,abs(tag.y-.25)));
      else if(tag.x>.5)base=mix(base,vec3(.42,.52,.36),.38)*(.77+.21*cos(tag.z*52.));
      vec3 n=normalize(cross(dFdx(point),dFdy(point)));
      float fleck=pow(max(0.,dot(n,normalize(vec3(.3,1.,.2)+normalize(cameraPosition-point)))),16.);
      vec3 c=base*(.55+.47*max(n.y,0.)+.47*wFocus(point.xz*1.3,time*.58))+vec3(.43,.45,.37)*fleck;
      gl_FragColor=vec4(mix(c,vec3(.018,.09,.078),-point.y*.63),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
      }),
    );
    const mesh = new T.Mesh(g, mat);
    mesh.name = eel ? "Unagi" : "Nishikigoi";
    mesh.frustumCulled = false;
    mesh.userData.walkThrough = mesh.userData.infrastructure = true;
    kit.scene.add(mesh);
    kit.mirrorHidden.push(mesh);
  }
}
