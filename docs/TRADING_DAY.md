> **Historical architecture.** This document describes the earlier release. For the autonomous contracts, direct Chainlink workflow, static client and settlement rules, use [the current deployment guide](REMIX.md). Do not combine these procedures.

# HyperStrike opening day

## Go or hold

The proposed 50,000 USDC ceiling applies to each market independently. Five markets could lock 250,000 USDC combined. There is no shared portfolio limit. Confirm this scope and a separate funding budget before deployment. At this setting each seed can range from 100 to 12,500 USDC.

The deployment rehearsal uses a private fork, temporary governance accounts and simulated CRE delivery. Fork addresses, prices and transactions must never enter a production configuration. The public chart is indicative. Only confirmed observations from the configured IndexOracle can authorize a new market.

Use the [launch runbook](LAUNCH.md) for deployment and [CRE setup](CRE_ORACLE.md) for the reporters and workflow. The current official basket day is December 28, 2026 UTC. The initial seven venues are fixed. Leave the optional relay key unset for this version. Verify venue terms and applicable trading restrictions before opening.

1. Supply the reviewed Safe, treasury contract, collateral, CRE owner, RPC and release evidence. Configure the verified finish collection before deploying ProtocolConfig if using skin discounts. Without it this version charges flat fees. Set the approved cap and seed budget. A cap below 400 collateral units cannot support the minimum seed.
2. Run the preflight, local rehearsal and approved deployment in the order documented in the runbook. Archive the real manifest and verify the deployed bytecode, role grants and pause controls. Keep the signer and keeper secrets out of the web build.
3. Start three independent reporters, the CRE workflow and the settlement keeper. Verify the actual forwarder and workflow owner. Require fresh onchain reports for all five indexes and a working STRIKE quote. No trading from static snapshots.
4. Configure the API and indexer with the manifest, same persistent database and chain 999 RPC. Run `pnpm chain:index --watch` and `pnpm --filter @hyperstrike/api start` as separate processes. Alert on either exiting. Check `/v1/oracle/status`, `/v1/indexes`, `/v1/markets` and `/v1/opportunities` against chain state. A reorg requires investigation before resuming.
5. Proxy same-origin `/v1` to that API. Build and deploy the web app with the manifest's public VITE variables including `VITE_DATA_MODE=api`. Static builds intentionally disable wallet trading. The static-only validation command is not an API deployment test.
6. Verify opening, quoting, trading, portfolio reconciliation and redemption on a rehearsal deployment before a funded pilot. On mainnet start with one approved market and verify the factory event, collateral, balances and trader ticket before creating the other four.

## Opening inventory

Create one weekly LEVEL market per index. Each asks whether the index will settle **at or above** the nearest contract-approved weekly grid point. HS-CS50 covers the broad economy, HS-KNIFE20 knives, HS-GLOVE10 gloves, HS-BLUE20 premium collectibles and HS-CASE20 cases. The Create page derives the levels from fresh canonical prices. Verify the actual threshold, Friday date and existing markets before signing. An existing slot cannot be created twice.

The creator needs one STRIKE per market. Each seed is at least 100 USDC and no more than one quarter of the market cap. Five minimum seeds require 500 USDC and five STRIKE, plus gas. Seed funds are at risk. These are contract limits, not an instruction to spend. A creator without STRIKE requests a live mint quote, approves HSX to the verified minter, then supplies the quoted HYPE and burns HSX. The price follows outstanding supply. Review wallet allowances and the fresh quote before signing.

Choose **Create → Weekly openings**, review the contract terms and enter the seed. Approve STRIKE and collateral to the verified factory. A successful create burns one STRIKE and deposits the seed into the new market. Verify the MarketCreated log and wait for confirmation and indexing. A failed create may leave approvals in place. Check them before retrying.

## Trader walkthrough

1. Select the live onchain market, choose YES or NO, then BUY. A shot opens the ticket. Wallet confirmation commits the trade. A paper ticket cannot be redeemed. Check chain 999, factory registration, market address, underlying index, threshold and closing time.
2. Use USDC as collateral for the native USDC deployment. Keep HYPE for gas. Traders need neither STRIKE nor HSX. Request the onchain quote. Check the fee, expected shares and minimum received. The UI applies 1% slippage tolerance and a two-minute deadline. Approve collateral to the specific market when required, then confirm BUY. Approval alone never opens a position.
3. Verify the receipt and **Portfolio → Onchain**. Each market accounts for its own outcome balances. To exit before close, choose SELL and enter outcome units. The AMM quotes collateral back after fees. Liquidity and price impact can limit exits.
4. Weekly trading locks Friday at 15:45 UTC. Resolution is scheduled for 16:00 UTC. The manager uses the median of eligible observations within five minutes either side, widening to 15 and then 60 minutes if needed. The publication window must elapse. After 24 hours without a valid window, the market can be proposed INVALID. A proposal has a one-hour challenge period. A challenge can delay finalization. The keeper or another caller must finalize on chain.
5. After finalization, open the position, refresh the quote and confirm **Redeem final claims**. A winning unit pays one USDC, a losing unit zero, and INVALID pays half on each side subject to token rounding. Creators redeem the residual pool separately and claim their 30% share of trading fees through the fee vault.

### Worked example

With untouched reserves of 100 YES and 100 NO, a gross 10 USDC purchase at the standard 20 basis point fee pays 0.02 USDC in fees. The remaining 9.98 buys 19.054377 YES units under the contract's rounding rules. Holding them to a YES result returns 19.054377 USDC before gas, while NO returns zero. This is an example, not a live quote. Market prices move with trades. A configured finish collection can reduce trading fees to 10 basis points.
