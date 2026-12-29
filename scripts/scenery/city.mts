import { writeFileSync } from "node:fs";
import { cityPlan } from "../../apps/web/src/range/maps/city";
for (const high of [true, false]) {
  const lamps: number[] = [];
  const quads = cityPlan(high, (at, c, g, b) => lamps.push(...at, c, g, +b));
  const parts: Buffer[] = [];
  for (let sheet = 0; sheet < 4; sheet++)
    for (const mirror of [true, false]) {
      const list = quads
        .filter((q) => q.sheet === sheet && q.mirror === mirror)
        .sort((a, b) => a.at - b.at);
      parts.push(Buffer.from(new Float32Array([list.length]).buffer));
      for (const q of list) parts.push(Buffer.from(q.data.buffer));
    }
  parts.push(Buffer.from(new Float32Array(lamps).buffer));
  writeFileSync(
    "output/district-" + (high ? "high" : "lite") + ".bin",
    Buffer.concat(parts),
  );
}
