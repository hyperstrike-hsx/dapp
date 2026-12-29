import https from "node:https";
import {
  publicPlan,
  floatRequest,
  PublicBook,
  headers,
  parseFloatList,
  venues,
  type Query,
  type Reply,
} from "../cre/index-oracle/public";
import { titles } from "../cre/index-oracle/public";
import genesis from "../config/index-keyless.json";
const requested = Number(process.argv[2] ?? 31);
const now = Date.now();
function request(q: Query): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      q.url,
      { method: q.body ? "POST" : "GET", headers: headers(q), timeout: 8000 },
      (r) => {
        const chunks: Buffer[] = [];
        r.on("data", (b) => chunks.push(b));
        r.on("error", reject);
        r.on("end", () =>
          resolve({
            status: r.statusCode!,
            body: Buffer.concat(chunks),
            headers: r.headers as Record<string, string>,
          }),
        );
      },
    );
    req.on("error", reject);
    req.on("timeout", () => req.destroy(Error("timeout")));
    req.end(q.body);
  });
}
const queries = requested ? [...publicPlan(requested), floatRequest] : [];
const replies = await Promise.all(
  queries.map(async (q) => {
    try {
      const r = await request(q);
      console.log(q.id, q.search ?? q.range ?? "", r.status, r.body.length);
      return r;
    } catch {
      console.log(q.id, "failed");
      return null;
    }
  }),
);
let tests = 0,
  passed = 0;
for (const mask of requested === 31 ? [31, 1, 2, 4, 8, 16] : [requested]) {
  const active = publicPlan(mask);
  for (const absent of ["none", ...venues]) {
    const book = new PublicBook(mask, now);
    let floats: ReturnType<typeof parseFloatList> = [];
    queries.forEach((q, i) => {
      if (
        q.id !== "csfloat" &&
        !active.some(
          (a) => a.id === q.id && a.range === q.range && a.search === q.search,
        )
      )
        return;
      const r = replies[i];
      if (!r || q.id === absent) return;
      try {
        if (q.id === "csfloat") floats = parseFloatList(mask, r, now);
        else book.receive(q, r);
      } catch {
        console.log(q.id, "rejected");
        process.exitCode = 1;
      }
    });
    book.finish(floats);
    if (absent === "none")
      for (const id of venues) {
        const covered = book.coverage(id);
        const missing = titles(mask).filter((n) => !covered.includes(n));
        if (missing.length) process.exitCode = 1;
        if (mask === requested || missing.length)
          console.log(id, covered.length, "missing", missing.slice(0, 6));
      }
    const results = genesis.baskets.flatMap((b, i) => {
      if (!(mask & (1 << i))) return [];
      const result = book.calculate({
        ...b,
        constituentRoot: b.compositionRoot,
      });
      if (absent !== "none") tests++;
      if (!result || result.confidenceBps < 8500) process.exitCode = 1;
      else if (absent !== "none") passed++;
      return [b.ticker + "=" + (result?.confidenceBps ?? 0)];
    });
    if (mask === requested || process.exitCode)
      console.log("Excluded", absent, results.join(" "));
  }
}
console.log(passed, "of", tests, "index outage checks passed");
