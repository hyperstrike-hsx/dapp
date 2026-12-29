import { joinery } from "../joinery";
import { relief, surface } from "./surfaces";
import { coastline, stranglers } from "./sculpture";
import { mounts, grove, islands } from "./fieldworks";
import * as T from "three";
import {
  canvasTexture,
  projectUv,
  type Kit,
  type RangeOptions,
  type Transform,
} from "../kit";
import { createProps } from "../props";
import { createWind } from "../wind";
import { createTrees, type TreeItem } from "../trees";
import { lagoon, reedBed } from "./shore";
import { nightDistrict, nightLook } from "./city";
import { ward } from "./underground";
import { cathedral } from "./cathedral";
import { createLife, type Life } from "../life";
import { tideLife, jungleCamp } from "./fieldLife";
import { actions } from "./switches";
import type { Cue } from "../cues";

type Site = "atoll" | "jungle" | "hospital" | "cathedral";
type Vec = [number, number, number];
export function scenery(kit: Kit, seed: number, cue?: Cue) {
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const mat = (color: number, roughness = 0.74, metalness = 0) =>
    kit.track(new T.MeshStandardMaterial({ color, roughness, metalness }));
  const photo = (name: string, color = 0xffffff, repeat = 1) =>
    kit.track(
      new T.MeshStandardMaterial({
        ...kit.photoSet("/textures/" + name + "-2k", repeat, repeat, false),
        color,
      }),
    );
  const shapes = new Map<T.BufferGeometry, Map<T.Material, Transform[]>>();
  const cube = projectUv(new T.BoxGeometry(), 1);
  function put(
    g: T.BufferGeometry,
    m: T.Material,
    position: Vec,
    scale: Vec = [1, 1, 1],
    rotation: Vec = [0, 0, 0],
  ) {
    let list = shapes.get(g);
    if (!list) shapes.set(g, (list = new Map()));
    const batch = list.get(m) ?? [];
    batch.push({ position, rotation, scale });
    list.set(m, batch);
  }
  function box(
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
  ) {
    put(cube, m, [x, y, z], [w, h, d], [0, angle, 0]);
  }
  function label(
    text: string,
    color: string,
    base: string,
    p: Vec,
    yaw: number,
    w: number,
  ) {
    const map = kit.track(
      canvasTexture(1024, 180, (c) => {
        c.fillStyle = base;
        c.fillRect(0, 0, 1024, 180);
        c.strokeStyle = color;
        c.lineWidth = 5;
        c.strokeRect(10, 10, 1004, 160);
        c.fillStyle = color;
        c.font = "bold 100px sans-serif";
        c.textAlign = "center";
        c.fillText(text, 512, 126, 934);
        for (let i = 0; i < 3200; i++) {
          c.globalAlpha = rand() * 0.45;
          c.fillStyle = rand() < 0.5 ? base : "#302408";
          c.fillRect(rand() * 1024, rand() * 180, rand() * 6, rand() * 4);
        }
      }),
    );
    put(
      new T.PlaneGeometry(w, (w * 180) / 1024),
      kit.track(new T.MeshStandardMaterial({ map, roughness: 0.5 })),
      p,
      [1, 1, 1],
      [0, yaw, 0],
    );
  }
  function flush() {
    for (const [g, list] of shapes) {
      kit.track(g);
      for (const [m, at] of list) {
        const detail = at.length > 160;
        const mesh = kit.track(
          kit.instances(g, m, at, !detail, !detail && !m.transparent),
        );
        if (detail) {
          mesh.userData.walkThrough = true;
          mesh.userData.fixed = true;
          mesh.userData.infrastructure = true;
        }
      }
    }
    shapes.clear();
  }
  return {
    kit,
    mat,
    photo,
    box,
    put,
    label,
    flush,
    rand,
    control: actions(kit, cue),
  };
}
export type SetDress = ReturnType<typeof scenery>;

export function expedition(id: Site) {
  return (options: RangeOptions, kit: Kit) => {
    const beach = id === "atoll",
      jungle = id === "jungle",
      wardRoom = id === "hospital",
      outside = beach || jungle;
    const s = scenery(
      kit,
      beach ? 197 : jungle ? 429 : wardRoom ? 54 : 217,
      options.cue,
    );
    const { rand, box, photo, mat, put, label } = s;
    const sunward = new T.Vector3(-0.72, 1, 0.34).normalize();
    const sun = kit.sunLight({
      color: beach
        ? 0xffefcf
        : jungle
          ? 0xffe6a3
          : wardRoom
            ? 0xc0ebe8
            : 0xffde9b,
      intensity: beach ? 3.5 : jungle ? 2.7 : 0.38,
      toSun: sunward,
      extent: 25,
    });
    const metals = kit.metals();
    const ground = photo(
      beach
        ? "shell_sand"
        : jungle
          ? "grass_ground"
          : wardRoom
            ? "tiled_floor_001"
            : "tiled_floor_001",
      beach ? 0xffefd7 : jungle ? 0x89724c : wardRoom ? 0xadbbb3 : 0x92878e,
      beach ? 17 : wardRoom ? 8 : 24,
    );
    ground.normalScale.setScalar(beach ? 0.84 : 1);
    if(beach) ground.userData.impact="sand";
    const reflection = kit.floor(
      ground,
      wardRoom
        ? { width: 20.3, depth: 42, z: -10.3 }
        : { width: 80, depth: 80, z: -10 },
      {
        lane: new T.Color(0xcfd4be),
        edge: new T.Color(0xda982c),
        wet: beach ? -0.42 : jungle ? -0.21 : wardRoom ? 0.07 : -0.46,
        markings: outside ? 0 : wardRoom ? 0.28 : 0,
        surface: beach
          ? `
          float tide = slab.x - 1.18 - .58*sin(slab.y*.47) - .24*sin(slab.y*1.17);
          float tidalWet = smoothstep(-1.16,.13,tide+.33*(chips-.5));
          float shoal = smoothstep(.1,5.,tide);
          float dune = sin(27.*tide + sin(5.*slab.y)+floorFbm(.84*slab)*11.);
          diffuseColor.rgb *= mix(vec3(1.),vec3(.62,.54,.42),tidalWet);
          diffuseColor.rgb *= mix(vec3(1.),vec3(.62,1.18,1.28),shoal);
          diffuseColor.rgb *= .93+.12*chips+.055*dune*tidalWet;
          roughnessFactor=mix(roughnessFactor,.41+.22*chips,tidalWet*(1.-shoal));
        `
          : undefined,
      },
      !outside && kit.high,
    );
    const fills: T.PointLight[] = [];
    const light = (
      color: number,
      x: number,
      y: number,
      z: number,
      power: number,
      reach: number,
    ) => {
      const l = new T.PointLight(color, power, reach, 2);
      l.position.set(x, y, z);
      kit.scene.add(l);
      fills.push(l);
      return l;
    };
    kit.scene.add(
      new T.HemisphereLight(
        outside ? 0xcceaff : wardRoom ? 0xb5e0ee : 0xc8cbff,
        outside ? 0xb59a67 : 0x413439,
        beach ? 1.15 : jungle ? 0.86 : wardRoom ? 0.64 : 0.42,
      ),
    );
    const props = createProps(kit, { seed: 64 });
    let life: Life | undefined,
      scare: ((p: T.Vector3, energy: number) => void) | undefined;
    let footfall: ((p: T.Vector3, energy: number) => void) | undefined;
    const loader = new T.TextureLoader(options.loadingManager);
    if (outside) {
      const wind = createWind({
        heading: 1.75,
        strength: beach ? 0.7 : 0.33,
        gustiness: 0.68,
      });
      kit.updates.push(wind.update);
      life = createLife(kit, options, { wind, seed: beach ? 184 : 319 });
      const trees = createTrees(kit, { seed: 72, wind, sun: () => sun });
      const plants = (count: number, spread: number): TreeItem[] =>
        Array.from({ length: count }, (_, i) => ({
          at: [
            (beach || i % 2 ? -1 : 1) *
              ((beach ? 13.95 : 10.1) + rand() * spread),
            0,
            13 - rand() * 54,
          ],
          yaw: rand() * 6.28,
          scale: 0.66 + rand() * 0.55,
          lean: rand() * 0.24,
        }));
      trees.place("datePalm", plants(beach ? 32 : 14, 10), {
        detail: "mid",
        hit: false,
      });
      trees.place("fanPalm", plants(beach ? 16 : 56, 7), {
        detail: "mid",
        hit: false,
      });
      trees.place("shrub", plants(beach ? 44 : 110, 6), {
        detail: "mid",
        hit: false,
      });
      const limestone = beach ? kit.track(surface(options, "limestone", 3.5)) : null;
      const stone = limestone ? relief(mat(0xece3d6), limestone, .04) : photo("sandstone_cracks", 0x52603b);
      const rock = new T.DodecahedronGeometry(1, 3);
      const vertices = rock.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        const x = vertices.getX(i),
          y = vertices.getY(i),
          z = vertices.getZ(i);
        const erosion =
          1 +
          0.09 * Math.sin(x * 11 + z * 7) * Math.sin(y * 13) +
          0.18 * Math.cos(4 * x - 3 * z + y);
        vertices.setXYZ(i, x * erosion, y * erosion, z * erosion);
      }
      rock.computeVertexNormals();
      for (let i = 0; i < 90; i++) {
        const far = i < 26,
          side = beach || i % 2 ? -1 : 1;
        put(
          rock,
          stone,
          [
            far ? rand() * (beach ? 31 : 60) - 30 : side * (15.8 + rand() * 10),
            -0.28,
            far ? -36 - rand() * 9 : 15 - rand() * 54,
          ],
          [
            2 + rand() * 5,
            0.34 + rand() * (far ? (beach ? 2.1 : 4.7) : 1.6),
            2 + rand() * 4,
          ],
          [rand() * 0.35, rand() * 6, 0.12],
        );
      }
      const timber = photo("weathered_brown_planks", 0x986c42);
      // Stilt huts with slatted walls and overhanging pitched eaves.
      const tin = photo("corrugated_iron_02", beach ? 0x2d99a2 : 0x655a3d);
      const cubeRoof = joinery("lintel", 1, 1, 1, 1);
      const stilt = joinery("cedar", 1, 1, 1, 1);
      for (const z of [-25, -12, 1, 14]) {
        const x = beach ? -11.87 : 11.87;
        const front = beach ? 1 : -1;
        for (let i = 0; i < 5; i++) {
          box(timber, x - front * 1.6, 1.26 + i * 0.45, z, 0.1, 0.41, 4.1);
          box(timber, x + front * 1.6, 1.22 + i * 0.185, z, 0.09, 0.18, 4.04);
        }
        for (const dz of [-2, 0, 2])
          box(timber, x, 3.56, z + dz, 4.11, 0.12, 0.17);
        for (let i = -6; i <= 6; i++)
          box(timber, x + front * 1.59, 3.18, z + i * 0.29, 0.1, 0.56, 0.091);
        for (let i = 0; i < 4; i++)
          box(timber, x, 3.44 + i * 0.224, z - 2, (4 - i) * 0.81, 0.215, 0.1);
        box(timber, x, 4.45, z, 0.19, 0.16, 5.6);
        for (const dx of [-1.6, 1.6])
          for (const dz of [-2, 2])
            put(stilt, timber, [x + dx, 2, z + dz], [0.17, 4, 0.17]);
        box(timber, x, 1.04, z, 3.8, 0.2, 5.1);
        for (const side of [-1, 1]) {
          for (let i = 0; i < 10; i++)
            box(timber, x, 1.22 + i * 0.22, z + side * 2, 3.45, 0.212, 0.09);
          put(
            cubeRoof,
            tin,
            [x + side * 1.1, 3.93, z],
            [2.5, 0.1, 5.5],
            [0, 0, -side * 0.42],
          );
          box(timber, x + side * 1.6, 2.1, z, 0.1, 0.1, 4.2);
        }
      }
      if (beach) {
        // A low spit of palms behind the ramp, breaking up the far sand bank.
        trees.place(
          "datePalm",
          Array.from({ length: 11 }, (_, i) => ({
            at: [-16 + i * 1.72, 0, -29 - rand() * 5] as Vec,
            yaw: i * 2.3,
            scale: 0.64 + 0.5 * rand(),
            lean: 0.32 * rand(),
          })),
          { detail: "mid", hit: false },
        );
        const reef = { limestone: limestone!, polyps: kit.track(surface(options, "polyps", 1.5)), time: { value: 0 } };
        islands(s, trees, reef);
        coastline(s, options, trees, reef);
        trees.place(
          "shrub",
          Array.from({ length: 62 }, (_, i) => ({
            at: [-10.23 - rand() * 3, 0, 13 - i * 0.72] as Vec,
            yaw: 6.28 * rand(),
            scale: 0.52 + rand() * 0.83,
          })),
          { detail: "mid", hit: false },
        );
        lagoon(s, sunward, reef);
        scare = tideLife(s, options.cue);
        footfall = (p, e) => {
          if (p.x > 0.05) scare?.(p, e * 0.65);
        };
        life.birds("gull", {
          perches: Array.from(
            { length: 8 },
            (_, i): Vec => [12, 1.835, -26.8 + i * 3],
          ),
          count: 4,
          roam: { x: [11, 29], y: [2.6, 9], z: [-27, 6] },
        });
        life.soaring("gull", {
          centre: [17, 0, -8],
          radius: 13,
          height: 8,
          count: 6,
        });
        life.soaring("swift", {
          centre: [3, 0, -5],
          radius: 9,
          height: 6,
          count: 4,
        });
      } else {
        grove(s, trees);
        stranglers(s, options, trees);
        life.soaring("swift", {
          centre: [0, 0, -11],
          radius: 13,
          height: 13,
          count: 8,
        });
        life.insects(
          [
            [-7, 1.42, 3],
            [8, 1.38, 1],
            [6, 1.72, -10],
            [-5, 1.6, -17],
          ],
          { kind: "fireflies", count: 7, radius: 1.75, color: 0xdfef7e },
        );
        life.drift("leaves", {
          volume: { x: [-9, 9], y: [0, 13], z: [-26, 9] },
          falling: 0.72,
          colors: [0x587831, 0xa88d26, 0x646722],
          count: 47,
        });
        trees.place("weeds", plants(125, 3), { hit: false });
        box(timber, 9.52, 2.7, 0.98, 0.18, 0.61, 3.23);
        for (const z of [-0.3, 2.26])
          put(stilt, timber, [9.65, 1.52, z], [0.2, 3.04, 0.18]);
        label(
          "TRẠM  •  21",
          "#ffe4a0",
          "#2d4934",
          [9.42, 2.7, 0.98],
          -Math.PI / 2,
          3,
        );
        const camp = jungleCamp(s);
        footfall = reedBed(s, camp);
      }
    } else if (wardRoom) {
      nightDistrict(kit, options);
      ward(s, light);
    } else cathedral(s, light, loader);
    mounts(s, outside, beach);
    if(beach) resort(s);
    s.flush();
    props.place("crateSmall", [
      { position: [-8.3, 0, -5.1] },
      { position: [-8.3, 0, -6.14] },
    ]);
    props.place("cartonSmall", [
      { position: [-7.5, 0, -4.8] },
      { position: [-7.4, 0, -5.28] },
    ]);
    props.place(
      "drum",
      [{ position: [-7.46, 0, -6.04] }, { position: [-8.26, 0, -7.12] }],
      { tint: wardRoom ? 0x99501e : 0x456053 },
    );
    kit.motes({
      count: beach ? 250 : 940,
      x: 10,
      y: [0.15, 5],
      z: [-30, 10],
      color: outside ? 0xffec94 : 0xf7debf,
      size: 0.022,
      opacity: 0.27,
    });
    const furnace = kit.furnace({ ...metals, duct: metals.brushed });
    const fog = beach
      ? 0x9edce4
      : jungle
        ? 0x998e79
        : wardRoom
          ? 0x18272a
          : 0x24203d;
    return {
      ...kit.finish({
        furnace,
        materials: metals,
        sun,
        fills,
        reflection,
        sunlitAt: () => (beach ? 1 : jungle ? 0.42 : 0.03),
        look: {
          sky: jungle || beach ? "/environment/goegap-2k.hdr" : null,
          skyIntensity: 1.15,
          skyRotation: 2.6,
          skyClamp: 14,
          background: fog,
          fog,
          fogDensity: beach ? 0.005 : jungle ? 0.021 : wardRoom ? 0.024 : 0.018,
          haze: new T.Color(fog).multiplyScalar(jungle ? .14 : .25),
          hazeDensity: wardRoom ? 0.004 : outside ? 0.008 : 0.017,
          hazeCeiling: 13,
          hazeFade: 9,
          environmentIntensity: beach ? 0.95 : jungle ? 0.7 : 0.5,
          exposure: beach ? 0.96 : jungle ? 1.04 : 1.14,
          far: wardRoom ? 700 : 220,
          ...(wardRoom ? nightLook : {}),
        },
      }),
      startle(at: T.Vector3, loudness: number) {
        life?.startle(at, loudness);
        scare?.(at, loudness);
      },
      struck: (obj: T.Object3D, at: T.Vector3) =>
        life?.struck(obj, at) ?? false,
      footfall,
    };
  };
}

// Bent laminated timber chaise frames, woven slings and ribbed sunshades.
function resort({put,mat,photo,box}:SetDress){
  const teak=photo("lacquered_cherry_wood",0x9e704c),linen=mat(0xfff0ce),blue=mat(0x09737c),brass=mat(0xe4b060,.28,.7);
  const rod=new T.CylinderGeometry(1,1,1,16),sphere=new T.SphereGeometry(1,16,10);
  const beam=new T.BoxGeometry(.83,.075,.075),strip=new T.BoxGeometry(.84,.05,.077);
  const panel=new T.PlaneGeometry(1,1,10,10),p=panel.attributes.position;
  linen.side=blue.side=T.DoubleSide;
  for(let i=0;i<p.count;i++){
    const u=p.getX(i)+.5,r=.5-p.getY(i),a=u*Math.PI/6;
    p.setXYZ(i,1.58*r*Math.sin(a),-.46*r*r-.065*r*Math.sin(u*Math.PI)-.095*Math.pow(r,14)*Math.sin(u*Math.PI),1.58*r*Math.cos(a));
  }
  panel.computeVertexNormals();
  for(const z of [-3.6,-14.5,-23.5]){
    const x=-7.55;
    put(rod,teak,[x,1.28,z],[.042,2.56,.042]);
    put(rod,brass,[x,.14,z],[.25,.28,.25]);
    put(sphere,brass,[x,2.58,z],[.076,.12,.076]);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      put(panel,i%2?linen:blue,[x,2.55,z],[1,1,1],[0,a,0]);
      const tilt=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(Math.sin(a),-.2,Math.cos(a)).normalize()));
      put(rod,teak,[x+.75*Math.sin(a),2.22,z+.75*Math.cos(a)],[.016,1.59,.016],[tilt.x,tilt.y,tilt.z]);
    }
    for(const side of [-1,1]){
      const at=z+side*.82;
      for(const d of [-1,1]){
        for(const dx of [-.61,.64])box(teak,x+dx,.18,at+d*.36,.073,.36,.075);
        box(teak,x,.34,at+d*.36,2.04,.074,.07);
        put(beam,teak,[x-.64,.6,at+d*.36],[1,1,1],[0,0,-.7]);
      }
      for(let j=0;j<9;j++){
        const m=j%2?blue:linen,k=at+(j-4)*.076;
        box(m,x+.37,.376,k,1.29,.048,.077);
        put(strip,m,[x-.594,.649,k],[1,1,1],[0,0,-.7]);
      }
      put(sphere,linen,[x-.79,.88,at],[.145,.089,.335],[0,0,-.7]);
    }
  }
}
