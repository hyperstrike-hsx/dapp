import {
  bytesToHex,
  ConsensusAggregationByFields,
  CronCapability,
  ConfidentialHTTPClient,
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
import {
  DirectBook,
  plan,
  titles,
  whiteTitles,
  whiteAuth,
  accessToken,
  type Credentials,
} from "./direct";
import original from "../../config/index-genesis.json";
import candidate from "../../config/index-keyless.json";
import {
  publicPlan,
  PublicBook,
  headers,
  parseFloatList,
  floatRequest,
  titles as publicTitles,
  type Quote,
} from "./public";
function responseOf(r: {
  statusCode: number;
  body: Uint8Array;
  multiHeaders: Record<string, { values: string[] }>;
}) {
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(r.multiHeaders).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  ))
    headers[key.toLowerCase()] = value.values[0];
  return { status: r.statusCode, body: r.body, headers };
}
function publicPrices(
  send: HTTPSendRequester,
  slot: number,
  mask: number,
  float: Quote[],
) {
  const book = new PublicBook(mask, slot * 1000);
  const jobs = publicPlan(mask).map((q) => {
    const multiHeaders: Record<string, { values: string[] }> = {};
    for (const [k, v] of Object.entries(headers(q)).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    ))
      multiHeaders[k] = { values: [v] };
    const req = send.sendRequest({
      url: q.url,
      method: q.body ? "POST" : "GET",
      multiHeaders,
      ...(q.body ? { body: hexToBase64(toHex(q.body)) } : {}),
      timeout: "8s",
    });
    return () => {
      try {
        book.receive(q, responseOf(req.result()));
      } catch {
        /* No vote from a failed response. */
      }
    };
  });
  for (const job of jobs) job();
  book.finish(float);
  return book;
}

const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/);
export const configSchema = z.object({
  markets: address,
  keyless: z.boolean().default(false),
  whiteMarket: z.boolean().default(false),
  chainSelectorName: z.string(),
  isTestnet: z.boolean(),
  oracle: address,

  gasLimit: z.string().regex(/^\d+$/),
  indexes: z
    .array(
      z.object({
        ticker: z.string(),
        indexId: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
      }),
    )
    .length(5),
});
export type Config = z.infer<typeof configSchema>;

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
  a0: bigint;
  v0: bigint;
  c0: bigint;
  a1: bigint;
  v1: bigint;
  c1: bigint;
  a2: bigint;
  v2: bigint;
  c2: bigint;
  a3: bigint;
  v3: bigint;
  c3: bigint;
  a4: bigint;
  v4: bigint;
  c4: bigint;
};
function keyedPrices(
  sendRequester: HTTPSendRequester,
  slot: number,
  mask: number,
  keys: Credentials,
) {
  const book = new DirectBook(slot * 1000);
  const batches = plan(mask, keys);
  const pending = batches.map(({ id, url, body }) =>
    id === "whitemarket"
      ? sendRequester.sendRequest({
          url: whiteAuth.url,
          method: "POST",
          body: hexToBase64(toHex(whiteAuth.body)),
          multiHeaders: {
            "Content-Type": { values: ["application/json"] },
            "X-partner-token": { values: [keys.whitePartner!] },
          },
          timeout: "8s",
        })
      : sendRequester.sendRequest(
          body
            ? {
                url,
                method: "POST",
                multiHeaders: {
                  "Content-Type": { values: ["application/json"] },
                },
                body: hexToBase64(toHex(body)),
                timeout: "8s",
              }
            : { url, method: "GET", timeout: "8s" },
        ),
  );
  pending.forEach((request, i) => {
    try {
      let response = request.result();
      const batch = batches[i];
      if (batch.id === "whitemarket") {
        if (response.statusCode !== 200) return;
        const token = accessToken(response.body);
        if (!token) return;
        response = sendRequester
          .sendRequest({
            url: batch.url,
            method: "POST",
            body: hexToBase64(toHex(batch.body!)),
            multiHeaders: {
              "Content-Type": { values: ["application/json"] },
              Authorization: { values: ["Bearer " + token] },
            },
            timeout: "8s",
          })
          .result();
      }
      if (response.statusCode === 200) book.accept(batches[i], response.body);
    } catch {
      /* Missing votes cannot lower quorum. Never log URLs with credentials. */
    }
  });
  return book;
}
const observe = (
  sendRequester: HTTPSendRequester,
  {
    slot,
    mask,
    keys,
    keyless,
    float,
  }: {
    slot: number;
    mask: number;
    keys: Credentials;
    keyless: boolean;
    float: Quote[];
  },
): NodeResult => {
  const genesis = keyless ? candidate : original;
  const book = keyless
    ? publicPrices(sendRequester, slot, mask, float)
    : keyedPrices(sendRequester, slot, mask, keys);
  const out: Record<string, bigint> = {};
  genesis.baskets.forEach((b, i) => {
    const r = !(mask & (1 << i))
      ? null
      : book.calculate({
          indexId: b.indexId,
          versionId: b.versionId,
          constituentRoot: b.compositionRoot,
        });
    out["a" + i] = r ? 1n : 0n;
    out["v" + i] = r?.valueE8 ?? 0n;
    out["c" + i] = BigInt(r?.confidenceBps ?? 0);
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

  const abi = parseAbi(["function dueMask(uint64 slot) view returns (uint8)"]);
  const reply = evm
    .callContract(runtime, {
      call: encodeCallMsg({
        from: zeroAddress,
        to: config.markets as Hex,
        data: encodeFunctionData({
          abi,
          functionName: "dueMask",
          args: [BigInt(slot)],
        }),
      }),
      blockNumber: LAST_FINALIZED_BLOCK_NUMBER,
    })
    .result();
  const mask = decodeFunctionResult({
    abi,
    functionName: "dueMask",
    data: bytesToHex(reply.data),
  });
  if (!mask) return "No markets due";
  const genesis = config.keyless ? candidate : original;
  let float: Quote[] = [];
  if (config.keyless) {
    try {
      const response = new ConfidentialHTTPClient()
        .sendRequest(runtime, {
          request: {
            url: floatRequest.url,
            method: "GET",
            multiHeaders: { "Accept-Encoding": { values: ["gzip"] } },
            timeout: "8s",
          },
        })
        .result();
      float = parseFloatList(mask, responseOf(response), slot * 1000);
    } catch {
      runtime.log("CSFloat unavailable");
    }
  }
  const keys: Credentials = config.keyless
    ? { waxpeer: "", marketcsgo: "" }
    : {
        waxpeer: runtime.getSecret({ id: "WAXPEER_API_KEY" }).result().value,
        marketcsgo: runtime.getSecret({ id: "MARKETCSGO_API_KEY" }).result()
          .value,
      };
  if (!config.keyless && config.whiteMarket && whiteTitles(mask).length) {
    try {
      keys.whitePartner = runtime
        .getSecret({ id: "WHITE_PARTNER_TOKEN" })
        .result().value;
    } catch {
      runtime.log("White.Market unavailable");
    }
  }
  if (!config.keyless && (!keys.waxpeer || !keys.marketcsgo))
    throw Error("Missing marketplace credentials");
  const expected = genesis.baskets.map((b) => ({
    indexId: b.indexId,
    versionId: b.versionId,
    constituentRoot: b.compositionRoot,
  }));
  if (config.indexes.some((q, i) => q.indexId !== expected[i].indexId))
    throw Error("basket order mismatch");
  const agreed = new HTTPClient()
    .sendRequest(
      runtime,
      observe,
      ConsensusAggregationByFields<NodeResult>({
        a0: median,
        v0: median,
        c0: median,
        a1: median,
        v1: median,
        c1: median,
        a2: median,
        v2: median,
        c2: median,
        a3: median,
        v3: median,
        c3: median,
        a4: median,
        v4: median,
        c4: median,
      }),
    )({ slot, mask, keys, keyless: config.keyless, float })
    .result() as Record<string, bigint>;
  // Commitment to the slot, input policy and agreed output, not raw HTTP bodies.
  const sourceDataRoot = keccak256(
    toBytes(
      JSON.stringify([
        slot,
        genesis.methodologyHash,
        config.keyless ? "public-asks-v1" : "exact-asks-v2",
        Boolean(keys.whitePartner),
        mask,
        config.keyless ? publicTitles(mask) : titles(mask),
        Object.keys(agreed)
          .sort()
          .map((k) => [k, String(agreed[k])]),
      ]),
    ),
  );
  const observations = config.indexes.flatMap(({ ticker, indexId }, i) => {
    const value = agreed[`v${i}`];
    const confidence = agreed[`c${i}`];
    if (
      !(mask & (1 << i)) ||
      confidence < 8500n ||
      agreed[`a${i}`] !== 1n ||
      value <= 0n ||
      confidence > 10_000n
    ) {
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
    .report(
      prepareReportRequest(encodeAbiParameters(OBSERVATIONS, [observations])),
    )
    .result();
  const written = evm
    .writeReport(runtime, {
      receiver: config.oracle,
      report,
      gasConfig: { gasLimit: config.gasLimit },
    })
    .result();
  if (written.txStatus !== TxStatus.SUCCESS)
    throw new Error(
      `Report not written: ${written.errorMessage || written.txStatus}`,
    );
  return `slot ${slot}: ${observations.length} observations in ${bytesToHex(written.txHash || new Uint8Array(32))}`;
};

// UTC. Pre-sample the two fallback endpoints. Skip unused recovery slots on-chain.
export const initWorkflow = (_config: Config) =>
  ["0 0,45,55 15 * * *", "0 0,5,15 16 * * *", "0 0 17 * * *"].map((schedule) =>
    handler(new CronCapability().trigger({ schedule }), onSlot),
  );
