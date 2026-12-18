// Shared stxer mainnet-fork harness for b-blocks-vote.
// - deploys contracts/b-blocks-vote.clar byte for byte from the real deployer, unversioned
//   (epoch 4.1 gives it Clarity 7); nothing is broadcast, senders are unsigned simulated txs
// - every vote is a real contract-call tx from the real holder in snapshot/voters.json
// - every result is asserted; a failed check throws and marks the scenario failed
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { Cl, cvToString, cvToJSON, deserializeCV } from '@stacks/transactions';
import {
  SimulationBuilder, getSimulationResult, getSimulationTip, submitSimulationSteps,
  getNonce, buildUnsignedContractCallHex, buildUnsignedContractDeployHex,
} from 'stxer';

const ROOT = new URL('..', import.meta.url).pathname;
export const NODE = process.env.STACKS_API_URL || 'https://api.hiro.so';
export const DEPLOYER = 'SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22';
export const NAME = 'b-blocks-vote';
export const VOTE = `${DEPLOYER}.${NAME}`;
export const SOURCE_FILE = 'contracts/b-blocks-vote.clar';
export const SOURCE = fs.readFileSync(`${ROOT}${SOURCE_FILE}`, 'utf8');
export const SOURCE_SHA = createHash('sha256').update(SOURCE).digest('hex');
export const VOTERS = JSON.parse(fs.readFileSync(`${ROOT}snapshot/voters.json`, 'utf8'))
  .map((v) => ({ who: v.who, points: BigInt(v.amount) }));
export const TOTAL = VOTERS.reduce((s, v) => s + v.points, 0n);
export const QUORUM = TOTAL / 10n;
// Tenure (block) budget in epoch 4.0/4.1: BLOCK_LIMIT_MAINNET_40 in stackslib/src/core/mod.rs
export const BLOCK_LIMIT = { runtime: 5_000_000_000, write_count: 15_000, write_length: 15_000_000, read_count: 30_000, read_length: 200_000_000 };
export const MAX_TX_BYTES = 2 * 1024 * 1024; // MAX_TRANSACTION_LEN

export function scenario(name) {
  const outDir = `${ROOT}simulations/results`;
  fs.mkdirSync(outDir, { recursive: true });
  const report = { scenario: name, status: 'running', sourceFile: SOURCE_FILE, sourceSha256: SOURCE_SHA, checks: [], fixtures: [], urls: [] };
  const nonces = new Map();
  const s = { report, sid: null };
  const save = () => fs.writeFileSync(`${outDir}/${name}.json`, JSON.stringify(report, (k, v) => (typeof v === 'bigint' ? v.toString() : v), 2) + '\n');

  s.check = function check(label, actual, expected) {
    const pass = typeof expected === 'function' ? !!expected(actual) : String(actual) === String(expected);
    report.checks.push({ label, actual: String(actual), expected: typeof expected === 'function' ? 'predicate' : String(expected), pass });
    if (!pass || !process.env.QUIET) console.log(`${pass ? 'PASS' : 'FAIL'} ${label}: ${String(actual).slice(0, 160)}`);
    save();
    if (!pass) throw new Error(`${label}: got ${actual}, expected ${typeof expected === 'function' ? expected.toString() : expected}`);
    return actual;
  };

  // fresh session: deploy the generated contract from the real deployer
  s.deploy = async function deploy() {
    s.check(`source ${SOURCE_FILE} has ${VOTERS.length} voters`, (SOURCE.match(/\{ who: '/g) || []).length, VOTERS.length);
    s.sid = await SimulationBuilder.new({ stacksNodeAPI: NODE }).withSender(DEPLOYER)
      .addContractDeploy({ contract_name: NAME, source_code: SOURCE, fee: 0 }).run();
    const url = `https://stxer.xyz/simulations/mainnet/${s.sid}`;
    report.urls.push(url); report.simulationId = s.sid; console.log(url);
    const res = await getSimulationResult(s.sid);
    report.parent = res.metadata;
    const step = res.steps[0];
    const r = step.Result.Transaction;
    s.check('deploy: engine accepted the tx', 'Ok' in r, true);
    s.check('deploy: no vm error', r.Ok.vm_error, 'null');
    s.check('deploy: result', cvToString(deserializeCV(r.Ok.result)), '(ok true)');
    s.deployCost = Object.fromEntries(Object.entries(r.Ok.execution_cost).map(([k, v]) => [k, Number(v)]));
    s.deployTxBytes = step.Transaction.replace(/^0x/, '').length / 2;
    report.deployCost = s.deployCost; report.deployTxBytes = s.deployTxBytes;
    const tip = await getSimulationTip(s.sid);
    s.check('fork epoch is 4.1 (unversioned deploy => Clarity 7)', tip.epoch, (e) => /4[._]?1/.test(e));
    s.deployBurn = await s.burn();
    report.deployBurnHeight = s.deployBurn;
    save();
    return s;
  };

  function decodeStep(step) {
    const r = step.Eval ?? step.EvalReadonly ?? step.Result?.Eval;
    if (r && 'Ok' in r) return deserializeCV(r.Ok);
    throw new Error(`eval failed: ${JSON.stringify(step)}`);
  }
  // read-only eval inside the vote contract
  s.evalCv = async function evalCv(code) {
    const res = await submitSimulationSteps(s.sid, { steps: [{ Eval: [DEPLOYER, '', VOTE, code] }] });
    return decodeStep(res.steps[0]);
  };
  s.eval = async (code) => cvToString(await s.evalCv(code));
  // write eval: a disclosed fixture, never a tx
  s.evalWrite = async function evalWrite(label, code) {
    report.fixtures.push(`${label}: Eval (write) ${code}`);
    const res = await submitSimulationSteps(s.sid, { steps: [{ Eval: [DEPLOYER, '', VOTE, code] }] });
    return cvToString(decodeStep(res.steps[0]));
  };
  s.burn = async () => Number((await s.eval('burn-block-height')).slice(1));
  s.result = async function result() {
    const j = cvToJSON(await s.evalCv('(get-result)')).value;
    return Object.fromEntries(Object.entries(j).map(([k, v]) => [k, v.value]));
  };
  s.terms = async () => cvToJSON(await s.evalCv('(get-terms)')).value;

  async function nextNonce(who) {
    if (!nonces.has(who)) nonces.set(who, Number(await getNonce(s.sid, who)));
    const n = nonces.get(who); nonces.set(who, n + 1); return n;
  }
  function receipt(step) {
    const r = step.Transaction ?? step.Result?.Transaction;
    if (!r || !('Ok' in r)) return { engineError: JSON.stringify(r), result: `ENGINE ${JSON.stringify(r)}` };
    const ok = r.Ok;
    return {
      result: ok.vm_error ? `VM ${ok.vm_error}` : cvToString(deserializeCV(ok.result)),
      cost: Object.fromEntries(Object.entries(ok.execution_cost).map(([k, v]) => [k, Number(v)])),
      events: ok.events,
    };
  }
  s.voteTx = async (who, yes, terms, contract = VOTE, fn = 'vote') => buildUnsignedContractCallHex({
    sender: who, contract, functionName: fn, functionArgs: [Cl.bool(yes), Cl.stringAscii(terms)], fee: 0, nonce: await nextNonce(who),
  });
  // submit many txs, at most `chunk` steps per request (big submits 504)
  s.submit = async function submit(hexes, chunk = 40) {
    const out = [];
    for (let i = 0; i < hexes.length; i += chunk) {
      const res = await withRetry(() => submitSimulationSteps(s.sid, { steps: hexes.slice(i, i + chunk).map((h) => ({ Transaction: h })) }));
      out.push(...res.steps.map(receipt));
    }
    return out;
  };
  s.vote = async function vote(label, who, yes, terms, expected) {
    const [r] = await s.submit([await s.voteTx(who, yes, terms)]);
    s.check(label, r.result, expected);
    return r;
  };
  s.deployAs = async function deployAs(label, who, name, source) {
    const hex = await buildUnsignedContractDeployHex({ sender: who, contractName: name, sourceCode: source, fee: 0, nonce: await nextNonce(who) });
    const [r] = await s.submit([hex]);
    s.check(label, r.result, '(ok true)');
    return `${who}.${name}`;
  };
  s.advance = async function advance(n) {
    const res = await submitSimulationSteps(s.sid, { steps: [{ AdvanceBlocks: { bitcoin_blocks: n, stacks_blocks_per_bitcoin: 1 } }] });
    const a = res.steps[0].AdvanceBlocks;
    if (!a || !('Ok' in a)) throw new Error(`advance failed: ${JSON.stringify(res.steps[0])}`);
    return s.burn();
  };
  // advance until burn-block-height == target, asserting it lands exactly
  s.advanceTo = async function advanceTo(label, target) {
    const now = await s.burn();
    if (target < now) throw new Error(`${label}: target ${target} < now ${now}`);
    const h = target === now ? now : await s.advance(target - now);
    s.check(`${label}: burn-block-height`, h, target);
  };
  s.done = function done() {
    report.status = 'passed'; save();
    console.log(`PASS ${name} ${report.checks.length}/${report.checks.length} ${report.urls.join(' ')}`);
  };
  s.fail = function fail(e) {
    report.status = 'failed'; report.error = e.stack || String(e); save();
    console.error(`FAIL ${name}: ${e.message}`); process.exitCode = 1;
  };
  return s;
}

async function withRetry(fn) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      // only retry what never ran: a 5xx may have executed the steps already
      if (i >= 4 || !(e.status === 409 || e.status === 429)) throw e;
      await new Promise((ok) => setTimeout(ok, 3000 * (i + 1)));
    }
  }
}

export const pointsOf = (r) => { const m = r.result.match(/points u(\d+)/); return m ? BigInt(m[1]) : null; };
export const sum = (list) => list.reduce((a, v) => a + v.points, 0n);
export const pct = (x) => `${(Number((x * 1000000n) / TOTAL) / 10000).toFixed(4)}%`;
