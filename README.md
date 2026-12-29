# HyperStrike — Trade the CS2 Economy

Five canonical CS2 economy indexes. Native, fully collateralized binary markets on HyperEVM. A browser-first trading terminal with an optional first-person range.

**Autonomous release · prelaunch.** See the [three-step Remix guide](docs/REMIX.md). The static client reads HyperEVM directly. Chainlink queries three venues with optional White.Market coverage only for expiring markets. [Authenticated venue and DON checks](docs/CRE_QUOTA.md) remain outstanding. The fork uses simulated deliveries and the code has not been audited or deployed.

See the [keyless staging rehearsal](docs/KEYLESS_SETTLEMENT.md) and [24-range art inventory](docs/RANGE_INVENTORY.md).

**Prices.** Charts use indicative public snapshots. Only the pinned Chainlink workflow can supply settlement observations. The launch baskets are immutable for this deployment. Monthly public rebalances may diverge from these baskets. [Methodology](docs/INDEX_METHODOLOGY.md).

## Run locally

Use Node **22.13+** (Node 24 recommended), pnpm 11.7, and Foundry for Solidity tests. pnpm is the JavaScript package manager used by this monorepo.

```sh
pnpm install
pnpm dev
```

This starts only Vite on `localhost:1337`. It serves
the same checked-in snapshots as production. Open the printed URL in Chrome or
Firefox for mouse capture. Paper trading and the sports demo require no wallet.

## Optional wallet finishes

The local 8/8 qualification unlocks a free finish for all six weapons. To offer a permanent wallet-bound mint for 1 HYPE plus gas, follow the [range finish deployment guide](infra/runbooks/range-finishes.md). Anyone can mint directly without playing. The web build needs the deployed collection address. Holding and restoring a minted family only requires the collection address and the connected wallet.

### Paper predictions with live skin minting

Follow the [skin launch plan](infra/runbooks/skin-launch.md) for a static market build with real 1 HYPE skin purchases. It covers Remix deployment, `pnpm skins:check`, restricted rollout and recovery mode. The full native market launch is a separate release.

## Deploy the static release

Build with `pnpm install --frozen-lockfile && pnpm build` from the repository root.
Publish **`apps/web/dist`**. Leave `VITE_DATA_MODE` unset (or set to `static`).
Configure your host's SPA fallback for page routes, but serve `/data/*.json` as
real files. No API process, database, signing keys or contract deployment is needed.

`.github/workflows/publish-snapshots.yml` targets five-minute updates and supports
manual runs. Enable GitHub Actions with repository-content write permission and
allow this workflow to push data commits to `main`. Each run extends the history in
`apps/web/public/data/indicative-indexes.json`; baskets and base prices come from the
committed `config/index-genesis.json`. Fewer than three venues answering preserves the
prior snapshot; the browser marks old data stale based on source timestamps.

**Hosting requirement:** your Git-connected static host must redeploy on snapshot
commits. This repo does not contain hosting credentials or a production deployment
workflow. GitHub-token pushes do not trigger other GitHub Actions workflows; if
you deploy through Actions, add deployment to the snapshot workflow itself. Verify
both `/data/indicative-indexes.json` and `/data/hsx-ohlcv.json` on the live domain.
Use short/revalidated cache lifetimes for these files, not immutable asset caching.
Scheduled runs and host builds may be delayed, so this is a periodically published
preview, not a real-time price service.

Run `pnpm snapshots:publish` manually to refresh the public files (network needed).
Normal builds never fetch providers. Do not delete the published index snapshot:
it contains the persistent preview baseline. For a wallet build set VITE_DATA_MODE=chain and VITE_NATIVE_FACTORY_ADDRESS to the verified hub. The browser discovers all other trading addresses from that hub. Legacy deployment scripts are not part of this release.

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm static:check
node --import tsx scripts/remix-pack.mjs
node --import tsx scripts/check-direct.mts
```

## Product model

`venue asks → constituent reference prices → canonical indexes → index markets`

- **HS-CS50**, **HS-KNIFE20**, **HS-GLOVE10**, **HS-BLUE20**, **HS-CASE20** are the only market underlyings. Individual skins are data constituents, never market IDs.
- **LEVEL** settles against an explicit creator-selected level. Percentage MOVE requires an opening reference and is disabled in this release.
- **HSX → STRIKE:** minting capacity burns actual HSX supply and pays an integrated HYPE mint cost. The existing HSX address is `0xab5dbc5a6070d066697d8e55471877ea4343ece3`; its reviewed deployment behavior must still pass launch preflight.
- **Create:** burning exactly one STRIKE, seeding stablecoin liquidity, and registering a unique market happen atomically.
- **Trade:** native complete-set AMM with a 20 bps base fee. [Minted skin families](docs/INDEX_NATIVE_SPEC.md#skin-ownership-and-trading-fees) reduce it to as little as 10 bps on eligible markets. Creators receive 30% of the fee collected. No participation burn.
- **Resolve:** signed index observations, deterministic settlement windows, permissionless finalization, then claim redemption. Fees are segregated from outcome backing.
- **Range:** one target hit stages one contract. It does not send an order. Review and explicit confirmation are required; live range tickets appear after a verified deployment is configured.

HIP-4 is a future optional adapter, **not the V1 execution dependency**. World Cup is retired from primary navigation. Historical paper, demo, and legacy World Cup records are preserved and available through Portfolio → Historical archive. Legacy HIP-4 code/contracts remain for reference but are not imported into the new execution path.

## Repository

```text
apps/web/                   React terminal, paper ledger, native wallet actions, Three.js range
packages/index-core/        Pure integer reference-price/index/settlement calculations
packages/market-types/      Canonical index IDs, market definitions, calendars and hashes
packages/oracle-types/      Signed observation schema
packages/sdk/               AMM and integrated mint-curve quote math
services/api/               Append-only store, providers, engine, API, sign/replay/index CLIs
contracts/src/native/       HyperEVM index-native contracts
contracts/test/             Integration, invariants and fuzz tests
infra/                      Monitoring and operational runbooks
docs/                       Improved specification, coverage and release status
```

## Settlement checks

Follow the [direct data checks](docs/CRE_QUOTA.md) and [deployment guide](docs/REMIX.md). The historical reporter daemon is outside the autonomous release.

## Design and assets

[DESIGN.md](DESIGN.md) defines grounded industrial materials, mint/teal brand surfaces, orange accents and readable financial state. The range has local 2K PBR maps, contact occlusion, fixed-resolution rendering, restrained bloom and shoulder-aligned weapon convergence. It does not use ray tracing or Valve game assets. All 22 ranges share the detailed AK, five other weapon finishes, fitted gloves and material-specific impacts. Each venue has its own lighting, props and breakable targets. See the [range art playbook](docs/RANGE_ART_PLAYBOOK.md) for gameplay captures, the map and weapon reference, the Horde asset pipeline and repeatable browser checks.

Texture and model attribution lives alongside assets in `apps/web/public/textures/README.md` and `apps/web/public/models/README.md`.

## Which specification applies?

[docs/INDEX_NATIVE_SPEC.md](docs/INDEX_NATIVE_SPEC.md) records the operational clarifications to the supplied Index-Native Production Spec v3. [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) identifies implemented, partial and externally blocked requirements. Older `HYPERSTRIKE_SPEC.md` and `SKINCAST_SPEC.md` are historical and must not be used as current launch instructions.
