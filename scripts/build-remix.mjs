// Build the same single-file contract and compiler configuration used in Remix.
import { execFileSync } from "node:child_process";
import { mkdirSync, existsSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const output = fileURLToPath(
  new URL("../output/skin-launch/", import.meta.url),
);
mkdirSync(output, { recursive: true });
const source = "RangeFinishes.sol";
execFileSync(
  "forge",
  ["flatten", "src/" + source, "-o", join(output, source)],
  {
    cwd: new URL("../contracts/", import.meta.url),
  },
);
const version = "0.8.26";
const compiler =
  process.env.SOLC ||
  ["Library/Application Support/svm", ".svm", ".local/share/svm"]
    .map((dir) => join(homedir(), dir, version, "solc-" + version))
    .find((path) => existsSync(path)) ||
  "solc";
assert.match(
  execFileSync(compiler, ["--version"], { encoding: "utf8" }),
  /Version: 0\.8\.26\+/,
);
const outputJson = execFileSync(
  compiler,
  [
    "--optimize",
    "--optimize-runs",
    "200",
    "--evm-version",
    "cancun",
    "--combined-json",
    "bin,bin-runtime,abi,metadata",
    source,
  ],
  { cwd: output, encoding: "utf8" },
);
assert(
  JSON.parse(outputJson).contracts["RangeFinishes.sol:RangeFinishes"]?.bin,
);
writeFileSync(join(output, "build.json"), outputJson);
console.log("Remix source ready", join(output, source));
