# HyperStrike skin launch

The static game uses simulated prediction balances. Only skin purchases use real HYPE. See [range finishes](range-finishes.md) for ownership and recovery.

## Prepare and deploy

1. Run `pnpm test` and `pnpm skins:rehearse`. The rehearsal uses a temporary local chain with fresh test wallets. It checks all 22 IDs, a direct mint, payment forwarding, duplicate rejection and balance recovery.
2. Run `pnpm skins:rehearse --remix` to flatten, compile and rehearse `output/skin-launch/RangeFinishes.sol`. Set `SOLC` to the path of Solidity 0.8.26 if the compiler is outside the standard Foundry locations. For a read-only gas quote, set `RANGE_FINISH_DEPLOYER` and `RANGE_FINISH_TREASURY` to the public addresses and run `pnpm skins:plan --remix`.
3. Open that file as `RangeFinishes.sol` in [Remix](https://remix.ethereum.org/). Compile with Solidity 0.8.26, optimizer enabled for 200 runs, Cancun, via IR off. Select **RangeFinishes**. Preserve this exact source and compiler settings for verification.
4. Connect the browser wallet on [HyperEVM mainnet](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm) (999). Confirm the recipient can accept HYPE. The single constructor argument `recipient` is permanently set to `0xaFD8F66359E9Ed128405D4D4BB55C3Aedad10D28`. Set deployment value to **0**. Check the estimated gas and sign in the funded deployer wallet. Record the deployment transaction and collection address.
5. Verify the source and deployed runtime against the compiled contract with the treasury immutable resolved. Record the reviewed runtime hash. Check `treasury()`, `FAMILIES() == 22`, `PRICE() == 1000000000000000000` and `familyCount` for a new wallet. Never use a private key in Vercel.

## Activate on Vercel

Set the following public build variables in preview and then production. Leave native prediction contract variables unset.

```sh
export VITE_DATA_MODE=static
export VITE_RANGE_FINISH_ADDRESS='<verified-collection>'
export VITE_RANGE_FINISH_READ_ONLY=false
```

For the read-only local release check, also set the following values in the shell and build with the same public settings.

```sh
export RANGE_FINISH_ADDRESS="$VITE_RANGE_FINISH_ADDRESS"
export RANGE_FINISH_TREASURY=0xaFD8F66359E9Ed128405D4D4BB55C3Aedad10D28
export RANGE_FINISH_CODE_HASH='<reviewed-runtime-keccak256>'
export HYPEREVM_RPC=https://rpc.hyperliquid.xyz/evm
pnpm --filter @hyperstrike/web build
pnpm skins:check
```

Check the preview with a fresh browser. Confirm locked families offer a direct mint, the wallet prompt targets the verified collection for 1 HYPE plus gas, and cancellation leaves ownership unchanged. Confirm an 8/8 run still works offline without payment. Redeploy after setting production variables and check https://hyperstrike.gg.

For recovery, set `VITE_RANGE_FINISH_READ_ONLY=true` and rebuild with the same collection address. Wallet recovery continues to work. This disables the web purchase button only. The contract is public and cannot be paused.
