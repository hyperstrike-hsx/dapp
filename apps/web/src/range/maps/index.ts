import { exterior } from "./exteriors";
import { buildRange } from "../environment";
import {
  createKit,
  type Kit,
  type RangeEnvironment,
  type RangeOptions,
} from "../kit";
import type { RangeMapId } from "../mapList";
import { dressVenue } from "./venue";

type Builder = (options: RangeOptions, kit: Kit) => RangeEnvironment;
export type BuildMap = (options: RangeOptions) => RangeEnvironment;

// Fetch the selected builder alongside its section pack. Assembly itself
// stays synchronous inside the scoped section and material caches.
const builders: Record<
  Exclude<RangeMapId, "foundry">,
  () => Promise<Builder>
> = {
  courtyard: async () => (await import("./courtyard")).buildCourtyard,
  reactor: async () => (await import("./reactor")).buildReactor,
  piazza: async () => (await import("./piazza")).buildPiazza,
  rooftop: async () => (await import("./rooftop")).buildRooftop,
  metro: async () => (await import("./metro")).buildMetro,
  docks: async () => (await import("./docks")).buildDocks,
  hangar: async () => (await import("./hangar")).buildHangar,
  bazaar: async () => (await import("./bazaar")).buildBazaar,
  outpost: async () => (await import("./outpost")).buildOutpost,
  yard: async () => (await import("./yard")).buildYard,
  vault: async () => (await import("./vault")).buildVault,
  canal: async () => (await import("./canal")).buildCanal,
  ruin: async () => (await import("./ruin")).buildRuin,
  glasshouse: async () => (await import("./glasshouse")).buildGlasshouse,
  dam: async () => (await import("./dam")).buildDam,
  cinema: async () => (await import("./cinema")).buildCinema,
  office: async () => (await import("./office")).buildOffice,
  atoll: async () => (await import("./expedition")).expedition("atoll"),
  hospital: async () => (await import("./expedition")).expedition("hospital"),
  jungle: async () => (await import("./expedition")).expedition("jungle"),
  eclipse: async () => (await import("./horizons")).observatory,
  matsuri: async () => (await import("./horizons")).shrine,
  cathedral: async () => (await import("./expedition")).expedition("cathedral"),
};

export async function loadMap(id: RangeMapId): Promise<BuildMap> {
  if (id === "foundry") return buildRange;
  const build = await builders[id]();
  return (options) => {
    const kit = createKit(options);
    const range = build(options, kit);
    dressVenue(id, kit, range, options.cue);
    if (id === "atoll")
      exterior(kit, options.loadingManager, "lagoon-club", range);
    return range;
  };
}
