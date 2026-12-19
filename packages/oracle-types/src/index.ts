export type Hex = `0x${string}`;
export type IndexStatus = "HEALTHY" | "DEGRADED" | "UNSAFE" | "UNAVAILABLE";
export type IndexObservation = {
  indexId: Hex;
  versionId: Hex;
  observedAt: number;
  valueE8: bigint;
  confidenceBps: number;
  status: Exclude<IndexStatus, "UNAVAILABLE">;
  constituentRoot: Hex;
  sourceDataRoot: Hex;
  sequence: bigint;
};
export type IndexSettlementValue = {
  indexId: Hex;
  resolutionTime: number;
  valueE8: bigint;
  observationSequences: bigint[];
  window: "PRIMARY" | "FALLBACK";
};
