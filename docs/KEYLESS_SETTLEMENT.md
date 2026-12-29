# Keyless settlement rehearsal

This is a staging candidate. The original frozen configuration and production workflow settings remain in place. All four public routes were tested from a local HTTPS client without marketplace keys. No app server, aggregator, operator price signature or lower quorum was introduced.

## Sources and constraints

| Venue | Request for all five baskets | Largest response in repeat check |
|---|---|---:|
| [DMarket](https://api.dmarket.com/docs/) | One exact-title POST for 82 names | 15,893 B |
| [Waxpeer](https://docs.waxpeer.com/api/buy-items/prices) | Seven public filtered searches for cases, three wear levels and three unpainted knives | 110,947 B gzip |
| [Market.CSGO](https://market.csgo.com/api/v2/prices/USD.json) | Six partial reads of the public USD list | 244,000 B each |
| [CSFloat](https://csfloat.com/api/v1/listings/price-list) | One compressed public price list through CRE Confidential HTTP | 303,635 B gzip |

DMarket, Waxpeer and Market.CSGO use 14 regular HTTP calls. CSFloat uses one additional [Confidential HTTP](https://docs.chain.link/cre/reference/sdk/confidential-http-client-ts) call. [Chainlink quotas](https://docs.chain.link/cre/service-quotas) list 250 KB per regular response and 500 KB per confidential response. CSFloat requires the second capability for size alone. It returns one shared enclave result to the workflow, which counts as a single marketplace. Each node prices its baskets with the other direct feeds. No partner secrets are read in this mode.

The workflow checks the finalized hub before any marketplace request. Selected baskets determine the names, searches and byte windows. CSFloat still requires its compressed catalogue. Only exact requested names can vote. Market.CSGO must return partial HTTP 206 responses sharing the same strong ETag and total file length as the timestamped USD header. File ordering can drift. CSFloat's price-list route is undocumented. Changes to HTTP compression, response headers, access policies or freshness can remove a vote.

## Separate linked basket version

The frozen BLUE20 and CASE20 each lacked a DMarket base for one name. The original replay failed several single-source exclusions. The candidate runs the existing eligibility, ranking and concentration rules with the added requirement that every selected name has an accepted base on each of the four direct venues. The original and candidate baskets were priced at the same transition snapshot to preserve level continuity. The candidate changes five CS50 seats, two GLOVE10 seats, two BLUE20 seats and three CASE20 seats. KNIFE20 membership is unchanged. No frozen history was edited.

CASE20 removes Shadow Case, eSports 2014 Summer Case and CS:GO Weapon Case 2. It adds Huntsman Weapon Case, CS:GO Weapon Case 3 and Winter Offensive Weapon Case. Both basket versions use 82 unique names.

- [Frozen configuration](../config/index-genesis.json)
- [Linked candidate](../config/index-keyless.json)
- [Public source planner and decoder](../cre/index-oracle/public.ts)
- [CRE workflow](../cre/index-oracle/workflow.ts)

## Test results

The table gives confidence percentages from a repeat public snapshot. The test fetches each response once, removes one venue at a time and recalculates the indexes from the remaining bodies. It also checks each individual plan using the corresponding response subset. The normal settlement threshold is 85%. These are sample results, with no guarantee of future availability.

| Excluded | CS50 | KNIFE20 | GLOVE10 | BLUE20 | CASE20 |
|---|---:|---:|---:|---:|---:|
| None | 97.55 | 98.05 | 97.54 | 95.37 | 96.17 |
| DMarket | 92.78 | 92.90 | 92.90 | 92.81 | 92.87 |
| Market.CSGO | 93.61 | 94.05 | 93.54 | 91.72 | 92.19 |
| Waxpeer | 93.55 | 94.05 | 93.54 | 87.05 | 92.19 |
| CSFloat | 93.64 | 94.13 | 93.63 | 91.70 | 92.24 |

All 40 outage checks passed. The independent case-only rehearsal found an omitted byte window for Winter Offensive Weapon Case. The planner now requests that section even without knives or gloves. A second simultaneous outage leaves too few votes, so the workflow withholds the result. Unusable windows follow the existing recovery and INVALID policy.

## Reproduce

Install the root dependencies and run `npm ci --ignore-scripts` in cre/index-oracle. From the repository root run

```sh
node --import tsx --test cre/index-oracle/public.test.mts
node --import tsx scripts/check-public.mts 31
node --import tsx scripts/check-public.mts 16
node --import tsx scripts/remix-pack.mjs --keyless
```

The staging pack is written separately to output/remix-keyless. The staging CRE configuration selects the candidate. Keep the candidate's roots and version IDs paired with this workflow. The normal Remix command and production configuration still select the original baskets. To generate a fresh proposal for review, run `node --import tsx scripts/prepare-public-baskets.mts`. It writes only to output/keyless, and uses the public bulk sources and sales tape once for selection.

## Before enabling production

Confirm access to Confidential HTTP, support for Range and Accept-Encoding, retained gzip bytes and response headers, and execution memory and time on a real CRE network. Rehearse all five expiries together with the target forwarder, contract addresses and production limits. Repeat with each provider unavailable. Confirm permitted use and multi-node rate capacity. Reject launch if the DON transparently decompresses large responses before quota checks or strips required headers. Never mix the candidate roots with a workflow pinned to the original baskets. Review and approve the linked basket changes before any production switch.
