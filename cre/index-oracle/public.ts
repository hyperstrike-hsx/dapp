import { gunzipSync } from "fflate";
import candidate from "../../config/index-keyless.json";
import { DirectBook, titles as select, MAX_BYTES } from "./direct";

export const titles = (mask: number) => select(mask, candidate);
export type Venue = "dmarket" | "csfloat" | "marketcsgo" | "waxpeer";
export type Quote = { name: string; ask: string; count: number; at: number };
export type Query = {
  id: Venue;
  url: string;
  range?: string;
  body?: string;
  search?: string;
};
export type Reply = {
  status: number;
  body: Uint8Array;
  headers: Record<string, string>;
};
export const floatRequest: Query = {
  id: "csfloat",
  url: "https://csfloat.com/api/v1/listings/price-list",
};
export const venues: Venue[] = ["dmarket", "marketcsgo", "waxpeer", "csfloat"];

// Byte windows are hints, never price identifiers. Overlap the edges and only
// admit complete USD rows matching an exact constituent and one snapshot ETag.
export function publicPlan(mask: number): Query[] {
  const names = titles(mask);
  if (!names.length) return [];
  const dm = {
    url: "https://api.dmarket.com/marketplace-api/v1/aggregated-prices",
    body: JSON.stringify({
      filter: { game: "a8db", titles: names },
      limit: "1000",
      cursor: "",
    }),
  };
  const queries: Query[] = [{ id: "dmarket", url: dm.url, body: dm.body }];
  const searches = new Set(
    names.map(
      (n) =>
        n.match(/\(([^()]+)\)$/)?.[1] ??
        (n.startsWith("★") ? n.slice(2) : "Case"),
    ),
  );
  for (const search of searches)
    queries.push({
      id: "waxpeer",
      search,
      url:
        "https://api.waxpeer.com/v1/prices?game=csgo&minified=0&search=" +
        encodeURIComponent(search),
    });
  const windows = ["0-243999"];
  if (names.some((n) => !n.startsWith("★")))
    windows.push("218000-461999", "457000-700999", "890000-1133999");
  if (
    names.some(
      (n) =>
        n.startsWith("★") ||
        n.startsWith("USP-S") ||
        n.startsWith("Winter Offensive"),
    )
  )
    windows.push("2050000-2293999");
  if (names.some((n) => n.startsWith("★"))) windows.push("-244000");
  for (const range of windows)
    queries.push({
      id: "marketcsgo",
      url: "https://market.csgo.com/api/v2/prices/USD.json",
      range: "bytes=" + range,
    });
  if (queries.length > 15) throw Error("Public request budget exceeded");
  return queries;
}
export function headers(q: Query): Record<string, string> {
  if (q.range) return { Range: q.range, "Accept-Encoding": "identity" };
  if (q.body) return { "Content-Type": "application/json" };
  return { "Accept-Encoding": "gzip" };
}
function decode(q: Query, b: Uint8Array) {
  if (!b.length || b.length > (q.id === "csfloat" ? 490000 : MAX_BYTES))
    throw Error("response size");
  if (b[0] === 31 && b[1] === 139) {
    const size = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(
      b.length - 4,
      true,
    );
    if (!size || size > 4000000) throw Error("decoded size");
    const raw = gunzipSync(b, { out: new Uint8Array(size) });
    if (raw.length !== size) throw Error("truncated");
    return new TextDecoder().decode(raw);
  }
  return new TextDecoder().decode(b);
}
function positive(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0;
}
function fresh(at: number, now: number) {
  return Number.isSafeInteger(at) && at >= now - 900000 && at <= now + 60000;
}
export function parseFloatList(mask: number, r: Reply, now: number): Quote[] {
  if (r.status !== 200) return [];
  const at = Date.parse(r.headers["last-modified"] ?? "");
  if (!fresh(at, now)) return [];
  const wanted = new Set(titles(mask)),
    out: Quote[] = [];
  for (const row of JSON.parse(decode(floatRequest, r.body))) {
    if (
      wanted.has(row.market_hash_name) &&
      positive(row.min_price) &&
      positive(row.quantity)
    )
      out.push({
        name: row.market_hash_name,
        ask: String(BigInt(row.min_price) * 1000000n),
        count: row.quantity,
        at: Math.min(at, now),
      });
  }
  return out;
}
export class PublicBook extends DirectBook {
  private parts = new Map<string, Map<string, Quote>>();
  private times = new Map<string, number>();
  private wanted: Set<string>;
  constructor(
    mask: number,
    private timestamp: number,
  ) {
    super(timestamp, candidate);
    this.wanted = new Set(titles(mask));
  }
  receive(q: Query, r: Reply) {
    if (q.id === "dmarket") {
      if (r.status === 200)
        this.accept({ ...q, id: "dmarket", names: [...this.wanted] }, r.body);
      return;
    }
    if (q.id === "waxpeer") {
      if (r.status !== 200) return;
      const data = JSON.parse(decode(q, r.body));
      const age = Number(r.headers.age ?? 0);
      if (
        data.success !== true ||
        !Array.isArray(data.items) ||
        !Number.isSafeInteger(age) ||
        age < 0 ||
        age > 900
      )
        return;
      const rows: Quote[] = [];
      for (const row of data.items)
        if (
          this.wanted.has(row.name) &&
          row.name.includes(q.search!) &&
          positive(row.min) &&
          positive(row.count)
        ) {
          rows.push({
            name: row.name,
            ask: String(BigInt(row.min) * 100000n),
            count: row.count,
            at: this.timestamp - age * 1000,
          });
        }
      this.addQuotes("waxpeer", rows);
      return;
    }
    if (q.id !== "marketcsgo" || r.status !== 206) return;
    const tag = r.headers.etag,
      range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(
        r.headers["content-range"] ?? "",
      );
    if (
      !tag ||
      tag.startsWith("W/") ||
      !range ||
      +range[2] - Number(range[1]) + 1 !== r.body.length
    )
      return;
    const key = tag + ":" + range[3],
      text = decode(q, r.body);
    if (range[1] === "0") {
      const head = JSON.parse(
        text.slice(0, text.indexOf('"items":')) + '"items":[]}',
      );
      if (
        head.success !== true ||
        head.currency !== "USD" ||
        !fresh(head.time * 1000, this.timestamp)
      )
        return;
      this.times.set(key, Math.min(this.timestamp, head.time * 1000));
    }
    const rows = this.parts.get(key) ?? new Map<string, Quote>();
    for (const match of text.matchAll(
      /\{"market_hash_name"\s*:\s*"(?:[^"\\]|\\.)*"[^{}]*\}/g,
    )) {
      const row = JSON.parse(match[0]),
        name = row.market_hash_name;
      if (
        !this.wanted.has(name) ||
        !positive(row.volume) ||
        !/^\d{1,10}(?:\.\d{1,3})?$/.test(row.price)
      )
        continue;
      const [whole, fraction = ""] = String(row.price).split(".");
      const ask = BigInt(whole) * 100000000n + BigInt(fraction.padEnd(8, "0"));
      if (ask)
        rows.set(name, { name, ask: String(ask), count: row.volume, at: 0 });
    }
    this.parts.set(key, rows);
  }
  finish(float: Quote[]) {
    for (const [key, at] of this.times) {
      this.addQuotes(
        "marketcsgo",
        [...(this.parts.get(key)?.values() ?? [])].map((r) => ({ ...r, at })),
      );
    }
    this.addQuotes(
      "csfloat",
      float.filter(
        (q) => this.wanted.has(q.name) && fresh(q.at, this.timestamp),
      ),
    );
  }
}
