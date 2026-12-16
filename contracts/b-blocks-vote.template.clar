;; b-blocks-vote
;; Public vote of the B holders (SPV9K21TBFAK4KNRJXF5DFP8N7W46G4V9RCJDC22.b-faktory) on where the recovered B-pool funds go.
;;
;; After the b-faktory-pool drain (Dec 2026) white-hat bots recovered the pool's sBTC and
;; bought B back. Rapha will not decide alone who receives them: the B holders do.
;; Proposal: the white-hat funds (sBTC + B) go to the community multisig DESTINATION.
;; The bots transfer by hand once this vote has passed; this contract only counts votes.
;;
;; Points = B held at the snapshot (Stacks block __SNAPSHOT_BLOCK__, Hiro holders API), 1 point
;; per unit (8 decimals, so 1 B = u100000000). Hardcoded below, only holders of >= 100 B.
;; Not eligible: the white-hat bots, the hacker wallets, the ALEX pool vault, the old B pool,
;; the B deployer and the multisig itself. Full list + script: snapshot/ and scripts/.
;; `at-block` is gone since Epoch 3.4 (SIP-042), so the snapshot is hardcoded, not read on chain.

;; TODO: replace with the NEW B multisig from mrwagmi (Rapha not a signer); this one is the old multisig
(define-constant DESTINATION 'SM2JTZ2DHHQFS6J3KVFTPCV72MCN0C03J2ZH6K039)
(define-constant SNAPSHOT_BLOCK u__SNAPSHOT_BLOCK__)
(define-constant VOTE_LENGTH u1008) ;; burn blocks, ~7 days
(define-constant VOTE_END (+ burn-block-height VOTE_LENGTH))
(define-constant TOTAL_POINTS u__TOTAL_POINTS__) ;; sum of all points below
(define-constant QUORUM (/ TOTAL_POINTS u10)) ;; 10% of the points must vote

(define-constant ERR_NOT_HOLDER (err u100))
(define-constant ERR_ALREADY_VOTED (err u101))
(define-constant ERR_VOTE_CLOSED (err u102))
(define-constant ERR_WRONG_TERMS (err u103))

;; What a YES approves. A voter passes this exact text to `vote`, so the wallet shows it before signing.
(define-constant TERMS "YES sends to DESTINATION, the B community multisig: the sBTC the white hats recovered from b-faktory-pool (6,927,171 sats), minus 304,000 sats spent buying back B, minus 884,673 sats for the 2,291.9 STX of white-hat gas (386 sats per STX, Kraken 2026-12-16), so 5,738,498 sats, plus the 286,066,651 B bought back with those 304,000 sats.")

(define-map snapshot principal uint)
(define-map votes principal { yes: bool, points: uint })
(define-data-var yes-points uint u0)
(define-data-var no-points uint u0)

;; contract-caller, not tx-sender: a contract you call cannot vote in your name
(define-public (vote (yes bool) (terms (string-ascii 500)))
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
      destination: DESTINATION, snapshot-block: SNAPSHOT_BLOCK,
      passed: (and ended (> yes no) (>= (+ yes no) QUORUM)) }))

(define-private (load (r { who: principal, points: uint })) (map-set snapshot (get who r) (get points r)))

;; snapshot: __HOLDERS__ holders with >= 100 B
__SNAPSHOT__
