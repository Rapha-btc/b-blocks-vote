;; b-blocks-vote
;; Public objection vote of the B holders (SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-faktory) on the
;; relaunch of B with the funds the white hats recovered from the drained b-faktory-pool.
;;
;; Proposal (TERMS): every saved sat and the pre-hack amount of B go into a new fixed pool at the
;; pre-hack price, its LP owned by cant-be-evil.stx; the rest of the bought-back B goes single-sided.
;; It goes ahead at the end of the 7 days UNLESS holders object: NO beats YES and NO reaches 10% of all points.
;; The bots seed the pools by hand after the vote; this contract only counts votes.
;;
;; Points = B held at the snapshot (Stacks block __SNAPSHOT_BLOCK__, Hiro holders API), 1 point
;; per unit (8 decimals, so 1 B = u100000000). Hardcoded below, only holders of >= 100 B.
;; Not eligible: the white-hat bots, the hacker wallets, the ALEX pool vault, the old B pool,
;; the B deployer and the old B multisig. Full list + script: snapshot/ and scripts/.
;; `at-block` is gone since Epoch 3.4 (SIP-042), so the snapshot is hardcoded, not read on chain.

;; cant-be-evil.stx: owner of the new pool's LP, as it was of the old pool's
(define-constant LP_OWNER 'SP000000000000000000002Q6VF78)
;; where the funds go (deployed by chavita.btc, like this vote)
(define-constant NEW_POOL 'SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-faktory-pool-v3)
(define-constant SINGLE_SIDED 'SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-single-faktory-v2)
(define-constant SNAPSHOT_BLOCK u__SNAPSHOT_BLOCK__)
(define-constant VOTE_LENGTH u1008) ;; burn blocks, ~7 days
(define-constant VOTE_END (+ burn-block-height VOTE_LENGTH))
(define-constant TOTAL_POINTS u__TOTAL_POINTS__) ;; sum of all points below
(define-constant QUORUM (/ TOTAL_POINTS u10)) ;; NO needs 10% of the points to block

(define-constant ERR_NOT_HOLDER (err u100))
(define-constant ERR_ALREADY_VOTED (err u101))
(define-constant ERR_VOTE_CLOSED (err u102))
(define-constant ERR_WRONG_TERMS (err u103))

;; The proposal. Every voter, YES or NO, passes this exact text to `vote`, so the wallet shows it before signing.
;; 6,750,950 = sBTC each bot gained in its B-only loop stretches, read on chain (README-audit-bounty-mxqjnwp5.md, finding 1).
(define-constant TERMS "B relaunches with 6,446,950 sats: the 6,750,950 sats the white hats saved from b-faktory-pool minus the 304,000 sats spent buying back 286,066,651 B. Every sat saved goes back: the white hats paid the 2,291.9 STX of gas (884,673 sats at 386 sats per STX) out of their own pocket, none of it taken from the pool or from holders. Pre-hack reserves at block 9,651,451: 8,935,586 sats and 307,274,744 B, so 34.39 B per sat. The 6,446,950 sats pair with 221,696,139 B in a new fixed pool at that price, SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-faktory-pool-v3; its LP belongs to cant-be-evil.stx. The other 64,370,512 B go single-sided, SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-single-faktory-v2: anyone adds sats to pair with them, the LP is locked 3 months, then 60% goes to the depositor and 40% stays with cant-be-evil.stx. Goes ahead after 7 days unless NO beats YES with at least 10% of all points voting NO.")

(define-map snapshot principal uint)
(define-map votes principal { yes: bool, points: uint })
(define-data-var yes-points uint u0)
(define-data-var no-points uint u0)

;; contract-caller, not tx-sender: a contract you call cannot vote in your name
(define-public (vote (yes bool) (terms (string-ascii 1000)))
  (let ((voter contract-caller)
        (points (unwrap! (map-get? snapshot voter) ERR_NOT_HOLDER)))
    (asserts! (is-eq terms TERMS) ERR_WRONG_TERMS)
    (asserts! (< burn-block-height VOTE_END) ERR_VOTE_CLOSED)
    (asserts! (map-insert votes voter { yes: yes, points: points }) ERR_ALREADY_VOTED)
    (if yes
      (var-set yes-points (+ (var-get yes-points) points))
      (var-set no-points (+ (var-get no-points) points)))
    (ok (print { notification: "b-vote", payload: { voter: voter, yes: yes, points: points } }))))

(define-read-only (get-terms) TERMS)
(define-read-only (get-points (who principal)) (default-to u0 (map-get? snapshot who)))
(define-read-only (get-vote (who principal)) (map-get? votes who))

(define-read-only (get-result)
  (let ((yes (var-get yes-points)) (no (var-get no-points)) (ended (>= burn-block-height VOTE_END)))
    { yes: yes, no: no, total: TOTAL_POINTS, quorum: QUORUM, vote-end: VOTE_END, ended: ended,
      lp-owner: LP_OWNER, new-pool: NEW_POOL, single-sided: SINGLE_SIDED, snapshot-block: SNAPSHOT_BLOCK,
      blocked: (and (> no yes) (>= no QUORUM)),
      passed: (and ended (not (and (> no yes) (>= no QUORUM)))) }))

(define-private (load (r { who: principal, points: uint })) (map-set snapshot (get who r) (get points r)))

;; snapshot: __HOLDERS__ holders with >= 100 B
__SNAPSHOT__
