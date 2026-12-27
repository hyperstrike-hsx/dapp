import type { SpeciesId } from "procedural-animals";
import type { RangeMapId } from "./mapList";
import type { Solids } from "./solids";

export type Resident = { id: SpeciesId; variant?: string; seed: number };
export const residents: Record<RangeMapId, Resident[]> = {
  foundry: [{ id: "cat", variant: "tuxedo", seed: 15 }],
  courtyard: [
    { id: "chicken", variant: "red", seed: 9 },
    { id: "goat", variant: "nubian", seed: 5 },
  ],
  reactor: [{ id: "rat", variant: "dark", seed: 22 }],
  piazza: [{ id: "dog", variant: "terrier", seed: 7 }],
  rooftop: [{ id: "crow", variant: "hooded", seed: 41 }],
  metro: [{ id: "rat", variant: "agouti", seed: 8 }],
  docks: [{ id: "cat", variant: "ginger", seed: 33 }],
  hangar: [{ id: "dog", variant: "shepherd", seed: 64 }],
  bazaar: [
    { id: "chicken", variant: "buff", seed: 29 },
    { id: "cat", variant: "calico", seed: 56 },
  ],
  outpost: [{ id: "fox", variant: "silver", seed: 19 }],
  yard: [{ id: "fox", variant: "urban", seed: 26 }],
  vault: [{ id: "spider", variant: "wolf", seed: 35 }],
  canal: [{ id: "cat", variant: "mackerel", seed: 85 }],
  ruin: [{ id: "snake", variant: "corn", seed: 67 }],
  glasshouse: [
    { id: "frog", variant: "bullfrog", seed: 10 },
    { id: "rabbit", variant: "fawn", seed: 23 },
  ],
  dam: [{ id: "deer", variant: "summer", seed: 25 }],
  cinema: [{ id: "rat", variant: "wild", seed: 1 }],
  office: [{ id: "cat", variant: "grey", seed: 31 }],
  atoll: [
    { id: "shark", variant: "blacktip", seed: 52 },
    { id: "fish", variant: "clownfish", seed: 37 },
  ],
  hospital: [{ id: "rat", variant: "albino", seed: 30 }],
  jungle: [
    { id: "boar", variant: "yearling", seed: 28 },
    { id: "frog", variant: "common-frog", seed: 18 },
  ],
  matsuri: [{id:"fox",variant:"urban",seed:36}],
  eclipse: [{id:"cat",variant:"grey",seed:31}],
  cathedral: [{ id: "crow", variant: "carrion", seed: 13 }],
};

// Visiting species rotate through appropriate ranges on return trips. A
// specified study selects one reproducible individual for close inspection.
export const studies: Partial<Record<SpeciesId, RangeMapId>> = {
  horse: "courtyard",
  cow: "bazaar",
  pig: "bazaar",
  sheep: "courtyard",
  lion: "ruin",
  cheetah: "courtyard",
  bear: "dam",
  wolf: "outpost",
  eagle: "dam",
};
export function castFor(
  map: RangeMapId,
  study: string | null,
  visit = 0,
): Resident[] {
  if (
    study &&
    Object.hasOwn(studies, study) &&
    studies[study as SpeciesId] === map
  )
    return [{ id: study as SpeciesId, seed: 12 }];
  const visitors = Object.entries(studies).filter(([, home]) => home === map);
  if (visitors.length && visit % 2 === 1) {
    const [id] = visitors[Math.floor(visit / 2) % visitors.length];
    return [{ id: id as SpeciesId, seed: 12 }];
  }
  return residents[map];
}

export type Habitat = {
  x: number;
  z: number;
  rx: number;
  rz: number;
  y: number;
  aquatic: boolean;
};
export function habitat(
  id: SpeciesId,
  solids: Solids | null,
  side: number,
  reserved: Habitat[] = [],
): Habitat | null {
  // Clear of the coral shelves, the offshore boats and the market piles.
  if (id === "shark")
    return { x: 10.99, z: 0.3, rx: 1.9, rz: 3.85, y: 0.43, aquatic: true };
  if (id === "fish")
    return { x: 5.86, z: 3.34, rx: 0.66, rz: 1.04, y: 0.39, aquatic: true };
  if (!solids) return null;
  const small = ["frog", "rat", "spider"].includes(id);
  const large = [
    "lion",
    "horse",
    "cow",
    "deer",
    "bear",
    "cheetah",
    "wolf",
  ].includes(id);
  // The solids survey already includes player radius. Leave extra turning
  // room for the shoulders and haunches of larger species.
  const pad = large ? 0.82 : small ? 0.07 : 0.32;
  for (const size of [1, 0.75, 0.49]) {
    const rx = (small ? 0.55 : large ? 1.52 : 1) * size,
      rz = rx * 1.35;
    for (const z of [2.4, 1, 3.8, -1.7, -10.7, -14.5]) {
      for (const sign of [side, -side])
        for (const offset of [3.7, 2.4, 5.25, 6.6, 1.8]) {
          const x = sign * offset;
          if (
            reserved.some(
              (h) =>
                Math.abs(h.x - x) < h.rx + rx + pad + 0.5 &&
                Math.abs(h.z - z) < h.rz + rz + pad + 0.5,
            )
          )
            continue;
          let free = true;
          for (let a = -rx - pad; free && a <= rx + pad; a += 0.17)
            for (let b = -rz - pad; b <= rz + pad; b += 0.17)
              if (solids.blocked(x + a, z + b)) {
                free = false;
                break;
              }
          if (free) return { x, z, rx, rz, y: 0, aquatic: false };
        }
    }
  }
  return null;
}
