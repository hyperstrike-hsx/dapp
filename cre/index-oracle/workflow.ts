import {
  bytesToHex,
  ConsensusAggregationByFields,
  CronCapability,
  encodeCallMsg,
  EVMClient,
  getNetwork,
  handler,
  hexToBase64,
  HTTPClient,
  type HTTPSendRequester,
  LAST_FINALIZED_BLOCK_NUMBER,
  median,
  prepareReportRequest,
  type Runtime,
  TxStatus,
} from "@chainlink/cre-sdk";
import {
  decodeFunctionResult,
  encodeAbiParameters,
  encodeFunctionData,
  keccak256,
  parseAbi,
  toBytes,
  toHex,
  zeroAddress,
  type Hex,
} from "viem";
import { z } from "zod";
import { aggregate, parseReport, type Expected, type Policy } from "./aggregate";
import { hsxUsdE8, hypeMidE8 } from "./hsx";

/**
 * HyperStrike oracle: every value the protocol depends on reaches the chain
 * here, signed by the DON. No operator host holds a key that can write one.
 *
 * Indexes. A minute after every five-minute boundary, each DON node asks every
 * reporter host for the five index values it computed for that boundary, keeps
 * the reporters that priced the composition the on-chain registry expects, and
 * takes their median. The DON then takes the median across its nodes and
 * writes one signed report with all five observations to IndexOracle. The
 * venue catalogues themselves (megabytes each) are read by the reporters: a
 * CRE HTTP response is limited to 250 KB.
 *
 * HSX reference. Every five minutes, between index reports, the DON reads the
 * HSX/WHYPE pool's spot price at the last finalized block, each node reads
 * Hyperliquid's HYPE mid, and the DON writes HSX/USD from the median mid to
 * HsxCreReference. StrikeMinter accepts it only within 10% of the pool's
 * on-chain 30-minute TWAP, and burns HSX at the lower of the two.
 */
const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/);
export const configSchema = z.object({
  /** Six-field cron (seconds first). Must fire inside the oracle's 240 s publication window. */
  schedule: z.string(),
  chainSelectorName: z.string(),
  isTestnet: z.boolean(),
  oracle: address,
  registry: address,
  gasLimit: z.string().regex(/^\d+$/),
  minReporters: z.number().int().min(1),
  maxSpreadBps: z.number().int().min(1).max(1000),
  /** At most 15 HTTP requests are allowed per execution. */
  reporters: z
    .array(z.object({ id: z.string().min(1), url: z.string().url() }))
    .min(1)
    .max(15),
  indexes: z
    .array(
      z.object({ ticker: z.string(), indexId: z.string().regex(/^0x[0-9a-fA-F]{64}$/) }),
    )
    .length(5),
  hsx: z.object({
    /** Six-field cron. HsxPriceOracle refuses a reference older than 15 minutes. */
    schedule: z.string(),
    /** HsxCreReference: HS_HSX_REFERENCE_ADDRESS in the deployment manifest. */
    reference: address,
    /** The HSX/WHYPE pool (token0 WHYPE, token1 HSX). */
    pool: address,
    /** Hyperliquid info endpoint the HYPE mid is read from. */
    infoUrl: z.string().url(),
    gasLimit: z.string().regex(/^\d+$/),
  }),
});
export type Config = z.infer<typeof configSchema>;

const REGISTRY = parseAbi([
  "function versionAt(bytes32 indexId, uint64 timestamp) view returns (bytes32)",
  "function compositionAt(bytes32 indexId, uint64 timestamp) view returns (bytes32)",
]);
const OBSERVATIONS = [
  {
    type: "tuple[]",
    components: [
      { name: "indexId", type: "bytes32" },
      { name: "versionId", type: "bytes32" },
      { name: "observedAt", type: "uint64" },
      { name: "valueE8", type: "uint192" },
      { name: "confidenceBps", type: "uint32" },
      { name: "constituentRoot", type: "bytes32" },
      { name: "sourceDataRoot", type: "bytes32" },
      { name: "sequence", type: "uint64" },
    ],
  },
] as const;

/** Per index: availability (1 or 0), value and confidence, each agreed by median across nodes. */
type NodeResult = {
  a0: bigint; v0: bigint; c0: bigint;
  a1: bigint; v1: bigint; c1: bigint;
  a2: bigint; v2: bigint; c2: bigint;
  a3: bigint; v3: bigint; c3: bigint;
  a4: bigint; v4: bigint; c4: bigint;
};
type NodeArgs = {
  slot: number;
  expected: Expected[];
  reporters: Config["reporters"];
  policy: Policy;
};

/** Runs on every node: read the reporters, take the median per index. */
const observe = (sendRequester: HTTPSendRequester, args: NodeArgs): NodeResult => {
  // Start every request before waiting on any, and collect in a fixed order.
  const pending = args.reporters.map((reporter) =>
    sendRequester.sendRequest({
      url: `${reporter.url.replace(/\/$/, "")}/observations/${args.slot}`,
      method: "GET",
      timeout: "8s",
    }),
  );
  const reports = pending.map((request) => {
    try {
      const response = request.result();
      if (response.statusCode !== 200) return null;
      return parseReport(new TextDecoder().decode(response.body), args.slot);
    } catch {
      return null; // an unreachable or malformed reporter simply does not count
    }
  });
  const out: Record<string, bigint> = {};
  args.expected.forEach((expected, i) => {
    const r = aggregate(expected, reports, args.policy);
    // A node that cannot price an index says so. If such nodes are the
    // median, the index is skipped rather than reported from a minority.
    out[`a${i}`] = r.available ? 1n : 0n;
    out[`v${i}`] = r.available ? r.valueE8 : 0n;
    out[`c${i}`] = r.available ? BigInt(r.confidenceBps) : 0n;
  });
  return out as NodeResult;
};

const evmClient = (config: Config) => {
  const network = getNetwork({
    chainFamily: "evm",
    chainSelectorName: config.chainSelectorName,
    isTestnet: config.isTestnet,
  });
  if (!network) throw new Error(`Unknown network ${config.chainSelectorName}`);
  return new EVMClient(network.chainSelector.selector);
};

const onSlot = (runtime: Runtime<Config>): string => {
  const config = runtime.config;
  const slot = Math.floor(runtime.now().getTime() / 300_000) * 300;
  const evm = evmClient(config);

  // The composition each index must be priced on, as the chain has it scheduled.
  const read = (functionName: "versionAt" | "compositionAt", indexId: Hex) => {
    const reply = evm
      .callContract(runtime, {
        call: encodeCallMsg({
          from: zeroAddress,
          to: config.registry as Hex,
          data: encodeFunctionData({
            abi: REGISTRY,
            functionName,
            args: [indexId, BigInt(slot)],
          }),
        }),
      })
      .result();
    return decodeFunctionResult({
      abi: REGISTRY,
      functionName,
      data: bytesToHex(reply.data),
    }) as Hex;
  };
  const expected: Expected[] = config.indexes.map(({ indexId }) => ({
    indexId,
    versionId: read("versionAt", indexId as Hex),
    constituentRoot: read("compositionAt", indexId as Hex),
  }));

  const agreed = new HTTPClient()
    .sendRequest(
      runtime,
      observe,
      ConsensusAggregationByFields<NodeResult>({
        a0: median, v0: median, c0: median,
        a1: median, v1: median, c1: median,
        a2: median, v2: median, c2: median,
        a3: median, v3: median, c3: median,
        a4: median, v4: median, c4: median,
      }),
    )({
      slot,
      expected,
      reporters: config.reporters,
      policy: { minReporters: config.minReporters, maxSpreadBps: config.maxSpreadBps },
    })
    .result() as Record<string, bigint>;

  // Commits which reporter set the median was taken over. Each reporter keeps
  // the replayable venue inputs behind its own value for this slot.
  const sourceDataRoot = keccak256(
    toBytes(`HS-CRE-MEDIAN|${config.reporters.map((r) => r.id).sort().join(",")}`),
  );
  const observations = config.indexes.flatMap(({ ticker, indexId }, i) => {
    const value = agreed[`v${i}`];
    const confidence = agreed[`c${i}`];
    if (agreed[`a${i}`] !== 1n || value <= 0n || confidence > 10_000n) {
      runtime.log(`${ticker}: no agreed value for slot ${slot}`);
      return [];
    }
    return [
      {
        indexId: indexId as Hex,
        versionId: expected[i].versionId as Hex,
        observedAt: BigInt(slot),
        valueE8: value,
        confidenceBps: Number(confidence),
        constituentRoot: expected[i].constituentRoot as Hex,
        sourceDataRoot,
        // One slot per five-minute boundary: monotonic without any shared counter.
        sequence: BigInt(slot / 300),
      },
    ];
  });
  if (!observations.length) return `slot ${slot}: nothing to report`;

  const report = runtime
    .report(prepareReportRequest(encodeAbiParameters(OBSERVATIONS, [observations])))
    .result();
  const written = evm
    .writeReport(runtime, {
      receiver: config.oracle,
      report,
      gasConfig: { gasLimit: config.gasLimit },
    })
    .result();
  if (written.txStatus !== TxStatus.SUCCESS)
    throw new Error(`Report not written: ${written.errorMessage || written.txStatus}`);
  return `slot ${slot}: ${observations.length} observations in ${bytesToHex(written.txHash || new Uint8Array(32))}`;
};

const POOL = parseAbi([
  "function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)",
]);
const HSX_REPORT = [{ type: "uint192" }, { type: "uint64" }] as const;
const ALL_MIDS = hexToBase64(toHex(JSON.stringify({ type: "allMids" })));

/** Availability (1 or 0) and the HYPE mid, each agreed by median across nodes. */
type MidResult = { a: bigint; hype: bigint };

/** Runs on every node: Hyperliquid's HYPE mid, as this node reads it. */
const readHypeMid = (sendRequester: HTTPSendRequester, url: string): MidResult => {
  try {
    const response = sendRequester
      .sendRequest({
        url,
        method: "POST",
        multiHeaders: { "Content-Type": { values: ["application/json"] } },
        body: ALL_MIDS,
        timeout: "8s",
      })
      .result();
    if (response.statusCode !== 200) return { a: 0n, hype: 0n };
    return { a: 1n, hype: hypeMidE8(new TextDecoder().decode(response.body)) };
  } catch {
    // A node that cannot read the mid says so; if such nodes are the median, nothing is written.
    return { a: 0n, hype: 0n };
  }
};

const onHsx = (runtime: Runtime<Config>): string => {
  const config = runtime.config;
  // Whole minutes: identical on every node however the trigger time is rounded.
  const observedAt = Math.floor(runtime.now().getTime() / 60_000) * 60;
  const evm = evmClient(config);
  const reply = evm
    .callContract(runtime, {
      call: encodeCallMsg({
        from: zeroAddress,
        to: config.hsx.pool as Hex,
        data: encodeFunctionData({ abi: POOL, functionName: "slot0" }),
      }),
      blockNumber: LAST_FINALIZED_BLOCK_NUMBER,
    })
    .result();
  const [sqrtPriceX96] = decodeFunctionResult({
    abi: POOL,
    functionName: "slot0",
    data: bytesToHex(reply.data),
  });
  const mid = new HTTPClient()
    .sendRequest(
      runtime,
      readHypeMid,
      ConsensusAggregationByFields<MidResult>({ a: median, hype: median }),
    )(config.hsx.infoUrl)
    .result() as MidResult;
  if (mid.a !== 1n || mid.hype <= 0n) return `HSX ${observedAt}: no agreed HYPE mid`;
  const usdE8 = hsxUsdE8(sqrtPriceX96, mid.hype);

  const report = runtime
    .report(
      prepareReportRequest(encodeAbiParameters(HSX_REPORT, [usdE8, BigInt(observedAt)])),
    )
    .result();
  const written = evm
    .writeReport(runtime, {
      receiver: config.hsx.reference,
      report,
      gasConfig: { gasLimit: config.hsx.gasLimit },
    })
    .result();
  if (written.txStatus !== TxStatus.SUCCESS)
    throw new Error(`HSX reference not written: ${written.errorMessage || written.txStatus}`);
  return `HSX ${observedAt}: ${usdE8} usdE8 (HYPE ${mid.hype}) in ${bytesToHex(written.txHash || new Uint8Array(32))}`;
};

export const initWorkflow = (config: Config) => [
  handler(new CronCapability().trigger({ schedule: config.schedule }), onSlot),
  handler(new CronCapability().trigger({ schedule: config.hsx.schedule }), onHsx),
];
