# HyperStrike on HyperEVM with Remix

**Status on December 28, 2026** · The five baskets are recorded locally. No funds have moved. The launch date does not impose a waiting period. The registry activates the initial versions when deployed. The seven-day notice applies to later changes.

## 1. Prepare the release

- Use the reviewed commit. From the project root run `pnpm install --frozen-lockfile`, `pnpm contracts:build`, then `node --import tsx scripts/remix-pack.mjs`. The two files under `output/remix` are the self-contained Solidity source and public inputs. Verify the [basket composition](../apps/web/public/data/launch-baskets.csv) against [genesis](../config/index-genesis.json). Keep the generated files with your release records. Do not regenerate the baskets.
- Obtain the HyperEVM admin Safe, a deployed fee treasury contract, and the separate Chainlink CRE workflow owner. Confirm the Safe can execute transactions, the treasury can handle the intended assets, and the CRE organisation can actually write to HyperEVM. Test the workflow on staging first. See [CRE configuration](CRE_ORACLE.md). Use three independent HTTPS reporters. Confirm data permissions and local eligibility for real-money trading.
- Confirm the cap. This guide assumes **50,000 USDC per market**, not a shared 50,000 limit. If the budget is aggregate, stop before deploying ProtocolConfig. The cap and collection cannot be changed in place.
- Use [HyperEVM mainnet](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm) in your browser wallet. Chain 999, RPC `https://rpc.hyperliquid.xyz/evm`, native HYPE for gas. Confirm [Circle USDC](https://developers.circle.com/stablecoins/usdc-contract-addresses) at `0xb88339CB7199b77E23DB6E890353E22632Ba630f`, 6 decimals. Never paste a seed or private key into Remix.
- If enabling skin discounts, use the [skin-only launch guide](../infra/runbooks/skin-launch.md) for a new collection or verify your existing collection first. For a new one use the separately rehearsed **RangeFinishes.sol** settings in that guide. Verify recipient, 24 families, 1 HYPE price and runtime hash. Do not deploy twice. The skin payment recipient is distinct from the protocol treasury setting.
- Export the public inputs from [.env.native.example](../.env.native.example) in your local shell. Include the reviewed collection if applicable. Supply the external review evidence described in [the release checks](../scripts/native-preflight.mjs). Run `pnpm native:deploy --rehearse` and `pnpm production:check`. Check the report names the exact clean commit and covers this Remix build. Stop on mismatch. The manual route does not enforce the script's checks automatically. Do **not** also run the broadcast script.

## 2. Compile and prepare the existing pool

1. Open [Remix](https://remix.ethereum.org/). Create HyperStrike.sol and paste the complete generated file. Select Solidity 0.8.26, optimizer on, 10,000 runs, via IR on, Cancun. For a compiler configuration file use the settings below. Keep the compiler version selected separately.

```json
{"language":"Solidity","settings":{"optimizer":{"enabled":true,"runs":10000},"viaIR":true,"evmVersion":"cancun","outputSelection":{"*":{"*":["abi","metadata","evm.bytecode","evm.deployedBytecode"]}}}}
```

2. Compile. In [Deploy & Run](https://remix-ide.readthedocs.io/en/latest/run.html) connect the browser wallet, check chain 999 and your deployer account. Leave transaction value at **0 wei** for every step here. Check each wallet simulation, gas estimate and receipt. Do not retry pending transactions blindly.
3. Select **PoolSetup**. Use **At Address** to attach to the existing pool specified in inputs.txt. Never deploy a replacement pool. Call slot0 and read the fifth return value (observationCardinalityNext). If below 1,800, call increaseObservationCardinalityNext with the smaller of current + 100 and 1,800. Recheck after each confirmation. This reserves historical capacity. Verify the actual 30-minute price read before minting STRIKE.

## 3. Deploy in order

Select each contract from the dropdown and expand Deploy to enter the fields separately, left to right. A contract name in this table means the address you recorded for that deployment. Save address, transaction hash and block number after each receipt. Use the same wallet through setMinter. Verify each contract on the explorer using the exact compiled source and settings.

| # | Contract | Constructor arguments in order | Service variable |
|---|---|---|---|
| 1 | ProtocolAccess | Admin Safe | Record for grants |
| 2 | ConfigTimelock | Admin Safe | HS_CONFIG_TIMELOCK |
| 3 | IndexRegistry | ProtocolAccess, version array, root array, methodology hash from inputs.txt | HS_INDEX_REGISTRY_ADDRESS |
| 4 | IndexOracle | IndexRegistry, forwarder, CRE owner, name bytes10 from inputs.txt | HS_INDEX_ORACLE_ADDRESS |
| 5 | ProtocolConfig | USDC, IndexOracle, 50000000000, verified RangeFinishes address | Record for factory |
| 6 | STRIKEToken | Connected deployer address | HS_STRIKE_ADDRESS |
| 7 | HsxV3Twap | Pool, HSX, WHYPE, 159, 10000 from inputs.txt | HS_HSX_TWAP_ADDRESS |
| 8 | HsxCreReference | ProtocolAccess, same forwarder, CRE owner, name bytes10 | HS_HSX_REFERENCE_ADDRESS |
| 9 | HsxPriceOracle | ProtocolAccess, HsxV3Twap, HsxCreReference | HS_HSX_PRICE_ORACLE_ADDRESS |
| 10 | StrikeMinter | STRIKEToken, HSX, ProtocolAccess, HsxPriceOracle, treasury contract | HS_MINTER_ADDRESS |
| 11 | FeeVault | USDC, treasury contract | HS_FEE_VAULT_ADDRESS |
| 12 | SettlementManager | IndexOracle, ProtocolAccess, treasury contract | HS_SETTLEMENT_ADDRESS |
| 13 | NativeBinaryMarket | No arguments. Leave the implementation uninitialized. | Record for factory |
| 14 | MarketFactory | ProtocolAccess, ProtocolConfig, STRIKEToken, SettlementManager, FeeVault, NativeBinaryMarket | HS_FACTORY_ADDRESS |

**After step 10**, open STRIKEToken and call setMinter with the verified StrikeMinter address. This is a one-time transaction. Read minter() back before proceeding. Never use the deployer as minter. If consciously opting out of skin discounts at step 5, use the all-zero address for the collection only.

## 4. Authorize and verify

- In the Safe transaction builder import the ProtocolAccess ABI from Remix. Target ProtocolAccess. Execute six grantRole calls with the hashes from inputs.txt. Give CONFIG_ROLE, ORACLE_ADMIN_ROLE, RAIL_ADMIN_ROLE and TREASURY_ROLE to ConfigTimelock. Give PAUSER_ROLE and RESOLUTION_ROLE to the admin Safe. Confirm each with hasRole. The deployer cannot do this for the Safe.
- Check the five VersionScheduled logs against the launch inputs. Confirm both receivers' forwarder, workflowOwner and workflowName, the two-day timelock, pilotCap, collateral, collection and factory wiring. Record the first deployment block as HS_DEPLOYMENT_BLOCK. Set HS_COLLATERAL_ADDRESS to USDC. Keep keeper secrets on the keeper host only.

## 5. Start services outside Remix

1. Populate service variables from the table. On each reporter run `pnpm oracle:daemon --dry-run` with the same genesis and no optional relay key. Then run `pnpm oracle:daemon` continuously with distinct HS_REPORTER_ID, HTTPS proxy and HS_REPORTER_HOST configured. Give one keeper a dedicated funded HS_KEEPER_KEY. Verify all three /observations/<slot> responses.
2. Follow [CRE deployment](CRE_ORACLE.md) with the actual registry, oracle, reference receiver and reporter URLs. Keep the workflow name hs-index-oracle. Verify repeated confirmed onchain updates and a valid HSX quote. Without these, stop.
3. Start `pnpm chain:index --watch` and `pnpm --filter @hyperstrike/api start` with the same persistent database and configuration. Verify /v1/oracle/status, /v1/indexes, /v1/markets and /v1/opportunities. Reverse proxy /v1 to that service.
4. Set VITE_DATA_MODE=api, VITE_NATIVE_FACTORY_ADDRESS=MarketFactory, VITE_COLLATERAL_ADDRESS=USDC, VITE_STRIKE_MINTER_ADDRESS=StrikeMinter, VITE_STRIKE_ADDRESS=STRIKEToken, VITE_FEE_VAULT_ADDRESS=FeeVault and VITE_RANGE_FINISH_ADDRESS=RangeFinishes on Vercel. Substitute addresses, never contract names. Build and verify the preview before promoting. Do not put keys in web variables.
5. Follow [Opening day](TRADING_DAY.md) for a single pilot, then the remaining four. Verify a fresh official price, approve and burn 1 STRIKE and provide 100–12,500 USDC per market. Traders approve USDC and confirm BUY separately, then SELL before the cutoff or redeem after resolution. Confirm the complete lifecycle in rehearsal before accepting deposits.
