import { exterior } from "./exteriors";
import { observatory, shrine } from "./horizons";
import {expedition} from "./expedition";
import { buildRange } from "../environment";
import { createKit, type Kit, type RangeEnvironment, type RangeOptions } from "../kit";
import type { RangeMapId } from "../mapList";
import { buildMetro } from "./metro";
import { buildDocks } from "./docks";
import { buildHangar } from "./hangar";
import { buildBazaar } from "./bazaar";
import { buildOutpost } from "./outpost";
import { buildCourtyard } from "./courtyard";
import { buildPiazza } from "./piazza";
import { buildReactor } from "./reactor";
import { buildRooftop } from "./rooftop";
import { buildYard } from "./yard";
import { buildVault } from "./vault";
import { buildCanal } from "./canal";
import { buildRuin } from "./ruin";
import { buildGlasshouse } from "./glasshouse";
import { buildDam } from "./dam";
import { buildCinema } from "./cinema";
import { buildOffice } from "./office";

import { dressVenue } from "./venue";

const BUILDERS: Record<Exclude<RangeMapId, "foundry">, (options: RangeOptions, kit: Kit) => RangeEnvironment> = {
  courtyard: buildCourtyard,
  reactor: buildReactor,
  piazza: buildPiazza,
  rooftop: buildRooftop,
  metro: buildMetro,
  docks: buildDocks,
  hangar: buildHangar,
  bazaar: buildBazaar,
  outpost: buildOutpost,
  yard: buildYard,
  vault: buildVault,
  canal: buildCanal,
  ruin: buildRuin,
  glasshouse: buildGlasshouse,
  dam: buildDam,
  cinema: buildCinema,
  office: buildOffice,
  atoll: expedition("atoll"),
  hospital: expedition("hospital"),
  jungle: expedition("jungle"),
  eclipse: observatory,
  matsuri: shrine,
  cathedral: expedition("cathedral"),
};

export function buildMap(id: RangeMapId, options: RangeOptions): RangeEnvironment {
  if (id === "foundry") return buildRange(options);
  const kit = createKit(options);
  const range = BUILDERS[id](options, kit);
  dressVenue(id, kit, range, options.cue);
  if(id==="atoll")exterior(kit,options.loadingManager,"lagoon-club",range);
  return range;
}
