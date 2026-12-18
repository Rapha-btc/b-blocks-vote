# b-blocks-vote

Public on-chain vote of the B holders (`SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-faktory`, 8 decimals) on
where the funds recovered from the drained `b-faktory-pool` go.

In December 2026 the B pool was drained through an `add-liquidity` rounding bug. White-hat bots recovered most of
the pool's sBTC and bought B back for the community. B relaunches with every sat saved; the holders can object.

Deployed by chavita.btc as `SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-blocks-vote` (not yet). Vote on
https://fak.fun/m/b-vote, which only calls that contract.

## The proposal (`TERMS` in the contract)

| | Amount |
|---|---|
| sBTC the white hats recovered from b-faktory-pool (measured on chain, see README-audit-bounty-mxqjnwp5.md, finding 1) | 6,750,950 sats |
| minus sBTC spent buying B back (txs 0x87427762, 0xe6459c84, 0x370b92a7, 0x226bb010) | -304,000 sats |
| **sBTC into the new pool** | **6,446,950 sats** |
| B bought back | 286,066,651 B |
| **B into the new pool** at the pre-hack price (block 9,651,451: 8,935,586 sats : 307,274,744 B, 34.39 B per sat) | **221,696,139 B** |
| **B into the single-sided pool** | **64,370,512 B** |

- Every sat saved goes back: the white hats paid the 2,291.9 STX of gas (884,673 sats at 386 sats per STX) out of
  their own pocket, none of it taken from the pool or from holders.
- New fixed pool: `SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-faktory-pool-v3`, its LP owned by cant-be-evil.stx
  (`SP000000000000000000002Q6VF78`), as the old pool's was.
- Single-sided: `SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-single-faktory-v2`. Anyone adds sats to pair with the B,
  the LP is locked 3 months, then 60% goes to the depositor and 40% stays with cant-be-evil.stx.

## How the vote works

- 1 point per B unit held at the snapshot (Stacks block **9,738,858**). Hardcoded in the contract, because
  `at-block` was removed in Epoch 3.4 (SIP-042), so a contract cannot read past balances.
- Only holders of **100 B or more** are listed (796 wallets, 503.82M B; contracts and the burn address are left out because they cannot vote). The ~5,000 smaller wallets hold dust
  (100 B is about 3 sats) and listing them would push the contract over the 100KB size limit.
- Not eligible: the 3 white-hat bots, the 11 wallets that drained the pools, the ALEX pool vault, the old B pool,
  the B deployer and the old B multisig. See `snapshot/excluded.json` and `EXCLUDED` in `scripts/snapshot.mjs`.
- `vote(yes, terms)`: every voter, YES or NO, passes the exact `TERMS` text (so the wallet shows it before signing);
  any other text fails with u103. One vote per wallet (`map-insert`), counted for `contract-caller` so a contract you
  call cannot vote in your name. Open for 1,008 Bitcoin blocks (~7 days) from deploy.
- Objection vote: it goes ahead after the 7 days unless NO beats YES with at least 10% of all points voting NO
  (`get-result`: `blocked`, `passed`).

## Check the snapshot yourself

Every balance can be checked at the snapshot block with the Hiro API:

```
curl "https://api.hiro.so/extended/v1/address/<address>/balances?until_block=9738858"
# fungible_tokens["SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-faktory::B"].balance == points in the contract
```

## Mainnet-fork simulations (stxer)

`contracts/b-blocks-vote.clar` exactly as generated (sha256 `2661120469b9858e…`, 63,940 bytes, 796 voters, TERMS 913 chars), deployed unversioned from `SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22` on a mainnet fork in epoch 4.1, so Clarity 7. Votes are unsigned simulated txs from the real holders in `snapshot/voters.json`; nothing is broadcast.

```
node simulations/run-all.mjs   # or one: node simulations/sim-quorum-edge.mjs
```

| Scenario | What it asserts | Checks | stxer |
|---|---|---|---|
| `all-voters` | All 796 voters vote once (chunks of 40); YES + NO == TOTAL_POINTS; repeats -> u101 | 13/13 | [view](https://stxer.xyz/simulations/mainnet/72f2d6037cf474df22543ff5710b5285) |
| `deploy-happy-path` | Deploy cost, every `get-result` field, no votes + 1008 burn blocks -> passed, not blocked | 35/35 | [view](https://stxer.xyz/simulations/mainnet/69903aa9830e487edfbf7c624966c323) |
| `quorum-edge` | Real NO at 9.9999%, no YES -> passed; NO exactly QUORUM (fixture) > YES -> blocked; tie -> not blocked | 19/19 | [view](https://stxer.xyz/simulations/mainnet/962aaee13db51c546360a27f20ab27ec) |
| `votes-errors-blocked` | Top holders vote YES/NO with the exact `get-terms` text (points == snapshot); u100 / u101 / u102 / u103; proxy contract -> u100, direct call ok; NO > YES with NO >= 10% -> blocked | 50/50 | [view](https://stxer.xyz/simulations/mainnet/26d76409e221bd0c97e9e7de8647649e) |
| `yes-beats-no` | NO at 16.9% (>= 10%) but YES bigger -> passed | 18/18 | [view](https://stxer.xyz/simulations/mainnet/f1dd628f5cf3c1feb13e713a083b0b12) |

Deploy cost against the epoch 4.1 tenure limit (`BLOCK_LIMIT_MAINNET_40`):

| | Used | Limit | % |
|---|---|---|---|
| runtime | 3,732,324 | 5,000,000,000 | 0.0746% |
| write_count | 804 | 15,000 | 5.36% |
| write_length | 103,690 | 15,000,000 | 0.6913% |
| read_count | 798 | 30,000 | 2.66% |
| read_length | 3 | 200,000,000 | 0% |
| tx bytes | 64,074 | 2,097,152 | 3.055% |

A vote costs at most 73,252 runtime, 2 writes, 65,511 read bytes (reading the contract), so about 3,000 votes fit in one tenure.

Fixture: `quorum-edge` sets `no-points` / `yes-points` with a write `Eval` (listed under `fixtures` in its result file) to test the `>=` and `>` edges. Everything else is real txs. Results: `simulations/results/*.json`; details in [simulations/README.md](simulations/README.md).

## Clarinet tests (simnet)

`tests/b-blocks-vote.test.ts`, clarinet-sdk + vitest, arrange-act-assert; simnet resets between tests. **26/26 green**,
`clarinet check` clean.

```
npm install
npx vitest run
```

| Group | What it asserts |
|---|---|
| fixtures | 796 unique voters, sum == `TOTAL_POINTS`, `QUORUM` == total / 10, exact-sum sets below add up |
| read-only | `get-terms` == `TERMS`; `get-result` lp-owner, new-pool, single-sided, snapshot-block, vote-end; `get-points` == snapshot for the top 10, u0 for outsiders; `get-vote` none, then side + points |
| vote | printed payload; u100 non-holder; u100 proxy contract called by a holder (`contract-caller`), direct vote still ok; u101 double vote on either side; u102 at `VOTE_END` and after (block before is the last ok); u103 one char off, one digit off, empty, leading/trailing space, cut short; error order u100 > u103 > u102; all 796 vote, yes + no == `TOTAL_POINTS` |
| outcome | nobody votes -> passed; NO < 10% -> passed; NO == `QUORUM - 1` -> passed; NO == `QUORUM` > YES -> blocked; NO >= 10% and NO > YES -> blocked; NO >= 10% but YES > NO -> passed; tie YES == NO == `QUORUM` -> passed; all NO -> blocked. Every case: `passed` false at `VOTE_END - 1`, `blocked` already final; `blocked` flips on the exact vote that reaches `QUORUM`; a later YES can unblock |
| property (fast-check, 60 runs, seed 20261217) | fresh contract copy per run, random YES/NO/skip over the top 40 + up to 30 others, random burn blocks: yes/no == model, `passed == ended && !(no > yes && no >= quorum)`; both outcomes reached |

Exact-sum voter sets: real snapshot balances that add up to exactly `QUORUM` (two disjoint sets, for the tie) and
`QUORUM - 1`, found by `node scripts/quorum-sets.mjs` -> `tests/fixtures/quorum-sets.json`.

Mutation check: `>=`->`>` on `QUORUM` in `passed`, `>`->`>=` on no vs yes, `<`->`<=` on `VOTE_END`,
`contract-caller`->`tx-sender`, `>=`->`>` in `ended`: each one fails the suite.

## Files

| Path | What |
|---|---|
| `contracts/b-blocks-vote.template.clar` | The contract, without the holder list |
| `contracts/b-blocks-vote.clar` | Generated contract that gets deployed |
| `scripts/snapshot.mjs` | Pulls all B holders from Hiro, checks they add up to the supply, applies exclusions |
| `scripts/gen-contract.mjs` | Writes holders of >= 100 B into the contract |
| `snapshot/holders.json` | Every eligible holder at the snapshot (5,873) |
| `snapshot/voters.json` | The 796 holders written into the contract |
| `snapshot/excluded.json` | Excluded wallets and why |
| `simulations/` | stxer mainnet-fork simulations, `run-all.mjs` prints the pass/fail table |
| `tests/b-blocks-vote.test.ts` | Clarinet simnet suite (26 tests, see above) |
| `tests/fixtures/quorum-sets.json` | Real voter sets summing to exactly `QUORUM` / `QUORUM - 1` |
| `scripts/quorum-sets.mjs` | Finds those sets |
| `README-audit-bounty-mxqjnwp5.md` | Our answer to each bounty entry |
