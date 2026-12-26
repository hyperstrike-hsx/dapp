export * from "@hyperstrike/market-types";
export const WAD = 10n ** 18n;
const ceil = (n: bigint, d: bigint) => (n + d - 1n) / d;
/** Integral evaluated once, rounding cost up. Supply/quantity/cost use 18 decimals. */
export function integratedCost(
  supply: bigint,
  quantity: bigint,
  min: bigint,
  max: bigint,
  target: bigint,
): bigint {
  if (supply < 0n || quantity <= 0n || target <= 0n || max < min || min < 0n)
    throw new Error("Invalid curve input");
  const end = supply + quantity;
  const a = supply < target ? supply : target,
    b = end < target ? end : target;
  const numerator =
    min * (b - a) * 3n * target * target +
    (max - min) * (b * b * b - a * a * a);
  return (
    ceil(numerator, 3n * target * target * WAD) +
    ceil(max * (end - b - (supply - a)), WAD)
  );
}
export function mintQuote(supply: bigint, quantity: bigint, hsxUsdE8: bigint) {
  if (hsxUsdE8 <= 0n) throw new Error("Safe HSX/USD reference required");
  const usdE18 = integratedCost(
    supply,
    quantity,
    20n * WAD,
    100n * WAD,
    10_000n * WAD,
  );
  return {
    hsxIn: ceil(usdE18 * 100_000_000n, hsxUsdE8),
    hypeIn: integratedCost(supply, quantity, WAD / 2n, 3n * WAD, 10_000n * WAD),
    usdE18,
  };
}
export const finishFeeTiers = [
  { minimum: 0, bps: 20n },
  { minimum: 1, bps: 19n },
  { minimum: 3, bps: 18n },
  { minimum: 6, bps: 16n },
  { minimum: 10, bps: 14n },
  { minimum: 14, bps: 12n },
  { minimum: 18, bps: 10n },
] as const;
export const baseFeeBps = finishFeeTiers[0].bps;

export function finishFee(families: number) {
  if (!Number.isInteger(families) || families < 0 || families > 22)
    throw Error("Invalid finish count");
  const index = finishFeeTiers.findIndex((tier) => tier.minimum > families);
  const { bps } = finishFeeTiers[(index < 0 ? finishFeeTiers.length : index) - 1];
  return {
    bps,
    discount: Number(((baseFeeBps - bps) * 100n) / baseFeeBps),
    next: index < 0 ? null : finishFeeTiers[index],
  };
}

export const tradingFee = (basis: bigint, bps: bigint = baseFeeBps) =>
  ceil(basis * bps, 10_000n);

export const marketQuoteAbi = [
  "function quoteFor(address,bool,uint8,uint256) view returns(uint256,uint256,uint256,uint256,uint256,bool)",
  "function quoteBuy(uint8,uint256) view returns(uint256,uint256,uint256)",
  "function quoteSell(uint8,uint256) view returns(uint256,uint256,uint256)",
];

// A missing selector on an older immutable market can use the original ABI.
// Never treat a network error or a failed ownership check as a successful quote.
export async function readWalletQuote(
  isBuy: boolean,
  amount: bigint,
  read: () => Promise<[bigint, bigint, bigint, bigint, bigint, boolean]>,
  legacy: () => Promise<[bigint, bigint, bigint]>,
) {
  const [output, backing, fee, feeBps, count, enabled] = await read().catch(
    async (error) => {
      if (error?.code !== "CALL_EXCEPTION" || error.data !== "0x") throw error;
      const [out, base, paid] = await legacy();
      return [out, base, paid, baseFeeBps, 0n, false] as const;
    },
  );
  const families = Number(count);
  const basis = isBuy ? amount : backing;
  if (
    (!enabled && count !== 0n) ||
    feeBps !== finishFee(families).bps ||
    fee !== tradingFee(basis, feeBps) ||
    (isBuy ? backing : output) + fee !== basis
  ) throw Error("Market fee does not match the reviewed schedule");
  return { output, backing, fee, feeBps, families, enabled, feeSaved: tradingFee(basis) - fee };
}

// Complete-set collateral enters BOTH reserves before the selected side is paid out.
export function quoteBuy(
  yes: bigint,
  no: bigint,
  side: "YES" | "NO",
  gross: bigint,
  feeBps: bigint = baseFeeBps,
) {
  if (yes <= 0n || no <= 0n || gross <= 0n)
    throw new Error("Insufficient liquidity");
  const fee = tradingFee(gross, feeBps),
    net = gross - fee;
  const own = side === "YES" ? yes : no,
    other = side === "YES" ? no : yes;
  const remaining = ceil(own * other, other + net),
    tokens = own + net - remaining;
  if (tokens <= 0n) throw new Error("Zero output");
  return {
    tokens,
    fee,
    net,
    yes: side === "YES" ? remaining : yes + net,
    no: side === "NO" ? remaining : no + net,
  };
}
export function quoteSell(
  yes: bigint,
  no: bigint,
  side: "YES" | "NO",
  tokens: bigint,
  feeBps: bigint = baseFeeBps,
) {
  if (yes <= 0n || no <= 0n || tokens <= 0n)
    throw new Error("Insufficient liquidity");
  const own = side === "YES" ? yes : no,
    other = side === "YES" ? no : yes,
    k = own * other;
  let lo = 0n,
    hi = (own + tokens < other ? own + tokens : other) - 1n;
  while (lo < hi) {
    const m = (lo + hi + 1n) / 2n;
    if ((own + tokens - m) * (other - m) >= k) lo = m;
    else hi = m - 1n;
  }
  const fee = tradingFee(lo, feeBps),
    collateral = lo - fee;
  if (collateral <= 0n) throw new Error("Zero output");
  return {
    collateral,
    fee,
    merged: lo,
    yes: side === "YES" ? own + tokens - lo : other - lo,
    no: side === "NO" ? own + tokens - lo : other - lo,
  };
}
