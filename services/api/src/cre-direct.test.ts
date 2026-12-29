import { describe, it, expect } from "vitest";
import {
  DirectBook,
  plan,
  titles,
  MAX_BYTES,
  type Batch,
} from "../../../cre/index-oracle/direct";
import genesis from "../../../config/index-genesis.json";
const keys = { waxpeer: "example", marketcsgo: "example" };
const items = new Map(
  genesis.baskets.flatMap((b) =>
    b.constituents.map((c) => [c.constituentId, c] as const),
  ),
);
const encode = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value));
function fixture({ names, id }: Batch) {
  const price = (name: string) =>
    Number((items.get(name)!.venueBaseE8 as Record<string, string>)[id] ?? 0);
  if (id === "dmarket")
    return encode({
      aggregatedPrices: names.map((title) => ({
        title,
        offerCount: 200,
        offerBestPrice: {
          Currency: "USD",
          Amount: Math.round(price(title) / 1e6),
        },
      })),
    });
  return encode({
    currency: "USD",
    success: true,
    data: Object.fromEntries(
      names.map((name) => {
        const rows = Array.from({ length: 50 }, (_, i) => ({
          price: Math.round(price(name) / 1e5) + i,
          id: i + 1,
          item_id: i + 1,
          name,
        }));
        return [name, id === "waxpeer" ? { listings: rows } : rows];
      }),
    ),
  });
}
describe("CRE exact-name settlement", () => {
  it("partitions every active subset once per venue within the request budget", () => {
    expect(plan(0, keys)).toEqual([]);
    expect(titles(31)).toHaveLength(82);
    expect(plan(4, keys)).toHaveLength(3);
    for (let mask = 1; mask <= 31; mask++) {
      const requests = plan(mask, keys);
      expect(requests.length).toBeLessThanOrEqual(15);
      for (const id of ["dmarket", "waxpeer", "marketcsgo"]) {
        const batches = requests.filter((r) => r.id === id);
        expect(batches.flatMap((r) => r.names).sort()).toEqual(
          titles(mask).sort(),
        );
        for (const b of batches) {
          const sent = b.body ? JSON.parse(b.body) : null;
          expect(
            id === "dmarket"
              ? sent.filter.titles
              : id === "waxpeer"
                ? sent.name
                : new URL(b.url).searchParams.getAll("list_hash_name[]"),
          ).toEqual(b.names);
          if (id !== "dmarket") expect(b.names.length).toBeLessThanOrEqual(12);
        }
      }
    }
  });
  it("combines disjoint batches, checks roots and quorum and rejects oversized and non-USD input", () => {
    const book = new DirectBook(genesis.generatedAt * 1000);
    const batches = plan(31, keys);
    for (const b of batches.filter((b) => b.id !== "waxpeer"))
      expect(book.accept(b, fixture(b))).toBe(true);
    const expected = genesis.baskets.map((b) => ({
      ...b,
      constituentRoot: b.compositionRoot,
    }));
    for (const b of expected) expect(book.calculate(b)).toBeNull();
    expect(book.accept(batches[1], new Uint8Array(MAX_BYTES + 1))).toBe(false);
    expect(
      book.accept(
        batches[1],
        encode({ success: true, currency: "EUR", data: {} }),
      ),
    ).toBe(false);
    for (const b of batches.filter((b) => b.id === "waxpeer"))
      expect(book.accept(b, fixture(b))).toBe(true);
    for (const b of expected) {
      const result = book.calculate(b);
      expect(result?.confidenceBps, b.ticker).toBeGreaterThanOrEqual(8500);
      expect(
        Math.abs(Number(result!.valueE8! - BigInt(b.divisorE8))) /
          Number(b.divisorE8),
      ).toBeLessThan(0.001);
      expect(book.calculate({ ...b, constituentRoot: "invalid" })).toBeNull();
    }
  });
});

describe("all five indexes expiring with White.Market", () => {
  const four = { ...keys, whitePartner: "example" };
  const requests = plan(31, four);
  const white = requests.find((b) => b.id === "whitemarket")!;
  const edges = white.names.map((name) => ({
    node: {
      item: { nameHash: name },
      price: {
        value: (
          Number(
            (items.get(name)!.venueBaseE8 as Record<string, string>)
              .whitemarket,
          ) / 1e8
        ).toFixed(8),
        currency: "USD",
      },
    },
  }));
  const payload = (edges: unknown[], hasNextPage = false) =>
    encode({ data: { market_list: { edges, pageInfo: { hasNextPage } } } });
  it("counts authentication against the HTTP budget, with zero requests for idle days", () => {
    expect(plan(0, four)).toEqual([]);
    expect(requests.length + 1).toBe(15);
    expect(white.names).toHaveLength(62);
    expect(plan(16, four).some((b) => b.id === "whitemarket")).toBe(false);
    for (let mask = 1; mask <= 31; mask++) {
      const batches = plan(mask, four);
      expect(
        batches.length + Number(batches.some((b) => b.id === "whitemarket")),
      ).toBeLessThanOrEqual(15);
      for (const id of ["dmarket", "waxpeer", "marketcsgo"]) {
        expect(
          batches
            .filter((b) => b.id === id)
            .flatMap((b) => b.names)
            .sort(),
        ).toEqual(titles(mask).sort());
      }
    }
  });
  it("calculates every due basket and rejects partial, denied or duplicate partner results", () => {
    const book = new DirectBook(genesis.generatedAt * 1000);
    expect(
      book.accept(
        white,
        encode({ extensions: { warnings: [{ message: "Access denied" }] } }),
      ),
    ).toBe(false);
    expect(book.accept(white, payload(edges, true))).toBe(false);
    expect(book.accept(white, payload([...edges, edges[0]]))).toBe(false);
    expect(book.accept(white, payload(edges))).toBe(true);
    for (const batch of requests.filter((b) => b !== white))
      expect(book.accept(batch, fixture(batch))).toBe(true);
    for (const b of genesis.baskets)
      expect(
        book.calculate({ ...b, constituentRoot: b.compositionRoot })
          ?.confidenceBps,
        b.ticker,
      ).toBeGreaterThanOrEqual(8500);
  });
  it("never substitutes a partner vote for missing case data", () => {
    const book = new DirectBook(genesis.generatedAt * 1000);
    book.accept(white, payload(edges));
    for (const b of requests.filter(
      (b) => b.id === "marketcsgo" || b.id === "dmarket",
    ))
      book.accept(b, fixture(b));
    const [cs50, knife, gloves, blue, cases] = genesis.baskets.map((b) =>
      book.calculate({ ...b, constituentRoot: b.compositionRoot }),
    );
    expect(cases).toBeNull();
    expect(cs50).toBeNull();
    for (const b of [knife, gloves, blue])
      expect(b?.confidenceBps).toBeGreaterThanOrEqual(8500);
  });
});
