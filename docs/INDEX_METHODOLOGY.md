# Index methodology HS-MVA-2 (multi-venue ask reference)

**Staging update.** The [four-source keyless candidate](KEYLESS_SETTLEMENT.md) has separate linked baskets and a separate Remix pack. Production still uses the original configuration described below.

The [autonomous release](REMIX.md) uses the same integer price and index calculations in the direct Chainlink workflow and the public snapshot generator. The DON reads DMarket, Waxpeer and Market.CSGO directly, with optional White.Market quotes where the basket has a base, for [active settlement windows](CRE_QUOTA.md). Chart snapshots use a broader venue set and may differ. It has not yet been deployed. The public feed may rotate while the settlement version remains fixed.

It supersedes HS-MVA-1 (five venues, signer quorum) and, before that, the
single-venue `skinport-ask-preview-v1` feed, whose last published state is kept
at `apps/web/public/data/indicative-indexes.skinport-preview-v1.json`.

## Indicative snapshot venues

Seven venues are read **directly**, one bulk request each:

| Venue        | Endpoint                                                            | Ask | Bid | Listed depth | Quote time            |
| ------------ | ------------------------------------------------------------------- | --- | --- | ------------ | --------------------- |
| Skinport     | `api.skinport.com/v1/items?app_id=730&currency=USD&tradable=0`       | yes | no  | yes          | per item              |
| Market.CSGO  | `market.csgo.com/api/v2/prices/USD.json` + `prices/orders/USD.json`  | yes | yes | yes          | per list              |
| DMarket      | `api.dmarket.com/marketplace-api/v1/aggregated-prices` (POST)        | yes | yes | yes          | at receipt            |
| Waxpeer      | `api.waxpeer.com/v1/prices?game=csgo`                                | yes | no  | yes          | at receipt            |
| LIS-SKINS    | `lis-skins.com/market_export_json/csgo.json`                         | yes | no  | yes          | at receipt            |
| CSFloat      | `csfloat.com/api/v1/listings/price-list`                             | yes | no  | yes          | `Last-Modified`       |
| White.Market | `export.white.market/v1/prices/730.json` + `.meta.json`              | yes | no  | yes          | `data_as_of`          |

All seven are public, keyless lists of lowest asks keyed by Steam
`market_hash_name`. The CSFloat list is not part of CSFloat's published API
reference; it was verified live on 2026-12-11 and may change without notice.
White.Market rebuilds its export about every eight minutes and stamps it with
the moment its data describes, which is why the maximum quote age is 15 minutes.

Eight additional venues are **relayed** by one
aggregator, [CSPriceAPI](https://cspriceapi.com/) (`/v3/prices/latest`, one
keyed request, lowest listing converted to USD at ECB reference rates): BUFF163,
YouPin898, C5Game, EcoSteam, SkinBaron, ShadowPay, CS.MONEY and [Skin.Place](https://cspriceapi.com/skinplace-api). They are read
only when `HS_CSPRICEAPI_KEY` is set (paid plan), and only for constituents
whose basket was built with them, since each venue needs its own base.

A relayed venue is real market depth but shares one intermediary with the other
seven, so the rules below never let relayed quotes decide a price on their own.

Every venue is read as a _return since its own base_ (step 2 below), so
persistent differences in level (fees, currency conversion, audience) cancel.

Evaluated and excluded: Steam Community Market (wallet funds are not cashable);
CS.Trade, Loot.Farm, Tradeit, PirateSwap and SkinsMonkey (trade-bot valuations,
not listings); Buff.Market (login after the first page); CSGOEmpire (per-listing,
coin-denominated, geo-blocked); BitSkins, Swap.gg, CS.Deals, GamerPay and SkinBid
(API offline or gone on 2026-12-11); Mannco.store, Avan.Market, Haloskins and
SkinSwap (bot-protected); the csgotrader.app price files (rebuilt about once a
day, too old for a five-minute index).

Each DON node requests each direct resource once per execution. Verify venue rate limits and geographic access on the actual network.

## Constituent reference price

For each constituent at observation time:

1. Take each venue's lowest ask, at most 15 minutes old.
2. Rescale it by `constituent base price / that venue's own ask at basket
   approval`. A venue is thus read as a _return since base_. Venues sit at
   persistently different price levels; without this step a single venue
   dropping out moved the index by 1–2%.
3. Take the median and MAD of the **directly read** venues, and reject every
   ask, direct or relayed, further than `max(12.5% of that median, 7.413 × MAD)`
   from it.
4. Require at least **three** surviving directly read venues, otherwise the
   constituent is unavailable for this observation.
5. The reference price is the listed-depth-weighted median, with no venue
   weighted above 40% and all relayed venues together weighted at most 40%.

A compromised aggregator can therefore neither move the band, nor reach the
minimum, nor hold the median: directly read venues always carry at least 60%.

Resting bids (Market.CSGO, DMarket) never set the price; they corroborate it and
feed the confidence score.

Confidence starts at 10,000 bps and loses: 400 if only three directly read venues survive;
up to 700 for quote age beyond five minutes (reaching it at 15); half the tightest bid/ask spread
(300 if no venue has a bid), capped at 1,000; the median cross-venue dispersion,
capped at 1,200; 800 if median listed depth is under $100; 100 per rejected
quote, capped at 400.

## Index

`index = divisor × Σ weight × reference / base`, renormalised over available
constituents. More than 10% of weight missing makes the index unavailable. Index
confidence is the weight-harmonic mean of constituent confidence minus the
missing weight. Below 7,500 the index is UNSAFE and nothing is signed. Market
creation needs ≥ 9,000 on chain; settlement samples need ≥ 8,500.

## Continuity and performance

The first observation uses a scale factor of 1,000. The 28 December 2026 UTC
approval locks the initial registry composition. The level carries through
that event, and preview observations remain identified as such.

After approval, the first successful scheduled publication each UTC month
selects a fresh indicative basket using the same eligibility and liquidity
rules. Both baskets are valued from one set of venue reads. The incoming
price relatives start at one, so its multiplier is the outgoing level.
A missing constituent, unsafe mark or failed continuity check defers the
entire rotation. The publisher records each effective time, version and
multiplier, archives full outgoing baskets under `config/index-history/`
and writes subsequent rotations to `config/index-current.json`.
The autonomous registry and the workflow retain the original basket. A different settlement composition requires a new deployment.

The feed targets five-minute observations. Keep 90 days at full resolution,
then one close per UTC hour, plus UTC daily open, high, low and close.
Returns are 100 × (latest / reference − 1). The reference is the last
observation at or before the window boundary, within 15 minutes or one hour
for hourly history. Missing references show a dash. YTD starts at January 1
00:00 UTC, 1Y is a calendar year, and ALL starts at the earliest continuous
methodology observation. Exclude reconstructed and rescaled older series.

Paper MOVE markets fix the first published observation in each listing
cycle, starting at the previous trading cutoff, and keep it through expiry.
Signed MOVE markets use the creation observation committed in the definition.
The target is the opening level multiplied by one plus or minus the move.
The displayed remaining move is measured from the latest indicative level.

## Publication and settlement

Each Chainlink node prices only due baskets at the primary and recovery slots. Each node withholds an unsafe index. The workflow aggregates availability, value and confidence by median and publishes observations from the pinned workflow through the production forwarder. The source field commits to the input policy, slot and agreed results, without archiving raw venue responses. The maximum publication delay is 240 seconds. STRIKE minting reads the pool and HyperCore directly.

A market stops trading 15 minutes before it resolves, so no trade can be made
once the ±5-minute settlement window can be observed. **Settlement is the median
of the observations over ±5 minutes**, falling back to ±15 minutes and then
±1 hour when observations are missing; both ends of the window must be present
and an even count takes the mean of the two middle values. One bad five-minute
print therefore cannot decide a market. The settlement policy id is `HS-CRE-MEDIAN-5M-15M-60M-V1`.

## Genesis baskets

`pnpm genesis:build` selects the baskets deterministically from a live snapshot
(`services/api/src/genesis.ts`); nothing is hand-picked. Before the base day it
writes preview baskets (`--force` to replace existing ones); on the base day it
writes the official ones, once; after that it refuses to run. A candidate must:

- be quoted inside the band on **at least five directly read** venues, with
  cross-venue ask dispersion ≤ 12.5% among the accepted quotes. Every venue
  whose quote was accepted, relayed ones included, is mapped and given a base;
  a venue whose quote was rejected is simply not mapped;
- have a resting bid within 15% of the ask on at least one venue;
- have been listed on Skinport for ≥ 30 days (cases: ≥ 90);
- meet a minimum of Skinport sales in the last 30 days (knives/gloves 8, premium
  5, weapons 150, cases 80);
- not be StatTrak, Souvenir, or a Doppler (phases are not fungible under one
  name); cases must be ≥ $1 so a one-cent tick is under 1%.

Candidates are ranked by 30-day traded USD volume on Skinport (the only public
sales tape) with one wear per skin and caps per family and finish.

| Index      | Composition                                                                                              |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| HS-CS50    | 15 knives (30%), 8 gloves (15%), 12 weapon skins $5–$100 (25%), 10 cases (20%), 5 premium weapons (10%)  |
| HS-KNIFE20 | 20 knives, equal weight, ≤ 2 per knife type, ≤ 4 per finish                                              |
| HS-GLOVE10 | 10 gloves, equal weight, ≤ 2 per glove type                                                              |
| HS-BLUE20  | 20 weapon skins ≥ $100, equal weight, ≤ 4 per weapon                                                     |
| HS-CASE20  | 20 cases, equal weight                                                                                   |

The result is `config/index-genesis.json`. Its per-index `compositionRoot`
(weights, base prices and per-venue bases) is written into `IndexRegistry` at
deployment, and every published observation must carry it.
`config/index-genesis.exclusions.json` lists near-miss candidates and the gate
each failed. The official file is the committed composition and is never
regenerated. Later compositions go through `IndexRegistry.schedule` with seven
days' notice.

## Known limits

- **Asks, not trades.** Only Skinport publishes a sales tape, so the index is an
  executable-ask index. Moving it requires changing the lowest ask on
  venues holding more than half of the capped weight (never fewer than two),
  and only within the 12.5% band the other venues set.
- **Uptime and history gates are bootstrap proxies.** `uptimeBps` is the number
  of directly read venues quoting at approval against the required five and `historyDays` is Skinport listing age; there
  is no 30-day multi-venue archive yet. The autonomous workflow does not archive raw responses.
- **Base prices come from a single snapshot.** A venue whose ask was anomalous
  at approval reads slightly off until the next rebalance; the median bounds the
  effect.
- **Published feed vs. oracle.** The website snapshot is computed by a scheduled
  job from one host. Only `IndexOracle` observations settle markets.
- **Relayed venues.** CSPriceAPI converts CNY and EUR prices at hourly ECB rates
  and rounds to cents; its venues refresh about every five minutes. They need a
  paid key, and they only take effect once baskets are built with the key set.
- **Chainlink limits.** The current direct feeds exceed the default response limit. Production is blocked until the full workflow passes under approved limits.
- **Terms of use.** These are public endpoints, but none of the venues has
  granted a commercial data licence. Review each venue's terms before relying
  on them for a product that charges fees.
