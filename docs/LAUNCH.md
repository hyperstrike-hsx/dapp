# Launch runbook

See [Opening day](TRADING_DAY.md) for the service sequence, initial markets and wallet walkthrough.

Everything below has been executed against a local fork of HyperEVM mainnet
(real USDC, real HSX, the real HSX/WHYPE pool). Nothing has been broadcast to
mainnet. This page lists what is left, in order, and who has to do it.

## 1. Inputs only the operator can supply

| Input                   | What it is                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `HS_ADMIN_MULTISIG`     | A deployed Safe (contract account) on HyperEVM. Holds every admin role after deployment.                            |
| `HS_TREASURY`           | A deployed contract account that receives protocol fees and slashed challenge bonds.                                |
| `HS_COLLATERAL_ADDRESS` | Explicit choice of collateral. Native USDC is `0xb88339CB7199b77E23DB6E890353E22632Ba630f`.                         |
| `HS_CRE_WORKFLOW_OWNER` | The address that deploys the Chainlink CRE workflow. Index values and the HSX reference price come from it only.   |
| `HS_CRE_FORWARDER`      | Optional. Chainlink KeystoneForwarder; defaults to HyperEVM mainnet `0x9eF6468C5f37b976E57d52054c693269479A784d`.   |
| `HS_CSPRICEAPI_KEY`     | Optional, on every reporter and at the freeze: adds the eight relayed venues. All hosts must agree on it.           |
| `HS_DEPLOYER_KEY`       | A funded throwaway deployer. Rehearsals spent 0.07–0.32 HYPE depending on gas price; fund 1 HYPE. It keeps no role. |
| `HS_KEEPER_KEY`         | A funded hot key on one reporter host that only pays gas for settlement proposals. Holds no role.                   |
| `HS_REVIEW_REPORT`      | JSON attestation checked by `pnpm production:check`: commit, report URI, HSX and collateral findings.               |
| `HS_PILOT_CAP`          | Per-market collateral cap in whole USDC. Proposed default 50,000. Maximum seed 12,500 at this cap.                |

`HS_REVIEW_REPORT` is a deliberate gate. The deployment script refuses to
broadcast without a file naming the reviewed commit and a report URI. The
contracts have had one internal adversarial review (findings below), not an
external audit. An external contract review is required by the release check.

## 2. Fix the basket composition

The freeze records membership, weights and reference prices for settlement. Market prices keep updating. Returns compare the latest index reading with a reading near each rolling boundary. Rebalances link the new basket to the outgoing value so changing constituents alone does not move the chart.

The registry launch baskets are frozen on **Wednesday 6 January
2027 (UTC)**. The snapshot job freezes and commits them on its first run of
that day. GitHub has been starting that job hours late, so to freeze at 00:00 UTC
start the "Publish indicative snapshots" workflow by hand at that time, or
freeze from a trusted machine and commit the result:

```bash
pnpm genesis:build
```

Inspect `config/index-genesis.json` and `config/index-genesis.exclusions.json`
before deploying. From the freeze the file does not change, and the build
refuses to replace it: its composition roots are written into `IndexRegistry`
at deployment and every reported observation must match them. Set
`HS_CSPRICEAPI_KEY` for the freeze if the relayed venues are wanted: a venue
without a base in the frozen baskets is never read afterwards.

Do not deploy before the base day. The composition written on chain would be
the preview, and the on-chain index would keep that earlier base.
`pnpm production:check` and `pnpm native:deploy --broadcast` refuse baskets
whose `generatedAt` is not on the base day, after running every other check, so
the rest of the configuration can be verified beforehand. A rehearsal still runs
on the preview and notes that a broadcast would refuse it.

## 3. Rehearse, then deploy

```bash
pnpm contracts:build
```

```bash
pnpm native:deploy --rehearse
```

```bash
pnpm production:check
```

```bash
pnpm native:deploy --broadcast
```

The broadcast runs the same sequence as the rehearsal: 14 deployments, each
under the 3M-gas small-block limit, plus the pool's observation cardinality
raised to 1,800 so the 30-minute HSX TWAP cannot be starved. `SettlementManager`
is the tightest fit at 2.90M gas; if the small-block limit is ever lowered,
switch the deployer to HyperEVM big blocks for that one transaction. It writes a
manifest containing the environment block for the services and the list of role
grants the multisig must execute. Until the multisig executes them, nothing can
be paused or adjudicated; do that before announcing.

## 4. Run the oracle

Three reporter hosts on three different IPs (Skinport allows 8 requests per 5
minutes per IP), under separate custody, each with the repository at the
deployed commit and the manifest's environment. Each serves
`GET /observations/<slot>` on `HS_REPORTER_PORT` (default 8791); put it behind
HTTPS and make it publicly reachable. Reporters hold no keys:

```bash
HS_REPORTER_ID=reporter-b HS_REPORTER_HOST=0.0.0.0 pnpm oracle:daemon
```

One of them also runs the settlement keeper, which only pays gas to propose
and finalize results anyone could compute:

```bash
HS_REPORTER_ID=reporter-a HS_REPORTER_HOST=0.0.0.0 HS_KEEPER_KEY=… pnpm oracle:daemon
```

`pnpm oracle:daemon --dry-run` computes and prints one cycle without keys or
transactions; run it first on each host. Every five minutes each reporter reads
the venues and computes each index. No host signs or publishes a value.

Then deploy the Chainlink CRE workflow from `HS_CRE_WORKFLOW_OWNER`, with the
deployed oracle, registry and HSX reference addresses and the three reporter
URLs in `cre/index-oracle/config.production.json`: see
[CRE_ORACLE.md](CRE_ORACLE.md). A minute after each boundary its nodes read the
reporters, take the median and write it on chain; observations must land within
240 seconds of their slot. Between those reports the DON reads the HSX/WHYPE
pool and the HYPE mid itself and writes the HSX reference price, so STRIKE
minting works only once the workflow runs. Simulate it on testnet first; it has
not yet been run on a DON.

## 5. Front end

Start the API and continuous chain indexer and proxy /v1 as described in [Opening day](TRADING_DAY.md). Put only the public manifest variables into the web build and run `pnpm build` with `VITE_DATA_MODE=api`. Reserve `pnpm static:check` for the static release. Keep the snapshot job (`pnpm
snapshots:publish`) on a different IP from the oracle hosts.

## Operations

- **Bad print.** The resolution committee calls `IndexRegistry.voidSlots` for the
  affected five-minute slots (at most six hours, within two days). Settlement
  skips them. Declaring an incident halts creation and trading on that index
  going forward; it never rewrites past observations.
- **Pause.** `PAUSER_ROLE` can pause minting, creation or trading. Only the
  admin multisig can unpause.
- **Oracle outage.** Settlement uses the median of the observations within
  ±5 minutes, then ±15 minutes, then ±1 hour around resolution. If none is usable 24 hours after resolution the
  market resolves INVALID and every YES and NO token redeems for half its face
  value.
- **Challenge.** Anyone can challenge a proposal once with a 0.1 HYPE bond. The
  committee cannot choose a price, only recompute from the oracle. An
  unadjudicated challenge lapses after three days.
- **Rebalance.** New compositions go through `IndexRegistry.schedule` with seven
  days' notice.

## Known risks accepted at launch

1. **No external audit.** One internal adversarial review found no way to drain
   or lock collateral. Its two high-severity findings (a pauser could force
   INVALID retroactively; a short oracle outage voided markets) are fixed and
   covered by tests.
2. **The multisig is trusted.** As `DEFAULT_ADMIN_ROLE` it can grant itself any
   role immediately. Parameter changes go through the 48-hour `ConfigTimelock`;
   role grants do not.
3. **Two of three reporters colluding can move an index value**, within what
   the Chainlink DON then signs. Run them in separate custody; more reporters
   raise the bar. The CRE workflow owner can replace the workflow, and with it
   the reporter list and the HSX price recipe: hold that key like an admin key. The workflow has not
   yet been simulated or run on a DON.
4. **HSX price.** The HSX/WHYPE pool held about $14k and had not traded for
   roughly two months when measured. STRIKE minting requires that pool's
   30-minute TWAP and the CRE reference to agree; the reference itself reads
   the same pool's spot price, so the two are not independent. Cheap to
   move for a determined actor; the damage is bounded to mispriced STRIKE
   mints, not to market collateral.
5. **Ask-based index.** No venue except Skinport publishes trades. Moving the
   index needs the lowest ask changed on several directly read venues at once. Baskets hold
   liquid items. Reassess manipulation incentives at the proposed 50,000 USDC
   per market, including correlated positions across markets, before launch.
6. **Data licence.** The seven directly read venue endpoints are public (the
   CSFloat one is undocumented) but none has granted a
   commercial licence. Venue terms need a legal read before fees are charged at
   scale.
7. **Regulatory.** Prediction markets with real collateral are regulated in many
   jurisdictions. Nothing in this repository addresses that.
