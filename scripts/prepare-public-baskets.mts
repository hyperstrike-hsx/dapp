// Local candidate only. Never replace frozen genesis or rewrite a deployed market.
import { buildGenesis, writeGenesis } from "../services/api/src/genesis-build";
import { loadGenesis } from "../services/api/src/oracle-engine";
import { venues } from "../cre/index-oracle/public";
const previous = await loadGenesis();
const result = await buildGenesis(fetch, Date.now, previous, venues);
await writeGenesis(result, "output/keyless/index-genesis.json");
for (const b of result.config.baskets) {
  const old = previous.baskets.find((v) => v.indexId === b.indexId)!;
  console.log(
    b.ticker,
    b.constituents
      .filter(
        (c) =>
          !old.constituents.some((o) => o.constituentId === c.constituentId),
      )
      .map((c) => c.constituentId),
  );
}
