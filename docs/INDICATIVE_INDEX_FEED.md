# Published index feed

The website shows the five indexes computed with methodology
[HS-MVA-2](INDEX_METHODOLOGY.md) from seven marketplaces read directly
(Skinport, Market.CSGO, DMarket, Waxpeer, LIS-SKINS, CSFloat, White.Market) and,
when `HS_CSPRICEAPI_KEY` is set for the job, eight relayed ones. The publisher reads the active indicative composition and applies the same
integer arithmetic as the oracle. Markets settle only on `IndexOracle`
observations. Prices are in USD and market collateral is USDC.

## Default release: static snapshots

The browser reads `/data/indicative-indexes.json` and `/data/hsx-ohlcv.json`.
`pnpm dev` starts only the front end and `pnpm build` copies the checked-in
snapshots without network access.

`pnpm snapshots:publish` restores history from the last published JSON, reads
every venue once, recomputes every index and atomically replaces the
snapshot. It needs at least three venues; with fewer the previous files are
left untouched. A failed chart request keeps the prior candles. No database,
wallet or credential is published.

The GitHub Actions schedule targets five-minute updates. Runs can be delayed.
The browser marks quotes stale after 15 minutes. Keep full observations for
90 days, hourly closes after that, and daily OHLC for all dates. Gaps remain
visible. Older reconstructed and superseded preview segments are excluded
from returns.

The job runs `pnpm snapshots:publish --freeze`. On 28 December 2026 UTC it
locks the initial registry baskets. Monthly indicative rotations after
that use the [continuity rules](INDEX_METHODOLOGY.md#continuity-and-performance).
If the initial freeze misses its day, publication stays in preview and the
workflow warns. Ordinary local publication does not rotate baskets.

The job also commits `apps/web/src/paperOpenings.json` with the first
observed price for each new paper listing. Existing openings stay fixed
until expiry, even across browser reloads or basket changes.

The last state of the earlier single-venue preview is archived at
`/data/indicative-indexes.skinport-preview-v1.json` and is not continued.

## Optional runtime API

`GET /v1/indicative/indexes` serves the same feed from the API process
(`VITE_DATA_MODE=api`, `pnpm dev:full`). Refresh is demand-driven with a
five-minute cache, so history has gaps while nobody requests it.
`HS_INDICATIVE_ENABLED=false` stops upstream reads; the last value stays
visible and is marked stale. `HS_DISABLED_VENUES=skinport,…` removes venues
without a deployment.

## Limits

- Skinport allows 8 requests per 5 minutes per IP and penalises repeat
  offenders for up to an hour. The feed makes one request per run and never
  retries it. Run the snapshot job, the API and each oracle host on different
  IPs.
- The endpoints are public, but no venue has granted a commercial data licence.
