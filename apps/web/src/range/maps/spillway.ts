import * as T from "three";
import type { Kit } from "../kit";
import { fallMaterial } from "../water";

// The static concrete profile is exported by Blender. The flowing surface
// needs its own continuous distance coordinate, independent of vertex order.
export function discharge(
  kit: Kit,
  time: { value: number },
  path: [number, number][],
  center: number,
  compact: boolean,
) {
  const section = new T.CatmullRomCurve3(
    path.map(([z, y]) => new T.Vector3(0, y, z)),
  );
  const length = section.getLength();
  const rows = compact ? 92 : 174,
    columns = compact ? 26 : 56;
  const sheet = kit.track(new T.PlaneGeometry(1, 1, columns, rows));
  const { position, uv } = sheet.attributes;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows,
      p = section.getPointAt(t);
    const radius = 4.37 + 0.51 * t + 0.95 * T.MathUtils.smoothstep(t, 0.7, 1);
    for (let i = 0; i <= columns; i++) {
      const index = j * (columns + 1) + i;
      position.setXYZ(
        index,
        center + radius * ((2 * i) / columns - 1),
        p.y,
        p.z,
      );
      uv.setXY(index, i / columns, t * length);
    }
  }
  sheet.computeVertexNormals();
  // The upper UV edge points upstream, so normals face away from the concrete.
  const material = kit.track(
    fallMaterial({
      time,
      width: 9.7,
      speed: 5.7,
      gain: 7.6,
      glass: 2.6,
      breakup: 16,
      strand: 0.83,
      sheet: 0x195967,
      white: 0xf2fbff,
      shade: 0x548295,
      gain2: 1.12,
      edge: 0.066,
      lean: compact,
    }),
  );
  material.forceSinglePass = true;
  material.vertexShader =
    "uniform float time;\n" +
    material.vertexShader.replace(
      "vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);",
      `
    float travel=(sqrt(32.49+15.2*uv.y)-5.7)/7.6-time;
    float x=uv.x*9.7;
    float comb=sin(x*4.7+travel*5.+sin(x*2.1))+0.55*sin(x*9.7-travel*10.);
    float surge=sin(travel*14.+2.*sin(x*1.6+travel*3.));
    float size=smoothstep(.0,16.,uv.y);
    vec3 displaced=position+normal*(.07+size*(.115*comb+.102*surge));
    displaced.x+=size*(.118*surge+.08*sin(travel*7.+x));
    vec4 mvPosition=modelViewMatrix*vec4(displaced,1.);
  `,
    );
  const chute = new T.Mesh(sheet, material);
  chute.renderOrder = 1;
  chute.userData.infrastructure = true;
  kit.scene.add(chute);

  // The hydraulic jump launches fans of spindrift, with fine droplets
  // moving farther down the channel than the dense, short-lived crests.
  const spray = kit.track(
    new T.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      depthWrite: false,
      vertexShader: `
    uniform float time;
    varying vec2 st;varying float alpha;
    float hash(float x){return fract(sin(x*13.725)*4213.03);}
    void main(){
      float i=float(gl_InstanceID)+1.;
      float fine=step(.24,hash(i));
      float life=.48+hash(i+701.)*1.23;
      float cycle=time/life+hash(i+35.);
      float age=fract(cycle), t=age*life;
      float lane=hash(i+45.+floor(cycle)*11.)*2.-1.;
      vec3 pos=vec3(${center.toFixed(3)}+lane*5.,-1.94,-65.+hash(i*4.2)*2.);
      vec3 vel=vec3(lane*2.4+hash(i*6.)-.5,4.905*life,2.4+hash(i+91.)*4.1);
      pos+=vel*t;
      pos.y-=4.905*t*t;
      vel.y-=9.81*t;
      vec4 view=viewMatrix*vec4(pos,1.);
      vec2 axis=(mat3(viewMatrix)*vel).xy;
      vec2 dir=axis/max(.001,length(axis));
      vec2 size=mix(vec2(.44+age*1.9),vec2(.036,.068+length(axis)*.025),fine);
      view.xy+=mat2(dir.y,-dir.x,dir)*position.xy*size;
      st=uv*2.-1.;
      alpha=(1.-smoothstep(.42,1.,age))*mix(.39,.92,fine);
      gl_Position=projectionMatrix*view;
    }`,
      fragmentShader: `varying vec2 st;varying float alpha;void main(){
      gl_FragColor=vec4(.76,.91,.97,alpha*(1.-smoothstep(.02,1.,dot(st,st))));
    }`,
    }),
  );
  const cloud = kit.track(
    new T.InstancedMesh(
      kit.track(new T.PlaneGeometry()),
      spray,
      compact ? 750 : 2160,
    ),
  );
  cloud.renderOrder = 2;
  cloud.userData.infrastructure = true;
  cloud.frustumCulled = false;
  cloud.raycast = () => {};
  kit.scene.add(cloud);
  kit.mirrorHidden.push(cloud);
}

export function runningWater(material: T.MeshStandardMaterial) {
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.vertexShader =
      "uniform float waterTime;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      vec2 q=position.xz;
      float t=waterTime;
      float r=length(vec2(max(0.,abs(q.x+20.)-4.),q.y+64.));
      float wash=exp(-.126*r);
      float lead=q.y*1.82-t*4.85+.7*sin(q.x*1.3-t*.56);
      float race=.066*sin(lead)+.044*sin(lead*1.74+q.x*2.6)+.026*sin(lead*2.23-q.x*3.8);
      float jump=wash*(.32+.41*sin(r*2.2-t*6.+sin(q.x*1.6))+.18*sin(lead*2.1));
      transformed.y+=jump+race*(1.-smoothstep(24.,63.,q.y))*(.46+.54*smoothstep(-56.,-42.,q.y));
    `,
      );
  };
}
