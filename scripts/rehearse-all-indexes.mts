// Local diagnostic only. Public exports are too large for CRE. Replay their selected
// prices in compact fixtures to exercise the planner and pricing policy without keys.
import { VENUES, type VenueSnapshot } from "../services/api/src/venues";
import {
  DirectBook,
  plan,
  titles,
  MAX_BYTES,
  type Batch,
} from "../cre/index-oracle/direct";
import genesis from "../config/index-genesis.json";
const mask = 31,
  names = titles(mask);
const snapshots = new Map<string, VenueSnapshot>();
await Promise.all(
  VENUES.filter((v) =>
    ["dmarket", "waxpeer", "marketcsgo", "whitemarket"].includes(v.id),
  ).map(async (v) => {
    try {
      const snap = await v.read(names, fetch, Date.now);
      if (Array.isArray(snap)) throw Error("unexpected relay");
      snapshots.set(v.id, snap);
      console.log("Public source", v.id, snap.rows.size, "of", names.length);
    } catch {
      console.error("Unavailable", v.id);
      process.exitCode = 1;
    }
  }),
);
function replay({ id, names }: Batch) {
  const source = snapshots.get(id);
  const rows = names.flatMap((name) => {
    const row = source?.rows.get(name);
    if (
      !row ||
      Date.now() - (row.observedAtMs ?? source!.receivedAtMs) > 900000
    )
      return [];
    return [{ name, price: row.askE8, count: row.askCount }];
  });
  const body =
    id === "whitemarket"
      ? {
          data: {
            market_list: {
              pageInfo: { hasNextPage: false },
              edges: rows.map((r) => ({
                node: {
                  item: { nameHash: r.name },
                  price: {
                    value: (Number(r.price) / 1e8).toFixed(8),
                    currency: "USD",
                  },
                },
              })),
            },
          },
        }
      : id === "dmarket"
        ? {
            aggregatedPrices: rows.map((r) => ({
              title: r.name,
              offerBestPrice: {
                Currency: "USD",
                Amount: String(r.price / 1000000n),
              },
              offerCount: r.count,
            })),
          }
        : {
            success: true,
            currency: "USD",
            data: Object.fromEntries(
              rows.map((r) => {
                // Synthetic listing IDs and repeated minimum simulate the observed depth cap.
                const listings = Array.from(
                  { length: Math.min(r.count, 50) },
                  (_, i) => ({
                    id: i + 1,
                    item_id: i + 1,
                    name: r.name,
                    price: Number(r.price / 100000n),
                  }),
                );
                return [r.name, id === "waxpeer" ? { listings } : listings];
              }),
            ),
          };
  return new TextEncoder().encode(JSON.stringify(body));
}
for (const whitePartner of ["", "fixture"]) {
  const batches = plan(mask, {
    marketcsgo: "fixture",
    waxpeer: "fixture",
    whitePartner,
  });
  const book = new DirectBook(Date.now());
  const calls = batches.length + Number(!!whitePartner);
  if (calls > 15) throw Error("HTTP budget");
  console.log(
    "Public-price replay only,",
    calls,
    "planned calls,",
    whitePartner ? "four" : "three",
    "venues",
  );
  for (const batch of batches) {
    const data = replay(batch);
    if (data.length > MAX_BYTES || !book.accept(batch, data)) {
      console.warn("Missing fixture", batch.id);
      process.exitCode = 1;
    }
  }
  for (const b of genesis.baskets) {
    const result = book.calculate({ ...b, constituentRoot: b.compositionRoot });
    console.log(
      b.ticker,
      result?.valueE8 ? Number(result.valueE8) / 1e8 : "UNAVAILABLE",
      result?.confidenceBps ?? 0,
    );
    if (!result || result.confidenceBps < 8500) process.exitCode = 1;
  }
}
