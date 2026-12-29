# HyperStrike · Three-step trading deployment

**Staging update.** The [four-source keyless candidate](KEYLESS_SETTLEMENT.md) has separate linked baskets and a separate Remix pack. Production still uses the original configuration described below.

**Hold mainnet funding.** This is the autonomous deployment. The contracts have run on a HyperEVM fork with simulated Chainlink deliveries. The workflow compiles to WASM. The production DON has not run it. DMarket passed a live exact-title check. The other two venues require authenticated size, coverage and multi-node rate checks. Follow the [settlement checklist](CRE_QUOTA.md) before deployment.

## 1. Verify the data path before spending HYPE

Run from the repository root with the approved revision, Node, pnpm and Foundry installed.

```sh
pnpm install --frozen-lockfile
pnpm contracts:build
pnpm typecheck
pnpm test
node --import tsx scripts/check-direct.mts
node --import tsx scripts/remix-pack.mjs
```

Supply the two marketplace credentials privately for the direct check. A zero exit is necessary but does not establish DON feasibility. Test with separate staging credentials, a staging oracle and market hub. The two targets must not share a workflow registry entry. Replace the placeholder addresses. Confirm multiple settlement deliveries and independent review of the exact source, workflow and deployed token behaviour before accepting funds.

## 2. Prepare the source and pinned workflow

- [Remix](https://remix.ethereum.org/) takes **output/remix/HyperStrike.sol**. Compile with Solidity 0.8.26, optimizer enabled for 10,000 runs, via IR enabled, Cancun. Use Deploy & Run with a browser wallet on [HyperEVM 999](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm). Keep the transaction value at zero. Use the same externally owned account for all three creations.
- If enabling skin discounts, verify the existing 24-family collection or deploy it separately with the [skin guide](../infra/runbooks/skin-launch.md). Check its payment recipient and runtime. This is separate from the trading fee recipient.
- Attach PoolSetup at the existing pool in inputs.txt. Confirm slot0's fifth return value is at least 1,800. If smaller, increaseObservationCardinalityNext in steps of at most 100 to 1,800. Wait for each receipt. Confirm an actual 30-minute TWAP read. Do this before recording the deployer nonce.
- Enable [big blocks](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm/dual-block-architecture) on the funded HyperCore deployer using the evmUserModify action with usingBigBlocks true. Re-estimate on the target network.
- The workflow needs the oracle and market hub addresses, and the oracle constructor needs the final workflow ID. Resolve this by predicting all three CREATE addresses. Use the deployer’s **next transaction nonce in decimal**, with no pending transactions. Run `node scripts/chain-plan.mjs PUBLIC_DEPLOYER_ADDRESS NONCE`. Compare its output independently with your wallet. Copy the generated output/remix/config.production.json to cre/index-oracle/config.production.json in your private release workspace. Any intervening transaction from the deployer invalidates the plan.
- From the cre folder, after installing the CRE CLI and the index-oracle dependencies, configure the production RPC, owner and registry. Confirm chain support and the production [forwarder](https://docs.chain.link/cre/guides/workflow/using-evm-client/forwarder-directory-ts). Use the same reviewed binary and configuration for hashing and deployment. The local SDK compilation was tested with Bun 1.3.5. Keep the workflow name hs-index-oracle.

```sh
cre workflow supported-chains
cre workflow simulate index-oracle --target staging-settings --limits
cre workflow hash index-oracle --target production-settings --public_key PUBLIC_WORKFLOW_OWNER
```

Use the **workflow ID**, not a file checksum. Confirm CLI flags with the installed version and [workflow commands](https://docs.chain.link/cre/reference/cli/workflow). This deployment has no workflow replacement key. Updates that change the ID require a new protocol deployment. This also fixes the settlement basket version for the life of this deployment. The workflow owner can stop publication, and cannot sign a replacement price.

## 3. Deploy only the three named entries

Read output/remix/inputs.txt. Paste each constructor field separately in Remix, in this order.

1. **HyperStrikeOracle** takes production forwarder, public workflow owner, bytes32 workflow ID, five version IDs as one array, five composition roots as one array, methodology hash. Require the exact predicted oracle address, pinnedWorkflow, forwarder, workflowOwner and all five registered roots. Stop on any mismatch.
2. **HyperStrikeToken** takes that oracle address and the fee recipient payable address. Verify the recipient can accept native HYPE and claim USDC. It receives no admin rights. The constructor creates the minter, 10- and 30-minute TWAP adapters on the same pool and a cross-check contract. Both use HyperCore HYPE pricing. This checks short-term divergence, with no independent HSX venue.
3. **HyperStrikeMarkets** takes that token address and the verified finish collection address. Use the zero address only to disable discounts permanently. The constructor creates the pricing policy, fee vault and market implementation. Verify oracle(), strike(), fees(), config(), collateral, pilotCap() of 50000000000 raw USDC, minter() and the immutable collection. Save receipts and source verification. Restore small blocks afterwards.

These are three manual deployments. Helper contracts and future market clones have their own addresses. No role grants, separate minter wiring, price signing wallet or human resolution vote are required.

## 4. Start publication and trading

1. Deploy and activate the reviewed Chainlink workflow with the same target, binary, owner and configuration used for its hash. Verify the ID. Verify staging Published events for due baskets at confidence of at least 8,500 and a working onchain STRIKE quote. No prices are published on idle days.
2. Build the static site with `VITE_DATA_MODE=chain` and `VITE_NATIVE_FACTORY_ADDRESS` set to the **verified** HyperStrikeMarkets address. Optional public settings are VITE_HYPEREVM_RPC and VITE_RANGE_FINISH_ADDRESS. No secrets go in this build. Run `pnpm --filter @hyperstrike/web build` then `pnpm static:check`. Check the wallet against chain 999 and compare the UI with direct contract reads.
3. In Create, select an index, direction, daily, weekly or monthly expiry and a fixed positive level with up to two decimals. Review the exact question. There is no opening price report or percentage MOVE market. Each new market burns 1 STRIKE and takes 100 to 12,500 USDC in liquidity. Creators can mint STRIKE by burning HSX and paying the quoted HYPE. Verify the quote and approve each allowance separately. Identical questions cannot be created twice.
4. Traders choose YES or NO, approve USDC to the registered market, then confirm BUY. SELL before 15:45 UTC on expiry day or wait for settlement around 16:00 UTC. All markets on this hub share a **50,000 USDC** locked collateral cap. Outstanding unredeemed collateral still counts.
5. Anyone can call settle(market) or use the ticket’s settlement button. The caller pays gas and supplies no outcome. The contract computes the median using signed slots in ±5 minutes, then ±15 or ±60 if required. The first possible finalization is 16:09 UTC after the last sample’s publication window. If still unavailable after 24 hours, anyone may settle INVALID. Winning units redeem for 1 USDC, losing units for zero and INVALID for half per side with rounding. Claims, creator pool redemption and fee withdrawal are separate transactions. No discretionary challenge period exists on this route.

**Trust boundaries.** The protocol depends on the selected marketplaces, Chainlink execution and availability, the chain, and USDC. Trading does not check feed liveness. A workflow outage can leave markets open until the scheduled close. No one can manually repair missing prices. Unavailability can lead to half-value INVALID payouts, which may differ from a trader’s entry price. Static charts are indicative only.
