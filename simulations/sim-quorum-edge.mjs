// NO just under 10% (real voters, 9.99%) with no YES -> passes.
// NO exactly at QUORUM with NO > YES -> blocked. No set of real balances adds up to exactly
// QUORUM, so the tally is set with a disclosed Eval (write) fixture after the real votes.
import { scenario, VOTERS, QUORUM, TOTAL, pointsOf, sum, pct } from './_harness.mjs';
const s = scenario('quorum-edge');
try {
  await s.deploy();
  const T = await s.terms();
  // greedy, biggest first, stay under QUORUM
  const no = []; let acc = 0n;
  for (const v of VOTERS) if (acc + v.points < QUORUM) { no.push(v); acc += v.points; }
  s.check(`picked ${no.length} real NO voters at ${pct(acc)} (>= 9.99%, < QUORUM)`, acc * 10000n >= TOTAL * 999n && acc < QUORUM, true);
  s.report.underQuorum = { voters: no.length, points: acc, gapToQuorum: QUORUM - acc };
  const rs = await s.submit(await Promise.all(no.map((v) => s.voteTx(v.who, false, T))));
  s.check('every picked NO vote ok', rs.every((r) => r.result.startsWith('(ok')), true);
  s.check('printed points == snapshot for each', rs.every((r, i) => pointsOf(r) === no[i].points), true);
  let x = await s.result();
  s.check('no == snapshot sum', x.no, acc);
  s.check('NO 9.99%, NO > YES (0): blocked false', x.blocked, false);
  // boundary, fixture: NO = QUORUM - 1, then exactly QUORUM
  await s.evalWrite('NO = QUORUM - 1', `(var-set no-points (- QUORUM u1))`);
  x = await s.result();
  s.check('fixture NO = QUORUM - 1', x.no, QUORUM - 1n);
  s.check('NO = QUORUM - 1, YES 0: blocked false', x.blocked, false);
  await s.evalWrite('NO = QUORUM', `(var-set no-points QUORUM)`);
  x = await s.result();
  s.check('fixture NO = QUORUM', x.no, QUORUM);
  s.check('NO exactly QUORUM, NO > YES: blocked true', x.blocked, true);
  await s.evalWrite('YES = QUORUM (tie)', `(var-set yes-points QUORUM)`);
  x = await s.result();
  s.check('NO = YES = QUORUM (tie, NO not > YES): blocked false', x.blocked, false);
  await s.evalWrite('YES = QUORUM - 1', `(var-set yes-points (- QUORUM u1))`);
  x = await s.result();
  s.check('NO = QUORUM, YES = QUORUM - 1: blocked true', x.blocked, true);
  await s.advanceTo('VOTE_END', s.deployBurn + 1008);
  x = await s.result();
  s.check('after: NO exactly QUORUM > YES: passed false', x.passed, false);
  // back to the real 9.99% tally
  await s.evalWrite('restore real tally', `(begin (var-set yes-points u0) (var-set no-points u${acc}))`);
  x = await s.result();
  s.check('after: real NO 9.99%, no YES: passed true', x.passed, true);
  s.done();
} catch (e) { s.fail(e); }
