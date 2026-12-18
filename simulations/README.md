# stxer mainnet-fork simulations

Runs `contracts/b-blocks-vote.clar` **exactly as generated** (sha256 `2661120469b9858e180a0d3b314caa11cb5408db2a3a630796d799d55bc53d03`, 63,940 bytes,
796 voters, TERMS 913 chars) on a fork of Stacks mainnet with the [stxer](https://stxer.xyz) SDK 0.13.

- Deployed from `SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22` with an unversioned deploy: the fork is in epoch 4.1, so the
  contract gets Clarity 7 (4.1 rejects versioned deploys).
- Every vote is an unsigned simulated contract-call tx sent as the real holder from `snapshot/voters.json`.
  Nothing is signed or broadcast.
- Every result is asserted; a failed check stops the scenario and exits non-zero.
- Each scenario runs in its own fresh session (votes do not carry over).

## Run

```
npm install
node simulations/run-all.mjs            # all scenarios, prints the pass/fail table
node simulations/sim-quorum-edge.mjs    # one scenario, prints every check
```

Results land in `simulations/results/<scenario>.json` (every check, fixtures, stxer link, costs) and
`simulations/results/summary.json`. Set `STACKS_API_URL` to use another Stacks API than api.hiro.so.

## Results (135/135 checks pass)

| Scenario | Checks | stxer |
|---|---|---|
| `sim-all-voters.mjs` | 13/13 | [view](https://stxer.xyz/simulations/mainnet/72f2d6037cf474df22543ff5710b5285) |
| `sim-deploy-happy-path.mjs` | 35/35 | [view](https://stxer.xyz/simulations/mainnet/69903aa9830e487edfbf7c624966c323) |
| `sim-quorum-edge.mjs` | 19/19 | [view](https://stxer.xyz/simulations/mainnet/962aaee13db51c546360a27f20ab27ec) |
| `sim-votes-errors-blocked.mjs` | 50/50 | [view](https://stxer.xyz/simulations/mainnet/26d76409e221bd0c97e9e7de8647649e) |
| `sim-yes-beats-no.mjs` | 18/18 | [view](https://stxer.xyz/simulations/mainnet/f1dd628f5cf3c1feb13e713a083b0b12) |

### `sim-deploy-happy-path.mjs`
- Deploy succeeds; cost recorded against the epoch 4.1 tenure limit (`BLOCK_LIMIT_MAINNET_40` in stackslib):

| | Used | Limit | % |
|---|---|---|---|
| runtime | 3,732,324 | 5,000,000,000 | 0.0746% |
| write_count | 804 | 15,000 | 5.36% |
| write_length | 103,690 | 15,000,000 | 0.6913% |
| read_count | 798 | 30,000 | 2.66% |
| read_length | 3 | 200,000,000 | 0% |
| tx bytes | 64,074 | 2,097,152 (MAX_TRANSACTION_LEN) | 3.055% |

  It also fits 25% of a tenure (the miners' default per-block share), and the source is under 100 KB.
- `get-terms` is 913 chars and matches `TERMS` in the source.
- `get-result`: `total` = TOTAL_POINTS, `quorum` = total / 10, `vote-end` = deploy burn height + 1008, `lp-owner`
  (cant-be-evil.stx), `new-pool`, `single-sided`, `snapshot-block` 9738858; yes/no 0; ended/passed/blocked false.
- No votes: at VOTE_END - 1 still open (`ended` false); at VOTE_END (1008 burn blocks) `passed` true, `blocked` false.

### `sim-votes-errors-blocked.mjs`
- The 3 biggest holders vote with the exact `get-terms` text: 2 NO, 1 YES. Printed points, `get-vote`, `get-points` and
  the yes/no tallies equal their snapshot amounts.
- NO (16.9%) > YES with NO >= 10%: `blocked` true during the vote, and after the window `passed` false.
- u100: the deployer (excluded), a freshly generated wallet not in `holders.json`, a holder under 100 B.
- u101: voting again on the same side, and switching side.
- u103: terms one char off (same length), trailing space, empty, last char cut. None records a vote.
- contract-caller: a holder deploys a proxy that calls `vote`; voting through it fails u100 (the proxy is the
  contract-caller) and records nothing. The same holder calling `vote` directly works.
- Window: a vote at VOTE_END - 1 counts; at VOTE_END and VOTE_END + 10 it fails u102. After the end, wrong terms still
  return u103 and a non-holder u100 (checks run in that order).

### `sim-yes-beats-no.mjs`
- NO = top 2 holders (16.9%, over 10%), YES = next 3 (20.4%). Not blocked; after the window `passed` true.

### `sim-quorum-edge.mjs`
- Real NO votes from 5 holders (largest first, staying under QUORUM) land at 9.9999%, 5,944,125,587 points short of QUORUM:
  not blocked, and after the window `passed` true.
- Edges (fixture, see below): NO = QUORUM - 1 not blocked; NO = QUORUM with YES 0 blocked; NO = YES = QUORUM not
  blocked (NO must beat YES); NO = QUORUM, YES = QUORUM - 1 blocked; after the window NO = QUORUM > YES `passed` false.

### `sim-all-voters.mjs`
- All 796 voters vote once (2 YES : 1 NO mixed), in chunks of 40 txs. Every vote is `(ok ...)` with points equal to its
  snapshot amount; yes + no == TOTAL_POINTS.
- A vote costs at most 73,252 runtime, 2 writes, 76 write bytes and 65,511 read bytes (loading the
  contract), so about 3,052 votes fit in one tenure. All 796 together: 58,308,592 runtime.
- 40 repeat votes all fail u101 and leave the tally unchanged.

## Fixture

No set of the real balances adds up to exactly `QUORUM`, so `sim-quorum-edge.mjs` sets `no-points` / `yes-points`
with a write `Eval` step (not a tx) to test the `>=` and `>` edges of `blocked`. Each one is listed under `fixtures` in
`results/quorum-edge.json`. Every other step is a real tx or a read-only eval.

## Files

| File | What |
|---|---|
| `_harness.mjs` | Session setup, deploy, tx building, chunked submit, burn-block advance, checks, result files |
| `sim-*.mjs` | One scenario each |
| `run-all.mjs` | Runs every `sim-*.mjs`, prints the table, writes `results/summary.json` |
| `results/` | Last run's checks and stxer links |
