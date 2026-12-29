// Offline only. A deployment from a smart wallet or factory does not use this address calculation.
import {getAddress,getCreateAddress,ZeroAddress} from "ethers";
import {readFile,mkdir,writeFile} from "node:fs/promises";
const [, , account, nonce]=process.argv;
if(!account || !/^(0|[1-9]\d*)$/.test(nonce) || getAddress(account)===ZeroAddress) throw Error("Provide the Remix deployer EOA public address and next decimal nonce");
const config=JSON.parse(await readFile(new URL("../cre/index-oracle/config.production.json",import.meta.url),"utf8"));
const [oracle,token,markets]=[0n,1n,2n].map(n=>getCreateAddress({from:account,nonce:BigInt(nonce)+n}));
const dir=new URL("../output/remix/",import.meta.url);
await mkdir(dir,{recursive:true});
await writeFile(new URL("config.production.json",dir),JSON.stringify({...config,oracle,markets},null,2)+"\n");
console.log({oracle,token,markets});
console.log("Predictions for three consecutive CREATE transactions. Check each receipt. Never use a predicted address as deployment evidence.");
