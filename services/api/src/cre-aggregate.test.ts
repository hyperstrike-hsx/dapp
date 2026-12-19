import { describe, expect, it } from "vitest";
import { aggregate, median, parseReport, type Reported } from "../../../cre/index-oracle/aggregate";

const h = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;
const SLOT = 1_800_000_300;
const expected = { indexId: h(1), versionId: h(2), constituentRoot: h(3) };
const row = (usd: number, confidenceBps = 9600, over: Partial<Reported> = {}): Reported => ({
  ...expected,
  observedAt: SLOT,
  valueE8: BigInt(Math.round(usd * 100)) * 1_000_000n,
  confidenceBps,
  ...over,
});
const policy = { minReporters: 3, maxSpreadBps: 50 };

describe("reporter median", () => {
  it("takes the lower median", () => {
    expect(median([3n, 1n, 2n])).toBe(2n);
    expect(median([4n, 1n, 3n, 2n])).toBe(2n);
    expect(() => median([])).toThrow();
  });
  it("is the median of agreeing reporters and ignores one that lies", () => {
    const r = aggregate(
      expected,
      [[row(1000.1, 9700)], [row(1000.4, 9500)], [row(1000.2, 9600)], [row(1400)]],
      policy,
    );
    expect(r).toEqual({
      available: true,
      valueE8: 100_020_000_000n,
      confidenceBps: 9600,
      reporters: 3,
    });
  });
  it("reports nothing when too few reporters answer or they disagree", () => {
    expect(aggregate(expected, [[row(1000)], [row(1001)], null], policy).available).toBe(false);
    expect(
      aggregate(expected, [[row(1000)], [row(1010)], [row(1020)]], policy),
    ).toMatchObject({ available: false, reason: "only 1 reporters within 50 bps" });
  });
  it("counts only reporters on the composition the chain expects", () => {
    const stale = row(1000, 9600, { constituentRoot: h(9) });
    expect(aggregate(expected, [[row(1000)], [row(1000)], [stale]], policy).available).toBe(false);
    // A reporter answering twice for one index is not used at all.
    expect(
      aggregate(expected, [[row(1000)], [row(1000)], [row(1000), row(1000)]], policy).available,
    ).toBe(false);
    expect(
      aggregate(expected, [[row(1000)], [row(1000)], [row(1000), row(5, 9600, { indexId: h(7) })]], policy)
        .available,
    ).toBe(true);
  });
});

describe("reporter answers", () => {
  const body = (o: object, slot = SLOT) =>
    JSON.stringify({
      slot,
      observations: [
        { ...expected, observedAt: SLOT, valueE8: "100000000000", confidenceBps: 9600, ...o },
      ],
    });
  it("parses a well-formed answer exactly", () => {
    expect(parseReport(body({}), SLOT)).toEqual([row(1000)]);
  });
  it("discards the whole answer on any malformed field", () => {
    for (const bad of [
      { valueE8: 1000 },
      { valueE8: "0" },
      { valueE8: "-5" },
      { valueE8: "1e9" },
      { valueE8: "9".repeat(58) },
      { confidenceBps: 10_001 },
      { confidenceBps: 9600.5 },
      { observedAt: SLOT - 300 },
      { indexId: "0x01" },
      { constituentRoot: 5 },
    ])
      expect(() => parseReport(body(bad), SLOT)).toThrow();
    expect(() => parseReport(body({}, SLOT - 300), SLOT)).toThrow();
    expect(() => parseReport("<html>", SLOT)).toThrow();
    expect(() => parseReport(JSON.stringify({ slot: SLOT, observations: Array(6).fill({}) }), SLOT)).toThrow();
  });
});
