// Real top holders vote YES and NO with the exact get-terms text; points == snapshot.
// Errors u100 / u101 / u102 / u103, contract-caller proxy, and the blocked outcome.
import { scenario, VOTERS, QUORUM, DEPLOYER, VOTE, pointsOf, sum, pct } from './_harness.mjs';
const s = scenario('votes-errors-blocked');
try {
  await s.deploy();
  const T = await s.terms();
  const [a, b, c] = VOTERS; // the 3 biggest holders
  const no = [a, b], yes = [c];
  for (const v of no) {
    const r = await s.vote(`NO by ${v.who} (snapshot ${v.points})`, v.who, false, T, (x) => x.startsWith('(ok'));
    s.check(`NO by ${v.who}: printed points == snapshot`, pointsOf(r), v.points);
    s.check(`get-vote ${v.who}`, await s.eval(`(get-vote '${v.who})`), `(some (tuple (points u${v.points}) (yes false)))`);
  }
  const r = await s.vote(`YES by ${c.who} (snapshot ${c.points})`, c.who, true, T, (x) => x.startsWith('(ok'));
  s.check(`YES by ${c.who}: printed points == snapshot`, pointsOf(r), c.points);
  s.check(`get-points ${c.who}`, await s.eval(`(get-points '${c.who})`), `u${c.points}`);
  let x = await s.result();
  s.check('yes points == snapshot sum of YES voters', x.yes, sum(yes));
  s.check('no points == snapshot sum of NO voters', x.no, sum(no));
  s.check(`NO ${pct(sum(no))} >= 10% and NO > YES`, sum(no) >= QUORUM && sum(no) > sum(yes), true);
  s.check('during the vote: blocked true', x.blocked, true);
  s.check('during the vote: passed false (not ended)', x.passed, false);

  // u101 double vote, same side and the other side
  await s.vote('double vote, same side -> u101', a.who, false, T, '(err u101)');
  await s.vote('double vote, switching side -> u101', a.who, true, T, '(err u101)');
  // u100 non-holders: the deployer (excluded), a white-hat bot contract-free wallet, a random wallet, a sub-100 B holder
  await s.vote('deployer SPV9K21 (excluded) -> u100', DEPLOYER, true, T, '(err u100)');
  s.check('fresh wallet is not in the snapshot', VOTERS.some((v) => v.who === 'SP2WW0H01N65RAA1YQJ2ZEGRBMBA7JM9VTEET6CS6'), false);
  await s.vote('fresh never-used wallet (not in holders.json) -> u100', 'SP2WW0H01N65RAA1YQJ2ZEGRBMBA7JM9VTEET6CS6', true, T, '(err u100)');
  const tiny = (await import('../snapshot/holders.json', { with: { type: 'json' } })).default.eligible
    .find((e) => !e.who.includes('.') && BigInt(e.amount) > 0n && BigInt(e.amount) < 100n * 100000000n);
  await s.vote(`holder under 100 B (${tiny.who}, ${tiny.amount}) -> u100`, tiny.who, true, T, '(err u100)');
  // u103 wrong terms by a real unvoted holder
  const d = VOTERS[3];
  const flip = T.slice(0, 100) + (T[100] === 'a' ? 'b' : 'a') + T.slice(101);
  s.check('one-char-off text has the same length', flip.length, T.length);
  await s.vote('terms one char off -> u103', d.who, true, flip, '(err u103)');
  await s.vote('terms + trailing space -> u103', d.who, true, `${T} `, '(err u103)');
  await s.vote('empty terms -> u103', d.who, true, '', '(err u103)');
  await s.vote('terms with the last char cut -> u103', d.who, true, T.slice(0, -1), '(err u103)');
  s.check('failed votes did not record d', await s.eval(`(get-vote '${d.who})`), 'none');

  // contract-caller: a proxy deployed by holder e votes in e's name -> the proxy is not a holder
  const e = VOTERS[4];
  const proxy = await s.deployAs(`holder ${e.who} deploys a proxy`, e.who, 'b-vote-proxy',
    `(define-public (vote-for (yes bool) (terms (string-ascii 1000))) (contract-call? '${VOTE} vote yes terms))\n`);
  const [pr] = await s.submit([await s.voteTx(e.who, false, T, proxy, 'vote-for')]);
  s.check('holder voting through a proxy contract -> u100 (contract-caller is the proxy)', pr.result, '(err u100)');
  s.check('proxy call recorded no vote for the holder', await s.eval(`(get-vote '${e.who})`), 'none');
  s.check('proxy call recorded no vote for the proxy', await s.eval(`(get-vote '${proxy})`), 'none');
  await s.vote('same holder calling vote directly (tx-sender = contract-caller) -> ok', e.who, false, T, (v) => v.startsWith('(ok'));
  no.push(e);

  // window: last block open, VOTE_END and after closed
  const end = s.deployBurn + 1008;
  await s.advanceTo('VOTE_END - 1', end - 1);
  const f = VOTERS[5];
  await s.vote('vote at VOTE_END - 1 still counts', f.who, true, T, (v) => v.startsWith('(ok'));
  yes.push(f);
  await s.advanceTo('VOTE_END', end);
  const g = VOTERS[6];
  await s.vote('vote at VOTE_END -> u102', g.who, true, T, '(err u102)');
  await s.advanceTo('VOTE_END + 10', end + 10);
  await s.vote('vote after VOTE_END -> u102', g.who, true, T, '(err u102)');
  await s.vote('wrong terms after the end still -> u103 first', g.who, true, '', '(err u103)');
  await s.vote('non-holder after the end -> u100 first', DEPLOYER, true, T, '(err u100)');
  x = await s.result();
  s.check('final yes == snapshot sum', x.yes, sum(yes));
  s.check('final no == snapshot sum', x.no, sum(no));
  s.check(`final: NO ${pct(sum(no))} > YES ${pct(sum(yes))}, NO >= 10%`, sum(no) > sum(yes) && sum(no) >= QUORUM, true);
  s.check('after the window: ended true', x.ended, true);
  s.check('after the window: blocked true', x.blocked, true);
  s.check('after the window: passed false', x.passed, false);
  s.done();
} catch (e) { s.fail(e); }
