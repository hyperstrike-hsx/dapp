import * as T from "three";
import type { SetDress } from "./expedition";
import { beforeRemoval } from "../breakables";
import type { Transform } from "../kit";

// Dark lead and transmissive coloured glass share one illustration. Derive
// the mask before lighting so the cames reflect without glowing like glass.
export function leaded(m: T.MeshStandardMaterial) {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <roughnessmap_fragment>",
        `
        #include <roughnessmap_fragment>
        float glassLight=smoothstep(.008,.088,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
        roughnessFactor=mix(.58,roughnessFactor,glassLight);
      `,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `
        #include <metalnessmap_fragment>
        metalnessFactor=mix(.72,metalnessFactor,glassLight);
      `,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `
        #include <emissivemap_fragment>
        totalEmissiveRadiance*=glassLight;
      `,
      );
  };
}

// Rectified 1:4 illustrations. The same layout drives the glass, suspended
// dust and the light falling on the opposite side of the nave.
export function nave(
  s: SetDress,
  loader: T.TextureLoader,
  stone: T.Material,
  ivory: T.Material,
  gold: T.Material,
  shadow: T.Material,
) {
  const { kit, put, box } = s;
  const atlas = kit.track(loader.load("/environment/lancets.webp"));
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.anisotropy = 8;
  const colors = kit.track(
    new T.MeshStandardMaterial({
      map: atlas,
      emissiveMap: atlas,
      bumpMap: atlas,
      bumpScale: -0.009,
      emissive: 0xffffff,
      roughness: 0.14,
      metalness: 0.095,
      envMapIntensity: 1.75,
      side: T.DoubleSide,
      emissiveIntensity: 1.95,
    }),
  );
  leaded(colors);
  const rows: { pose: Transform; index: number }[][] = Array.from(
    { length: 6 },
    () => [],
  );
  const lit = new Float32Array(21),
    key = { value: 1 },
    time = { value: 0 };
  const ring = new T.TorusGeometry(1, 0.065, 8, 36).rotateY(Math.PI / 2);
  const rib = new T.TubeGeometry(
    new T.QuadraticBezierCurve3(
      new T.Vector3(0, 0, -1),
      new T.Vector3(0, 0.64, -0.97),
      new T.Vector3(0, 1, 0),
    ),
    14,
    0.066,
    8,
  );
  const post = new T.CylinderGeometry(0.098, 0.127, 1, 10);
  const crown = new T.OctahedronGeometry(1);
  const sideArch = (
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    m: T.Material,
  ) => {
    for (const face of [-1, 1])
      put(rib, m, [x, y, z], [1, h, r], [0, face < 0 ? 0 : Math.PI, 0]);
  };
  const archW = 1.46;
  // A limestone vault shell curved in two directions, with a keystone at
  // each crossing. The ribs stand proud of the shell.
  const shell = new T.PlaneGeometry(1, 1, 40, 12),
    points = shell.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const u = points.getX(i) * 2,
      v = points.getY(i) * 2;
    const t = Math.sqrt(1 - Math.abs(u));
    points.setXYZ(
      i,
      9.97 * u,
      13.2 +
        8.05 * (1.27 * t - 0.27 * t * t) +
        0.64 * (1 - v * v) * Math.abs(u),
      2.9 * v,
    );
  }
  shell.computeVertexNormals();
  const vault = s.photo("sandstone_cracks", 0x6a6279, 3);
  vault.side = T.DoubleSide;
  for (let i = 0; i < 7; i++) {
    const mid = 7.1 - i * 5.8;
    put(shell, vault, [0, 0, mid]);
    put(crown, gold, [0, 20.87, mid], [0.42, 0.61, 0.42]);
    for (const side of [-1, 1]) {
      const x = side * 9.68;
      for (let j = 0; j < 3; j++) {
        const z = mid + (j - 1) * archW,
          idx = 3 * i + j;
        const motif = (idx + (side === 1 ? 2 : 0) + Math.floor(i / 2)) % 6;
        if (side === -1) lit[idx] = motif + 1;
        rows[motif].push({
          pose: {
            position: [side * 9.96, 7.53, z],
            rotation: [0, (-side * Math.PI) / 2, 0],
          },
          index: side < 0 ? idx : -1,
        });
        for (const y of [4.57, 10.48]) box(ivory, x, y, z, 0.38, 0.16, 1.48);
        for (const y of [5.66, 7.52, 9.38])
          box(shadow, side * 9.9, y, z, 0.074, 0.042, 1.44);
        for (const a of [-1, 1]) {
          put(post, ivory, [side * 9.81, 7.54, z + a * 0.725], [0.72, 6, 0.72]);
          box(gold, side * 9.69, 7.55, z + a * 0.724, 0.05, 5.83, 0.032);
        }
        sideArch(x, 10.46, z, 0.72, 1.56, ivory);
        sideArch(x - side * 0.05, 10.46, z, 0.6, 1.33, gold);
        put(ring, gold, [x, 10.99, z], [1, 0.32, 0.32]);
        put(crown, ivory, [x, 11.02, z], [0.2, 0.22, 0.13]);
        // Recessed arcade under each window.
        for (const f of [-1, 1]) {
          const k = z + 0.36 * f;
          put(post, stone, [x, 1.48, k - 0.36], [0.66, 2.95, 0.66]);
          sideArch(x, 2.91, k, 0.36, 0.78, ivory);
          put(ring, gold, [x, 3.83, k], [1, 0.136, 0.136]);
        }
      }
      for (const y of [0.24, 0.46, 4, 4.39, 12.46, 15.92])
        box(y === 4 ? gold : stone, x, y, mid, 0.75, 0.115, 5.8);
      // A pierced six-lobed wheel with recessed gold and stone mouldings.
      for (let n = 0; n < 6; n++) {
        const a = (n * Math.PI) / 3;
        put(
          ring,
          ivory,
          [x, 13.85 + 0.8 * Math.cos(a), mid + 0.8 * Math.sin(a)],
          [1, 0.43, 0.43],
        );
        put(
          crown,
          gold,
          [x, 13.85 + 1.58 * Math.cos(a), mid + 1.58 * Math.sin(a)],
          [0.18, 0.26, 0.18],
          [a, 0, 0],
        );
      }
      put(ring, gold, [x, 13.85, mid], [1, 0.4, 0.4]);
    }
  }
  for (const [motif, items] of rows.entries()) {
    const pane = kit.track(new T.PlaneGeometry(1.417, 5.82)),
      uv = pane.attributes.uv;
    for (let j = 0; j < 4; j++)
      uv.setX(j, (motif + 0.009 + 0.982 * uv.getX(j)) / 6);
    const mesh = kit.instances(
      pane,
      colors,
      items.map((v) => v.pose),
      true,
      false,
    );
    mesh.name = "Lancet glass";
    beforeRemoval.set(mesh, (i) => {
      const idx = items[i].index;
      if (idx >= 0) lit[idx] = 0;
      items[i] = items[items.length - 1];
      items.pop();
    });
    kit.targets.push({ parts: [mesh], kind: "pane" });
  }
  const uniforms = {
    vitre: { value: atlas },
    litPanes: { value: lit },
    daylight: key,
    seconds: time,
  };
  const declarations = `uniform sampler2D vitre;uniform float litPanes[21];uniform float daylight;uniform float seconds;`;
  // Inverse project a parallel ray onto the west windows. Blur accounts for
  // the angular width of the sun and scatter in the uneven glass.
  const floor = kit.floors[0];
  floor.paint.surface = `
    float travel=slab.x+9.96;
    float heightAtPane=travel*.669;
    float hitZ=slab.y-travel*.34;
    float bay=floor((10.-hitZ)/5.8);
    float along=hitZ-(7.1-5.8*bay);
    float slot=floor(along/1.46+1.5);
    float u=along/1.46+1.5-slot;
    float v=(heightAtPane-4.62)/5.82;
    vec2 p=vec2(u,v);
    if(slot>=0.&&slot<3.&&bay>=0.&&bay<7.&&v>0.&&v<1.){
      float pattern=litPanes[int(3.*bay+slot)]-1.;
      vec2 uv=vec2((pattern+.02+.96*u)/6.,v);
      vec3 tint=textureLod(vitre,uv,3.6+1.6*v).rgb;
      float lead=smoothstep(.02,.14,min(u,1.-u))*smoothstep(.0,.08,min(v,1.-v));
      float relief=.35+.7*chips+.4*wornTexel;
      vec3 light=pattern<0.?vec3(.84,.71,.46):tint*vec3(1.,.79,1.24);
      totalEmissiveRadiance+=diffuseColor.rgb*light*daylight*lead*relief*3.1;
    }
    roughnessFactor=mix(roughnessFactor,.41,.32);
 `;
  const old = floor.material.onBeforeCompile;
  floor.material.onBeforeCompile = (shader, renderer) => {
    old.call(floor.material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = declarations + "\n" + shader.fragmentShader;
  };
  // Sample through a volume in window space. Sun-aligned slices vary in
  // intensity, with soft edges at both ends of each shaft.
  const beams = kit.track(
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec3 seed;void main(){seed=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        declarations +
        `varying vec3 seed;void main(){
    float run=seed.x+9.96;
    float h=seed.y+.669*run;
    float z=seed.z-.34*run;
    float bay=clamp(floor((10.-z)/5.8),0.,6.);
    float a=(z-7.1+5.8*bay)/1.46+1.5;
    float u=fract(a);
    float v=(h-4.62)/5.82;
    float panel=litPanes[int(3.*bay+clamp(floor(a),0.,2.))]-1.;
    vec3 col=textureLod(vitre,vec2((panel+u)/6.,v),3.7).rgb;
    float gleam=exp(-pow(abs(z-1.42)*1.17,2.))+.55*exp(-pow(abs(z+10.3)*1.05,2.));
    float haze=smoothstep(0.,.11,min(u,1.-u))*smoothstep(0.,.14,min(v,1.-v));
    float dust=.86+.09*sin(z*31.+seconds*.32)+.05*sin(z*76.+h*34.);
    float falloff=pow(max(0.,1.-run/18.),2.)*smoothstep(.0,.9,seed.y);
    vec3 beam=panel<0.?vec3(1.,.82,.57):mix(col,vec3(1.,.80,.44),.17+.54*gleam);
    gl_FragColor=vec4(beam,(.081+.21*gleam)*dust*haze*falloff*daylight);
   }`,
    }),
  );
  beams.forceSinglePass = true;
  const verts: number[] = [];
  for (let b = 0; b < 7; b++)
    for (let k = 0; k < 11; k++) {
      const z = 7.1 - b * 5.8,
        h = 4.8 + 0.51 * k,
        r = h / 0.669;
      const a = [-9.94, h, z - 2.19],
        d = [-9.94, h, z + 2.19],
        c = [-9.94 + r, 0.02, z + 2.19 + r * 0.34],
        e = [-9.94 + r, 0.02, z - 2.19 + r * 0.34];
      verts.push(...a, ...d, ...e, ...e, ...d, ...c);
    }
  const g = kit.track(new T.BufferGeometry());
  g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  const shafts = kit.place(new T.Mesh(g, beams), 0, 0, 0, false);
  shafts.userData.infrastructure = true;
  kit.mirrorHidden.push(shafts);
  // Light through a slit in the leading, brightest along the incident ray.
  const star = kit.track(
    new T.ShaderMaterial({
      uniforms: { daylight: key },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 p; varying float facing;void main(){
    p=uv*2.-1.;
    vec3 src=modelMatrix[3].xyz;
    facing=max(0.,dot(normalize(cameraPosition-src),normalize(vec3(1.,-.669,.34))));
    vec4 eye=viewMatrix*vec4(src,1.);
    eye.xy+=position.xy;
    gl_Position=projectionMatrix*eye;}`,
      fragmentShader: `uniform float daylight;varying vec2 p;varying float facing;
    void main(){float dist=length(p);
    float phi=atan(p.y,p.x);
    float core=exp(-dist*36.)*7.;
    float halo=exp(-dist*5.)*(.55+.45*pow(abs(cos(phi*8.)),16.));
    float glow=daylight*pow(facing,14.)*(core+halo)*(1.-smoothstep(.65,1.,dist));
    gl_FragColor=vec4(vec3(1.,.76,.42)*glow,1.);}`,
    }),
  );
  const glint = kit.place(
    new T.Mesh(kit.track(new T.PlaneGeometry(7, 7)), star),
    -9.61,
    7.88,
    1.38,
    false,
  );
  glint.userData.infrastructure = true;
  kit.mirrorHidden.push(glint);
  // A pleated blind travels behind each pair of piers.
  const shade = new T.PlaneGeometry(4.46, 1, 80, 2),
    fold = shade.attributes.position;
  for (let i = 0; i < fold.count; i++)
    fold.setZ(i, 0.056 * Math.cos(fold.getX(i) * 25.4));
  shade.computeVertexNormals();
  const burgundy = kit.track(
    new T.MeshStandardMaterial({
      color: 0x5c1236,
      roughness: 0.79,
      side: T.DoubleSide,
    }),
  );
  const drops = kit.track(
    kit.instances(
      kit.track(shade),
      burgundy,
      Array.from({ length: 7 }, (_, i) => ({
        position: [-9.57, 10.52, 7.1 - i * 5.8],
      })),
      false,
      false,
    ),
  );
  drops.frustumCulled = false;
  drops.userData.infrastructure = true;
  const transform = new T.Matrix4(),
    scale = new T.Vector3(1, 1, 1);
  let length = -1;
  kit.updates.push((now) => {
    const next = 0.085 + 5.88 * (1 - key.value);
    if (Math.abs(length - next) > 0.001) {
      length = next;
      for (let i = 0; i < 7; i++)
        drops.setMatrixAt(
          i,
          transform
            .makeRotationY(Math.PI / 2)
            .scale(scale.set(1, length, 1))
            .setPosition(-9.57, 10.56 - length / 2, 7.1 - i * 5.8),
        );
      drops.instanceMatrix.needsUpdate = true;
    }
    time.value = now * 0.001;
    colors.emissiveIntensity = 0.38 + 1.64 * key.value;
  });
  return key;
}
