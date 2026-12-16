# b-blocks-vote

Public on-chain vote of the B holders (`SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-faktory`, 8 decimals) on
where the funds recovered from the drained `b-faktory-pool` go.

In December 2026 the B pool was drained through an `add-liquidity` rounding bug. White-hat bots recovered most of
the pool's sBTC and bought B back for the community. The recovered funds will go to a B community multisig. The
white hat does not decide that alone: the B holders vote, and the bots transfer by hand only if the vote passes.

## What a YES approves (`TERMS` in the contract)

Send to `DESTINATION`, the B community multisig:

| | Amount |
|---|---|
| sBTC recovered by the white hats from b-faktory-pool | 6,927,171 sats |
| minus sBTC spent buying B back | -304,000 sats |
| minus white-hat gas, 2,291.9 STX at 386 sats/STX (Kraken 2026-12-16) | -884,673 sats |
| **sBTC sent** | **5,738,498 sats** |
| **B sent** (bought back with the 304,000 sats, txs 0x87427762, 0xe6459c84, 0x370b92a7, 0x226bb010) | **286,066,651 B** |

The pool numbers come from the post-mortem ledger: https://fak.fun/post-mortem

## How the vote works

- 1 point per B unit held at the snapshot (Stacks block **9,738,858**). Hardcoded in the contract, because
  `at-block` was removed in Epoch 3.4 (SIP-042), so a contract cannot read past balances.
- Only holders of **100 B or more** are listed (805 wallets, 504.85M B). The ~5,000 smaller wallets hold dust
  (100 B is about 3 sats) and listing them would push the contract over the 100KB size limit.
- Not eligible: the 3 white-hat bots, the 11 wallets that drained the pools, the ALEX pool vault, the old B pool,
  the B deployer and the current B multisig. See `snapshot/excluded.json` and `EXCLUDED` in `scripts/snapshot.mjs`.
- `vote(yes, terms)`: the voter passes the exact `TERMS` text (so the wallet shows it before signing); any other
  text fails with u103. One vote per wallet (`map-insert`), counted for `contract-caller` so a contract you call cannot vote
  in your name. Open for 1,008 Bitcoin blocks (~7 days) from deploy.
- Passes if the vote is over, yes > no, and at least 10% of all points voted (`get-result`).
- `DESTINATION` is still the current multisig and will be replaced with the new B multisig before deploy.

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
| `snapshot/voters.json` | The 805 holders written into the contract |
| `snapshot/excluded.json` | Excluded wallets and why |
| `tests/b-blocks-vote.test.ts` | Vote, double vote, non-holder, late vote, result |

```
npm install
npx vitest run
```
