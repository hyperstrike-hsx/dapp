import { FOCUS_GLSL } from "../water";
import * as T from "three";
import type { FloorReflection } from "../floor";
import type { SetDress } from "./expedition";

// The tangent to a rounded rectangle turns continuously through each bend.
// Blend two short advections to avoid a seam or ever-stretching UVs.
const flow = /* glsl */ `
${FOCUS_GLSL}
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
export function shirakawa({ kit }: SetDress, mirror: FloorReflection) {
  const time = { value: 0 };
  kit.updates.push((now) => {
    time.value = now * 0.001;
  });
  const { reflectionMatrix, tReflection, reflectionStrength } = mirror.uniforms;
  const rings = Array.from({ length: 4 }, () => new T.Vector3(0, 0, -10));
  const water = kit.track(
    new T.ShaderMaterial({
      uniforms: {
        rings: { value: rings },
        time,
        reflectionMatrix,
        tReflection,
        reflectionStrength,
      },
      vertexShader: `
 uniform mat4 reflectionMatrix;
 varying vec3 world;
 varying vec4 projected;
 void main(){
 vec4 p=modelMatrix*vec4(position,1.);
 world=p.xyz;
 projected=reflectionMatrix*p;
 gl_Position=projectionMatrix*viewMatrix*p;
 }`,
      fragmentShader: `
 ${flow}
 uniform sampler2D tReflection;
 uniform vec3 rings[4];
 uniform float time,reflectionStrength;
 varying vec3 world;
 varying vec4 projected;
 float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
 }
 float noise(vec2 p){
 vec2 a=floor(p),b=fract(p); b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
 }
 vec2 swell(vec2 p,float t){
   vec2 bend=vec2(noise(p*1.6+t*.11),noise(p*2.7-t*.13))-.5;
   vec2 v=p+.14*bend;
   vec2 fine=vec2(noise(v*12.),noise(v*9.+8.))-.5;
   return .55*bend+.29*fine+.14*sin(v*vec2(8.9,13.3)+v.yx*6.+t*.73);
 }
 void main(){
 vec2 pos=world.xz,velocity=canalVelocity(pos);
 vec2 phase=fract(time/6.+vec2(0.,.5));
 vec2 ripple=mix(swell(pos-velocity*phase.x*6.,time),
                 swell(pos-velocity*phase.y*6.+17.,time),abs(2.*phase.x-1.));
 vec2 eyeXZ=cameraPosition.xz-pos;
 float dist=max(.1,length(eyeXZ));
 vec2 along=eyeXZ/dist;
 vec2 acrossView=vec2(along.y,-along.x);
 float grazing=pow(1.-clamp(normalize(cameraPosition-world).y,0.,1.),4.);
 for(int i=0;i<4;i++){
   float age=time-rings[i].z;
   if(age>1.6) continue;
   vec2 offset=world.xz-rings[i].xy;
   float ring=length(offset)-age*1.14;
   ripple+=offset/max(.05,length(offset))*sin(43.*ring)*exp(-25.*ring*ring)*(1.-age/1.6);
 }
 vec3 sky=mix(vec3(.016,.052,.059),vec3(.18,.22,.33),grazing);
 float weight=0.;
 if(reflectionStrength>0. && projected.w>.0){
 vec2 tilt=vec2(dot(ripple,acrossView),dot(ripple,along));
 vec2 uv=projected.xy/projected.w+tilt*vec2(.012,.036)*min(1.,10./dist);
 vec2 f=smoothstep(vec2(0.),vec2(.035),min(uv,1.-uv));
 weight=f.x*f.y;
 sky=mix(sky,textureLod(tReflection,uv,.35+.7*length(ripple)).rgb,weight*(.25+.71*grazing));
 }
 // Broken lantern streaks also give the non-mirrored mobile surface depth.
 vec2 c=abs(pos+vec2(0.,10.3));
 float edge=min(min(15.55-c.x,25.6-c.y),length(max(c-vec2(10.45,21.),0.)));
 float lamp=abs(mod(world.z+6.+ripple.x*1.12+ripple.y*.42,8.)-4.)-2.52;
 float shimmer=exp(-lamp*lamp*5.)*smoothstep(10.,15.7,c.x);
 float endLamp=mod(world.x+1.+ripple.y,4.)-2.;
 shimmer+=exp(-endLamp*endLamp*3.)*smoothstep(21.,25.6,c.y);
 float glint=smoothstep(.15,.43,dot(ripple,along));
 sky+=vec3(1.,.34,.08)*shimmer*(.1+.77*(1.-weight))*(.2+glint);
 sky+=vec3(.11,.15,.19)*glint*grazing;
 // Shallow, refracted gravel bed. Caustic contrast dies away at glancing angles.
 vec2 bed=pos-.29*along+.09*ripple;
 float gravel=noise(bed*19.)*.54+noise(bed*4.)*.46;
 float net=canalLight(bed,velocity,time);
 vec3 bottom=vec3(.028,.079,.065)*(.28+gravel)+vec3(.112,.17,.138)*net;
 sky=mix(sky,bottom,(1.-grazing)*(.42+.45*exp(-edge)));
 sky*=.47+.53*smoothstep(0.,.51,edge);
 gl_FragColor=vec4(sky,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    }),
  );
  let next = 0;
  water.userData.waterStrike = (p: T.Vector3) =>
    rings[next++ % rings.length].set(p.x, p.z, time.value);
  water.userData.impact = "water";
  for (const [x, z, width, depth] of [
    [-13, -10.3, 5.1, 51.2],
    [13, -10.3, 5.1, 51.2],
    [0, 13, 20.9, 4.6],
    [0, -33.6, 20.9, 4.6],
  ]) {
    const river = kit.place(
      new T.Mesh(new T.PlaneGeometry(width, depth), water),
      x,
      0,
      z,
      false,
      true,
    );
    river.rotation.x = -Math.PI / 2;
    river.userData.walkThrough = river.userData.lagoon = true;
    kit.mirrorHidden.push(river);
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
