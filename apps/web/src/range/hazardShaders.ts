import * as T from "three";

// Independent warp and density channels. Hardware filtering gives continuous
// 3D noise along a view ray, without a simulation grid per burning object.
export function turbulenceVolume() {
  const size = 32;
  const bytes = new Uint8Array(size ** 3 * 4);
  let seed = 19381;
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    bytes[i] = seed >>> 24;
  }
  const field = new T.Data3DTexture(bytes, size, size, size);
  field.wrapS = field.wrapT = field.wrapR = T.RepeatWrapping;
  field.magFilter = field.minFilter = T.LinearFilter;
  field.needsUpdate = true;
  return field;
}

export const vertexShader = /* glsl */ `
  varying float liquid;
  varying vec4 projected;
  varying vec2 v;
  varying vec4 fx;
  varying vec3 localPoint;
  varying vec3 eye;
  uniform mat4 reflectionMatrix;
  void main(){
    v=position.xy*2.;
    fx=instanceMatrix[2];
    liquid=instanceMatrix[0].w;
    vec3 origin=instanceMatrix[0].xyz;
    vec4 center=modelViewMatrix*vec4(origin,1.);
    vec2 d=position.xy*instanceMatrix[1].xy;
    eye=cameraPosition-origin;
    localPoint=vec3(d.x,0.,d.y);
    projected=vec4(0.);
    if(fx.x==1. || fx.x==2.){
      // A projected window into a world-space volume. Its vertical coverage
      // includes the top of the fire when looking down over a railing.
      float scale=instanceMatrix[1].x;
      eye/=scale;
      vec3 forward=normalize(eye);
      vec3 right=normalize(vec3(forward.z+1e-6,0.,-forward.x));
      vec3 up=cross(forward,right);
      float halfHeight=fx.x==1.?1.12:1.;
      localPoint=right*v.x+up*v.y*(halfHeight*length(forward.xz)+abs(forward.y));
      center=viewMatrix*vec4(origin+localPoint*scale,1.);
    } else if(fx.x==4. || fx.x==8.){
      center+=viewMatrix*vec4(localPoint,0.);
      projected=reflectionMatrix*vec4(origin+localPoint,1.);
      localPoint.xz-=instanceMatrix[3].xz;
      localPoint.y=instanceMatrix[3].y;
    } else if(instanceMatrix[3].w>0.){
      vec3 delta=mat3(viewMatrix)*instanceMatrix[3].xyz;
      // Preserve coverage of thin streams and tracer-like sparks at range.
      if(fx.x==5. || fx.x==6.)d.x=position.x*max(instanceMatrix[1].x,-center.z*.0037);
      vec2 side=vec2(-delta.y,delta.x)/max(.0001,length(delta.xy));
      center.xyz+=delta*position.y*1.08+vec3(side*d.x,0.);
      // Interpolated flight time along the arc, continuous at the joints.
      localPoint.y=mix(instanceMatrix[1].z,instanceMatrix[1].w,position.y*1.08+.5);
    } else {
      if(fx.x==5. || fx.x==6.) d.x=position.x*max(instanceMatrix[1].x,-center.z*.0027);
      float a=instanceMatrix[1].z;
      center.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*d;
    }
    gl_Position=projectionMatrix*center;
  }
`;

export const fragmentShader = /* glsl */ `
  varying float liquid;
  varying vec4 projected;
  varying vec2 v;
  varying vec4 fx;
  varying vec3 localPoint;
  varying vec3 eye;
  uniform highp sampler3D field;
  uniform sampler2D planar;
  uniform bool hasMirror;
  float noise(vec2 p){return textureLod(field,vec3(p/32.,.14),0.).r;}
  vec4 eddy(vec3 p){return textureLod(field,p/32.,0.)-.5;}

  // Intersect the ray with a vertical cylinder. Integrate optical depth
  // front to back so a flame seen from the reverse side has real parallax.
  vec4 combustion(bool blast,float t,float seed){
    vec3 ray=normalize(localPoint-eye);
    float qa=max(1e-6,dot(ray.xz,ray.xz));
    float qb=dot(localPoint.xz,ray.xz);
    float det=qb*qb-qa*(dot(localPoint.xz,localPoint.xz)-1.);
    if(det<=0.)discard;
    vec2 ends=(-qb+vec2(-1.,1.)*sqrt(det))/qa;
    float halfH=blast?1.:1.12;
    vec2 slab=(vec2(-halfH,halfH)-localPoint.y)/(abs(ray.y)<1e-5?1e-5:ray.y);
    float first=max(ends.x,max(min(slab.x,slab.y),-distance(localPoint,eye)));
    float last=min(ends.y,max(slab.x,slab.y));
    if(last<=first)discard;
    float stride=(last-first)/float(FIRE_STEPS);
    vec3 p=localPoint+ray*(first+.5*stride);
    vec3 radiance=vec3(0.);
    float trans=1.;
    // A round hearth and two soft lobes, swept by the same thermal column.
    // Stable per-source variation keeps nearby flames out of phase.
    float phase=seed*2.39;
    float tick=t*(.84+.16*sin(phase));
    vec2 axis=vec2(cos(phase),sin(phase));
    vec2 breeze=vec2(.12+.085*sin(tick*2.6+phase),.08*cos(phase-tick*1.83));
    float crown=.96+.13*sin(tick*4.+phase)+.08*cos(phase*3.+tick*6.7);
    float width=.47+.07*sin(phase*1.7);
    for(int i=0;i<FIRE_STEPS;i++,p+=ray*stride){
      // Skip turbulence samples wherever the coverage masks below are exactly zero.
      float y=p.y+.89;
      if(blast ? dot(p,p)>=1. : (y<=-.215 || y>=1.98 || dot(p.xz,p.xz)>=.9409)) continue;
      float rise=clamp(y*.57,0.,1.);
      vec3 q=p;
      if(!blast)q.xz-=breeze*rise*(1.+rise);
      vec3 uvw=q*vec3(2.42,1.56,2.42)+vec3(seed,-tick*2.74,.34*tick);
      vec4 curl=eddy(uvw);
      vec4 roll=eddy(uvw*2.09+curl.xyz*1.26-vec3(0.,tick*1.45,0.));
      vec3 warp=curl.xyz*.32+roll.xyz*.115;
      float coarse=.32*curl.w+.20*roll.w;
      vec2 bend=q.xz+warp.xz*(.52+rise);
      float lift=y+warp.y*.57;
      float bulb=width-length(vec3(bend,(lift-.34)*.83));
      float plume=.318-length(vec3(bend-axis*(.155+curl.y*.25),(lift-.81*crown)*.365));
      float tip=.243-length(vec3(bend+axis*.315,(lift-.61*(2.-crown))*.425));
      // Polynomial smooth union removes seams where the rolling lobes meet.
      float h=max(.19-abs(plume-tip),0.);
      float tongues=max(plume,tip)+h*h/.76;
      h=max(.24-abs(tongues-bulb),0.);
      float shape=max(tongues,bulb)+h*h/.96;
      // Fold pockets of cool air up through the core. These reveal the
      // internal motion even when several flames overlap in projection.
      shape-=.145*smoothstep(-.28,.21,roll.x+.6*curl.y)*smoothstep(.0,.48,y);
      if(blast)shape=.69-length(p+warp);
      float amplitude=blast?1.:.77+.64*rise;
      // The remaining two octaves can add at most (.104 + .057) / 2.
      // Avoid their 3D reads only where even that leaves zero density.
      if(shape+(coarse+.081)*amplitude<-.065)continue;
      vec4 detail=eddy(uvw*4.9+warp*9.);
      float n=coarse+.104*detail.w;
      #if FIRE_STEPS > 10
        n+=.057*eddy(uvw*9.3+detail.xyz*1.6+warp*16.).w;
      #endif
      shape+=n*amplitude;
      float mask=smoothstep(-.215,.065,y)*(1.-smoothstep(1.48,1.98,y))
        *(1.-smoothstep(.72,.97,length(p.xz)));
      if(blast){
        mask=1.-smoothstep(.72,1.,length(p));
      }
      float thickness=smoothstep(-.065,.228,shape)*mask;
      if(thickness==0.)continue;
      float heat=clamp(.11+1.8*shape-.18*rise+n*.42,0.,1.);
      if(blast) heat=clamp(.36+shape-1.6*t+n,0.,1.);
      vec3 emission=mix(vec3(.86,.031,.003),vec3(3.15,.42,.015),smoothstep(.04,.44,heat));
      emission+=vec3(2.04,1.56,.23)*smoothstep(.39,.8,heat);
      emission+=vec3(1.7,2.04,1.25)*smoothstep(.74,1.,heat);
      float opacity=1.-exp(-thickness*stride*7.5);
      radiance+=trans*opacity*emission;
      trans*=1.-opacity;
      if(trans<.018)break;
    }
    return vec4(radiance/max(1.-trans,.001),1.-trans);
  }

  vec4 spill(float t,float seed,vec3 tint){
    // The puddle has a stable footprint. Ripples follow the moving impact
    // point of the weakening jet, not the centre of the original pool.
    float b=length(v)+.27*(noise(v*3.4+seed)-.5)+.095*(noise(v*10.)-.5)+.035*(noise(v*28.)-.5);
    float aa=clamp(fwidth(b),.012,.12);
    float cover=1.-smoothstep(.793-aa,.8+aa,b);
    float lip=smoothstep(.70-aa,.794,b);
    vec2 d=localPoint.xz;
    float r=length(d)+.0001;
    float brokenFront=noise(d*21.+seed+t*.64)-.5;
    float wave=(sin(96.*r-t*25.+brokenFront*1.65)+.39*sin(167.*r-t*37.))
      *exp(-r*8.6)*localPoint.y*(1.-smoothstep(.008,.04,fwidth(r)));
    vec2 slope=.18*d/r*wave-.19*v*lip+.017*eddy(vec3(v*11.,seed)).xy;
    vec3 n=normalize(vec3(slope.x,1.,slope.y));
    vec3 view=normalize(eye);
    float f=.035+.965*pow(1.-clamp(dot(view,n),0.,1.),5.);
    vec2 uv=projected.xy/max(.001,projected.w);
    vec3 reflected=vec3(.29,.38,.45)*(.8+1.6*slope.y);
    if(hasMirror) reflected=textureLod(planar,clamp(uv+slope*.17,.001,.999),.68).rgb;
    float sheen=pow(max(0.,dot(n,normalize(vec3(.185,1.,-.085)))),152.);
    vec3 body=tint*mix(.38,.93,lip);
    vec3 rgb=mix(body,reflected,(liquid>.5?.14:.47)+.53*f);
    rgb+=vec3(.98,.95,.89)*(sheen*(.24*lip+.43*abs(wave))+.045*max(0.,wave));
    if(liquid>.5 && liquid<1.5){
      float froth=clamp(.65*lip+.86*exp(-r*10.)+.65*noise(v*13.+seed)-.32,0.,1.);
      float beads=smoothstep(.32,.68,noise(v*57.));
      rgb=mix(rgb,vec3(1.,.79,.49),froth*(.26+.54*beads)*exp(-t*.33));
    }
    return vec4(rgb,cover*min(1.,(liquid>.5?.83:.44)+.35*f+.19*lip+.12*abs(wave)));
  }
  vec4 stream(vec3 tint,float t,bool jet){
    float flight=localPoint.y;
    float release=t-flight;
    vec4 strand=jet?eddy(vec3(release*69.,flight*14.,fx.z*5.)):vec4(0.);
    float variation=strand.w;
    float neck=1.;
    if(jet){
      // Thin filaments pinch off first. Follow a fluid parcel so the gaps
      // between the separated drops stretch as they accelerate.
      float satellite=step(1.5,-fx.z);
      float breakup=smoothstep(.04,.31,flight)*(.36+.92*satellite);
      neck=clamp(.97+.42*strand.z-breakup*smoothstep(-.21,.19,strand.x),0.,1.1);
    }
    vec2 p=vec2((v.x+variation*.35)/max(.18,neck),jet?0.:v.y);
    float r=length(p);
    float aa=clamp(fwidth(r),.04,.45);
    vec3 n=normalize(vec3(p,sqrt(max(.002,1.-dot(p,p)))));
    float fres=pow(1.-n.z,2.);
    float strip=exp(-59.*pow(abs(p.x+.34+variation*.88),2.))*(.7+strand.y);
    float glint=pow(max(0.,dot(n,normalize(vec3(-.4,.48,.8)))),24.);
    vec3 colour=tint*(.3+.52*r)+vec3(.85,.94,1.)*(.54*fres+1.6*glint+strip*(.65+variation));
    float alpha=(liquid>.5?.86:.47)+.4*fres+.48*strip+glint;
    return vec4(colour,smoothstep(.05,.4,neck)*min(1.,alpha)*(1.-smoothstep(.78-aa,1.+aa,r)));
  }
  void main(){
    float k=fx.x,t=fx.y,s=fx.z,r=length(v);
    vec3 tint=liquid>1.5 ? vec3(.32,.006,.026) : liquid>.5 ? vec3(.76,.255,.016) : vec3(.084,.19,.24);
    if((k==7. || k==8.) && r>=1.) discard;
    if((k==4. || k==8.) && cameraPosition.y<0.) discard;
    vec4 colour;
    float absorption=1.;
    if(k==1. || k==2.){
      colour=combustion(k==2.,t,s);
      absorption=.84;
    } else if(k==3.){
      // Fine streamer rides on the geometry, pinned at both segment ends.
      float j=s+floor(t*33.);
      float bend=((noise(vec2(v.y*2.,j))-.5)*.24+(noise(vec2(v.y*8.,j+14.))-.5)*.09)*(1.-v.y*v.y);
      float d=length(vec2(v.x+bend,max(0.,abs(v.y)-.92)));
      float aa=clamp(fwidth(v.x),.02,.52);
      float core=(1.-smoothstep(.012,.06+aa,d))*.11/(.11+aa);
      colour=vec4(vec3(.17,.43,2.6)*exp(-d*5.)+vec3(2.6,4.6,6.)*core,1.-smoothstep(.68,1.,d));
      absorption=0.;
    } else if(k==4.) colour=spill(t,s,tint);
    else if(k==5.) colour=stream(tint,t,s<0.);
    else if(k==8.){
      vec2 uv=v*4.+s;
      float dust=noise(uv*5.);
      float coal=noise(uv*12.);
      float edge=.74-r+(noise(uv)-.5)*.49+(dust-.5)*.21;
      float coverage=smoothstep(.0,.24,edge)*(1.-smoothstep(.71,.99,r));
      vec3 ash=mix(vec3(.006,.004,.003),vec3(.11,.095,.082),dust*coal);
      float heat=smoothstep(.65,.94,coal)*dust*exp(-.51*t);
      colour=vec4(ash+vec3(3.8,.4,.012)*heat,coverage*.93);
    }
    else if(k==6.){
      colour=vec4(vec3(6.7,2.4,.29),exp(-r*r*3.9));
      absorption=0.;
    } else {
      colour=vec4(liquid>.5?vec3(.23,.58,2.4):vec3(1.,.255,.039),
        (exp(-r*4.8)+.94*exp(-r*r*95.))*(1.-smoothstep(.68,1.,r)));
      absorption=0.;
    }
    gl_FragColor=vec4(colour.rgb,colour.a*fx.w);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // ONE / ONE_MINUS_SRC_ALPHA allows hot filaments and glows to add
    // light while the opaque smoke and liquid still attenuate the scene.
    gl_FragColor.rgb*=gl_FragColor.a;
    gl_FragColor.a*=absorption;
  }
`;

// A plume covers many more pixels than the burning object. Keep it out of
// the register-heavy ray marcher and permit early depth rejection.
export const smokeShader = /* glsl */ `
  varying float liquid;
  varying vec2 v;
  varying vec4 fx;
  uniform highp sampler3D field;
  vec4 eddy(vec3 p){return textureLod(field,p/32.,0.)-.5;}
  vec4 smoke(float t,float seed){
    // Cool soot rolls over the hot underside. Estimate the light leaking
    // through the next billow by sampling upwind of the local density.
    vec3 uvw=vec3(v*2.,seed*.83+t*.47);
    vec4 wind=eddy(uvw);
    vec3 q=uvw*1.87+wind.xyz*1.55;
    vec4 lobe=eddy(q);
    float r=length(v+wind.xy*.32);
    float body=.79-r+.43*wind.w+.3*lobe.w+.18*eddy(q*2.4+lobe.xyz).w;
    float cover=smoothstep(-.09,.47,body)*(1.-smoothstep(.72,1.,length(v)));
    float light=clamp(.38-body*.48+.48*(lobe.w-eddy(q+vec3(.29,.41,0.)).w)+v.y*.19,0.,1.);
    vec3 soot=mix(vec3(.012,.011,.014),vec3(.24,.23,.22),light);
    if(liquid<.5)soot+=vec3(1.,.21,.023)*exp(-t*1.65)*max(.0,.68-v.y);
    else soot=mix(soot,vec3(.29,.34,.41),.36);
    return vec4(soot,cover*.81);
  }

  void main(){
    gl_FragColor=smoke(fx.y,fx.z);
    gl_FragColor.a*=fx.w;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb*=gl_FragColor.a;
  }
`;
