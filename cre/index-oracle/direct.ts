import {
  ASK_REFERENCE_POLICY,
  calculateIndex,
  referencePrice,
  type VenueObservation,
} from "../../packages/index-core/src/index";
import genesis from "../../config/index-genesis.json";
import type { Expected } from "./aggregate";

// The workflow artifact commits its own basket data. A registry mismatch never falls back to a web price.
export const MAX_BYTES = 245000;
export type Credentials = {
  waxpeer: string;
  marketcsgo: string;
  whitePartner?: string;
};
export type Batch = {
  id: "dmarket" | "waxpeer" | "marketcsgo" | "whitemarket";
  names: string[];
  url: string;
  body?: string;
};
type Baskets = {
  baskets: {
    indexId: string;
    versionId: string;
    compositionRoot: string;
    divisorE8: string;
    constituents: {
      constituentId: string;
      weightE18: string;
      basePriceE8: string;
      venueBaseE8: Record<string, string | undefined>;
    }[];
  }[];
};
export function titles(mask: number, source: Baskets = genesis) {
  if (!Number.isInteger(mask) || mask < 0 || mask > 31)
    throw Error("invalid basket mask");
  return [
    ...new Set(
      source.baskets.flatMap((b, i) =>
        mask & (1 << i) ? b.constituents.map((c) => c.constituentId) : [],
      ),
    ),
  ];
}

const WHITE_URL = "https://api.white.market/graphql/partner";
const whiteNames = new Set(
  genesis.baskets.flatMap((b) =>
    b.constituents
      .filter((c) => "whitemarket" in c.venueBaseE8)
      .map((c) => c.constituentId),
  ),
);
export const whiteAuth = {
  url: WHITE_URL,
  body: JSON.stringify({ query: "mutation {auth_token {accessToken}}" }),
};
export function accessToken(bytes: Uint8Array): string {
  if (bytes.length > MAX_BYTES) return "";
  const result = JSON.parse(new TextDecoder().decode(bytes));
  const token = result?.data?.auth_token?.accessToken;
  return !result.errors &&
    typeof token === "string" &&
    /^[A-Za-z0-9._~-]+$/.test(token)
    ? token
    : "";
}
export function whiteTitles(mask: number) {
  return titles(mask).filter((n) => whiteNames.has(n));
}

// Spread high-volume cases over the batches instead of clustering them at the end.
export function plan(mask: number, keys: Credentials): Batch[] {
  const names = titles(mask);
  if (!names.length) return [];
  const white = keys.whitePartner ? whiteTitles(mask) : [];
  // Reserve two HTTP operations for partner authentication and a field-limited query.
  const count = Math.ceil(
    names.length / (white.length && names.length > 72 ? 14 : 12),
  );
  if (1 + 2 * count + (white.length ? 2 : 0) > 15)
    throw Error("basket exceeds HTTP budget");
  const batches: Batch[] = [
    {
      id: "dmarket",
      names,
      url: "https://api.dmarket.com/marketplace-api/v1/aggregated-prices",
      body: JSON.stringify({
        filter: { game: "a8db", titles: names },
        limit: "1000",
        cursor: "",
      }),
    },
  ];
  for (let i = 0; i < count; i++) {
    const group = names.filter((_, j) => j % count === i);
    if (keys.marketcsgo)
      batches.push({
        id: "marketcsgo",
        names: group,
        url:
          "https://market.csgo.com/api/v2/search-list-items-by-hash-name-all?key=" +
          encodeURIComponent(keys.marketcsgo) +
          "&with_alfaskins=0" +
          group
            .map((n) => "&list_hash_name[]=" + encodeURIComponent(n))
            .join(""),
      });
    if (keys.waxpeer)
      batches.push({
        id: "waxpeer",
        names: group,
        url:
          "https://api.waxpeer.com/v1/mass-info?game=csgo&api=" +
          encodeURIComponent(keys.waxpeer),
        body: JSON.stringify({ name: group, sell: 1 }),
      });
  }
  if (white.length)
    batches.push({
      id: "whitemarket",
      names: white,
      url: WHITE_URL,
      body: JSON.stringify({
        query: `query {market_list(search:{appId:CSGO,namesHash:${JSON.stringify(white)},distinctValues:true,sort:{field:PRICE,type:ASC}},forwardPagination:{first:100}){pageInfo{hasNextPage} edges{node{price{currency value} item{nameHash}}}}}`,
      }),
    });
  return batches;
}
type Row = Record<string, unknown>;
const numberOf = (n: unknown) =>
  typeof n === "number" || (typeof n === "string" && /^\d+$/.test(n))
    ? Number(n)
    : 0;
const integer = (n: unknown) =>
  Number.isSafeInteger(numberOf(n)) && numberOf(n) > 0
    ? BigInt(numberOf(n))
    : 0n;
const cents = (p: unknown) =>
  (p as Row)?.Currency === "USD" ? integer((p as Row).Amount) * 1000000n : 0n;

export class DirectBook {
  private quotes = new Map<string, Map<string, VenueObservation>>();
  constructor(
    private now: number,
    private source: Baskets = genesis,
  ) {}
  accept(batch: Batch, bytes: Uint8Array) {
    if (!bytes.length || bytes.length > MAX_BYTES) return false;
    const data = JSON.parse(new TextDecoder().decode(bytes));
    const { id, names } = batch;
    const selected = this.quotes.get(id) ?? new Map<string, VenueObservation>();
    if (id === "whitemarket") {
      const list = data?.data?.market_list;
      if (
        data.errors ||
        data.extensions?.warnings?.length ||
        list?.pageInfo?.hasNextPage !== false ||
        !Array.isArray(list.edges)
      )
        return false;
      const quotes = new Map<string, VenueObservation>();
      for (const edge of list.edges) {
        const { item, price } = edge?.node ?? {};
        const name = item?.nameHash;
        if (
          !names.includes(name) ||
          price?.currency !== "USD" ||
          typeof price.value !== "string"
        )
          continue;
        const parts = /^(\d{1,10})(?:\.(\d{1,8}))?$/.exec(price.value);
        if (!parts) continue;
        const askE8 =
          BigInt(parts[1]) * 100000000n +
          BigInt((parts[2] ?? "").padEnd(8, "0"));
        if (!askE8 || quotes.has(name)) return false;
        // A distinct result proves one listing only. Never infer the export's total depth.
        quotes.set(name, {
          constituentId: name,
          providerId: id,
          receivedAtMs: this.now,
          observedAtMs: this.now,
          askE8,
          askDepthUsdE8: askE8,
          rawPayloadHash: "0x",
        });
      }
      this.quotes.set(id, quotes);
      return quotes.size > 0;
    }
    if (id === "dmarket") {
      if (!Array.isArray(data.aggregatedPrices)) return false;
      const seen = new Set<string>();
      for (const row of data.aggregatedPrices) {
        const name = row?.title;
        if (!names.includes(name)) continue;
        if (seen.has(name)) {
          selected.delete(name);
          continue;
        }
        seen.add(name);
        const price = cents(row.offerBestPrice),
          depth = integer(row.offerCount);
        if (!price || !depth) continue;
        selected.set(name, {
          constituentId: name,
          providerId: id,
          receivedAtMs: this.now,
          observedAtMs: this.now,
          askE8: price,
          askDepthUsdE8: price * depth,
          bidE8: integer(row.orderCount)
            ? cents(row.orderBestPrice) || undefined
            : undefined,
          rawPayloadHash: "0x",
        });
      }
      this.quotes.set(id, selected);
      return selected.size > 0;
    }
    if (
      data.success !== true ||
      !data.data ||
      (id === "marketcsgo" && data.currency !== "USD")
    )
      return false;
    const before = selected.size;
    for (const name of names) {
      const rows =
        id === "waxpeer" ? data.data[name]?.listings : data.data[name];
      if (!Array.isArray(rows) || rows.length > 50) continue;
      const seen = new Set<bigint>();
      let min = 0n;
      for (const row of rows) {
        if (
          !row ||
          row.unlock_at ||
          row.source === "ALFASKIN" ||
          (row.name != null && row.name !== name) ||
          (row.market_hash_name != null && row.market_hash_name !== name)
        )
          continue;
        const key = integer(id === "waxpeer" ? row.item_id : row.id);
        const price = integer(row.price) * 100000n; // USD thousandths
        if (!key || !price || seen.has(key)) continue;
        seen.add(key);
        if (!min || price < min) min = price;
      }
      if (min)
        selected.set(name, {
          constituentId: name,
          providerId: id,
          receivedAtMs: this.now,
          observedAtMs: this.now,
          askE8: min,
          askDepthUsdE8: min * BigInt(seen.size),
          rawPayloadHash: "0x",
        });
    }
    this.quotes.set(id, selected);
    return selected.size > before;
  }
  protected addQuotes(
    id: string,
    rows: { name: string; ask: string; count: number; at: number }[],
  ) {
    const selected = this.quotes.get(id) ?? new Map<string, VenueObservation>();
    for (const { name, ask, count, at } of rows) {
      const askE8 = BigInt(ask);
      selected.set(name, {
        constituentId: name,
        providerId: id,
        receivedAtMs: this.now,
        observedAtMs: at,
        askE8,
        askDepthUsdE8: askE8 * BigInt(count),
        rawPayloadHash: "0x",
      });
    }
    this.quotes.set(id, selected);
  }
  coverage(id: string) {
    return [...(this.quotes.get(id)?.keys() ?? [])];
  }
  calculate(expected: Expected) {
    const b = this.source.baskets.find(
      (b) =>
        b.indexId === expected.indexId &&
        b.versionId === expected.versionId &&
        b.compositionRoot === expected.constituentRoot,
    );
    if (!b) return null;
    const items = b.constituents.map((c) => {
      const base = BigInt(c.basePriceE8);
      const quotes = Object.entries(c.venueBaseE8)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .flatMap(([venue, start]) => {
          const q = this.quotes.get(venue)?.get(c.constituentId);
          if (!q || !start) return [];
          const bid = q.bidE8;
          return [
            {
              ...q,
              askE8: (q.askE8! * base) / BigInt(start),
              bidE8: bid ? (bid * base) / BigInt(start) : undefined,
            },
          ];
        });
      return {
        constituentId: c.constituentId,
        weightE18: BigInt(c.weightE18),
        basePriceE8: base,
        hrp: referencePrice(
          c.constituentId,
          quotes,
          this.now,
          ASK_REFERENCE_POLICY,
        ),
      };
    });
    const result = calculateIndex(items, BigInt(b.divisorE8));
    return result.status === "UNSAFE" || !result.valueE8 ? null : result;
  }
}
