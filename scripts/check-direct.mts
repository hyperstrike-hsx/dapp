import {
  DirectBook,
  plan,
  titles,
  MAX_BYTES,
  whiteAuth,
  accessToken,
  type Batch,
} from "../cre/index-oracle/direct";
import genesis from "../config/index-genesis.json";
const mask = Number(process.argv[2] ?? 31);
const keys = {
  waxpeer: process.env.WAXPEER_API_KEY ?? "",
  marketcsgo: process.env.MARKETCSGO_API_KEY ?? "",
  whitePartner: process.env.WHITE_PARTNER_TOKEN,
};
const batches = plan(mask, keys);
const calls =
  batches.length + Number(batches.some((b) => b.id === "whitemarket"));
console.log(titles(mask).length, "unique items,", calls, "planned HTTP calls");
if (mask && (!keys.waxpeer || !keys.marketcsgo)) {
  console.warn(
    "Incomplete live check. Supply WAXPEER_API_KEY and MARKETCSGO_API_KEY privately.",
  );
  process.exitCode = 1;
}
const book = new DirectBook(Date.now());
async function request(
  { url, body }: { url: string; body?: string },
  headers: Record<string, string> = {},
) {
  const r = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          body,
        }
      : {}),
  });
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (!r.ok || bytes.length > MAX_BYTES) throw Error("HTTP status or size");
  return bytes;
}
async function check(batch: Batch) {
  try {
    const headers: Record<string, string> = {};
    if (batch.id === "whitemarket") {
      const token = accessToken(
        await request(whiteAuth, { "X-partner-token": keys.whitePartner! }),
      );
      if (!token) throw Error("partner access");
      headers.Authorization = "Bearer " + token;
    }
    const bytes = await request(batch, headers);
    const ok = book.accept(batch, bytes);
    console.log(
      batch.id,
      batch.names.length,
      bytes.length,
      ok ? "accepted" : "rejected",
    );
    if (!ok) process.exitCode = 1;
  } catch {
    console.error(batch.id, "request failed or exceeded size limit");
    process.exitCode = 1;
  }
}
await Promise.all(batches.map(check));
for (const [i, b] of genesis.baskets.entries()) {
  if (!(mask & (1 << i))) continue;
  const result = book.calculate({ ...b, constituentRoot: b.compositionRoot });
  console.log(
    b.ticker,
    result?.valueE8?.toString() ?? "UNAVAILABLE",
    result?.confidenceBps ?? 0,
  );
  if (!result || result.confidenceBps < 8500) process.exitCode = 1;
}
