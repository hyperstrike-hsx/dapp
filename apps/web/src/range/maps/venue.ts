import { waterLine } from "./shore";
import * as THREE from "three";
import { createBreakables } from "../breakables";
import { surfaceWater } from "../puddles";
import type { Cue } from "../cues";
import type { Kit, RangeEnvironment } from "../kit";
import type { RangeMapId } from "../mapList";
import { buildFixtures, type Fixture } from "./fixtures";

type Venue = Exclude<RangeMapId, "foundry">;
type Direction = {
  key: number;
  rim: number;
  bloom: number;
  scatter: number;
  fill: number;
  shadow: number;
  sun: number;
  floor: "stone" | "sand" | "snow" | "carpet" | "steel";
  fixture: Fixture;
  enamel: number;
  practical: number;
  sites: [number, number, number][];
};
// Sites are metres and yaw in radians. Keep the cross aisle and gap to each
// dial open. The local light belongs to the foreground fixture, not the camera.
export const directions: Record<Venue, Direction> = {
  courtyard: {
    key: 0xffe6bd,
    rim: 0x9acfff,
    bloom: 0.106,
    scatter: 0.78,
    fill: 1.04,
    shadow: 0xadc7fb,
    sun: 1.08,
    floor: "sand",
    fixture: "amphora cart",
    enamel: 0x25696a,
    practical: 0xffb267,
    sites: [
      [-5.9, 0.55, 0.42],
      [6.4, -2, -0.54],
      [-6.3, -17, 0.34],
    ],
  },
  reactor: {
    key: 0xabdcff,
    rim: 0x61f5eb,
    bloom: 0.184,
    scatter: 1.28,
    fill: 1.03,
    shadow: 0x88c8ff,
    sun: 1.06,
    floor: "steel",
    fixture: "coolant manifold",
    enamel: 0x285868,
    practical: 0x47fbff,
    sites: [
      [5.7, 0.3, -0.55],
      [-6.8, -2.4, 0.51],
      [6.4, -18, -0.21],
    ],
  },
  piazza: {
    key: 0xffebcc,
    rim: 0xf9b673,
    bloom: 0.135,
    scatter: 0.92,
    fill: 1.02,
    shadow: 0xb4caff,
    sun: 1.09,
    floor: "stone",
    fixture: "cafe",
    enamel: 0x334634,
    practical: 0xffb25f,
    sites: [
      [-5.4, 0.7, 0.32],
      [6.25, -1, -0.38],
      [-6.6, -18, 0.32],
    ],
  },
  rooftop: {
    key: 0x95c6ff,
    rim: 0xff659b,
    bloom: 0.205,
    scatter: 1.15,
    fill: 1.12,
    shadow: 0x8c9aff,
    sun: 1.08,
    floor: "stone",
    fixture: "air handler",
    enamel: 0x354157,
    practical: 0xff4679,
    sites: [
      [-5.65, 0.58, 0.52],
      [6.5, -1.7, -0.41],
      [6.8, -18, -0.29],
    ],
  },
  metro: {
    key: 0xaddeff,
    rim: 0xffb15e,
    bloom: 0.164,
    scatter: 1.12,
    fill: 1.06,
    shadow: 0x94cce3,
    sun: 1.02,
    floor: "stone",
    fixture: "ticket gate",
    enamel: 0x135657,
    practical: 0x8affbd,
    sites: [
      [5.55, 0.14, -0.38],
      [6.42, 0.51, -0.38],
      [-6.2, -17, 0.24],
    ],
  },
  docks: {
    key: 0xacc6fa,
    rim: 0xff904d,
    bloom: 0.181,
    scatter: 1.21,
    fill: 1.04,
    shadow: 0x829fe6,
    sun: 1.12,
    floor: "stone",
    fixture: "mooring spool",
    enamel: 0xac421e,
    practical: 0xff912e,
    sites: [
      [-5.52, 0.38, 0.35],
      [6.65, -1.45, -0.58],
      [-6.5, -17, 0.9],
    ],
  },
  hangar: {
    key: 0xd9eeff,
    rim: 0xffc478,
    bloom: 0.124,
    scatter: 1.36,
    fill: 1.05,
    shadow: 0x9ec2ef,
    sun: 1.08,
    floor: "stone",
    fixture: "tool trolley",
    enamel: 0x95291d,
    practical: 0xffce81,
    sites: [
      [5.87, 0.16, -0.51],
      [-6.6, -1.54, 0.48],
      [-6.74, -17, 0.75],
    ],
  },
  bazaar: {
    key: 0xffcf9b,
    rim: 0xff9149,
    bloom: 0.15,
    scatter: 1.32,
    fill: 1.05,
    shadow: 0xbfb1db,
    sun: 1.14,
    floor: "stone",
    fixture: "spice stall",
    enamel: 0x8a3026,
    practical: 0xff973f,
    sites: [
      [-5.74, 0.65, 0.41],
      [6.43, -1.1, -0.39],
      [6.8, -18, -0.71],
    ],
  },
  outpost: {
    key: 0xd4eaff,
    rim: 0xffb069,
    bloom: 0.096,
    scatter: 0.88,
    fill: 0.99,
    shadow: 0x98baff,
    sun: 1.03,
    floor: "snow",
    fixture: "rescue sled",
    enamel: 0xc53519,
    practical: 0xff5519,
    sites: [
      [-5.96, 0.29, 0.45],
      [6.38, -0.16, -0.38],
      [-6.52, -17, 0.35],
    ],
  },
  yard: {
    key: 0x9ebdff,
    rim: 0xff9d42,
    bloom: 0.188,
    scatter: 1.3,
    fill: 1.1,
    shadow: 0x819be2,
    sun: 1.05,
    floor: "stone",
    fixture: "switch signal",
    enamel: 0xd48315,
    practical: 0xff4c15,
    sites: [
      [-5.4, 0.09, 0.2],
      [6.03, -0.84, -0.32],
      [-6.9, -17, 0.43],
    ],
  },
  vault: {
    key: 0xffe2b0,
    rim: 0xffc460,
    bloom: 0.13,
    scatter: 1.12,
    fill: 1.04,
    shadow: 0xbebed5,
    sun: 1.06,
    floor: "stone",
    fixture: "bullion case",
    enamel: 0x15362c,
    practical: 0xffcf74,
    sites: [
      [5.41, 0.2, -0.44],
      [-6.5, -1.5, 0.51],
      [6.35, -18, -0.41],
    ],
  },
  canal: {
    key: 0xffdec6,
    rim: 0x91ceff,
    bloom: 0.151,
    scatter: 0.92,
    fill: 1.01,
    shadow: 0x9fb8d5,
    sun: 1.06,
    floor: "stone",
    fixture: "delivery rack",
    enamel: 0x26546c,
    practical: 0xffb262,
    sites: [
      [5.6, 0.4, -0.54],
      [-6.35, -1.7, 0.45],
      [6.8, -17.5, -0.4],
    ],
  },
  ruin: {
    key: 0xcce4af,
    rim: 0xffec9c,
    bloom: 0.143,
    scatter: 1.29,
    fill: 1.09,
    shadow: 0x82bdad,
    sun: 1.08,
    floor: "stone",
    fixture: "offering altar",
    enamel: 0x76684b,
    practical: 0xffb352,
    sites: [
      [-5.74, 0.35, 0.13],
      [6.14, -1.75, -0.1],
      [6.69, -17.4, -0.35],
    ],
  },
  glasshouse: {
    key: 0xe9f9e3,
    rim: 0xffcd86,
    bloom: 0.111,
    scatter: 0.96,
    fill: 0.98,
    shadow: 0xa2d3d5,
    sun: 1.06,
    floor: "stone",
    fixture: "potting bench",
    enamel: 0x42735c,
    practical: 0xffc377,
    sites: [
      [5.66, 0.25, -0.42],
      [-6.65, -1.1, 0.42],
      [-6.65, -17.7, 0.68],
    ],
  },
  dam: {
    key: 0xc5e2ff,
    rim: 0xffdc9e,
    bloom: 0.124,
    scatter: 1.13,
    fill: 1.04,
    shadow: 0x9dc5e9,
    sun: 1.09,
    floor: "stone",
    fixture: "sluice control",
    enamel: 0xd28420,
    practical: 0xff6e1d,
    sites: [
      [5.7, 0.5, -0.49],
      [-6.57, -1.55, 0.29],
      [7.12, -17.3, -0.5],
    ],
  },
  cinema: {
    key: 0xffcd9c,
    rim: 0xf76f48,
    bloom: 0.173,
    scatter: 1.18,
    fill: 1.05,
    shadow: 0x9f94bd,
    sun: 1.08,
    floor: "carpet",
    fixture: "concessions",
    enamel: 0x791b22,
    practical: 0xffac43,
    sites: [
      [-5.51, 0.34, 0.4],
      [6.6, -1.6, -0.4],
      [-6.7, -17.2, 0.46],
    ],
  },
  atoll: {key:0xffe6c1,rim:0x69ede0,bloom:.106,scatter:.89,fill:1,shadow:0x75aabe,sun:1,floor:"sand",fixture:"mooring spool",enamel:0x008d91,practical:0xff9f58,sites:[[-6.3,1,.6],[-6.4,-17,.3]]},
  hospital: {key:0xbce7ed,rim:0xed3f2a,bloom:.19,scatter:1.28,fill:1,shadow:0x517697,sun:1,floor:"stone",fixture:"tool trolley",enamel:0xc2cec7,practical:0xf54837,sites:[[-5.9,1,.45],[6.5,-1,-.38],[-6.5,-16,.28]]},
  jungle: {key:0xffeca1,rim:0xb1de72,bloom:.128,scatter:1.28,fill:1,shadow:0x638d76,sun:1,floor:"sand",fixture:"delivery rack",enamel:0x495234,practical:0xffaf41,sites:[[-6.3,.5,.5],[6.6,-1.7,-.45],[-6.5,-17,.35]]},
  matsuri:{key:0xffc58a,rim:0xff737b,bloom:.18,scatter:1.28,fill:1,shadow:0x73507c,sun:1,floor:"stone",fixture:"offering altar",enamel:0xa62210,practical:0xff962d,sites:[[-6,.3,.43],[6.6,-1.7,-.54],[-6.7,-17,.41]]},
  eclipse:{key:0xb3edff,rim:0x7d7eff,bloom:.21,scatter:.8,fill:1,shadow:0x496986,sun:1,floor:"steel",fixture:"coolant manifold",enamel:0x145e73,practical:0x71eeff,sites:[[-6,.3,.43],[6.6,-1.7,-.54],[-6.7,-17,.41]]},
  cathedral: {key:0xffdea6,rim:0x5848ff,bloom:.24,scatter:1.8,fill:1,shadow:0x665c82,sun:1,floor:"stone",fixture:"offering altar",enamel:0x694331,practical:0xff952d,sites:[[-6,.3,.43],[6.6,-1.7,-.54],[-6.7,-17,.41]]},
  office: {
    key: 0xc3e1ff,
    rim: 0xff9358,
    bloom: 0.142,
    scatter: 1.12,
    fill: 1.06,
    shadow: 0x9babda,
    sun: 1.08,
    floor: "carpet",
    fixture: "quote terminal",
    enamel: 0x333e47,
    practical: 0x57cde4,
    sites: [
      [5.8, 0.46, -0.44],
      [-6.35, -1.15, 0.41],
      [6.42, -18, -0.41],
    ],
  },
};

export function dressVenue(id: Venue, kit: Kit, range: RangeEnvironment, cue?: Cue) {
  const art = directions[id];
  range.sun.intensity *= art.sun;
  range.look.environmentIntensity *= art.fill;
  const fragile = createBreakables(kit, cue);
  range.registerBreakable = kit.late.register = fragile.add;
  const fixture = buildFixtures(id, art.fixture, art.sites, art.enamel, art.practical, kit, range);
  for (const target of kit.targets) fragile.add(target.parts, target.kind);
  const { material, paint } = kit.floors[0];
  material.userData.impact = art.floor === "stone" ? "concrete" : art.floor;
  if (id === "jungle") material.userData.grain = "soil";
  const wet = (paint.wet ?? 0) > -0.5 && art.floor !== "snow";
  const water = wet ? surfaceWater(kit, cue, null, paint.wet, paint.drainage) : null;
  if (water) {
    paint.water = water;
    const step = range.footfall;
    range.footfall = (p, energy) => {
      step?.(p,energy);
      const level=id==="atoll"?waterLine(p.x,p.z):0;
      if(level>.015){
        water.sprayAt(p,energy,level);
        sea?.(p);
      } else water.splash(p,energy);
    };
    let sea: ((p:THREE.Vector3)=>void)|undefined;
    // Fountain bowls, canals and tailraces have their own plane and clock.
    kit.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || !object.material.userData?.waterStrike) return;
      if(id==="atoll")sea=object.material.userData.waterStrike;
      object.userData.walkThrough = true;
      if (!kit.shootable.includes(object)) kit.shootable.push(object);
    });
  }
  const previous = range.struck;
  range.struck = (object, point, hit) => {
    if (water && object instanceof THREE.Mesh) {
      if (object.material === material && id !== "atoll" && water.splash(point, 1, hit?.direction)) return true;
      const wake = object.material.userData?.waterStrike;
      if (wake) {
        if (id === "atoll" && waterLine(point.x, point.z) < 0.01) return false;
        wake(point);
        const level = object.userData.waveHeight?.(point) ?? point.y;
        water.sprayAt(point, 1.12, level, hit?.direction);
        return true;
      }
    }
    if (hit && fragile.strike(hit)) {
      fixture.breakLight(hit);
      return true;
    }
    return previous?.(object, point, hit) ?? false;
  };
}
