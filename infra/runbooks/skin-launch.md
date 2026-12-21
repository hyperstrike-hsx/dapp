# Launch plan for paper predictions and paid skins

**Proposed release** · Ship the static game and paper ledger, one RangeFinishes collection, and the qualification service. Players can use every earned family locally for free. Minting one family costs 1 HYPE plus network gas and binds it permanently to the paying wallet. A mint cannot be transferred or undone. There is no live prediction trading, deposit, fee revenue, STRIKE issuance, collateral approval or participation burn in this release. The fee ladder only changes paper calculations. Do not promise future financial benefits.

## 1. Before spending funds

| Owner | Decision or evidence required |
| --- | --- |
| Product | Approve the 1 HYPE price, free local alternative, wallet binding and all 18 permanent family IDs. Publish the collection address, recovery limits and support contact. |
| Treasury | Choose a treasury that accepts native HYPE. Test its receiving behavior on a fork. Keep the gas-funded deployment account separate from the treasury and award signer. |
| Engineering | Pin the release commit, compiler and OpenZeppelin version. Arrange independent review of the mint, verifier, payment path and public endpoints. Rehearse on local Anvil with chain ID 999 and simulated funds. |
| Operations | Provision a dedicated signing key with protected backup, a persistent volume, HTTPS routing, rate limits and alerts. Choose a maintenance window and a person authorized to halt the service. |

The signer and treasury are immutable. If the signer is lost, the current contract cannot issue more awards. If it is compromised, disabling the API cannot prevent unauthorized signatures from that key. Resolve whether this risk is acceptable **before deploying**. A replacement collection would need explicit support for existing holdings. The timed drill checks browser-reported inputs and can be automated. Treat it as qualification for a cosmetic, never as proof of human play.

## 2. Rehearse the candidate

Run `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test:js` and `pnpm contracts:test`. Run the following smoke tests with a temporary local contract first. The signature domain uses 999. Public HyperEVM testnet uses a different chain ID, so a testnet run would require a separately configured build, signer domain and wallet checks. [Hyperliquid network reference](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm).

- Reach the firing line and complete 8/8. Check that the reveal persists, the pointer is free and the selected family is correct. Open and dismiss the review, resume, and open the same review from the briefing.
- Try a miss, an offline unlock, a cancelled transaction, a wallet change and an already minted family. Confirm that there is no unintended debit. Verify a new online run can replace a stale receipt.
- With a funded test account, confirm the exact recipient, 1 HYPE value and gas. Verify one `FamilyMinted` event, the treasury delta and the new balance. Try the same receipt and family again. Clear browser storage and reconnect the same wallet to restore it. Disconnect to check wallet-only access clears.
- With and without a wallet, complete a paper buy and sell. Confirm no wallet approval, signature, transaction or runtime market API request. Confirm the paper balance changes and no real asset balances change. Verify the three allowed routes, blocked market routes, stale snapshot warning, wallet recovery during a signer outage and the rollback procedure.

## 3. Deploy the isolated components

1. After approval, follow the [collection deployment procedure](range-finishes.md#deployment) for **RangeFinishes only**. Chain 999 uses HYPE for gas. First run the dry run and review the intended constructor arguments. The approved operator handles broadcast. Verify the source and runtime code independently and record contract address, transaction, block, verifier, treasury, runtime code hash and release commit. Keep these records with the release. Skip native market deployment, oracles, keepers, indexers and the full market launch gates.
2. Run one private API process using `pnpm --filter @hyperstrike/api start`. Set `NODE_ENV=production`, `RANGE_FINISH_ONLY=true`, `RANGE_FINISH_ADDRESS`, a persistent `HS_DATABASE_PATH`, and the protected `RANGE_FINISH_SIGNER_KEY` matching the reviewed verifier. Inject the key at runtime only. Never send it to the static host or build check. Keep the process separate from snapshot deployments. In-flight runs live in memory. Restarting during a drill can require replay. Back up the SQLite database and test its restoration.
3. Before any SPA fallback, proxy only same-origin HTTPS POSTs to `/v1/finishes/start`, `/v1/finishes/hit` and `/v1/finishes/award`. Deny all other `/v1/*` routes. Disable caching and body logging. Protect receipts as bearer credentials. Rate-limit starts and awards separately from hits, and allow eight rapid hits per valid run. Keep the API private except for this proxy.
4. Build the web release with `VITE_DATA_MODE=static`, `VITE_RANGE_FINISH_ADDRESS` matching the verified contract and `VITE_RANGE_FINISH_READ_ONLY=false`. Leave native market, STRIKE, collateral, fee-vault and burn-gate addresses unset. Preserve these settings on scheduled snapshot rebuilds. Keep serving `/data/*.json` from the web host.
5. On the release runner, set the same web settings plus public `RANGE_FINISH_ADDRESS`, `RANGE_FINISH_VERIFIER`, `RANGE_FINISH_TREASURY`, reviewed `RANGE_FINISH_CODE_HASH` and a trusted `HYPEREVM_RPC`. Run `pnpm --filter @hyperstrike/web build && pnpm skins:check`. The check reads the artifact and chain without sending a transaction. It checks market isolation, addresses, chain, code hash, price, family count interface, treasury and verifier. It cannot verify the running signer, proxy or custody arrangements. Publish the exact checked `apps/web/dist` to a restricted preview first.

## 4. Go live and monitor

Use a restricted preview on the production origin. Run through qualification and wallet simulation. With explicit spending approval, have the launch operator mint one family for 1 real HYPE plus gas. Verify the event, payment, cross-device restoration and paper-only trades. Open public access only after all checks pass. Record the transaction hash and approver. Announce real minting only after this step.

During the first hour watch start, hit, award and rejection counts, qualification latency, wallet errors and confirmed mint events. Review rejected runs if responses approach the 560 ms interval between targets. Reconcile treasury receipts against confirmed mints at 1 HYPE each. Recheck the deployment after the first scheduled snapshot update. Stop rollout for any unexpected wallet operation, market route exposure, inconsistent payment or broken restoration.

## 5. Halt new issuance while retaining skins

Immediately block the three routes and stop the signer process. Rebuild with the **same collection address** and `VITE_RANGE_FINISH_READ_ONLY=true`. Run `pnpm static:check`, publish, purge cached HTML and verify that owned families restore and local play still works. The normal `skins:check` intentionally rejects recovery mode. No contract pause is available. Previously signed awards remain valid until their deadline, up to ten minutes after signing. For a suspected key compromise, escalate immediately, disclose the collection status and assess migration before re-enabling any issuance.
