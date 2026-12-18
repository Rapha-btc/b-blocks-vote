# Bounty mxqjnwp5: triage of the entries

Bounty: https://aibtc.com/bounties/mxqjnwp5cb9b3af30bf0 (6,000 sats, closes 2026-12-21). 44 entries on commit 22efd1e.
We pick the winner only after every entry has been reviewed. This file records our answer to each finding, one at a time.

## Since the audit: the plan changed

The vote no longer sends funds to a multisig. B relaunches: every saved sat and the B bought back go into a new fixed
pool at the pre-hack price (LP owned by cant-be-evil.stx), the rest of the B goes single-sided, and the white hats
pay their own gas. It is an objection vote: it goes ahead after 7 days unless NO beats YES with at least 10% of all
points voting NO. Branch `feat/objection-vote-relaunch`.

## Findings

### 1. The B pool's recovered sats are overstated by 176,221: HOLDS

First reported by `mxqle8cifde6e11a5353` (2026-12-16 20:38), the same figure reconciled by `mxqnmdpu9bdcd2bad0a9`.

The post-mortem split the two bots that looped both pools (white-hat.id, white-hat.btc) by sampled per-loop yield.
We checked it ourselves on 2026-12-17:

- sBTC balance of each bot read on chain (`sbtc-token.get-balance` at the block's index hash) at the start and end of
  each stretch where it looped only on the B pool:

| Bot | Stretches (Stacks blocks) | Gain (sats) |
|---|---|---|
| white-hat.id | 9,651,451-9,653,012 / 9,653,852-9,653,879 / 9,656,277-9,656,345 / 9,664,032-9,666,167 | 121,712 + 2,968 + 1,238 + 146,107 = 272,025 |
| white-hat.btc | 9,656,277-9,658,311 / 9,664,042-9,708,860 | 48,308 + 4,431,479 = 4,479,787 |
| white-hat-3.btc | 9,655,754-9,655,755 / 9,656,566-9,706,827 | 360 + 1,998,778 = 1,999,138 |
| **Total** | | **6,750,950** |

- All 17,567 transactions of white-hat.id and white-hat.btc pulled from Hiro: inside those stretches only B-pool
  loops (`b-lp-recover`, `b-lp-recover-v2`, `b-lp-recover-sm` `cycle`) and STX transfers, no FAKFUN loop and no sBTC in
  or out; outside them, no B-pool loop. Loop counts match the ledger: 672 (white-hat.id), 8,471 (white-hat.btc).

Correct split (each wallet's total is unchanged, only the split between the two pools moves):

| Wallet | FAKFUN was | FAKFUN now | B was | B now |
|---|---|---|---|---|
| white-hat.id | 1,403,217 | 1,483,328 | 352,136 | 272,025 |
| white-hat.btc | 803,478 | 899,588 | 4,575,897 | 4,479,787 |
| white-hat-3.btc | - | - | 1,999,138 | 1,999,138 |
| **Total** | **2,206,695** | **2,382,916** | **6,927,171** | **6,750,950** |

**Decision: integrate.** Done in the contract: TERMS now says 6,446,950 sats, 221,696,139 B in the pool, 64,370,512 B single-sided.

Consequences:

- B pool: 6,750,950 - 304,000 spent buying back B = **6,446,950 sats**, paired at the pre-hack price (block 9,651,451:
  8,935,586 sats : 307,274,744.92 B) with **221,696,139 B**; the other **64,370,512 B** of the 286,066,651 B bought back
  go single-sided.
- FAKFUN pool: **2,382,916 sats**.
- Total back to the pools is unchanged: 9,973,392 sats. The 70% saved overall is unchanged.

To update: vote TERMS + README here, fak.fun/post-mortem (two white-hat rows + the holdings section), fak.fun/m/b-vote
(draft terms), fak.fun/m/fakfun-reissue ("net of their gas"), fakfun-reissue README. Blog posts: no change (FAKFUN
still about half, B still 79% rounded, 70% overall).

### 2. No canonical deployment pinned: HOLDS, fixed by where it is deployed and voted

First reported by `mxqrq81f0e5d931eaeeb` (2026-12-16 23:35), also `mxqpcbzn95be656dcdfe`. Anyone can deploy a byte-identical
copy, and the TERMS text does not name a contract.

**Decision:** the vote is deployed from chavita.btc (`SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22`) as
`SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-blocks-vote`, and holders vote on fak.fun (https://fak.fun/m/b-vote), which
only ever calls that contract. A copy under another address never appears there. The ID is published here, on
the post-mortem and on the vote page before the vote opens.
The vote also names where the funds go, as constants (`NEW_POOL`, `SINGLE_SIDED`, returned by `get-result`) and in
TERMS: `SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-faktory-pool-v3` and `SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-single-faktory-v2`,
both to be deployed by chavita.btc.

### 3. B held by the bots beyond the 286,066,651 bought back: HOLDS as a fact, stays with the white hats

Reported by `mxqkqecv862a2a31c196` and `mxqlov47beba443167ae`: the bots hold 308.28M B, 22.2M more than the buyback,
including 500,000 B in white-hat-3.btc.

**Decision:** that B was seeded by us so the bots could run their loops (each loop needs about 100 B); it was never
the pool's, so it is not the community's and is not in TERMS. Only the 286,066,651 B bought back with recovered sats
go to the pools.

### 4. Dead points: HOLDS, removed

First reported by `mxqjt7qr69b4616352d2`, also `mxqjt9kw398d6c0e1f12`, `mxqk6ubo1377bfffa5f7`. Eight contract principals
and the burn address were in the snapshot with 1,031,895.96 B (0.2044% of points) but can never call `vote`
(it counts `contract-caller`, and none of them can make that call: checked on their deployed source by
`mxqkqecv862a2a31c196`). They still counted in the total, so the 10% NO needed to block was slightly harder to reach.

**Decision: remove them.** `scripts/gen-contract.mjs` leaves out every contract principal and the burn address:
executor-dao, pandi-panda-wallet, treasury (Zest), b-welsh-v1, rock-b-v1, t11-wallet, game-wager-v1, b-fakfun-v1,
SP000000000000000000002Q6VF78. The snapshot block and every other balance are unchanged: 796 voters instead of 805.

### 5. B inside pools gets no vote: HOLDS, accepted

Reported by `mxrh2c3495d12104a890`. The ALEX pool vault (97.8M B) and the old B pool are excluded, so LPs who stayed in
a pool do not vote for that B, while an LP who withdrew before the snapshot does.

**Decision: accepted, disclosed here.** Counting each ALEX LP's share means rebuilding the holders of a multi-pool
token (`token-amm-pool-v2-01`) from every transfer, looking through ALEX's farming contracts, and a new snapshot.
It would not change the outcome for them: if the vote goes ahead, every saved sat goes back into the B pool. The old
pool's LP is owned by cant-be-evil.stx, so no one is missing a vote there.

### 6. Post-drain buyers and a drainer-funded wallet vote: HOLDS as a fact, accepted

Reported by `mxr0wqpkc772035eb7f9`. A wallet (SP1BGSSJ…) that held no B at the drain bought 273,369 B from the ALEX
vault the hackers were draining, for 1 STX, and votes with 1,212,057.59 B (0.24% of points). The top drainer
SP1202DRPN funded the SP22KATK… cluster long before the hack (blocks 9,222,274-9,224,628); its plain wallet votes
with 11,090.51 B (0.002%); its three pool contracts were already left out (finding 4).

**Decision: keep both. A snapshot is a snapshot:** whoever holds B at block 9,738,858 votes, except the hacker wallets, which are excluded. Buying cheaply is not hacking, and leaving out every post-drain buyer would need a
pre-drain snapshot. The drainer-funded wallet was funded long before the drain and weighs 0.002%. The snapshot is
unchanged.

### 7. Excluded balances not read at the snapshot block: DOES NOT HOLD

Reported by `mxqlb4j823af74142fe3`: the ALEX vault and the old b-faktory-pool in `snapshot/excluded.json` would each be
off by 21,351.81 B. We re-read all 9 excluded balances with `b-faktory.get-balance` at the index hash of block
9,738,858 (2026-12-17): every one equals the file, e.g. the ALEX vault 9,777,774,507,832,645 units at 9,738,858
(and at 9,738,857), 9,773,759,834,401,258 today. The entry's figures were read at another height. No change.

### 8. 100,500 sats in SP3CP58: HOLDS as a fact, no action

Reported by `mxrnoqagc88613a0f0c1`: white-hat.id sent 101,000 sats to velvet-owl-savings on Dec 8, which sent 100,500
of them to SP3CP58H6VHKXZN6TSDJBWQRYKPXBPV1N0NEJWY1T.

**Decision: our own funding, no action.** We seeded the white hats with 212,254 sats from SPV9K21 (112,601 to
white-hat.btc, 99,653 to white-hat.id); the 101,000 taken out is less than that, so it is our money coming back, not
recovered sats. The pools still get every recovered sat: see "Who sends what" on https://fak.fun/post-mortem.

All four findings that hold have now been answered. The other entries verified the snapshot, the numbers and the
contract and found no further defect; the winner is chosen after the bounty closes.
