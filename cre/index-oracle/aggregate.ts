/**
 * What one DON node does with the reporters' answers. Pure and integer-only:
 * no SDK, no clock, no I/O, so it runs identically in the CRE WASM runtime and
 * in the unit tests.
 */
export type Reported = {
  indexId: string;
  versionId: string;
  observedAt: number;
  valueE8: bigint;
  confidenceBps: number;
  constituentRoot: string;
};
/** The composition the on-chain registry has scheduled for this slot. */
export type Expected = {
  indexId: string;
  versionId: string;
  constituentRoot: string;
};
export type Policy = {
  /** Reporters that must agree before an index is reported at all. */
  minReporters: number;
  /** How far a reporter may sit from the median and still count as agreeing. */
  maxSpreadBps: number;
};
export type Aggregate =
  | { available: true; valueE8: bigint; confidenceBps: number; reporters: number }
  | { available: false; reason: string };

const HEX32 = /^0x[0-9a-fA-F]{64}$/;
const MAX_VALUE = (1n << 192n) - 1n;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Lower median: with an even count it is a value a reporter actually sent. */
export function median(values: readonly bigint[]): bigint {
  if (!values.length) throw Error("Empty median");
  const sorted = [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return sorted[(sorted.length - 1) >> 1];
}

/**
 * One reporter's answer for a slot. Anything malformed discards the whole
 * answer: a reporter that sends one bad row is not trusted for the others.
 */
export function parseReport(text: string, slot: number): Reported[] {
  const body = JSON.parse(text) as { slot?: unknown; observations?: unknown };
  if (body?.slot !== slot || !Array.isArray(body.observations))
    throw Error("Report is not for this slot");
  if (body.observations.length > 5) throw Error("Too many observations");
  return body.observations.map((o: Record<string, unknown>) => {
    if (
      typeof o?.indexId !== "string" ||
      !HEX32.test(o.indexId) ||
      typeof o.versionId !== "string" ||
      !HEX32.test(o.versionId) ||
      typeof o.constituentRoot !== "string" ||
      !HEX32.test(o.constituentRoot) ||
      o.observedAt !== slot ||
      typeof o.valueE8 !== "string" ||
      !/^[1-9]\d{0,57}$/.test(o.valueE8) ||
      typeof o.confidenceBps !== "number" ||
      !Number.isInteger(o.confidenceBps) ||
      o.confidenceBps < 0 ||
      o.confidenceBps > 10_000
    )
      throw Error("Malformed observation");
    const valueE8 = BigInt(o.valueE8);
    if (valueE8 > MAX_VALUE) throw Error("Malformed observation");
    return {
      indexId: o.indexId,
      versionId: o.versionId,
      observedAt: slot,
      valueE8,
      confidenceBps: o.confidenceBps,
      constituentRoot: o.constituentRoot,
    };
  });
}

/**
 * The median across reporters for one index. A reporter counts only if it
 * computed the composition the chain expects; the result exists only if enough
 * reporters sit within `maxSpreadBps` of their common median, and it is then
 * the median of those. `reports` holds one entry per reporter, null where the
 * reporter did not answer.
 */
export function aggregate(
  expected: Expected,
  reports: readonly (readonly Reported[] | null)[],
  policy: Policy,
): Aggregate {
  const candidates = reports.flatMap((report) => {
    const mine = (report ?? []).filter((o) => same(o.indexId, expected.indexId));
    // Two rows for one index from one reporter: neither is used.
    if (mine.length !== 1) return [];
    const o = mine[0];
    return same(o.versionId, expected.versionId) &&
      same(o.constituentRoot, expected.constituentRoot)
      ? [o]
      : [];
  });
  if (candidates.length < policy.minReporters)
    return {
      available: false,
      reason: `${candidates.length} of ${policy.minReporters} reporters`,
    };
  const centre = median(candidates.map((o) => o.valueE8));
  const agreeing = candidates.filter((o) => {
    const gap = o.valueE8 > centre ? o.valueE8 - centre : centre - o.valueE8;
    return gap * 10_000n <= centre * BigInt(policy.maxSpreadBps);
  });
  if (agreeing.length < policy.minReporters)
    return {
      available: false,
      reason: `only ${agreeing.length} reporters within ${policy.maxSpreadBps} bps`,
    };
  return {
    available: true,
    valueE8: median(agreeing.map((o) => o.valueE8)),
    confidenceBps: Number(median(agreeing.map((o) => BigInt(o.confidenceBps)))),
    reporters: agreeing.length,
  };
}
