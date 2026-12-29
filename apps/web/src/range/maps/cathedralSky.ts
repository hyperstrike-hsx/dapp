import * as T from "three";
import type { SetDress } from "./expedition";

// A single continuous horizon, rendered behind the shell. No cards and no
// depth writes, including when a player looks straight up from the sill.
export function cathedralSky({ kit }: SetDress) {
  const sky = new T.Mesh(
    new T.SphereGeometry(130, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
 void main(){
   dir=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
      fragmentShader: `varying vec3 dir;
 float mist(vec3 p){
   vec3 i=floor(p),u=fract(p);u*=u*(3.-2.*u);
   vec4 n=dot(i,vec3(1.,57.,113.))+vec4(0.,1.,57.,58.);
   vec4 v=mix(fract(sin(n)*4213.),fract(sin(n+113.)*4213.),u.z);
   return mix(mix(v.x,v.y,u.x),mix(v.z,v.w,u.x),u.y);
 }
 void main(){
   vec3 d=normalize(dir);
   float dawn=smoothstep(-.86,.8,d.z);
   vec3 day=mix(vec3(2.6,2.1,1.58),vec3(.11,.42,1.07),smoothstep(.08,.81,d.y));
   vec3 dusk=mix(vec3(3.9,1.21,.38),vec3(.25,.14,.56),smoothstep(.04,.75,d.y));
   vec3 p=d*vec3(6.,14.,6.);
   float cloud=.51*mist(p)+.28*mist(p*2.3)+.14*mist(p*5.)+.07*mist(p*11.);
   vec3 sky=mix(day,dusk,dawn);
   sky=mix(sky,mix(vec3(3.2,2.91,2.72),vec3(3.2,1.54,.87),dawn),.8*smoothstep(.46,.79,cloud));
   float sun=max(0.,dot(d,normalize(vec3(-.2,.43,.98))));
   sky+=vec3(6.,3.,1.)*(pow(sun,60.)+.94*smoothstep(.9991,.99945,sun));
   gl_FragColor=vec4(sky,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`,
    }),
  );
  kit.track(sky.material);
  kit.track(sky.geometry);
  sky.position.z = -10;
  sky.name = "Cathedral horizon";
  sky.renderOrder = -100;
  sky.userData.walkThrough = true;
  kit.scene.add(sky);
  kit.track({ dispose: () => sky.removeFromParent() });
}
