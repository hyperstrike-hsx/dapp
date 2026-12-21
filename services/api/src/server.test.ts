import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import { Interface, ZeroAddress } from "ethers";
import { createServer } from "node:http";
import { marketQuoteAbi, quoteBuy } from "@hyperstrike/sdk";
import type { AddressInfo } from "node:net";
process.env.HS_DATABASE_PATH = ":memory:";
process.env.NODE_ENV = "test";
const { server, db } = await import("./server");
let base = "";
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  db.close();
});
describe("public API fails closed", () => {
  it("limits the skin release API to the three qualification POSTs", async () => {
    vi.stubEnv("RANGE_FINISH_ONLY", "true");
    try {
      for (const [path, method] of [
        ["/v1/markets", "GET"], ["/v1/markets/quote", "POST"], ["/v1/strike/quote", "GET"],
        ["/v1/finishes/start", "GET"], ["/v1/finishes/other", "POST"],
      ]) {
        expect((await fetch(base + path, { method })).status).toBe(404);
      }
      for (const action of ["start", "hit", "award"]) {
        expect((await fetch(base + "/v1/finishes/" + action, { method: "POST" })).status).toBe(503);
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("exposes five canonical indexes, never invented observations", async () => {
    const r = await fetch(`${base}/v1/indexes`);
    const rows = await r.json();
    expect(rows).toHaveLength(5);
    expect(rows.every((r: { latest: unknown }) => r.latest === null)).toBe(
      true,
    );
  });
  it("does not label a missing oracle as live", async () => {
    const r = await fetch(`${base}/v1/oracle/status`);
    expect((await r.json()).status).toBe("UNAVAILABLE");
  });
  it("requires published composition and keeps history empty", async () => {
    expect((await fetch(`${base}/v1/indexes/HS-CS50/composition`)).status).toBe(
      503,
    );
    expect(
      await (await fetch(`${base}/v1/indexes/HS-CS50/history`)).json(),
    ).toEqual([]);
  });
  it("rejects item-market identifiers and arbitrary request fields", async () => {
    const r = await fetch(`${base}/v1/markets/prepare`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ skinId: "dragon-lore", definition: {} }),
    });
    expect(r.status).toBe(400);
    expect((await r.json()).error).toContain("Unsupported field");
  });
  it.each([{ trader: "invalid" }, { feeBps: 10 }, { families: 18 }])(
    "rejects invalid wallets and client-supplied fee terms %j", async (extra) => {
      const r = await fetch(`${base}/v1/markets/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marketId: "missing", side: "YES", action: "BUY", amount: "25", ...extra }),
      });
      expect(r.status).toBe(400);
    },
  );
  it("quotes the supplied trading wallet at one block and defaults to the base rate", async () => {
    const marketId = "0x" + "11".repeat(20);
    const wallet = "0x" + "22".repeat(20);
    const abi = new Interface([
      ...marketQuoteAbi, "function reserve(uint256) view returns(uint256)", "function state() view returns(uint8)",
    ]);
    const reserves = 5_000_000_000n;
    const blocks: string[] = [];
    function reply(method: string, params: unknown[]) {
      if (method === "eth_chainId") return "0x3e7";
      if (method === "eth_blockNumber") return "0x42";
      if (method !== "eth_call" || !Array.isArray(params)) throw Error("Unexpected RPC call");
      blocks.push(String(params[1]));
      const call = abi.parseTransaction(params[0] as { data: string })!;
      if (call.name === "state") return abi.encodeFunctionResult(call.name, [0]);
      if (call.name === "reserve") return abi.encodeFunctionResult(call.name, [reserves]);
      const [trader, buy, side, input] = call.args;
      if (!buy || side !== 1n || ![wallet, ZeroAddress].includes(trader)) throw Error("Unexpected quote");
      const bps = trader === wallet ? 16n : 20n;
      const q = quoteBuy(reserves, reserves, "NO", input, bps);
      return abi.encodeFunctionResult(call.name, [q.tokens, q.net, q.fee, bps, trader === wallet ? 6 : 0, true]);
    }
    const rpc = createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      const calls = JSON.parse(body);
      function respond({ id, method, params }: { id: number; method: string; params: unknown[] }) {
        try {
          return { id, jsonrpc: "2.0", result: reply(method, params) };
        } catch {
          return { id, jsonrpc: "2.0", error: { code: -32602, message: "Invalid RPC request" } };
        }
      }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(Array.isArray(calls) ? calls.map(respond) : respond(calls)));
    });
    await new Promise<void>((resolve) => rpc.listen(0, "127.0.0.1", resolve));
    vi.stubEnv("HS_RPC_URL", `http://127.0.0.1:${(rpc.address() as AddressInfo).port}`);
    db.exec("SAVEPOINT quoteTest");
    try {
      db.prepare("INSERT INTO markets VALUES(?,?,?,?)").run(marketId, "sample", "HS-CS50", "{}");
      for (const trader of [wallet, undefined]) {
        const r = await fetch(`${base}/v1/markets/quote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ marketId, trader, side: "NO", action: "BUY", amount: "25000000" }),
        });
        expect(await r.json()).toMatchObject({
          trader: trader ?? ZeroAddress, feeBps: trader ? 16 : 20, families: trader ? 6 : 0,
          fee: trader ? "40000" : "50000", feeSaved: trader ? "10000" : "0", skinDiscountsEnabled: true,
        });
      }
      expect(blocks).toEqual(Array(8).fill("0x42"));
    } finally {
      db.exec("ROLLBACK TO quoteTest; RELEASE quoteTest");
      rpc.close();
      vi.unstubAllEnvs();
    }
  });

  it("never fabricates executable liquidity", async () => {
    const r = await fetch(`${base}/v1/markets/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        marketId: "missing",
        side: "YES",
        action: "BUY",
        amount: "25",
      }),
    });
    expect(r.status).toBe(503);
  });
  it("exposes monitoring without inventing healthy publication", async () => {
    const r = await fetch(`${base}/metrics`);
    expect(r.headers.get("content-type")).toContain("text/plain");
    expect(await r.text()).toContain(
      'hyperstrike_index_available{index="HS-CS50"} 0',
    );
  });
});
