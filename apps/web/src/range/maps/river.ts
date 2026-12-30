import * as T from "three";
import { waterMaterial } from "../water";
import type { FloorReflection } from "../floor";
import type { SetDress } from "./expedition";

// Both channels borrow the walk's mirror. Compute the reflected ray in
// screen space, pulling the sample in as wavelets become subpixel.
const optics = /*glsl*/ `
 uniform sampler2D riverPicture;
 uniform mat4 riverLens;
 uniform float riverGain;
 vec4 riverBounce(vec3 pos, vec3 eye, vec2 tilt, float footprint){
   if(riverGain<=0.) return vec4(0.);
   vec4 ray=riverLens*vec4(pos,1.);
   if(ray.w<=0.)return vec4(0.);
   vec2 along=eye.xz/max(.001,length(eye.xz));
   vec2 bend=vec2(dot(tilt,vec2(along.y,-along.x)),dot(tilt,along));
   vec2 uv=ray.xy/ray.w+bend*vec2(.085,.21)*min(1.,11./ray.w);
   vec2 fade=smoothstep(vec2(0.),vec2(.04),min(uv,1.-uv));
   float mip=clamp(footprint*4.+length(bend)*3.,.05,3.);
   return vec4(textureLod(riverPicture,uv,mip).rgb,fade.x*fade.y*riverGain);
 }
`;
export function riverSurface(
  { kit }: SetDress,
  mirror: FloorReflection,
  options: Parameters<typeof waterMaterial>[0],
) {
  const material = kit.track(
    waterMaterial({
      ...options,
      lean: !kit.high || matchMedia("(pointer: coarse)").matches,
      field: optics + options.field,
      finish:
        (options.finish ?? "") +
        `
   vec4 bounce=riverBounce(vWaterWorld,toEye,slope,footprint);
   float graze=pow(1.-clamp(dot(wNormal,toEye),0.,1.),3.);
   float reflected=bounce.a*(.13+.78*graze)*(1.-foam);
   diffuseColor.rgb*=1.-reflected;
   totalEmissiveRadiance+=bounce.rgb*reflected;
  `,
    }),
  );
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    const { reflectionMatrix, tReflection, reflectionStrength } =
      mirror.uniforms;
    Object.assign(shader.uniforms, {
      riverLens: reflectionMatrix,
      riverPicture: tReflection,
      riverGain: reflectionStrength,
    });
  };
  material.userData.impact = "water";
  return material;
}
