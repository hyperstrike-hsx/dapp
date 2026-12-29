import {
  BrowserProvider,
  Contract,
  parseUnits,
  type Eip1193Provider,
} from "ethers";
import {
  marketKey,
  type MarketDefinition,
  type Expiry,
} from "@hyperstrike/market-types";
import { marketQuoteAbi } from "@hyperstrike/sdk";
import { CHAIN_ENABLED } from "./dataMode";
const env: Partial<ImportMetaEnv> = CHAIN_ENABLED ? import.meta.env : {};
export const nativeConfig = {
  factory: env.VITE_NATIVE_FACTORY_ADDRESS as string | undefined,
  minter: undefined as string | undefined,
  strike: undefined as string | undefined,
  collateral: undefined as string | undefined,
  feeVault: undefined as string | undefined,
};
export async function signer() {
  const ethereum = (window as unknown as { ethereum?: Eip1193Provider })
    .ethereum;
  if (!ethereum) throw new Error("Connect an EVM wallet to continue");
  const p = new BrowserProvider(ethereum);
  await p.send("eth_requestAccounts", []);
  if ((await p.getNetwork()).chainId !== 999n) {
    await p.send("wallet_switchEthereumChain", [{ chainId: "0x3e7" }]);
    return new BrowserProvider(ethereum).getSigner();
  }
  return p.getSigner();
}
async function approve(
  token: string,
  spender: string,
  amount: bigint,
  s: Awaited<ReturnType<typeof signer>>,
) {
  const c = new Contract(
    token,
    [
      "function allowance(address,address) view returns(uint256)",
      "function approve(address,uint256) returns(bool)",
    ],
    s,
  );
  if ((await c.allowance(await s.getAddress(), spender)) < amount) {
    const t = await c.approve(spender, amount);
    await t.wait();
  }
}
export async function createNativeMarket(
  d: MarketDefinition,
  expiry: Expiry,
  seed: string,
) {
  if (!nativeConfig.factory || !nativeConfig.strike || !nativeConfig.collateral)
    throw new Error("Native deployment is not configured");
  const s = await signer();
  const account = await s.getAddress();
  const factory = new Contract(
    nativeConfig.factory,
    [
      "function config() view returns(address)",
      "function strike() view returns(address)",
      "function markets(bytes32) view returns(address)",
      "function create((uint8 template,bytes32 indexId,uint8 direction,int192 thresholdE8,uint64 creationReferenceTime,uint192 creationReferenceValueE8,uint64 tradeCloseTime,uint64 resolutionTime,bytes32 settlementPolicyId),uint8,uint256) returns(address)",
    ],
    s,
  );
  const [configAddress, strike, existing] = await Promise.all([
    factory.config(),
    factory.strike(),
    factory.markets(marketKey(d)),
  ]);
  if (BigInt(existing) !== 0n)
    throw Error("This slot already exists. Open the market to trade.");
  const config = new Contract(
    configAddress,
    [
      "function collateral() view returns(address)",
      "function collateralDecimals() view returns(uint8)",
      "function pilotCap() view returns(uint256)",
      "function strikeCost() view returns(uint256)",
      "function validate((uint8,bytes32,uint8,int192,uint64,uint192,uint64,uint64,bytes32),uint8) view",
    ],
    s,
  );
  const [collateral, decimals, cap, cost] = await Promise.all([
    config.collateral(),
    config.collateralDecimals(),
    config.pilotCap(),
    config.strikeCost(),
  ]);
  if (
    collateral.toLowerCase() !== nativeConfig.collateral.toLowerCase() ||
    strike.toLowerCase() !== nativeConfig.strike.toLowerCase() ||
    cost !== 10n ** 18n
  )
    throw Error("Factory assets or creation cost differ from this deployment.");
  const unit = 10n ** decimals,
    amount = parseUnits(seed, Number(decimals));
  if (amount < 100n * unit || amount > cap / 4n)
    throw Error(
      "Seed must be at least 100 and at most one quarter of the pilot cap.",
    );
  const slot = ["DAILY", "WEEKLY", "MONTHLY"].indexOf(expiry);
  const definition = [
    d.template === "LEVEL" ? 0 : 1,
    d.indexId,
    d.direction === "UP" ? 0 : 1,
    d.thresholdE8,
    d.creationReferenceTime,
    d.creationReferenceValueE8,
    d.tradeCloseTime,
    d.resolutionTime,
    d.settlementPolicyId,
  ];
  const balance = (address: string) =>
    new Contract(
      address,
      ["function balanceOf(address) view returns(uint256)"],
      s,
    ).balanceOf(account);
  const [capacity, liquidity] = await Promise.all([
    balance(strike),
    balance(collateral),
    config.validate(definition, slot),
  ]);
  if (capacity < cost || liquidity < amount)
    throw Error(
      "Fund this wallet with one STRIKE and the full liquidity deposit.",
    );
  await approve(strike, nativeConfig.factory, cost, s);
  await reviewedSigner(account);
  await approve(collateral, nativeConfig.factory, amount, s);
  await reviewedSigner(account);
  const method = factory.create;
  const args = [definition, slot, amount];
  await method.staticCall(...args);
  const tx = await method(...args);
  await tx.wait();
  return tx.hash as string;
}
async function reviewedSigner(trader: string) {
  const s = await signer();
  if ((await s.getAddress()) !== trader)
    throw Error("Wallet changed. Refresh the quote before confirming.");
  return s;
}
export async function tradeNative(
  address: string,
  side: "YES" | "NO",
  action: "BUY" | "SELL",
  amount: string,
  minOut: bigint,
  deadline: number,
  trader: string,
) {
  if (!nativeConfig.collateral) throw new Error("Collateral is not configured");
  const s = await reviewedSigner(trader);
  const token = new Contract(
    nativeConfig.collateral,
    ["function decimals() view returns(uint8)"],
    s,
  );
  const value = parseUnits(amount, Number(await token.decimals()));
  if (action === "BUY") {
    await approve(nativeConfig.collateral, address, value, s);
    await reviewedSigner(trader);
  }
  const c = new Contract(
    address,
    [
      "function buy(uint8,uint256,uint256,uint64) returns(uint256)",
      "function sell(uint8,uint256,uint256,uint64) returns(uint256)",
    ],
    s,
  );
  const tx = await c[action === "BUY" ? "buy" : "sell"](
    side === "YES" ? 0 : 1,
    value,
    minOut,
    deadline,
  );
  await tx.wait();
  return tx.hash as string;
}
export async function mintNativeStrike(
  amount: bigint,
  hsxMax: bigint,
  hypeMax: bigint,
  deadline: number,
) {
  if (!nativeConfig.minter) throw Error("STRIKE minter is not configured");
  const s = await signer();
  const c = new Contract(
    nativeConfig.minter,
    [
      "function quote(uint256) view returns(uint256,uint256,uint64)",
      "function mintStrike(uint256,uint256,uint256,uint64) payable",
    ],
    s,
  );
  const account = await s.getAddress();
  if (!nativeConfig.factory) throw Error("Market registry unavailable");
  const token = await new Contract(
    nativeConfig.factory,
    ["function strike() view returns(address)"],
    s,
  ).strike();
  const expected = await new Contract(
    token,
    ["function minter() view returns(address)"],
    s,
  ).minter();
  if (expected.toLowerCase() !== nativeConfig.minter.toLowerCase())
    throw Error("Wallet minter mismatch");
  const q = await c.quote(amount);
  if (q[0] > hsxMax || q[1] > hypeMax)
    throw Error("Mint quote exceeded your reviewed maximum");
  await approve(
    "0xab5dbc5a6070d066697d8e55471877ea4343ece3",
    nativeConfig.minter,
    hsxMax,
    s,
  );
  // Exact HYPE value is quoted after approval; movement can revert, never silently overpay.
  await reviewedSigner(account);
  const refreshed = await c.quote(amount);
  if (refreshed[0] > hsxMax || refreshed[1] > hypeMax)
    throw Error("Quote moved. Review a fresh quote.");
  const tx = await c.mintStrike(amount, hsxMax, hypeMax, deadline, {
    value: refreshed[1],
  });
  await tx.wait();
  return tx.hash as string;
}
export async function readNativeMarket(
  address: string,
  definition: MarketDefinition,
) {
  if (!nativeConfig.factory) throw Error("Native factory is not configured");
  const ethereum = (window as unknown as { ethereum?: Eip1193Provider })
    .ethereum;
  if (!ethereum)
    throw Error("Connect a HyperEVM wallet to read the live market");
  const provider = new BrowserProvider(ethereum);
  if ((await provider.getNetwork()).chainId !== 999n)
    throw Error("Switch your wallet to HyperEVM");
  const factory = new Contract(
    nativeConfig.factory,
    ["function markets(bytes32) view returns(address)"],
    provider,
  );
  if (
    (await factory.markets(marketKey(definition))).toLowerCase() !==
    address.toLowerCase()
  )
    throw Error("Market does not match the canonical factory registry");
  const market = new Contract(
    address,
    [
      "function reserve(uint256) view returns(uint256)",
      "function state() view returns(uint8)",
      "function creator() view returns(address)",
      "function collateral() view returns(address)",
      "function balanceOf(address,uint8) view returns(uint256)",
      ...marketQuoteAbi,
      "function lockedCollateral() view returns(uint256)",
    ],
    provider,
  );
  const collateral = await market.collateral();
  if (collateral.toLowerCase() !== nativeConfig.collateral?.toLowerCase())
    throw Error("Unexpected collateral token");
  const token = new Contract(
    collateral,
    [
      "function decimals() view returns(uint8)",
      "function symbol() view returns(string)",
    ],
    provider,
  );
  return {
    market,
    decimals: Number(await token.decimals()),
    symbol: (await token.symbol()) as string,
    state: Number(await market.state()),
    collateral,
  };
}
export async function redeemNative(address: string, trader: string) {
  const s = await reviewedSigner(trader);
  const c = new Contract(address, ["function redeem() returns(uint256)"], s);
  const tx = await c.redeem();
  await tx.wait();
  return tx.hash as string;
}
