/**
 * The HSX/USD reference that STRIKE minting is priced on, as the DON computes
 * it. Pure and integer-only, like aggregate.ts: no SDK, no clock, no I/O, so it
 * runs identically in the CRE WASM runtime and in the unit tests.
 */
const Q192 = 1n << 192n;
const MAX_VALUE = (1n << 192n) - 1n;

/**
 * HYPE/USD with 8 decimals from Hyperliquid's `allMids` answer, parsed from the
 * decimal string exactly (no floating point; digits past the eighth are dropped).
 */
export function hypeMidE8(text: string, coin = "HYPE"): bigint {
  const mids = JSON.parse(text) as Record<string, unknown> | null;
  const mid = mids?.[coin];
  if (typeof mid !== "string") throw Error(`No ${coin} mid`);
  const m = /^(\d{1,12})(?:\.(\d{1,18}))?$/.exec(mid);
  if (!m) throw Error(`Malformed ${coin} mid`);
  const value =
    BigInt(m[1]) * 100_000_000n + BigInt((m[2] ?? "").padEnd(8, "0").slice(0, 8));
  if (value <= 0n) throw Error(`Zero ${coin} mid`);
  return value;
}

/**
 * HSX/USD with 8 decimals from the HSX/WHYPE pool's sqrtPriceX96 and HYPE/USD.
 * token0 is WHYPE and token1 HSX, both 18 decimals (the deployment preflight
 * enforces the order), so sqrtP² / 2^192 is HSX per HYPE and one HSX is worth
 * HYPE × 2^192 / sqrtP². Rounded down.
 */
export function hsxUsdE8(sqrtPriceX96: bigint, hypeUsdE8: bigint): bigint {
  if (sqrtPriceX96 <= 0n || hypeUsdE8 <= 0n) throw Error("No price");
  const value = (hypeUsdE8 * Q192) / (sqrtPriceX96 * sqrtPriceX96);
  if (value <= 0n || value > MAX_VALUE) throw Error("HSX price out of range");
  return value;
}
