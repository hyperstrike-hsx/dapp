import { canvasTexture } from "../kit";
import roots from "./isletRoots.json";
import { surface } from "./surfaces";
import { relief, submerged, type Reef } from "./surfaces";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Kit, RangeEnvironment, RangeOptions, Transform } from "../kit";
import type { Trees, TreeItem } from "../trees";
import type { SetDress } from "./expedition";

type Placement = {
  material: T.MeshStandardMaterial;
  sites: Transform[];
  casts?: boolean;
  crowns?: T.InstancedMesh[];
};

function site(x: number, y: number, z: number, yaw = 0, k = 1): Transform {
  return { position: [x, y, z], rotation: [0, yaw, 0], scale: [k, k, k] };
}

// These are architectural and perimeter details. Keep the existing gameplay
// colliders and foliage in place, including when a download fails.
function install(
  kit: Kit,
  manager: RangeOptions["loadingManager"],
  map: string,
  plan: Record<string, Placement>,
  register?: RangeEnvironment["registerBreakable"],
) {
  // The procedural crowns depend on the imported wood/rock. Keep them
  // hidden if an asset is unavailable or a range switch cancels the load.
  for (const { crowns } of Object.values(plan))
    for (const mesh of crowns ?? []) mesh.visible = false;
  let disposed = false;
  kit.track({
    dispose: () => {
      disposed = true;
    },
  });
  new GLTFLoader(manager).load(
    "/scenery/" + map + ".glb",
    ({ scene }) => {
      const defaults = new Set<T.Material>();
      scene.traverse((part) => {
        if (!(part instanceof T.Mesh)) return;
        const { geometry, material, name } = part;
        for (const m of [material].flat()) defaults.add(m);
        const [finish, panel] = name.split("_");
        const placement = plan[register ? finish : name];
        if (disposed || !placement || !geometry.hasAttribute("color")) {
          geometry.dispose();
          return;
        }
        for (const crown of placement.crowns ?? []) crown.visible = true;
        placement.material.vertexColors = true;
        if (register && name === "Bottle") {
          const bottles = kit.instances(
            kit.track(geometry),
            placement.material,
            placement.sites,
            true,
            false,
          );
          const colors = [0xd69539, 0x149889, 0xa4d4d8, 0xdd4f28, 0xffe6aa];
          for (let i = 0; i < bottles.count; i++)
            bottles.setColorAt(
              i,
              new T.Color(colors[(i * 7 + Math.floor(i / 3)) % colors.length]),
            );
          bottles.name = "Shore / Bottle";
          register([bottles], "glass");
          return;
        }
        if (register && panel) {
          // Blender stores world-space vertices. Fragments spin about their
          // own centre, so move the translation onto the instance first.
          geometry.computeBoundingBox();
          const c = geometry.boundingBox!.getCenter(new T.Vector3());
          geometry.translate(-c.x, -c.y, -c.z);
          const m = kit.instances(
            kit.track(geometry),
            placement.material,
            [site(c.x, c.y, c.z)],
            true,
            true,
          );
          m.name = "Shore / " + name;
          register([m], finish === "Kiln" ? "ceramic" : "timber");
          if (finish === "Kiln") {
            cookout(kit, m, c);
            grillSign(kit, register);
          }
          return;
        }
        const mesh = kit.track(
          kit.instances(
            kit.track(geometry),
            placement.material,
            placement.sites,
            false,
            !!placement.casts,
          ),
        );
        mesh.name = "Sculpture / " + name;
        mesh.userData.infrastructure = mesh.userData.walkThrough = true;
      });
      for (const m of defaults) m.dispose();
    },
    undefined,
    (error) => console.warn("Range sculpture unavailable", map, error),
  );
}

export function longhouses(s: SetDress, options: RangeOptions) {
  const sites = [-25, -12, 1, 14].map((z) => site(12.96, 0, z));
  const cedar = s.kit.track(surface(options, "cedar", 0.59));
  install(s.kit, options.loadingManager, "longhouse", {
    Ironwood: {
      material: relief(s.mat(0xffffff), cedar, 0.005),
      sites,
      casts: true,
    },
    Lattice: { material: s.mat(0xffefd4), sites, casts: true },
    PalmThatch: {
      material: relief(s.mat(0xf8f2d9), cedar, 0.005),
      sites,
      casts: true,
    },
  });
}

export function coastline(
  s: SetDress,
  options: RangeOptions,
  trees: Trees,
  reef: Reef,
  register: NonNullable<RangeEnvironment["registerBreakable"]>,
) {
  const granite = s.kit.track(surface(options, "granite", 0.27));
  const cedar = s.kit.track(surface(options, "cedar", 0.59));
  const canvas = s.kit.track(surface(options, "sailcloth", 1.17));
  const shade = relief(s.mat(0xffffff), canvas, 0.0015);
  shade.side = T.DoubleSide;
  const thatch = relief(s.mat(0xffedc1, 0.96), cedar, 0.014);
  thatch.side = T.DoubleSide;
  const enamel = s.mat(0xffffff, 0.48, 0.16);
  enamel.bumpMap = cedar;
  enamel.bumpScale = 0.002;
  enamel.side = T.DoubleSide;
  const shore = [site(0, 0, 0)];
  const leaves = s.mat(0xffffff, 0.66);
  leaves.side = T.DoubleSide;
  const mobile = globalThis.matchMedia?.("(pointer: coarse)").matches;
  install(
    s.kit,
    options.loadingManager,
    mobile ? "west-shore-mobile" : "west-shore",
    {
      Bottle: {
        material: s.mat(0xffffff, 0.16, 0.22),
        sites: [-25, -12, 1, 14].flatMap((z) =>
          Array.from({ length: 33 }, (_, i) => {
            const k = 0.74 + 0.42 * Math.abs(Math.sin(i * 53 + z));
            return site(
              -15.02,
              1.7 + 0.48 * Math.floor(i / 11) + 0.16 * k,
              z + ((i % 11) - 5) * 0.298,
              0,
              k,
            );
          }),
        ),
      },
      Makuti: { material: thatch, sites: shore, casts: true },
      Kiln: { material: s.mat(0xffffff, 0.38, 0.16), sites: shore },
      Pandanus: { material: leaves, sites: shore, casts: true },
      Cedar: {
        material: relief(s.mat(0xffffff), cedar, 0.005),
        sites: shore,
        casts: true,
      },
      Shutters: { material: enamel, sites: shore, casts: true },
      Sailcloth: { material: shade, sites: shore, casts: true },
      Headlands: {
        material: relief(s.mat(0xfff4e3, 0.82), granite, 0.019),
        sites: shore,
      },
    },
    register,
  );
  const foliage = (["datePalm", "fanPalm", "shrub"] as const).flatMap(
    (species) => {
      const plants: TreeItem[] = roots[species].map(
        ([x, y, z, yaw, scale, lean]) => ({ at: [x, y, z], yaw, scale, lean }),
      );
      return trees.place(species, plants, { detail: "mid", hit: false });
    },
  );
  const sites = [site(0, 0, 0, 0)];
  install(s.kit, options.loadingManager, "lagoon-islets", {
    Granite: { material: relief(s.mat(0xffffff, 0.79), granite, 0.021), sites },
    ShellSand: {
      material: s.photo("shell_sand", 0xfff9f0, 0.32),
      sites,
      crowns: foliage,
    },
  });
  const patches: Transform[] = [];
  // Keep the ray's feeding channel clear. The boats stay west of x = 36.
  for (const [x, z] of [
    [5, 6.8],
    [5.3, -4.8],
    [8.6, -7.2],
    [7.3, -12],
    [4.9, -16],
    [7.5, -21],
    [9.2, 8.4],
  ]) {
    for (let i = 0; i < 3; i++)
      patches.push(
        site(
          x + 0.62 * Math.cos(2.1 * i),
          0.08,
          z + 0.63 * Math.sin(2.1 * i),
          z + i * 2.7,
          0.74 + i * 0.14,
        ),
      );
  }
  install(s.kit, options.loadingManager, "atoll", {
    Montipora: {
      material: submerged(
        relief(s.mat(0xffffff, 0.68), reef.polyps, 0.006),
        reef,
      ),
      sites: patches,
      casts: true,
    },
  });
}

export function stranglers(s: SetDress, options: RangeOptions, trees: Trees) {
  const sites = [
    site(-10.84, 0, 3.8, 0.4),
    site(-11.45, 0, -18.9, 2.4, 1.22),
    site(-11.2, 0, -23, 4.8, 0.92),
    site(10.98, 0, 6.4, 2.7, 0.88),
    site(11.62, 0, -7.3, 0.8, 1.06),
    site(11.72, 0, -18.7, 3.5, 1.14),
    site(-5.3, 0, -32, 1.2, 1.36),
    site(7, 0, -33, 4.1, 1.19),
  ];
  // Crown each swept bough at its last fork. These are instanced leaf
  // sprays from the same wind atlas as the surrounding canopy.
  const crowns: TreeItem[] = [];
  for (const {
    position: [x, y, z],
    rotation,
    scale,
  } of sites) {
    const k = scale![0];
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4 + 0.16 * Math.sin(5) + rotation![1];
      crowns.push({
        at: [
          x + 5.0 * k * Math.cos(a),
          y + k * (9.83 + 0.62 * i),
          z - 5.0 * k * Math.sin(a),
        ],
        scale: k * (1.55 + 0.33 * Math.sin(i)),
        yaw: a,
      });
    }
  }
  const foliage = trees.place("shrub", crowns, { detail: "far", hit: false });
  const leaves = s.mat(0xffffff, 0.63);
  leaves.side = T.DoubleSide;
  const time = { value: 0 };
  s.kit.updates.push((now) => (time.value = now * 0.001));
  leaves.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = time;
    shader.vertexShader =
      "uniform float breeze;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      float sway = sin(breeze*1.7 + position.z*2.9 + instanceMatrix[3].x);
      transformed += vec3(.05,.024,.021)*sway*smoothstep(1.,1.95,length(position.xz));`,
      );
  };
  const bark = s.mat(0xffffff, 0.84);
  const loader = new T.TextureLoader(options.loadingManager);
  for (const key of ["map", "normalMap"] as const) {
    const url = key === "map" ? "bark" : "bark-normal";
    const texture = s.kit.track(loader.load("/scenery/" + url + ".webp"));
    if (key === "map") texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = s.kit.anisotropy;
    bark[key] = texture;
  }
  bark.normalScale.setScalar(1.26);
  install(s.kit, options.loadingManager, "jungle", {
    StranglerFig: { material: bark, sites, casts: true, crowns: foliage },
    Epiphyte: { material: leaves, sites },
  });
}

export function gilding(s: SetDress, options: RangeOptions) {
  const lamps: Transform[] = [];
  for (const d of [-1, 1])
    for (const z of [1, -9, -18, -26]) lamps.push(site(d * 8.46, 0, z));
  const relief = s.mat(0xffffff, 0.29, 0.69);
  relief.side = T.DoubleSide;
  install(s.kit, options.loadingManager, "matsuri", {
    GiltPlumage: {
      material: relief,
      sites: [8.8, -3.78, -15.8, -27.9].map((z) => site(0, 7.54, z + 0.04)),
    },
    Lotus: { material: s.mat(0xffffff, 0.34, 0.57), sites: lamps },
  });
}

// Billows expand, drift and dissolve. Use a single transparent draw with
// a separate phase per quad, so a stopped grill doesn't leave ghost smoke.
function cookout(kit: Kit, grill: T.InstancedMesh, c: T.Vector3) {
  const material = kit.track(
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: { value: 0 } },
      vertexShader: `
      uniform float time;
      varying vec2 coord;
      varying float age;
      void main(){
        float id=float(gl_InstanceID);
        age=fract(time*.31+id/26.);
        float t=time+id*13.7;
        vec3 drift=vec3(.21*sin(t)*age,.13+age*1.95,.32*age+.8*age*age);
        drift.xz+=.13*vec2(cos(t*.55),sin(t*1.3));
        vec4 p=modelViewMatrix*vec4(drift,1.);
        p.xy+=position.xy*(.31+age*1.27);
        gl_Position=projectionMatrix*p;
        coord=uv*2.-1.;
      }`,
      fragmentShader: `
      varying vec2 coord;
      varying float age;
      uniform float time;
      void main(){
        vec2 p=coord+.12*sin(5.*coord.yx+time+age*9.);
        float cloud=max(0.,1.-dot(p,p));
        gl_FragColor=vec4(.84,.8,.74,cloud*cloud*.16*smoothstep(0.,.09,age)*(1.-age));
        #include <colorspace_fragment>
      }`,
    }),
  );
  const plume = kit.track(
    new T.InstancedMesh(kit.track(new T.PlaneGeometry()), material, 26),
  );
  plume.position.set(c.x, 0.87, c.z);
  plume.frustumCulled = false;
  plume.userData.infrastructure = true;
  kit.scene.add(plume);
  kit.updates.push((now) => {
    plume.visible = grill.visible && grill.count > 0;
    material.uniforms.time.value = now * 0.001;
  });
}

// A painted cedar fascia screwed into the projecting rafters of the thatch bar.
function grillSign(
  kit: Kit,
  register: NonNullable<RangeEnvironment["registerBreakable"]>,
) {
  const map = kit.track(
    canvasTexture(1024, 176, (c) => {
      c.fillStyle = "#113d43";
      c.fillRect(0, 0, 1024, 176);
      c.strokeStyle = "#f5b765";
      c.lineWidth = 4;
      c.strokeRect(10, 10, 1004, 156);
      c.fillStyle = "#fff4c9";
      c.textAlign = "center";
      c.font = "italic bold 88px Georgia, serif";
      c.fillText("Coral & Coal", 512, 100, 620);
      c.fillStyle = "#ffc96b";
      c.font = "bold 25px monospace";
      c.fillText("L A G O O N   •   G R I L L", 512, 143);
      for (const x of [114, 910]) {
        c.fillStyle = "#ff9359";
        c.beginPath();
        c.arc(x, 78, 42, Math.PI, 2 * Math.PI);
        c.fill();
        c.strokeStyle = "#7ce7c9";
        c.lineWidth = 6;
        for (let j = 0; j < 3; j++) {
          c.beginPath();
          for (let i = -54; i <= 54; i++)
            c.lineTo(x + i, 87 + 13 * j + 4 * Math.sin(i * 0.132 + j));
          c.stroke();
        }
      }
      for (let i = 0; i < 620; i++) {
        c.fillStyle = i % 3 ? "#080f161a" : "#fff7bd19";
        c.fillRect(
          (i * 71) % 1024,
          (i * 53) % 176,
          9 + 42 * Math.sin(i * 1.738),
          1,
        );
      }
    }),
  );
  map.anisotropy = kit.anisotropy;
  const mat = kit.track(new T.MeshStandardMaterial({ map, roughness: 0.72 }));
  const geo = kit.track(new T.BoxGeometry(3.21, 0.552, 0.075));
  const uv = geo.getAttribute("uv");
  for (let i = 0; i < 16; i++) uv.setXY(i, 0.005, 0.5);
  const sign = kit.instances(
    geo,
    mat,
    [site(-11.294, 3.126, -12, Math.PI / 2)],
    true,
    true,
  );
  sign.name = "Shore / Coral & Coal";
  register([sign], "timber");
}
