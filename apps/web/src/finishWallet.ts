import { BrowserProvider, Contract, getAddress, parseEther, type Eip1193Provider } from "ethers";
import { useEffect, useRef, useState } from "react";
import { finishIds, tokenId, type FinishId } from "../../../packages/range-drill/index";
import { finishAddress, finishTreasury, mintEnabled } from "./range/qualification";
import { families, setPortableFinishes } from "./range/families";

type WalletProvider = Eip1193Provider & {
  on?: (event: string, callback: () => void) => void;
  removeListener?: (event: string, callback: () => void) => void;
};
const injected = () => (window as Window & { ethereum?: WalletProvider }).ethereum;
const abi = [
  "function balanceOfBatch(address[],uint256[]) view returns(uint256[])",
  "function FAMILIES() view returns(uint256)",
  "function PRICE() view returns(uint256)",
  "function treasury() view returns(address)",
  "function mint(uint256) payable",
  "event FamilyMinted(address indexed player,uint256 indexed family)",
];
async function providerFor(player: string) {
  const eth = injected();
  if (!eth) throw Error("Connect a wallet first.");
  const p = new BrowserProvider(eth);
  if ((await p.getNetwork()).chainId !== 999n) throw Error("Switch to HyperEVM to check your finishes.");
  const accounts = await p.send("eth_accounts", []);
  if (!accounts[0] || getAddress(accounts[0]) !== getAddress(player))
    throw Error("Wallet changed. Reconnect and try again.");
  return p;
}
export async function ownedFinishes(player: string) {
  const p = await providerFor(player);
  const contract = new Contract(getAddress(finishAddress), abi, p);
  const balances: bigint[] = await contract.balanceOfBatch(
    finishIds.map(() => player),
    finishIds.map(tokenId),
  );
  if (balances.length !== finishIds.length) throw Error("Invalid finish collection");
  return finishIds.filter((_, i) => balances[i] > 0n);
}
async function submit(player: string, id: FinishId) {
  const family = tokenId(id),
    address = getAddress(finishAddress);
  const p = await providerFor(player);
  const contract = new Contract(address, abi, p);
  const [price, treasury, owned, count] = await Promise.all([
    contract.PRICE(),
    contract.treasury(),
    contract.balanceOfBatch([player], [family]),
    contract.FAMILIES(),
  ]);
  if (BigInt(family) > count) throw Error("This collection does not include that family.");
  if (owned[0] !== 0n) throw Error("This wallet already owns the family.");
  if (price !== parseEther("1")) throw Error("Unexpected mint price. Transaction stopped.");
  if (treasury !== finishTreasury) throw Error("Unexpected mint treasury. Transaction stopped.");
  const signer = await (await providerFor(player)).getSigner(player);
  const mint = new Contract(address, abi, signer).mint;
  const args = [family, { value: price, chainId: 999 }];
  await mint.staticCall(...args);
  const expected = contract.interface.encodeFilterTopics("FamilyMinted", [player, family]);
  return { tx: await mint(...args), address, expected };
}

export function useFinishWallet(wallet: string, setWallet: (next: string) => void, notice: (message: string) => void) {
  const [checkFailed, setCheckFailed] = useState(false);
  const [checked, setChecked] = useState("");
  const [owned, setOwned] = useState<FinishId[]>([]);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  const [retry, setRetry] = useState(0);
  const current = useRef(wallet);
  const previous = useRef(wallet);
  current.current = wallet;
  const refresh = () => setRetry((n) => n + 1);
  useEffect(() => {
    if (previous.current !== wallet) {
      setPortableFinishes([]);
      setOwned([]);
      setChecked("");
      setStatus("");
      previous.current = wallet;
    }
    const eth = injected();
    if (!wallet || !eth) return;
    const reset = () => {
      current.current = "";
      setPortableFinishes([]);
      setOwned([]);
      setChecked("");
      setWallet("");
      setStatus("");
    };
    const events = ["chainChanged", "accountsChanged", "disconnect"];
    for (const event of events) eth.on?.(event, reset);
    return () => {
      for (const event of events) eth.removeListener?.(event, reset);
    };
  }, [wallet, setWallet]);
  useEffect(() => {
    setCheckFailed(false);
    if (!wallet || !finishAddress) return;
    let active = true;
    const sync = async () => {
      try {
        const ids = await ownedFinishes(wallet);
        if (!active || current.current !== wallet) return;
        setPortableFinishes(ids);
        setOwned(ids);
        setChecked(wallet);
      } catch {
        if (active && current.current === wallet) {
          setCheckFailed(true);
          notice("Could not check wallet finishes. Reconnect to retry.");
        }
      }
    };
    void sync();
    return () => {
      active = false;
    };
  }, [wallet, retry, notice]);
  const mint = async (id: FinishId) => {
    if (!mintEnabled || !wallet || checked !== wallet || checkFailed || busy || owned.includes(id)) return;
    setBusy(true);
    setStatus("Checking the collection. Confirm in your wallet.");
    let submitted = false;
    try {
      const { tx, address, expected } = await submit(wallet, id);
      submitted = true;
      setStatus("Submitted. Waiting for confirmation…");
      const result = await tx.wait(1, 120000);
      if (!result || result.status !== 1) throw Error("Mint unconfirmed");
      const confirmed = result.logs.some((log: { address: string; topics: readonly string[] }) =>
        getAddress(log.address) === address &&
        expected.every((topic, i) => log.topics[i] === topic),
      );
      if (!confirmed) throw Error("Missing FamilyMinted confirmation");
      if (current.current === wallet) {
        const updated = owned.includes(id) ? owned : [...owned, id];
        setPortableFinishes(updated);
        setOwned(updated);
        refresh();
        setStatus(families[id][0] + " minted to your wallet.");
        notice(families[id][0] + " minted to your wallet.");
      }
    } catch (error) {
      if (current.current !== wallet) return;
      const e = error as { code?: string; message?: string };
      setStatus(
        e.code === "ACTION_REJECTED"
          ? "Mint cancelled. Your collection is unchanged."
          : submitted
            ? "Confirmation unavailable. Check your wallet activity before retrying."
            : e.code
              ? "Mint failed. Check your network and HYPE balance."
              : e.message || "Mint unavailable.",
      );
      refresh();
    } finally {
      setBusy(false);
    }
  };
  return {
    wallet,
    checked: Boolean(wallet && checked === wallet && !checkFailed),
    checkFailed,
    owned,
    mint,
    status,
    busy,
    refresh,
    clear: () => {
      if (!busy) setStatus("");
    },
  };
}
