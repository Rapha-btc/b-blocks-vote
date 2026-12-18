// NO >= 10% of all points, but YES is bigger -> not blocked, passes after the window.
import { scenario, VOTERS, QUORUM, pointsOf, sum, pct } from './_harness.mjs';
const s = scenario('yes-beats-no');
try {
  await s.deploy();
  const T = await s.terms();
  const no = VOTERS.slice(0, 2), yes = VOTERS.slice(2, 5);
  const txs = [];
  for (const v of no) txs.push(await s.voteTx(v.who, false, T));
  for (const v of yes) txs.push(await s.voteTx(v.who, true, T));
  const rs = await s.submit(txs);
  [...no, ...yes].forEach((v, i) => s.check(`${i < 2 ? 'NO' : 'YES'} ${v.who} points == snapshot`, pointsOf(rs[i]), v.points));
  s.check(`setup: NO ${pct(sum(no))} >= 10%, YES ${pct(sum(yes))} > NO`, sum(no) >= QUORUM && sum(yes) > sum(no), true);
  let x = await s.result();
  s.check('yes == snapshot sum', x.yes, sum(yes));
  s.check('no == snapshot sum', x.no, sum(no));
  s.check('during: blocked false', x.blocked, false);
  await s.advanceTo('VOTE_END', s.deployBurn + 1008);
  x = await s.result();
  s.check('after: ended true', x.ended, true);
  s.check('after: blocked false', x.blocked, false);
  s.check('after: passed true', x.passed, true);
  s.done();
} catch (e) { s.fail(e); }
