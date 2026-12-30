import { canalLife } from "./canalLife";
import { riverSurface } from "./river";
import { FOCUS_GLSL } from "../water";
import * as T from "three";
import type { FloorReflection } from "../floor";
import type { SetDress } from "./expedition";

// The tangent to a rounded rectangle turns continuously through each bend.
// Blend two short advections to avoid a seam or ever-stretching UVs.
const flow = /* glsl */ `
vec2 canalVelocity(vec2 p){
 vec2 c=p+vec2(0.,10.3);
 vec2 d=c-clamp(c,vec2(-8.1,-19.),vec2(8.1,19.));
 return vec2(-d.y,d.x)*(.32/max(3.9,length(d)));
}
float canalLight(vec2 p,vec2 velocity,float t){
 vec2 f=fract(vec2(t*.1666667)+vec2(0.,.5));
 float a=wFocus((p-velocity*f.x*6.)*1.12,t*.54);
 float b=wFocus((p-velocity*f.y*6.)*1.12+13.2,t*.54);
 return mix(a,b,abs(2.*f.x-1.));
}
`;

// One continuous current around the shrine. Reuse the stone walk's mirror
// camera at the waterline and keep the river out of its own reflection.
export function shirakawa(s: SetDress, mirror: FloorReflection) {
  const { kit } = s;
  const time = { value: 0 };
  kit.updates.push((now) => {
    time.value = now * 0.001;
  });
  canalLife(kit, time);
  const water = riverSurface(s, mirror, {
    key: "shirakawa",
    time,
    wind: [0.08, 1],
    deep: 0x0d4743,
    bed: 0x65664e,
    envMapIntensity: 0.51,
    span: 1.55,
    steep: 0.008,
    rate: 0.38,
    ripple: 0.009,
    flowRipple: 0.026,
    lap: 0.017,
    caustics: 0.82,
    causticSize: 0.67,
    clarity: 1.45,
    shoreFoam: 0.13,
    shoreReach: 0.14,
    roughness: 0.064,
    glare: 1.3,
    field: `
    ${flow}
    void wField(vec2 p,float t,out float depth,out float shore,out vec2 flow,out float churn){
      vec2 c=abs(p+vec2(0.,10.3));
      shore=max(.0,min(min(15.55-c.x,25.6-c.y),length(max(c-vec2(10.45,21.),0.))));
      flow=canalVelocity(p);
      churn=.0;
      depth=.23+.62*smoothstep(0.,1.44,shore)+.11*wNoise(p*2.);
    }`,
    finish: `
      vec2 c=abs(p+vec2(0.,10.3));
      float lamp=abs(mod(p.y+6.+slope.x*4.+slope.y*3.,8.)-4.)-2.52;
      float shimmer=exp(-lamp*lamp*5.)*smoothstep(10.,15.7,c.x);
      float endLamp=mod(p.x+1.+slope.y*6.,4.)-2.;
      shimmer+=exp(-endLamp*endLamp*3.)*smoothstep(21.,25.6,c.y);
      totalEmissiveRadiance+=vec3(.85,.29,.061)*shimmer*(.1+.71*(1.-riverGain))*(.21+smoothstep(.0,.08,length(slope)));
      totalEmissiveRadiance+=vec3(.067,.126,.103)*canalLight(bedAt,flow,t);
      diffuseColor.a=clamp(.24+.57*pow(1.-clamp(dot(wNormal,toEye),0.,1.),2.)+.56*foam,.24,.92);
    `,
  });
  water.transparent = true;
  const gravel = s.photo("sandstone_cracks", 0x507063, 0.38);
  gravel.emissive.setHex(0x071811);
  for (const [x, z, width, depth] of [
    [-13, -10.3, 5.1, 51.2],
    [13, -10.3, 5.1, 51.2],
    [0, 13, 20.9, 4.6],
    [0, -33.6, 20.9, 4.6],
  ]) {
    const river = kit.place(
      new T.Mesh(kit.track(new T.PlaneGeometry(width, depth)), water),
      x,
      0,
      z,
      false,
      true,
    );
    river.rotation.x = -Math.PI / 2;
    river.userData.walkThrough = river.userData.lagoon = true;
    river.renderOrder = -2;
    const bottom = kit.place(
      new T.Mesh(river.geometry, gravel),
      x,
      -0.74,
      z,
      false,
      false,
    );
    bottom.rotation.x = -Math.PI / 2;
    bottom.userData.walkThrough = bottom.userData.infrastructure = true;
    kit.mirrorHidden.push(river, bottom);
  }

  // Project the same moving light up the wet stone, in world space for
  // both the instanced plinths and the continuous Blender quay.
  return (material: T.MeshStandardMaterial) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.canalTime = time;
      shader.vertexShader =
        "varying vec3 quayPoint;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `
        #include <project_vertex>
        vec4 qp=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          qp=instanceMatrix*qp;
        #endif
        quayPoint=(modelMatrix*qp).xyz;`,
        );
      shader.fragmentShader =
        FOCUS_GLSL +
        flow +
        "\nuniform float canalTime; varying vec3 quayPoint;\n" +
        shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          `
        #include <emissivemap_fragment>
        vec2 v=canalVelocity(quayPoint.xz);
        vec2 bankPoint=quayPoint.xz+vec2(v.y,-v.x)*quayPoint.y*3.;
        float caustic=canalLight(bankPoint,v,canalTime);
        vec2 margin=abs(quayPoint.xz+vec2(0.,10.3))-vec2(15.55,25.6);
        float mask=exp(-max(0.,max(margin.x,margin.y))*1.6-max(0.,quayPoint.y)*1.95);
        totalEmissiveRadiance+=vec3(.32,.24,.14)*mask*caustic*(.35+diffuseColor.rgb);
      `,
        );
    };
    return material;
  };
}
