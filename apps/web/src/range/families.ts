import type { RangeMapId } from "./mapList";

// The art, palette and drill reward share a stable map ID.
export const finishArtUrl = (id: RangeMapId) => `/finishes/${id}.webp`;
type Finish = [name: string, base: number, inlay: number, trim: number, sheen: number];
export const issue: Finish = ["Standard issue", 0x193442, 0x39b6aa, 0xecc17e, 0.37];
export const families: Record<RangeMapId, Finish> = {
  foundry: ["Molten core", 0x311e25, 0xff5414, 0xffce68, 0.28],
  courtyard: ["Lapis", 0x124b97, 0xe3f5fd, 0xe8a02c, 0.2],
  reactor: ["Half-life", 0x152635, 0xa0fe22, 0xe2ff91, 0.31],
  piazza: ["Rosso", 0x981e26, 0xffe6c6, 0xeba650, 0.19],
  rooftop: ["Afterglow", 0x32154e, 0xff429f, 0x33ebff, 0.21],
  metro: ["Third rail", 0x223342, 0xffbc22, 0xf5ebca, 0.44],
  docks: ["Riptide", 0x083c50, 0x34dacf, 0xe8f7ed, 0.25],
  hangar: ["Test pilot", 0xcedce8, 0x20447c, 0xfa4014, 0.3],
  bazaar: ["Saffron", 0x802652, 0xff981f, 0xffdea1, 0.35],
  outpost: ["Frostbite", 0xe2f1ff, 0x6da6cc, 0x173148, 0.48],
  yard: ["Oxide", 0x3e4835, 0xd97532, 0xc0ad76, 0.51],
  vault: ["Bullion", 0x17141c, 0xffc553, 0xffebad, 0.16],
  canal: ["Delft", 0xeee9df, 0x153787, 0x409bca, 0.18],
  ruin: ["Quetzal", 0x115342, 0xe6a741, 0x8fe6ac, 0.35],
  glasshouse: ["Orchid", 0x402368, 0xfa94f5, 0xadee71, 0.23],
  dam: ["Pressure", 0x254872, 0x7be6ff, 0xff7730, 0.34],
  cinema: ["Silver screen", 0x680e26, 0xe0b88b, 0xfff9ea, 0.22],
  office: ["Ticker tape", 0x0d292b, 0x39f38c, 0xff6863, 0.27],
  atoll:["Devil Ray",0x02384e,0x1ad9df,0xff6532,.22],
  hospital:["Flatline",0x012e2c,0xe72d38,0xc0f4db,.26],
  jungle:["Thăng Long",0x032b16,0xff8a15,0xffda73,.29],
  cathedral:["Seraphim",0x1c1552,0xf5dfb5,0xe29d35,.18],
  matsuri:["Kitsune",0x661016,0xff5532,0xffd489,.25],
  eclipse:["Event Horizon",0x0a1234,0x52eeff,0xe68aff,.17],
};
type Collection = { owned: RangeMapId[]; equipped: RangeMapId | null };
const key = "hyperstrike.range.finishes.v1";
function read(): Collection {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(data?.owned)) {
      if (data.owned.includes("catacombs")) data.owned.push("cathedral");
      if (data.equipped === "catacombs") data.equipped = "cathedral";
      const owned = Object.keys(families).filter((id) => data.owned.includes(id)) as RangeMapId[];
      return { owned, equipped: owned.includes(data.equipped) ? data.equipped : null };
    }
  } catch {
    /* A private session can still earn and equip finishes. */
  }
  return { owned: [], equipped: null };
}
let local = read();
let portable: RangeMapId[] = [];
let collection = local;
const listeners = new Set<() => void>();
export const getCollection = () => collection;
export function subscribeFinishes(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function publish(equipped: RangeMapId | null) {
  const owned = [...new Set([...local.owned, ...portable])];
  collection = { owned, equipped: equipped && owned.includes(equipped) ? equipped : null };
  listeners.forEach((fn) => fn());
}
// Wallet-only unlocks must leave the selector on disconnect, including
// after selecting or earning a different finish during the session.
export function setPortableFinishes(ids: RangeMapId[]) {
  portable = ids;
  publish(
    collection.equipped && (local.owned.includes(collection.equipped) || ids.includes(collection.equipped))
      ? collection.equipped
      : local.equipped,
  );
}
function save(next: Collection) {
  local = next;
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    /* session only */
  }
  publish(local.equipped);
}
export function selectFinish(id: RangeMapId | null) {
  if (id === null || local.owned.includes(id)) save({ ...local, equipped: id });
  else if (portable.includes(id)) publish(id);
}
export function earnFinish(id: RangeMapId) {
  const known = collection.owned.includes(id);
  save({ owned: local.owned.includes(id) ? local.owned : [...local.owned, id], equipped: id });
  return families[id][0].toUpperCase() + (known ? " EQUIPPED" : " UNLOCKED");
}

// Use the same order as the briefing, even after a wallet restores a subset.
export function finishOptions(owned: RangeMapId[]) {
  return [null, ...(Object.keys(families) as RangeMapId[]).filter((id) => owned.includes(id))];
}
export function cycleFinish(direction: 1 | -1) {
  const options = finishOptions(collection.owned);
  if (options.length > 1) {
    const next = (options.indexOf(collection.equipped) + direction + options.length) % options.length;
    selectFinish(options[next]);
  }
  return collection.equipped;
}
