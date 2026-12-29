import roots from "./isletRoots.json";
import { surface } from "./surfaces";
import { relief, submerged, type Reef } from "./surfaces";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Kit, RangeOptions, Transform } from "../kit";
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
        const placement = plan[name];
        if (disposed || !placement || !geometry.hasAttribute("color")) {
          geometry.dispose();
          return;
        }
        for (const crown of placement.crowns ?? []) crown.visible = true;
        placement.material.vertexColors = true;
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
) {
  const granite = s.kit.track(surface(options, "granite", 0.27));
  const cedar = s.kit.track(surface(options, "cedar", 0.59));
  const canvas = s.kit.track(surface(options, "sailcloth", 1.17));
  const shade = relief(s.mat(0xffffff), canvas, 0.0015);
  shade.side = T.DoubleSide;
  const enamel = s.mat(0xffffff, 0.48, 0.16);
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
    site(-11.45, 0, -9, 2.4, 1.22),
    site(-11.2, 0, -23, 4.8, 0.92),
    site(10.98, 0, 6.4, 2.7, 0.88),
    site(11.62, 0, -5.7, 0.8, 1.06),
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
