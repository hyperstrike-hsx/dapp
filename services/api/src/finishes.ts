import { randomBytes, randomInt, createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getAddress, Wallet, ZeroAddress } from "ethers";
import {
  domain,
  awardTypes,
  finishIds,
  lanes,
  liftHeight,
  laneYaw,
  hingeY,
  outline,
  tilt,
  rise,
  windowSeconds,
  resetTime,
  type Shot,
} from "../../../packages/range-drill/index";

const digest = (token: string) => "0x" + createHash("sha256").update(token).digest("hex");
const vector = (v: unknown): v is number[] => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

// Independently intersect the reported sight line with the hinged scoring card.
// Browser inputs can be automated. A receipt proves a valid timed sequence,
// not the identity of the human operating the controls.
function intersects({ lane, time, origin, direction }: Shot) {
  if (!vector(origin) || !vector(direction) || Math.abs(Math.hypot(...direction) - 1) > 0.001) return false;
  const [x, y, z] = origin;
  if (Math.abs(x) > 1.65 || z < 3.45 || z > 9 || y < 0.45 || y > 3.6) return false;
  const [tx, tz] = lanes[lane];
  const ty = hingeY + liftHeight(lane, time);
  const yaw = laneYaw(lane),
    a = tilt(time);
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const normal = [s * Math.cos(a), -Math.sin(a), c * Math.cos(a)];
  const depth = (u: number, v: number, w: number) => normal[0] * u + normal[1] * v + normal[2] * w;
  const d = depth(direction[0], direction[1], direction[2]);
  if (d >= -0.01) return false;
  const t = (0.021 - depth(x - tx, y - ty, z - tz)) / d;
  if (t <= 0) return false;
  const dx = x + direction[0] * t - tx,
    dz = z + direction[2] * t - tz,
    dy = y + direction[1] * t - ty;
  const px = dx * c - dz * s,
    py = dy * Math.cos(a) + (dx * s + dz * c) * Math.sin(a);
  // The outline is concave at the neck. Include the small bevel and thickness.
  let inside = false;
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i],
      [x1, y1] = outline[(i + 1) % outline.length];
    if (y0 > py !== y1 > py && px < ((x1 - x0) * (py - y0)) / (y1 - y0) + x0) inside = !inside;
    const ex = x1 - x0,
      ey = y1 - y0;
    const h = Math.min(1, Math.max(0, ((px - x0) * ex + (py - y0) * ey) / (ex * ex + ey * ey)));
    if (Math.hypot(px - x0 - ex * h, py - y0 - ey * h) < 0.019) return true;
  }
  return inside;
}

export function finishService(db: DatabaseSync, contract: string, signingKey: string, clock = Date.now) {
  const issuer = new Wallet(signingKey);
  const address = getAddress(contract);
  if (address === ZeroAddress) throw Error("Missing range contract");
  db.exec(`CREATE TABLE IF NOT EXISTS range_awards(
  run TEXT PRIMARY KEY, family INTEGER NOT NULL, deployment TEXT NOT NULL, earned INTEGER NOT NULL
 )`);
  const runs = new Map<string, { family: number; ready: number; remaining: number[]; lane: number }>();
  function handle(action: string, data: Record<string, unknown>) {
    const now = clock();
    const family = data.family;
    if (typeof family !== "number" || !Number.isInteger(family) || family < 1 || family > finishIds.length)
      throw Error("Unknown family");
    if (action === "start") {
      if (getAddress(String(data.contract)) !== address) throw Error("Range configuration mismatch");
      for (const [k, v] of runs) if (v.ready + 6000 < now) runs.delete(k);
      if (runs.size >= 2048) throw Error("Qualification busy");
      const token = randomBytes(32).toString("hex");
      const lane = randomInt(3);
      runs.set(digest(token), {
        family,
        ready: now + 3000,
        remaining: lanes.map((_, i) => i).filter((i) => i !== lane),
        lane,
      });
      return { token, lane };
    }
    if (typeof data.token !== "string" || !/^[a-f0-9]{64}$/.test(data.token)) throw Error("Missing qualification");
    const run = digest(data.token);
    if (action === "hit") {
      const state = runs.get(run);
      if (!state || state.family !== family) throw Error("Expired run");
      const shot = data.shot as Shot | undefined;
      const round = 8 - state.remaining.length;
      const elapsed = (now - state.ready) / 1000;
      if (
        !shot ||
        shot.lane !== state.lane ||
        !Number.isFinite(shot.time) ||
        shot.time < rise * 0.44 ||
        shot.time > windowSeconds(round) ||
        Math.abs(shot.time - elapsed) > 0.65 ||
        elapsed < 0 ||
        !intersects(shot)
      ) {
        runs.delete(run);
        throw Error("Rejected hit");
      }
      if (!state.remaining.length) {
        runs.delete(run);
        db.prepare("INSERT INTO range_awards VALUES(?,?,?,?)").run(run, family, address, now);
        return { complete: true };
      }
      const across = state.remaining.filter((i) => Math.abs(lanes[i][0] - lanes[state.lane][0]) > 2);
      const pool = across.length ? across : state.remaining;
      state.lane = pool[randomInt(pool.length)];
      state.remaining.splice(state.remaining.indexOf(state.lane), 1);
      state.ready = now + resetTime * 1000;
      return { lane: state.lane };
    }
    if (
      action !== "award" ||
      !db.prepare("SELECT 1 FROM range_awards WHERE run=? AND family=? AND deployment=?").get(run, family, address)
    )
      throw Error("8/8 qualification required");
    const player = getAddress(String(data.player)),
      deadline = Math.floor(now / 1000) + 600;
    const award = { player, family, run, deadline };
    return issuer.signTypedData(domain(address), awardTypes, award).then((signature) => ({ ...award, signature }));
  }
  return handle;
}
