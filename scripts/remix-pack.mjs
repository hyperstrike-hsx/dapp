import { execFileSync } from 'node:child_process';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { id } from 'ethers';
import { ROOT, loadGenesis, genesisFreezeProblem, workflowName, CRE_FORWARDER, HSX_POOL, HSX, WHYPE, HYPE_PERP_INDEX, NATIVE_USDC } from './native-preflight.mjs';

const genesis = await loadGenesis(ROOT + '/config/index-genesis.json');
const issue = genesisFreezeProblem(genesis.generatedAt);
if (issue) throw Error(issue);
const out = ROOT + '/output/remix/';
await mkdir(out, { recursive: true });
const contracts = ['ProtocolAccess','ConfigTimelock','IndexRegistry','IndexOracle','ProtocolConfig','STRIKEToken','HsxV3Twap','HsxCreReference','HsxPriceOracle','StrikeMinter','FeeVault','SettlementManager','NativeBinaryMarket','MarketFactory'];
const entry = 'RemixEntry' + process.pid + '.sol';
const cwd = ROOT + '/contracts';
await writeFile(cwd+'/'+entry, '// SPDX-License-Identifier: MIT\npragma solidity 0.8.26;\n' +
  ['RangeFinishes',...contracts.map(c=>'native/'+c)].map(c=>'import "./src/'+c+'.sol";').join('\n')+
  '\ninterface PoolSetup { function slot0() external view returns(uint160,int24,uint16,uint16,uint16,uint8,bool); function increaseObservationCardinalityNext(uint16) external; }\n',{flag:'wx'});
try {
  const flattened = execFileSync('forge',['flatten',entry,'--remappings','@openzeppelin/contracts/='+ROOT+'/node_modules/@openzeppelin/contracts/'],{cwd,encoding:'utf8',maxBuffer:4000000});
  await writeFile(out+'HyperStrike.sol',flattened.replaceAll(entry,'HyperStrike.sol').replaceAll(ROOT,'').replaceAll('// //node_modules','// node_modules'));
} finally { await unlink(cwd+'/'+entry); }
const roles = ['CONFIG','ORACLE_ADMIN','RAIL_ADMIN','TREASURY','PAUSER','RESOLUTION'];
await writeFile(out+'inputs.txt',[
  'Basket time UTC '+new Date(genesis.generatedAt*1000).toISOString(),
  'IndexRegistry inputs after ProtocolAccess (one field per line)',
  JSON.stringify(genesis.versionIds),JSON.stringify(genesis.compositionRoots),genesis.methodologyHash,
  'CRE forwarder',CRE_FORWARDER,'CRE name bytes10 for hs-index-oracle',workflowName('hs-index-oracle'),
  'Native USDC',NATIVE_USDC,'HsxV3Twap inputs (first is the existing pool)',
  HSX_POOL,HSX,WHYPE,HYPE_PERP_INDEX,10000,
  'ProtocolAccess role hashes (first four to ConfigTimelock, last two to Safe)',
  ...roles.map(r=>r+'_ROLE '+id(r+'_ROLE')),
].join('\n')+'\n');
