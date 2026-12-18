// Every one of the 796 voters votes once (chunks of 40 txs); YES + NO == TOTAL_POINTS.
import { scenario, VOTERS, TOTAL, BLOCK_LIMIT, pointsOf } from './_harness.mjs';
const s = scenario('all-voters');
try {
  await s.deploy();
  const T = await s.terms();
  const side = (i) => i % 3 !== 0; // 2 YES : 1 NO, mixed through the list
  const txs = [];
  for (const [i, v] of VOTERS.entries()) txs.push(await s.voteTx(v.who, side(i), T));
  const rs = await s.submit(txs, 40);
  s.check('one receipt per voter', rs.length, VOTERS.length);
  const bad = rs.map((r, i) => [r, VOTERS[i]]).filter(([r, v]) => !r.result.startsWith('(ok') || pointsOf(r) !== v.points);
  s.check('all 796 votes ok with points == snapshot', bad.length, 0);
  if (bad.length) console.log(bad.slice(0, 5).map(([r, v]) => `${v.who} ${r.result}`));
  const yes = VOTERS.filter((v, i) => side(i)).reduce((a, v) => a + v.points, 0n);
  const no = TOTAL - yes;
  const x = await s.result();
  s.check('yes == sum of YES voters', x.yes, yes);
  s.check('no == sum of NO voters', x.no, no);
  s.check('yes + no == TOTAL_POINTS', BigInt(x.yes) + BigInt(x.no), TOTAL);
  // cost of a vote, and how many fit in one tenure
  const keys = Object.keys(BLOCK_LIMIT);
  const max = Object.fromEntries(keys.map((k) => [k, Math.max(...rs.map((r) => r.cost[k]))]));
  const tot = Object.fromEntries(keys.map((k) => [k, rs.reduce((a, r) => a + r.cost[k], 0)]));
  s.report.voteCost = { maxPerVote: max, all796: tot, votesPerTenure: Math.min(...keys.map((k) => Math.floor(BLOCK_LIMIT[k] / Math.max(1, max[k])))) };
  console.table({ maxPerVote: max, all796: tot });
  console.log('votes per tenure (max-cost vote):', s.report.voteCost.votesPerTenure);
  s.check('every vote fits the block limit', keys.every((k) => max[k] < BLOCK_LIMIT[k]), true);
  // a second round: everyone is a double vote now
  const again = await s.submit(await Promise.all(VOTERS.slice(0, 40).map((v) => s.voteTx(v.who, true, T))));
  s.check('40 repeat votes all u101', again.every((r) => r.result === '(err u101)'), true);
  s.check('tally unchanged by repeats', BigInt((await s.result()).yes), yes);
  s.done();
} catch (e) { s.fail(e); }
