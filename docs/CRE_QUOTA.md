# Settlement data and request budget

**Staging update.** The [four-source keyless candidate](KEYLESS_SETTLEMENT.md) has separate linked baskets and a separate Remix pack. Production still uses the original configuration described below.

Each scheduled execution reads the market hub at a finalized block. A successfully seeded market sets one bit for its index and UTC expiry. A zero mask stops execution before secret access, HTTP, signing or writing. Multiple markets on the same index and date share observations. The five bits in order are CS50, KNIFE20, GLOVE10, BLUE20 and CASE20.

The workflow checks seven slots per day. At 15:00 and 15:45 UTC it captures the leading endpoints needed if the normal window fails. At 15:55, 16:00 and 16:05 it collects the primary median. The 16:15 and 17:00 checks skip indexes with a usable earlier window or a missing leading endpoint for that recovery window. Results require at least three qualifying samples, both endpoints and no gap larger than the window radius. The 15:00 fallback observation can be public before trading closes. A market created later may lack that fallback.

## Default exact-name pricing

Each Chainlink node forms the union of titles from the due baskets. DMarket receives one aggregated-prices POST. Market.CSGO and Waxpeer each receive up to seven interleaved batches of at most 12 names. The maximum is 15 HTTP calls per execution under [CRE quotas](https://docs.chain.link/cre/service-quotas). Responses above 245,000 bytes are discarded. The cap is a rejection rule. Returned listing metadata has variable length, so name counts alone cannot prove compliance.

| Due indexes | Unique titles | Calls per node per sampled slot |
|---|---:|---:|
| None | 0 | 0 |
| GLOVE10 | 10 | 3 |
| CS50 | 50 | 11 |
| All five | 82 | 15 |

DMarket returned 82 offers in 15,886 bytes and GLOVE10 in 2,100 bytes in a local live check. Authenticated endpoints have fixture coverage only. [Waxpeer mass-info](https://docs.waxpeer.com/api/buy-items/mass-info) and [Market.CSGO search-list-items-by-hash-name-all](https://market.csgo.com/docs-v2) return up to 50 listings per name. The workflow takes the lowest eligible USD ask and uses unique listed count times that ask for conservative depth. Both use integer thousandths of a dollar. DMarket uses USD cents and reported offer count. Each source is timed at request slot, with no independent timestamp for the underlying listings.

At least three direct venue quotes must survive per priced item. The original venue bases, outlier rules, minimum 90% basket weight and 85% publication confidence apply. Two titles lack one required base at genesis, so BLUE20 and CASE20 can each lose 5% coverage before any outage. With three sources, losing an entire venue prevents publication. Never fill gaps from a website, alternative name or unsigned snapshot.

## Optional fourth direct source

[White.Market search](https://api.white.market/docs_partner/api/query/market_list.html) supports distinct listings by exact Steam hash name. Only 62 names have White.Market bases. CASE20 has none. The partner query asks for the cheapest listing per eligible name and counts one observed listing for depth. Partial pages, duplicate names, GraphQL warnings and errors invalidate the partner response. An aggregator such as [CSCHEAP](https://cs.cheap/en/docs/api/reference/prices/batch-prices) can also filter titles, but its results cannot count as multiple direct sources.

Before hashing the workflow, test [partner access](https://api.white.market/docs_partner/3-authorization.html) with a dedicated credential. Set WHITE_PARTNER_TOKEN privately for the local check. For CRE, provision the secret under that name, add its mapping to the private simulation secrets file and set whiteMarket to true in the selected configuration. The checked-in configs leave this off pending verification. The workflow requests a short-lived access token only when an eligible basket is due.

All five baskets together take 1 DMarket call, 6 Waxpeer and 6 Market.CSGO calls of up to 14 names each, 1 partner authentication and 1 White.Market query. This consumes all 15 calls. Larger batches increase oversize risk. GLOVE10 alone takes 5 calls with partner access, CASE20 alone still takes 5 without a partner query. A partner outage can still leave the original three direct votes available.

## Rehearsals

- `node --import tsx scripts/check-direct.mts 31` runs the live, concurrent exact-title requests for all five baskets. It requires the two primary keys and adds partner authentication if configured.
- `node --import tsx scripts/rehearse-all-indexes.mts` runs a separate local pricing check without credentials. It uses public exports for three venues and DMarket's exact request. It replays observed minima and capped counts in synthetic listing payloads. These local exports never enter the CRE workflow. This test cannot establish authenticated prices, actual payload sizes, node rates or settlement readiness.
- From contracts, run `forge test --match-test testAutonomousAllIndexes` with HS_FORK_RPC set. The test seeds five markets on a local fork and simulates three batched forwarder deliveries before settlement and redemption.

## Release checks

1. Obtain dedicated marketplace credentials with no funds or trading authority. Use a USD Market.CSGO account. Treat both credentials as visible to participating nodes and potentially to HTTP infrastructure because the APIs take keys in URLs. Never use a funded account key.
2. With WAXPEER_API_KEY and MARKETCSGO_API_KEY supplied privately in the environment, run `node --import tsx scripts/check-direct.mts` for all titles, or append a decimal mask such as `4` for gloves. The diagnostic uses the same planner and decoder as CRE. A missing key, oversize response, failed batch or insufficient settlement confidence must block launch.
3. For staging simulation use the names in cre/secrets.yaml. For deployment provision the same logical names using [CRE secrets](https://docs.chain.link/cre/guides/workflow/secrets/using-secrets-deployed). Verify marketplace terms and multi-node capacity first. Waxpeer documents 20 calls per minute for regular users. A shared key across three nodes making seven calls each already exceeds that. Arrange sufficient quota before relying on this route.
4. Rehearse a full expiry with production-equivalent limits and all five baskets active. Verify peak bytes and rate limits across nodes, delivery under 240 seconds, missed-sample recovery, zero idle publications, and the 24-hour INVALID path. The local fork simulates report delivery and the HyperCore precompile. It cannot certify marketplace access or DON execution.
