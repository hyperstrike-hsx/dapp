import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import {
  publicPlan,
  PublicBook,
  parseFloatList,
  titles,
  venues,
  type Venue,
  type Reply,
} from "./public";
import candidate from "../../config/index-keyless.json";
const now = candidate.generatedAt * 1000;
const items = [
  ...new Map(
    candidate.baskets.flatMap((b) =>
      b.constituents.map((c) => [c.constituentId, c] as const),
    ),
  ).values(),
];
function fixture(drop: Venue[]) {
  const book = new PublicBook(31, now);
  const price = (id: Venue, i: number) => Number(items[i].venueBaseE8[id]);
  const encoder = new TextEncoder();
  const data = (body: unknown, compressed = false): Reply => ({
    status: 200,
    body: compressed
      ? gzipSync(JSON.stringify(body))
      : encoder.encode(JSON.stringify(body)),
    headers: { "last-modified": new Date(now).toUTCString() },
  });
  for (const q of publicPlan(31)) {
    if (drop.includes(q.id)) continue;
    if (q.id === "dmarket")
      book.receive(
        q,
        data({
          aggregatedPrices: items.map((c, i) => ({
            title: c.constituentId,
            offerBestPrice: {
              Currency: "USD",
              Amount: Math.round(price(q.id, i) / 1e6),
            },
            offerCount: 200,
          })),
        }),
      );
    if (q.id === "waxpeer")
      book.receive(
        q,
        data(
          {
            success: true,
            items: items.map((c, i) => ({
              name: c.constituentId,
              min: Math.round(price(q.id, i) / 1e5),
              count: 200,
            })),
          },
          true,
        ),
      );
    if (q.range === "bytes=0-243999") {
      const reply = data({
        success: true,
        currency: "USD",
        time: now / 1000,
        items: items.map((c, i) => ({
          market_hash_name: c.constituentId,
          volume: 200,
          price: (price(q.id, i) / 1e8).toFixed(3),
        })),
      });
      reply.status = 206;
      reply.headers = {
        "content-range": "bytes 0-" + (reply.body.length - 1) + "/300000",
        etag: '"sample"',
      };
      book.receive(q, reply);
    }
  }
  book.finish(
    drop.includes("csfloat")
      ? []
      : parseFloatList(
          31,
          data(
            items.map((c, i) => ({
              market_hash_name: c.constituentId,
              quantity: 200,
              min_price: Math.round(price("csfloat", i) / 1e6),
            })),
            true,
          ),
          now,
        ),
  );
  return candidate.baskets.map((b) =>
    book.calculate({ ...b, constituentRoot: b.compositionRoot }),
  );
}
test("every pinned item retains three independent bases after any single outage", () => {
  assert.equal(titles(31).length, 82);
  assert.deepEqual(publicPlan(0), []);
  for (let mask = 1; mask <= 31; mask++) {
    const plan = publicPlan(mask);
    assert.ok(plan.length <= 15);
    for (const name of titles(mask))
      assert.ok(plan.some((q) => q.search && name.includes(q.search)));
  }
  assert.ok(publicPlan(16).some((q) => q.range === "bytes=2050000-2293999"));
  for (const venue of venues) {
    for (const result of fixture([venue]))
      assert.ok(result && result.confidenceBps >= 8500);
    for (const other of venues)
      if (other !== venue) assert.ok(fixture([venue, other]).every((r) => !r));
  }
});
test("no mixing partial files across snapshots and no stale CSFloat quotes", () => {
  const book = new PublicBook(16, now);
  const q = publicPlan(16).find((q) => q.range)!;
  const first =
    '{"success":true,"currency":"USD","time":' + now / 1000 + ',"items":[';
  const second = JSON.stringify({
    market_hash_name: titles(16)[0],
    price: "3.000",
    volume: 100,
  });
  for (const [text, start, etag] of [
    [first, 0, '"first"'],
    [second, first.length, '"second"'],
  ] as const) {
    const body = new TextEncoder().encode(text);
    book.receive(q, {
      status: 206,
      body,
      headers: {
        "content-range":
          "bytes " + start + "-" + (start + body.length - 1) + "/700000",
        etag,
      },
    });
  }
  book.finish([]);
  assert.equal(book.coverage("marketcsgo").length, 0);
  assert.deepEqual(
    parseFloatList(
      16,
      {
        status: 200,
        body: gzipSync(
          JSON.stringify([
            { market_hash_name: titles(16)[0], min_price: 100, quantity: 1 },
          ]),
        ),
        headers: { "last-modified": new Date(now - 901000).toUTCString() },
      },
      now,
    ),
    [],
  );
});
