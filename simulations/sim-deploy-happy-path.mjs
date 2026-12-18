// Deploy cost vs block limits, every get-result field, and the happy path:
// nobody votes, 1008 burn blocks pass -> passed true, blocked false.
import { scenario, TOTAL, QUORUM, BLOCK_LIMIT, MAX_TX_BYTES, SOURCE } from './_harness.mjs';
const s = scenario('deploy-happy-path');
try {
  await s.deploy();
  const c = s.deployCost;
  s.report.costTable = Object.fromEntries(Object.keys(BLOCK_LIMIT).map((k) => [k, { used: c[k], limit: BLOCK_LIMIT[k], pct: +(100 * c[k] / BLOCK_LIMIT[k]).toFixed(4) }]));
  s.report.costTable.bytes = { used: s.deployTxBytes, source: Buffer.byteLength(SOURCE), limit: MAX_TX_BYTES, pct: +(100 * s.deployTxBytes / MAX_TX_BYTES).toFixed(3) };
  console.table(s.report.costTable);
  for (const k of Object.keys(BLOCK_LIMIT)) s.check(`deploy ${k} ${c[k]} fits the block limit ${BLOCK_LIMIT[k]}`, c[k] < BLOCK_LIMIT[k], true);
  s.check('deploy fits 25% of a tenure (miner default per-block share)', Object.keys(BLOCK_LIMIT).every((k) => c[k] < BLOCK_LIMIT[k] / 4), true);
  s.check(`deploy tx bytes ${s.deployTxBytes} under MAX_TRANSACTION_LEN`, s.deployTxBytes < MAX_TX_BYTES, true);
  s.check('source bytes under 100 KB', Buffer.byteLength(SOURCE) < 100_000, true);
  // 796 map-sets + 2 vars, maps and the contract itself
  s.check('deploy write_count covers the 796 snapshot rows', c.write_count >= 796, true);

  const terms = await s.terms();
  s.check('get-terms length', terms.length, 913);
  s.check('get-terms == TERMS in the source', SOURCE.includes(`(define-constant TERMS "${terms}")`), true);
  const r = await s.result();
  s.check('get-result total', r.total, TOTAL);
  s.check('get-result quorum = total / 10', r.quorum, QUORUM);
  s.check('get-result vote-end = deploy burn height + 1008', r['vote-end'], s.deployBurn + 1008);
  s.check('get-result lp-owner (cant-be-evil.stx)', r['lp-owner'], 'SP000000000000000000002Q6VF78');
  s.check('get-result new-pool', r['new-pool'], 'SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-faktory-pool-v3');
  s.check('get-result single-sided', r['single-sided'], 'SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-single-faktory-v2');
  s.check('get-result snapshot-block', r['snapshot-block'], 9738858);
  s.check('get-result yes at start', r.yes, 0);
  s.check('get-result no at start', r.no, 0);
  s.check('at start: ended false', r.ended, false);
  s.check('at start: passed false', r.passed, false);
  s.check('at start: blocked false', r.blocked, false);

  const end = s.deployBurn + 1008;
  await s.advanceTo('VOTE_END - 1', end - 1);
  let x = await s.result();
  s.check('at VOTE_END - 1: ended false', x.ended, false);
  s.check('at VOTE_END - 1: passed false', x.passed, false);
  await s.advanceTo('VOTE_END (1008 burn blocks after deploy)', end);
  x = await s.result();
  s.check('no votes, after 1008 blocks: ended true', x.ended, true);
  s.check('no votes, after 1008 blocks: passed true', x.passed, true);
  s.check('no votes, after 1008 blocks: blocked false', x.blocked, false);
  s.done();
} catch (e) { s.fail(e); }
