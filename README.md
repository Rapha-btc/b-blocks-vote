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
| `tests/b-blocks-vote.test.ts` | Vote, double vote, non-holder, late vote, goes ahead / blocked |
| `README-audit-bounty-mxqjnwp5.md` | Our answer to each bounty entry |

```
npm install
npx vitest run
```
