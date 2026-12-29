> **Historical architecture.** This document describes the earlier release. For the autonomous contracts, direct Chainlink workflow, static client and settlement rules, use [the current deployment guide](REMIX.md). Do not combine these procedures.

# Chainlink CRE index oracle

Index observations reach `IndexOracle`, and the HSX reference price reaches
`HsxCreReference`, through one Chainlink CRE workflow, `cre/index-oracle`.
Nothing else can write either value, and no operator host holds a key that
signs one.

```
venues ──► reporter hosts (pnpm oracle:daemon)      GET /observations/<slot>
                     │
                     ▼
          CRE DON nodes: median across reporters, per index
                     │   median across nodes (DON consensus)
                     ▼
        KeystoneForwarder ──► IndexOracle.onReport ──► SettlementManager (window median)

HSX/WHYPE pool slot0 (finalized block, read by the DON)  ┐
Hyperliquid HYPE mid (each node, median across nodes)    ┴► HSX/USD
                     │
                     ▼
        KeystoneForwarder ──► HsxCreReference.onReport ──► HsxPriceOracle (vs. pool TWAP) ──► StrikeMinter
```

## Why reporters

A CRE HTTP response is capped at 250 KB and an execution at 15 requests; the
venue price lists are 0.3–11 MB each. DON nodes therefore cannot read the
venues. Each reporter host reads all venues itself, computes the five indexes
on the five-minute boundary with the committed integer arithmetic, archives the
inputs, and serves a small JSON document:

```json
{ "slot": 1797069900, "reporter": "reporter-a",
  "observations": [ { "indexId": "0x…", "versionId": "0x…", "observedAt": 1797069900,
    "valueE8": "100012345678", "confidenceBps": 9650,
    "constituentRoot": "0x…", "sourceDataRoot": "0x…", "sequence": "5990233" } ] }
```

The endpoint is public and read-only. Run at least three reporters under
separate custody, on separate IPs. One dishonest or broken reporter cannot move
the median; with three reporters, two colluding can.

## What the workflow does (`workflow.ts`, `aggregate.ts`)

Cron `0 1-59/5 * * * *`: one minute after each boundary.

1. Reads `IndexRegistry.versionAt` and `compositionAt` for the slot (10 EVM
   reads): the composition each index must have been priced on.
2. On every node: requests every reporter, discards an answer with any
   malformed field, keeps reporters on the expected composition, requires
   `minReporters` of them within `maxSpreadBps` of their median, and takes the
   median of those (value and confidence).
3. DON consensus: the median across nodes of each value, each confidence and
   an availability flag. An index most nodes could not price is skipped.
4. Encodes the available observations as `Observation[]`, has the DON sign the
   report and writes it to `IndexOracle` in one transaction (about 0.36M gas per
   observation; the configured limit is 2.5M, under HyperEVM's 3M small block).

`sourceDataRoot` on chain commits the reporter set the median was taken over.
The venue inputs behind each reporter's own value stay replayable on that
reporter (`pnpm replay-index`).

`IndexOracle` then checks, per observation: canonical index, scheduled version
and composition root, five-minute cadence, at most 240 seconds old, strictly
increasing slot. A failing observation is skipped and logged (`Skipped`), so it
cannot block the other four.

## HSX reference (`workflow.ts`, `hsx.ts`)

Cron `30 3-59/5 * * * *`: every five minutes, between index reports.

1. The DON reads the HSX/WHYPE pool's `slot0` at the last finalized block.
2. On every node: Hyperliquid's `allMids` (about 25 KB), parsed to HYPE/USD
   with 8 decimals exactly. A node that cannot read it reports itself
   unavailable; if such nodes are the median, nothing is written.
3. DON consensus: the median HYPE mid across nodes.
4. HSX/USD = HYPE × 2^192 / sqrtPriceX96² (token0 WHYPE, token1 HSX, which the
   deployment preflight checks), written as `abi.encode(uint192 usdE8, uint64
   observedAt)` with `observedAt` on the whole minute.

`HsxCreReference` checks forwarder, workflow owner and name exactly as
`IndexOracle` does (both inherit `CreReceiver`), requires a report of exactly
two words (an index report cannot be routed to it, nor this one to
`IndexOracle`), a nonzero value at most 240 seconds old and a strictly later
`observedAt`. `HsxPriceOracle` then requires it to be under 15 minutes old and
within 10% of the pool's on-chain 30-minute TWAP, and StrikeMinter burns HSX
at the lower of the two. If the workflow stops, minting stops; trading and
settlement do not depend on it.

## Configure and deploy

`config.staging.json` and `config.production.json` ship with zero addresses and
`example.invalid` reporter URLs. Fill in:

- `oracle`, `registry`: `HS_INDEX_ORACLE_ADDRESS` and `HS_INDEX_REGISTRY_ADDRESS`
  from the deployment manifest;
- `reporters`: the public HTTPS base URL of each reporter host;
- `minReporters` (3 in production) and `maxSpreadBps` (50);
- `hsx.reference`: `HS_HSX_REFERENCE_ADDRESS`; `hsx.pool` is the HSX/WHYPE pool
  and `hsx.infoUrl` the Hyperliquid info endpoint of the same network.

The CRE CLI and `bun` are needed on the operator's machine; neither is a
dependency of this repository.

```bash
cd cre/index-oracle && bun install
```

```bash
cre workflow simulate index-oracle --target staging-settings
```

```bash
cre workflow deploy index-oracle --target production-settings
```

Deploy from the address given as `HS_CRE_WORKFLOW_OWNER` at contract deployment
and keep the workflow name `hs-index-oracle`: `IndexOracle` refuses reports from
any other owner or name. Chain names are `hyperliquid-mainnet` (forwarder
`0x9eF6468C5f37b976E57d52054c693269479A784d`) and `hyperliquid-testnet`
(forwarder `0x76c9cf548b4179F8901cda1f8623568b58215E62`). Run
`cre workflow supported-chains` after `cre login` to confirm both are enabled
for your organisation. If Chainlink replaces the forwarder, or the workflow
moves to another owner, the timelock calls `setWorkflow` on `IndexOracle` and
`HsxCreReference`.

## What has and has not been run

- The aggregation and the HSX arithmetic are unit-tested
  (`services/api/src/cre-aggregate.test.ts`, `cre-hsx.test.ts`; the HSX price
  matches the on-chain TWAP at the same tick) and the workflow typechecks
  against `@chainlink/cre-sdk` 1.25.0.
- Both report paths (metadata checks, report shape, freshness, replay) are
  covered by the Solidity tests and by `pnpm native:deploy --rehearse`, with the
  deployer standing in for the forwarder.
- The workflow has **not** been compiled to WASM, simulated with the CRE CLI or
  deployed to a DON. Do that on testnet before mainnet. The staging config has
  no HSX pool address: HyperEVM testnet has no HSX/WHYPE pool to read.
