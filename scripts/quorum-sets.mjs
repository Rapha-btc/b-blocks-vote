// Finds snapshot voter sets whose points sum EXACTLY to a target, for the boundary tests:
//   noAtQuorum   : sum == QUORUM            (NO at exactly 10% -> blocked when NO > YES)
//   noUnderQuorum: sum == QUORUM - 1        (one point short -> passed)
//   yesTie       : sum == QUORUM, disjoint from noAtQuorum (YES == NO -> passed)
// Run: node scripts/quorum-sets.mjs -> tests/fixtures/quorum-sets.json
// Method: the low 8 digits come from a meet-in-the-middle over non-round amounts,
// the rest (in 1e8 units) from greedy + subset-sum DP over the round amounts.
import fs from "node:fs";

const voters = JSON.parse(fs.readFileSync(new URL("../snapshot/voters.json", import.meta.url)));
const all = voters.map((x) => ({ who: x.who, a: BigInt(x.amount) }));
const TOTAL = all.reduce((s, x) => s + x.a, 0n);
const QUORUM = TOTAL / 10n;
const U = 100000000n;

function find(target, used) {
  const free = all.filter((x) => !used.has(x.who));
  const fine = free.filter((x) => x.a % U !== 0n).sort((p, q) => (p.a < q.a ? -1 : 1)).slice(0, 40);
  // base: large non-round holders, greedily, leaving ~3e13 for the fine + round fill
  const base = [];
  let left = target;
  for (const x of free.filter((x) => x.a % U !== 0n && !fine.includes(x)).sort((p, q) => (p.a > q.a ? -1 : 1)))
    if (left - x.a >= 30000000000000n) { base.push(x); left -= x.a; }
  target = left;
  const half = fine.length >> 1;
  const A = fine.slice(0, half), B = fine.slice(half);
  const mod = Number(target % U), M = Number(U);
  const sums = (xs) => {
    const out = [];
    for (let m = 0; m < 1 << xs.length; m++) {
      let s = 0n;
      for (let i = 0; i < xs.length; i++) if (m & (1 << i)) s += xs[i].a;
      out.push([m, s]);
    }
    return out;
  };
  const byMod = new Map();
  for (const [m, s] of sums(A)) { const k = Number(s % U); if (!byMod.has(k)) byMod.set(k, [m, s]); }
  const round = free.filter((x) => x.a % U === 0n).sort((p, q) => (p.a > q.a ? -1 : 1));
  for (const [mb, sb] of sums(B)) {
    const need = (((mod - Number(sb % U)) % M) + M) % M;
    const hit = byMod.get(need);
    if (!hit) continue;
    const fineSum = hit[1] + sb;
    if (fineSum > target) continue;
    let R = Number((target - fineSum) / U); // units left for round amounts
    const pick = [...A.filter((_, i) => hit[0] & (1 << i)), ...B.filter((_, i) => mb & (1 << i))];
    // greedy on round amounts until the rest fits a DP over the small ones
    const small = round.filter((x) => x.a / U <= 10000n);
    const smallTotal = small.reduce((s, x) => s + Number(x.a / U), 0);
    for (const x of round) {
      const u = Number(x.a / U);
      if (u > 10000 && R - u >= smallTotal / 2) { pick.push(x); R -= u; }
    }
    if (R > smallTotal) continue;
    // subset-sum DP over small round amounts
    const from = new Int32Array(R + 1).fill(-2); from[0] = -1;
    for (let i = 0; i < small.length; i++) {
      const u = Number(small[i].a / U);
      for (let s = R; s >= u; s--) if (from[s] === -2 && from[s - u] !== -2) from[s] = i;
    }
    if (from[R] === -2) continue;
    for (let s = R; s > 0; ) { const i = from[s]; pick.push(small[i]); s -= Number(small[i].a / U); }
    const total = pick.reduce((s, x) => s + x.a, 0n);
    if (total !== target || new Set(pick.map((x) => x.who)).size !== pick.length) continue;
    return [...base, ...pick].map((x) => x.who);
  }
  throw new Error("no set for " + target);
}

const noAtQuorum = find(QUORUM, new Set());
const noUnderQuorum = find(QUORUM - 1n, new Set());
const yesTie = find(QUORUM, new Set(noAtQuorum));
const out = { total: TOTAL.toString(), quorum: QUORUM.toString(), noAtQuorum, noUnderQuorum, yesTie };
fs.mkdirSync(new URL("../tests/fixtures/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("../tests/fixtures/quorum-sets.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(QUORUM, noAtQuorum.length, noUnderQuorum.length, yesTie.length);
