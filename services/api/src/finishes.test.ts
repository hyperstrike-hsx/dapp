import { DatabaseSync } from "node:sqlite";
import { Wallet, verifyTypedData } from "ethers";
import { it, expect } from "vitest";
import {
  awardTypes,
  domain,
  lanes,
  resetTime,
  hingeY,
  liftHeight,
  laneYaw,
  rise,
  tilt,
} from "../../../packages/range-drill/index";
import { finishService } from "./finishes";

function setup() {
  const db = new DatabaseSync(":memory:");
  const issuer = Wallet.createRandom(),
    contract = Wallet.createRandom().address,
    player = Wallet.createRandom().address;
  let clock = 5000;
  const open = () => finishService(db, contract, issuer.privateKey, () => clock);
  const handle = open();
  const family = 7;
  const start = () => handle("start", { family, contract }) as { token: string; lane: number };
  const hit = (token: string, lane: number, first = false, delay = 0, direction?: number[], time = 0.8) => {
    const [x, z] = lanes[lane];
    const a = tilt(time);
    const reach = 1.05 * Math.sin(a) + 0.021 * Math.cos(a);
    const height = hingeY + liftHeight(lane, time) + 1.05 * Math.cos(a) - 0.021 * Math.sin(a);
    const offset = [x + reach * Math.sin(laneYaw(lane)), height - 1.62, z + reach * Math.cos(laneYaw(lane)) - 6];
    clock += (first ? 3000 : resetTime * 1000) + time * 1000 + delay;
    return handle("hit", {
      family,
      token,
      shot: {
        lane,
        time,
        origin: [0, 1.62, 6],
        direction: direction ?? offset.map((q) => q / Math.hypot(...offset)),
      },
    }) as { lane?: number; complete?: boolean };
  };
  return { issuer, contract, player, db, open, handle, start, hit, family };
}

it("issues a scoped mint signature after eight distinct validated hits and survives a restart", async () => {
  const { issuer, contract, player, db, open, handle, start, hit, family } = setup();
  const { token, lane } = start();
  const fields = { family, token, player };
  const order = [lane];
  for (let i = 0; i < 8; i++) {
    expect(() => handle("award", fields)).toThrow();
    const next = hit(token, order[i], i === 0);
    if (i < 7) order.push(next.lane!);
    else expect(next.complete).toBe(true);
  }
  expect(new Set(order).size).toBe(8);
  expect(() => hit(token, lane)).toThrow();
  const copy = open();
  const proof = (await copy("award", fields)) as { signature: string; run: string; deadline: number };
  expect(
    verifyTypedData(
      domain(contract),
      awardTypes,
      { ...fields, run: proof.run, deadline: proof.deadline },
      proof.signature,
    ),
  ).toBe(issuer.address);
  expect(() => handle("award", { ...fields, family: 1 })).toThrow();
  expect(() => handle("award", { ...fields, token: proof.run.slice(2) })).toThrow();
  expect(() => handle("award", { player, family, score: 8 })).toThrow();
  db.close();
});

it("accepts all eight scoring cards during the moving part of their stroke", () => {
  const { start, hit, db } = setup();
  const run = start();
  let lane = run.lane;
  for (let i = 0; i < lanes.length; i++) {
    const next = hit(run.token, lane, i === 0, 0, undefined, rise * 0.55);
    if (i === lanes.length - 1) expect(next.complete).toBe(true);
    else lane = next.lane!;
  }
  db.close();
});

it("rejects wrong lanes, misses, stale shots, and unrelated deployments", () => {
  const { start, hit, db, handle, player, family } = setup();
  for (const reason of ["late", "early", "wrong", "miss"]) {
    const { token, lane } = start();
    expect(() =>
      hit(
        token,
        reason === "wrong" ? lane + 1 : lane,
        true,
        reason === "late" ? 8000 : reason === "early" ? -2300 : 0,
        reason === "miss" ? [0, 1, 0] : undefined,
      ),
    ).toThrow();
    expect(() => hit(token, lane, true)).toThrow();
  }
  expect(() => handle("start", { contract: player, family })).toThrow();
  db.close();
});
