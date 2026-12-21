import { describe, it, expect } from "vitest";
import { demoMarkets, INDEXES } from "./markets";
import {
  validateDefinition,
  resolvesYes,
  targetE8,
  performanceWindow,
  windowStart,
} from "@hyperstrike/market-types";
describe("index-only prediction boundary", () => {
  it("only constructs canonical index definitions", () => {
    for (const m of demoMarkets) {
      expect(INDEXES.some((i) => i.indexId === m.definition.indexId)).toBe(
        true,
      );
      expect(m).not.toHaveProperty("marketUrl");
      expect(m.definition).not.toHaveProperty("constituentId");
      expect(m.provenance).toBe("DEMO");
    }
  });
  it("rejects an item masquerading as an index", () => {
    expect(() =>
      validateDefinition(
        { ...demoMarkets[0].definition, indexId: "0x1234" },
        Math.floor(Date.now() / 1000),
        {
          valueE8: 1000_00000000n,
          observedAt: Math.floor(Date.now() / 1000),
          confidenceBps: 10000,
        },
      ),
    ).toThrow("canonical");
  });
});

it("commits paper percentage moves and rounds the target exactly like settlement", () => {
  expect(demoMarkets).toHaveLength(INDEXES.length * 3);
  for (const { definition: d } of demoMarkets) {
    expect(d.template).toBe("MOVE");
    expect(
      validateDefinition(d, d.creationReferenceTime, {
        observedAt: d.creationReferenceTime,
        valueE8: d.creationReferenceValueE8,
        confidenceBps: 10000,
      }),
    ).toBe(true);
    const target = targetE8(d);
    expect(resolvesYes(d, target)).toBe(true);
    expect(resolvesYes(d, target + (d.direction === "UP" ? -1n : 1n))).toBe(
      false,
    );
  }
});
it("anchors each window to observed time, preserves leap-day time and refuses gaps", () => {
  const end = Date.UTC(2028, 1, 29, 12, 30) / 1000;
  expect(windowStart(end, "YTD")).toBe(Date.UTC(2028, 0, 1) / 1000);
  expect(windowStart(end, "1Y")).toBe(Date.UTC(2027, 1, 28, 12, 30) / 1000);
  for (const period of [
    "1H",
    "24H",
    "7D",
    "30D",
    "90D",
    "1Y",
    "YTD",
  ] as const) {
    const t = windowStart(end, period);
    const points = [
      { value: 100, observedAt: t - 100 },
      { value: 110, observedAt: t + 1 },
      { value: 112, observedAt: end },
    ];
    expect(performanceWindow(points, period).change).toBeCloseTo(12);
    expect(performanceWindow(points.slice(1), period).change).toBeNull();
    expect(performanceWindow(points, "ALL").change).toBeCloseTo(12);
  }
});
