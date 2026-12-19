import { describe, expect, it } from "vitest";
import { hsxUsdE8, hypeMidE8 } from "../../../cre/index-oracle/hsx";

describe("HSX reference computed by the CRE workflow", () => {
  it("reads the HYPE mid exactly, without floating point", () => {
    expect(hypeMidE8('{"BTC":"91234.5","HYPE":"59.5485"}')).toBe(5_954_850_000n);
    expect(hypeMidE8('{"HYPE":"60"}')).toBe(6_000_000_000n);
    expect(hypeMidE8('{"HYPE":"59.123456789"}')).toBe(5_912_345_678n);
    expect(hypeMidE8('{"HYPE":"0.00000001"}')).toBe(1n);
  });

  it("refuses a missing, malformed or zero mid", () => {
    expect(() => hypeMidE8('{"BTC":"91234.5"}')).toThrow("No HYPE mid");
    expect(() => hypeMidE8('{"HYPE":59.5}')).toThrow("No HYPE mid");
    expect(() => hypeMidE8("null")).toThrow("No HYPE mid");
    for (const bad of ["-1", "1e3", "abc", "59.", ".5", " 59.5"])
      expect(() => hypeMidE8(JSON.stringify({ HYPE: bad }))).toThrow("Malformed");
    expect(() => hypeMidE8('{"HYPE":"0.000000001"}')).toThrow("Zero");
    expect(() => hypeMidE8("not json")).toThrow();
  });

  it("prices HSX as the on-chain TWAP does at the same tick", () => {
    // Live pool at fork time and $59.712 HYPE: HsxV3Twap gives 1880..1892 (HsxPriceSources.t.sol).
    const usd = hsxUsdE8(140970247759676520281042271956412n, 5_971_200_000n);
    expect(usd).toBeGreaterThanOrEqual(1880n);
    expect(usd).toBeLessThanOrEqual(1892n);
    // At a pool price of one HSX per HYPE, HSX is worth exactly one HYPE.
    expect(hsxUsdE8(1n << 96n, 5_971_200_000n)).toBe(5_971_200_000n);
    // Four HSX per HYPE (sqrtP = 2·2^96): a quarter of HYPE, rounded down.
    expect(hsxUsdE8(2n << 96n, 5_971_200_001n)).toBe(1_492_800_000n);
  });

  it("refuses a missing price and one that rounds to zero", () => {
    expect(() => hsxUsdE8(0n, 5_971_200_000n)).toThrow("No price");
    expect(() => hsxUsdE8(1n << 96n, 0n)).toThrow("No price");
    expect(() => hsxUsdE8(1n << 159n, 5_971_200_000n)).toThrow("out of range");
  });
});
