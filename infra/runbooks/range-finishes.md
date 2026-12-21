# HyperStrike range finishes

One ERC-1155 token permanently unlocks one finish family for the minting wallet. The contract charges exactly one native HYPE, plus the network's separate gas fee. No ERC-20 allowance is involved. It forwards the payment to the configured treasury or reverts the entire mint. The contract has no upgrade, transfer, burn or admin issuance path. The signing key and treasury are immutable. Review these choices and the contract before deploying with real funds.

For the paper prediction release, follow the [skin launch plan](skin-launch.md) and skip the native market factory section below.

## Deployment

1. Select the HyperEVM treasury that will receive mint revenue. It must accept native payments. Provision a separate signing key for qualification awards. The issuer needs no funds. Use its **public address** as the first constructor argument. Never put its private key in Vite, source control, the deployer account or the client.
2. Run `cd contracts && forge test --match-contract RangeFinishesTest`. With a configured Foundry account and RPC, check `cast chain-id --rpc-url "$HYPEREVM_RPC"` returns 999. Rehearse the following command first. Foundry requires an explicit `--broadcast` for the live transaction, which spends gas.

```sh
forge create src/RangeFinishes.sol:RangeFinishes \
  --rpc-url "$HYPEREVM_RPC" --account "$DEPLOYER_ACCOUNT" \
  --constructor-args "$RANGE_FINISH_VERIFIER" "$RANGE_FINISH_TREASURY"
```

3. Verify deployed bytecode, `PRICE()` (1000000000000000000), `treasury()`, `verifier()` and `FAMILIES()` (18). Retain the contract address and token IDs across releases. Each token includes on-chain JSON and SVG identification. The weapon renderer and its patterns remain game code. Replacing the contract without retaining old balance reads would strand the old collection in the UI.
4. Configure the API process with `RANGE_FINISH_ADDRESS`, `RANGE_FINISH_SIGNER_KEY` and a durable `HS_DATABASE_PATH`. Route same-origin HTTPS POST requests for `/v1/finishes/start`, `/v1/finishes/hit` and `/v1/finishes/award` to it. Keep request bodies out of logs. Rate-limit these routes at ingress. Route a run to one process because active trials live in memory. Back up the SQLite database for unminted qualifications. An outage or restart during a drill can require a replay.
5. Set only `VITE_RANGE_FINISH_ADDRESS` to the verified address in the web build. Market data may remain static. The default unconfigured build allows local play and never requests payment. If disabling new issuance, leave the original contract address configured in the web build so existing wallets can restore holdings.
6. In a rehearsal, complete 8/8 behind the orange line. Open the mint review from the reward screen, then from the briefing. Confirm that the ticket shows the correct wallet and price. Cancel once, then retry. Check the mint event, treasury payment and balance. Clear browser storage, reconnect and select the family. Change accounts and check that wallet-only access clears. Check ownership restoration again with the API stopped.

## Native market discounts

Deploy and verify the collection before the native market factory. Use the build with `familyCount(address)`. Confirm that a new wallet starts at zero and the count equals the number of distinct IDs held after minting. Each trade reads this count, so a reliable, immutable implementation is required. Review the qualification signer as part of the fee policy. A compromised signer can issue unearned authorizations, though the contract still requires payment and enforces one mint per family per wallet.

Set `RANGE_FINISH_ADDRESS` for native preflight and deployment. In the existing `HS_REVIEW_REPORT` JSON include a `finishes` object with the reviewed `address` and `codeHash` (keccak256 of deployed runtime bytecode). The deployment emits the same address for the API and `VITE_RANGE_FINISH_ADDRESS` for the web build. When configured, these addresses must agree. Omitting both the collection and its review entry creates a flat 20 bps deployment. Changing environment variables after deployment cannot enable discounts on an existing factory.

Rehearse with an empty wallet and with one or more minted families. Check the [rate schedule](../../docs/INDEX_NATIVE_SPEC.md#skin-ownership-and-trading-fees), both trade directions, the fee on the market's `Traded` event, and vault accruals. Switch accounts after quoting to confirm that the ticket requires a new quote.

## Qualification and recovery

The free local unlock works offline. An eligible online run starts after the player reaches the line. The API selects each next lane, checks the time and intersects the reported shot ray with the moving silhouette. It records the digest of a random receipt after all eight hits. Inputs originate in the browser and can be automated. This is a timed eligibility check, not an anti-cheat guarantee.

Before minting, treat the browser receipt as a bearer credential. A player may connect after the run. The API issues a ten-minute EIP-712 authorization scoped to the player, family, run, chain and contract. The first successful mint consumes the run across all wallets. A cancelled transaction leaves the receipt usable. Earlier local saves, missed shots, slow or interrupted sessions and lost unminted receipts require a fresh online run to mint. Existing local cosmetics remain available.

After minting the browser reads balances directly from the connected wallet's HyperEVM provider. Recovery needs the same wallet, access to the chain and a game client supporting this contract. The API and browser receipt are no longer required. Losing the wallet can permanently lose access.
