import { describe, expect, it, vi } from "vitest";
import { finishFee, quoteBuy, quoteSell, readWalletQuote, tradingFee } from "@hyperstrike/sdk";
import { nativeConfig, tradeNative } from "./nativeClient";
import { positionMetrics } from "./positionMetrics";

describe("skin family fee schedule", () => {
  it("stops a switched wallet before an approval or trade", async () => {
    const original = nativeConfig.collateral;
    const other = "0x" + "11".repeat(20);
    const calls: string[] = [];
    vi.stubGlobal("window", {
      ethereum: {
        request: async ({ method }: { method: string }) => {
          calls.push(method);
          if (method === "eth_chainId") return "0x3e7";
          if (method === "eth_requestAccounts" || method === "eth_accounts") return [other];
          throw Error("Unexpected call");
        },
      },
    });
    try {
      nativeConfig.collateral = "0x" + "22".repeat(20);
      await expect(
        tradeNative("0x" + "33".repeat(20), "YES", "BUY", "25", 1n, 123, "0x" + "44".repeat(20)),
      ).rejects.toThrow("Wallet changed");
      expect(calls).not.toContain("eth_sendTransaction");
    } finally {
      nativeConfig.collateral = original;
      vi.unstubAllGlobals();
    }
  });

  it("uses the contract thresholds for every possible collection", () => {
    const rates = [20, 19, 19, 18, 18, 18, 16, 16, 16, 16, 14, 14, 14, 14, 12, 12, 12, 12, 10, 10, 10, 10, 10, 10, 10];
    rates.forEach((rate, families) => {
      const tier = finishFee(families);
      expect(tier.bps).toBe(BigInt(rate));
      expect(tier.discount).toBe((20 - rate) * 5);
      const next = rates.findIndex((value) => value < rate);
      expect(tier.next?.minimum ?? -1).toBe(next);
    });
    for (const n of [-1, 0.1, 25, NaN]) expect(() => finishFee(n)).toThrow();
  });

  it.each(["YES", "NO"] as const)("prices %s entries, exits and portfolio values with one rate", async (side) => {
    const initial = 5_000_000_000n;
    const gross = 25_000_000n;
    const rate = finishFee(6).bps;
    const buy = quoteBuy(initial, initial, side, gross, rate);
    expect(buy.fee).toBe(40_000n);
    expect(buy.tokens).toBeGreaterThan(quoteBuy(initial, initial, side, gross).tokens);
    const sell = quoteSell(buy.yes, buy.no, side, buy.tokens, rate);
    const pricing = await readWalletQuote(
      false,
      buy.tokens,
      async () => [sell.collateral, sell.merged, sell.fee, rate, 6n, true],
      vi.fn(),
    );
    expect(pricing.feeSaved).toBe(tradingFee(sell.merged) - sell.fee);
    expect(pricing.feeSaved).toBeGreaterThan(0n);
    expect(
      positionMetrics(
        { id: "p", marketId: "m", name: "test", side, tokens: String(buy.tokens), spent: String(gross), createdAt: 0 },
        { yes: String(buy.yes), no: String(buy.no) },
        true,
        rate,
      ).exitValue,
    ).toBe(Number(sell.collateral) / 1e6);
  });

  it("keeps rounding dust and legacy fees honest", async () => {
    const tiny = await readWalletQuote(true, 100n, async () => [197n, 99n, 1n, 10n, 18n, true], vi.fn());
    expect(tiny.feeSaved).toBe(0n);
    const legacy = await readWalletQuote(
      true,
      10_000n,
      async () => {
        throw { code: "CALL_EXCEPTION", data: "0x" };
      },
      async () => [19_000n, 9980n, 20n],
    );
    expect(legacy).toMatchObject({ enabled: false, feeBps: 20n, families: 0, feeSaved: 0n });
  });

  it("rejects inconsistent rates and fees and propagates RPC failures", async () => {
    const legacy = vi.fn();
    await expect(
      readWalletQuote(true, 10_000n, async () => [19_000n, 9990n, 10n, 10n, 0n, true], legacy),
    ).rejects.toThrow();
    await expect(
      readWalletQuote(true, 10_000n, async () => [19_000n, 9990n, 10n, 20n, 0n, true], legacy),
    ).rejects.toThrow();
    await expect(
      readWalletQuote(
        true,
        10_000n,
        async () => {
          throw Error("offline");
        },
        legacy,
      ),
    ).rejects.toThrow("offline");
    expect(legacy).not.toHaveBeenCalled();
  });
});
