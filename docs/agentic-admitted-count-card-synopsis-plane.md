# mondayDB Agentic Admitted Count Card Synopsis Plane

Contract `2026-10-26.v1`. Prefix `accs`. This plane publishes one
columnar daily synopsis of already sealed ack-hold cards. It does not
seal another acknowledgement, hold, receipt, or expiry. Reviewed
2026-10-28 without a version bump: awaiting freshness is the
unprojected card count on the day counter, not a new watermark.
Reviewed 2026-10-29 without a version bump. The sealed increment on
that counter is the card-insert trigger, one card at a time. Publish,
projection, and card insert share one tenant-day advisory lock from
the counter read through the synopsis write. Reviewed 2026-10-31
without a version bump. `project_agent_accs_card` clears
`accs.projecting` before it returns, after the ledger row, the
columnar tally, and the projected-count increment. A later statement
in that transaction cannot add another tally or another projected
card. One ledger row still moves one tally by one. Reviewed
2026-11-01 without a version bump. `accs_append_audit` is the only
writer of `agent_accs_audit_event`. It clears `accs.auditing` before
it returns. A later statement cannot insert another event. Update and
delete are rejected. The link is `accs_audit_digest` over the previous
digest, the event kind, the entity key, and the sequence. Reviewed
2026-11-02 without a version bump. Project and publish set a one-shot
`accs.audit_ticket` for that link, and `accs_append_audit` clears the
ticket before it writes. A later call without a new ticket is
`AUDIT CHAIN REJECTED`. `TRUNCATE` is rejected on the audit chain, the
sealed card, the day counter, the columnar tally, the projection
ledger, and the synopsis. Revoke cannot rewrite an approved budget.
An unknown or negative board estimate is `FULL SCAN REJECTED`. Reviewed
2026-11-03 without a version bump. A sealed-card insert whose
`account_id` disagrees with `app.account_id` is `TENANT SCOPE REJECTED`
before the trigger reads a synopsis, so a neighbor's `COMPLETE` day is
not a different error from an empty day. An approved or revoked profile
cannot be deleted, truncated, or re-keyed. A synopsis digest that does
not recompute from its columns is `SYNOPSIS DRIFT REJECTED`. Reviewed
2026-11-04 without a version bump. Update, delete, and truncate of a
scan rejection or a second-reader rejection are `REJECTION IMMUTABLE`.
A direct insert is `REJECTION REJECTED`. Each reject function sets
`accs.rejecting` for that one insert and clears it before return. The
insert's `account_id` must match `app.account_id`. The trigger does
not read a card, a ledger, or a board. Reviewed 2026-11-05 without a
version bump. Delete and truncate of `agent_accs_procedure` are
`PROCEDURE IMMUTABLE`. An update that changes `account_id`,
`procedure_ref`, or `procedure_version` raises the same error.
Instruction text and its digest stay editable. The engine does not
eval that text. The trigger does not read a card or a board. Reviewed
2026-11-06 without a version bump. An update of `principal_id` on
`agent_accs_authorization_evidence` is `EVIDENCE IMMUTABLE`. The
approved profile keeps the principal recorded at insert. The evidence
digest stays editable. The trigger compares that column on the row. It
does not read a card or a board. Reviewed 2026-11-07 without a
version bump. An embedding whose `definition_hash` differs from the
profile it cites is `DEFINITION HASH REJECTED`. Discovery of that row
cannot return a profile id with a hash approval would have rejected.
The trigger reads the profile by primary key. It does not read a card
or a board. Reviewed 2026-11-08 without a version bump. An update that
moves `account_id`, `utc_day`, `profile_id`, or `profile_version` on
`agent_accs_synopsis` is `SYNOPSIS IMMUTABLE`, including when
`accs.publishing` is on and the digest is recomputed for the new key.
The trigger compares those columns on the row. It does not read a card
or a board. A rewrite that keeps the digest, such as `published_at`,
still commits under that flag. Reviewed 2026-11-09 without a version
bump. An insert, or an update whose digest changes, must match the day
fold: the approved profile's budget, the day counter, and at most three
columnar tallies. Each of those reads is a primary key. A self-consistent
digest that cites a different tally is `SYNOPSIS DRIFT REJECTED`. A
profile that is not approved is `PROFILE REJECTED`. The check does not
read a card or a board. A rewrite that keeps the digest, including
`published_at`, still does not re-read the fold. Reviewed 2026-11-10
without a version bump. A synopsis insert or update whose `account_id`
disagrees with `app.account_id` is `TENANT SCOPE REJECTED` before the
trigger reads a profile, a day counter, or a columnar tally. A
neighbor's true fold, a forged tally, and a missing profile return
that same error. A `published_at` touch that keeps the digest still
commits for the session account. Reviewed 2026-11-11
without a version bump. A day-counter insert or update whose
`account_id` disagrees with `app.account_id` is `TENANT SCOPE REJECTED`
before the trigger checks `accs.sealing` or `accs.projecting`. The
check is the session setting. It does not read a card or a board. A
hand-set `accs.sealing` insert for the session account still commits,
and that neighbor's empty day still publishes zeros. Reviewed
2026-11-12 without a version bump. A columnar insert or update whose
`account_id` disagrees with `app.account_id` is `TENANT SCOPE REJECTED`
before the trigger checks `accs.projecting`. On update the old account
is compared too, so the row cannot move onto the session account. The
check is the session setting. It does not read a card or a board. A
hand-set `accs.projecting` insert for the session account still commits,
and a same-tenant update can still move the bucket or the day while
adding 1 to the tally. That neighbor's empty day still publishes zeros.
Reviewed 2026-11-14 without a version bump. A projection-ledger insert
whose `account_id` disagrees with `app.account_id` is `TENANT SCOPE
REJECTED` before the trigger checks `accs.projecting`. The check is the
session setting. It does not read a card or a board. Update, delete,
and truncate stay `PROJECTION LEDGER IMMUTABLE`. A hand-set
`accs.projecting` insert for the session account still commits. The
neighbor's project still returns that card's bucket, and the day can
publish `COMPLETE`. Reviewed 2026-12-22 without a version bump.
Inserting a projection-ledger row asks whether that
`(account_id, utc_day, consumer_principal_id)` exists on
`agent_accs_sealed_card`. The sealed-card primary key answers it.
The tradeoff is one statement-local planner pin against reading every
sealed-card page, including a neighbor's, while the insert holds the
row. The protect trigger does not pin planner costs, and the
foreign-key check runs after that trigger returns.
`random_page_cost` or `cpu_operator_cost` at `1.79769e+308`, with
sequential scans left on, makes that check a sequential scan. On 8000
sealed cards, 4000 in the session account and 4000 in the neighbor
account, that scan removed 7999 rows. The foreign-key check does not
apply row security, so the neighbor's cards are in that scan.
`cpu_tuple_cost` or `cpu_index_tuple_cost` at that same top, with
sequential scans left on, was also a sequential scan of those 8000
rows. With sequential scans disabled, `random_page_cost` at that top
uses `agent_accs_card_id_idx` on `account_id` only and removed 3999
rows of the session account. At 1,000,000 cards that walk reads every
sealed card for the account. `zz_pin_agent_accs_projection_ledger_fk`
calls `accs_pin_point_lookup` for the rest of the statement. It does
not use a `SET` clause. The trigger name sorts after
`protect_agent_accs_projection_ledger_row`, so a foreign account is
still `TENANT SCOPE REJECTED` before the pin. It does not fire on
delete. It does not read the card to reject the insert. A hand-set
`accs.projecting` insert for the session account still commits. After
the statement commits, `random_page_cost` and `enable_seqscan` are the
values the session set. With the eight pins, the same check is an
index scan on `agent_accs_sealed_card_pkey` and removes no extra row.
The agent still perceives that sealed card by its primary key. The
pins are not added to `bump_agent_accs_day_counter`. This is not an
evidence delete trigger and not a profile delete trigger. Reviewed
2026-11-15 without a version bump. An
audit insert whose `account_id` disagrees with `app.account_id` is
`TENANT SCOPE REJECTED` before the trigger checks `accs.auditing`,
locks the chain, or reads the tip. The check is the session setting.
It does not read a card or a board. Update, delete, and truncate stay
`AUDIT CHAIN IMMUTABLE`. A hand-set `accs.auditing` insert for the
session account still commits when the link is well-formed. The
neighbor's next append is genesis for that account. Reviewed
2026-11-16 without a version bump. An embedding insert, update, or
delete whose `account_id` disagrees with `app.account_id` is `TENANT
SCOPE REJECTED` before the trigger reads the cited profile. On update
the old account is compared too, so the row cannot move onto the
session account. The check is the session setting. It does not read a
card or a board. A neighbor vector, a planted vector, and a missing
profile return that same error. A same-tenant tag-vector change still
commits. A delete of the session account's own row still removes the
hit. Truncate still commits. Reviewed 2026-11-18 without a version
bump. An evidence insert whose `account_id` disagrees with
`app.account_id` is `TENANT SCOPE REJECTED` before the trigger
compares `principal_id`. The check is the session setting. It does
not read a profile, a card, or a board. A planted principal and a
missing account return that same error. A same-tenant insert still
commits, including a second row that repeats `principal_id`. A
same-tenant principal rewrite stays `EVIDENCE IMMUTABLE`. A
same-tenant digest edit still commits. A delete of the session
account's own uncited row still removes it. Truncate still raises
`APPROVED PROFILE IMMUTABLE`. Reviewed 2026-11-19 without a version
bump. An evidence update whose old or new `account_id` disagrees with
`app.account_id` is `TENANT SCOPE REJECTED` before the trigger
compares `principal_id`. The check is the session setting. It does
not read a profile, a card, or a board. A neighbor digest, a
`created_at` touch, and a move onto the session account return that
same error. A same-tenant digest edit still commits. A same-tenant
`created_at` touch still commits. A same-tenant principal rewrite
stays `EVIDENCE IMMUTABLE`. A delete of the session account's own
uncited row still removes it. Truncate still raises `APPROVED
PROFILE IMMUTABLE`. Reviewed 2026-11-20 without a version
bump. A procedure insert whose `account_id` disagrees with
`app.account_id` is `TENANT SCOPE REJECTED` before the trigger
checks delete, truncate, or a key change. The check is the session
setting. It does not read a profile, a card, or a board. A planted
instruction and a missing account return that same error. A
same-tenant insert still commits, including a later
`procedure_version`. Editing the instruction text or its digest still
commits. Delete, truncate, and a change of `account_id`,
`procedure_ref`, or `procedure_version` stay `PROCEDURE IMMUTABLE`.
The engine does not eval the instruction text. Reviewed
2026-11-24 without a version bump. A procedure update whose old or
new `account_id` disagrees with `app.account_id` is `TENANT SCOPE
REJECTED` before the trigger checks delete, truncate, or a key
change. The check is the session setting. It does not read a profile,
a card, or a board. A rewritten instruction, a digest change, a
`created_at` touch, and a move onto the session account return that
same error. A key change on that foreign row returns `TENANT SCOPE
REJECTED`, not `PROCEDURE IMMUTABLE`. A same-tenant insert still
commits, including a later `procedure_version`. Editing the
instruction text or its digest still commits. A same-tenant
`created_at` touch still commits. Delete, truncate, and a same-tenant
change of `procedure_ref` or `procedure_version` stay `PROCEDURE
IMMUTABLE`. The engine does not eval the instruction text. Reviewed
2026-11-25 without a version bump. A profile insert whose
`account_id` disagrees with `app.account_id` is `TENANT SCOPE
REJECTED` before the trigger checks that the row starts `DRAFT`. The
check is the session setting. It does not read a profile, a card, or
a board. A planted draft and a missing account return that same
error. A non-`DRAFT` insert for another account returns `TENANT SCOPE
REJECTED`, not `PROFILE MUST START DRAFT`. A same-tenant insert still
commits when the row starts `DRAFT`. A same-tenant insert that is
already `APPROVED` stays `PROFILE MUST START DRAFT`. A same-tenant
direct `DRAFT` to `APPROVED` update still commits. Delete of a draft
on the session account still removes it. Truncate stays `APPROVED
PROFILE IMMUTABLE`. Reviewed 2026-11-26 without a version bump. A
profile update whose old `account_id` disagrees with `app.account_id`
is `TENANT SCOPE REJECTED` before the trigger checks the status
transition. A `DRAFT` to `APPROVED` update whose new `account_id`
disagrees with `app.account_id` is that same error, and that
comparison runs only on that transition. An account move of the
session account's approved profile stays `APPROVED PROFILE
IMMUTABLE`. The check is the session setting. It does not read a
profile, a card, or a board. A neighbor-authored draft approval, an
`approved_at` touch, a `created_at` touch, and a revoke return that
error. A key change on that foreign row returns `TENANT SCOPE
REJECTED`, not `APPROVED PROFILE IMMUTABLE`. A same-tenant direct
`DRAFT` to `APPROVED` update still commits, including a definition
hash rewrite. Reviewed 2026-12-29 without a version bump.
`approve_agent_accs_profile` locks the profile primary key, then
approves that row only when it is still `DRAFT` and the stored
`definition_hash` is still the argument. A replacement draft cannot
commit while that lock is held. A replacement that commits first stays
`DRAFT`, and the call is `DEFINITION HASH REJECTED`. The read and the
write are that primary key. They do not walk
`agent_accs_profile_status_idx` and they do not scan a board. The
direct update is unchanged. A same-tenant `approved_at` touch still
commits. A same-tenant `created_at` touch still commits. A same-tenant revoke
still commits. Delete of a draft on the session account still removes
it. Delete of another account's approved profile stays `APPROVED
PROFILE IMMUTABLE`. Truncate stays `APPROVED PROFILE IMMUTABLE`.
Reviewed 2026-12-23 without a version bump. Deleting a draft profile
asks whether a session or an embedding cites that `(account_id,
profile_id, profile_version)`. The session primary key is
`(account_id, session_id)`. `agent_accs_session_profile_idx` answers
the session question, and the embedding primary key answers the
embedding question. `random_page_cost`, `cpu_operator_cost`,
`cpu_tuple_cost`, or `cpu_index_tuple_cost` at `1.79769e+308`, with
sequential scans left on, makes each foreign-key check a sequential
scan. On 8000 sessions and 8000 embeddings, 4000 in the session
account and 4000 in the neighbor account, each scan removed 8000
rows. The foreign-key check does not apply row security, so the
neighbor's rows are in that scan. At 1,000,000 sessions that walk
reads every session. With sequential scans disabled, those same costs
use `agent_accs_session_profile_idx` and
`agent_accs_profile_embedding_pkey` on all three key columns. The
protect trigger's draft-delete path sets the same eight pins with
`set_config` for the rest of the statement, after `APPROVED PROFILE
IMMUTABLE` would have been raised. It does not use a `SET` clause,
because a `SET` clause restores the session cost before the check.
It does not add a profile delete trigger, and it does not fire
`zz_pin_agent_accs_profile_fk` on delete, because that function
returns `NEW` and a before-delete trigger that returns null skips the
row. It does not add a tenant check. It does not read a session or an
embedding to reject the delete. A same-tenant delete of an uncited
draft still removes the row. A cited draft still fails the session or
embedding foreign key. After the statement commits, `random_page_cost`
and `enable_seqscan` are the values the session set. The pins are not
added to `bump_agent_accs_day_counter`. `accs_pin_point_lookup` still
has no `SET` clause. The evidence index stays. This is not an evidence
delete trigger.
Reviewed 2026-11-27 without a version bump. A session insert, update,
or delete whose `account_id` disagrees with `app.account_id` is
`TENANT SCOPE REJECTED` before the profile foreign key. On update the
old account and the new account are both compared. The check is the
session setting. It does not read a profile, a card, or a board. A
budget rewrite, a status change, a `created_at` touch, a planted
session, a missing account, and a delete of another account's session
return that error. A key change on that foreign row returns `TENANT
SCOPE REJECTED`, not the profile foreign key. A same-tenant budget
reset or widen still commits. A same-tenant status change still
commits. A same-tenant `created_at` touch still commits. A same-tenant
`opened_by` edit still commits. A same-tenant `session_id` rekey still
commits. A same-tenant insert still commits. A same-tenant delete
still removes the row. Projection still adds one consumed unit on the
session account. `opened_by` is not read by project or publish.
Reviewed 2026-11-28 without a version bump. `TRUNCATE` on
`agent_accs_session` is `TENANT SCOPE REJECTED` before any row is
removed. The statement names no account. The trigger does not read a
session, a profile, a card, or a board. A same-tenant delete still
removes that row. A same-tenant budget reset or widen, a same-tenant
status change, a same-tenant `created_at` touch, a same-tenant
`opened_by` edit, a same-tenant `session_id` rekey, and a same-tenant
insert still commit. Projection still adds one consumed unit on the
session account. `opened_by` is not read by project or publish.
Reviewed 2026-11-29 without a version bump. `accs_lock_tenant_day`
raises `TENANT SCOPE REJECTED` before it takes the advisory lock when
the account disagrees with `app.account_id`. The check is the session
setting. It does not read a session, a profile, a card, or a board. A
missing account is the same error. A same-tenant card insert,
projection, and publish still take that lock. A same-tenant direct
call still waits on the session account's own day.
Reviewed 2026-12-04 without a version bump. The seal check reads
`public.agent_accs_synopsis`. The day fold reads
`public.agent_accs_profile`, `public.agent_accs_day_counter`, and
`public.agent_accs_day_column`. The audit tip and the embedding hash
read the same way, from `public`. A temporary table of the same name
is not that row. A `COMPLETE` day still raises `SYNOPSIS ALREADY
SEALED`. A tally the stored counter does not hold is `SYNOPSIS DRIFT
REJECTED`. The read is the primary key. It does not scan a board.
Reviewed 2026-12-05 without a version bump. Rollup, publish, project,
approve, and session open declare their row variables as `public` row
types. A temporary table of the same name is not that shape.
`read_agent_accs_rollup` returns the stored admitted, refused, and
omitted tallies. It does not return `max_cards_per_day` in their place.
The read is the primary key. It does not scan a board.
Reviewed 2026-12-06 without a version bump. Tenant checks, gate flags,
and digest helpers call `pg_catalog.current_setting`,
`pg_catalog.set_config`, and the `public` functions. A schema placed
ahead of `pg_catalog` is not the session account and not that helper.
`read_agent_accs_rollup` for another account stays `TENANT SCOPE
REJECTED`. A profile insert for another account stays `TENANT SCOPE
REJECTED`. A same-tenant card insert on a day that is not `COMPLETE`
still commits. The rollup read is the primary key. It does not scan a
board.
Reviewed 2026-12-07 without a version bump. Every function sets
`search_path` to `pg_catalog, public` before it compares account ids.
`=` is the catalog operator. A schema placed ahead of `pg_catalog`
is not that operator. `read_agent_accs_rollup` for the session
account stays the stored admitted, refused, and omitted tallies.
`read_agent_accs_rollup` for another account stays `TENANT SCOPE
REJECTED`. A profile insert and an evidence insert for another
account stay `TENANT SCOPE REJECTED`. A same-tenant card insert on a
day that is not `COMPLETE` still commits. The rollup read is the
primary key. It does not scan a board.
Reviewed 2026-12-09 without a version bump. `accs_synopsis_digest`,
`accs_audit_ticket`, `accs_lock_tenant_day`, and
`publish_agent_accs_day_synopsis` set `DateStyle` to `ISO, YMD`
before they format `utc_day`. A session `DateStyle` of `German`,
`SQL`, or `Postgres` is not a different digest, not a different audit
ticket, and not a different tenant-day lock. The rollup read is the
primary key. It does not scan a board.
Reviewed 2026-12-10 without a version bump. `accs_lock_tenant_day`
locks the high and low halves of a 64-bit hash of
`account_id|utc_day`. Account 101 on 2032-12-22 and account 303 on
2024-03-09 share a 32-bit `hashtext` and do not share that advisory
key. The lock stays in the two-integer namespace. The audit chain
keeps the one-integer lock. A session `TimeZone` is not a different
digest, ticket, or key. The rollup read is the primary key. It does
not scan a board.

## 1. Why this plane, before how

An agent that wants to know how the day went can do one of three
things. It can open every ack-hold card, which grants it the card
reader's view and copies observation counts it does not need. It can
ask the engine to aggregate a board, which becomes a full table scan
once that board passes 1M rows and steals latency from neighboring
tenants. Or it can read three counters that were folded, one card at a
time, into a columnar segment keyed by `(account_id, utc_day, bucket)`.

The product choice is latency over live completeness. The publish path
is a primary-key read of the day counter and the three tally rows. It
stays a blink-of-an-eye lookup while cards are still arriving, and it
answers `AWAITING_PROJECTION` instead of scanning the cards that have
not been folded. A day whose sealed-card counter exceeds the profile
budget publishes no tallies at all. A partial fold must not look like
the day. After a `COMPLETE` publish, the day is frozen: a late card is
rejected rather than rewriting a tally an agent has already read.

The row store keeps each sealed card immutable and transactional. The
columnar segment keeps at most three narrow rows per tenant-day. The
engine stays deterministic. The agent may be probabilistic. The
database does not call a model, does not execute a tool, and does not
invent a bucket.

Availability stays on the card-seal path. A failed or lagging
projection does not take the row store down. The synopsis is derived
state. That is how this read path can target 99.99% availability for
board traffic while still refusing an unbounded analytical scan.

## 2. Scope and ownership

The source grain is the ack-hold card head
`(account_id, utc_day, consumer_principal_id)` already sealed by the
ack-hold card plane. This plane reads that head by primary key. It
does not rewrite it, does not join the hold head, and does not reopen
`HOLD_ACKNOWLEDGED_RECEIPT`. That next action remains on the hold. By
the time a card is `HOLD_PERCEIVED`, the hold plane has already
required it.

Synopsis stewards are `principal:accs-a` and `principal:accs-b`. They
are not `principal:rah-a`, `principal:rah-b`, `principal:ahc-a`, or
`principal:ahc-b`, and they are not the card reader. The published
synopsis does not carry `reader_principal_id` or a consumer list.

### Non-goals

- No second reader of a sealed card.
- No fact body, context packet, or board row in this schema.
- No tool execution and no provider call.
- No nested expiry plane.
- No promotion of `ACKED` to `TRUSTED_ENROLLED`.
- No cross-tenant index and no global HNSW index.
- No model call inside the engine.

## 3. Product contract

### 3.1 What is counted

The synopsis counts cards, not the historical 1/1/1 observation
triple. Each sealed card folds into exactly one bucket.

| Card shape | Bucket |
| --- | --- |
| `hold_card_recorded`, `HOLD_PERCEIVED`, `ACK_HELD_HOLD_PERCEIVED`, `PERCEIVE_ACK_HELD_HOLD`, `ACK_HELD`, `ACKNOWLEDGED_ACKNOWLEDGEMENT_HELD`, effect `ACKED` | `ADMITTED` |
| `STOP_ACK_HOLD_CARD` or `NOT_HOLD_PERCEIVED` that is not an omit | `REFUSED` |
| `OMIT_ACK_HOLD_CARD` or effect `UNKNOWN_EFFECT` | `OMITTED` |

`UNKNOWN_EFFECT` is an omit. It is not a refused card and not an
admitted card. `NOT_ACKNOWLEDGED_ACKNOWLEDGEMENT_CANNOT_HOLD` and
`NOT_ACK_HELD_HOLD_CANNOT_PERCEIVE` stay on the source card. They are
not re-sealed here. A shape the table cannot store is rejected before
a tally moves.

### 3.2 Publication

Publish reads the day counter. It does not `COUNT` the card table.

- `sealed_card_count > max_cards_per_day` seals `REFUSED_OVER_BUDGET`,
  `NOT_PUBLISHED`, `DAY_OVER_CARD_BUDGET`, next action
  `STOP_CARD_DAY_SYNOPSIS`, null tallies.
- Otherwise, if `projected_count` differs from `sealed_card_count`,
  the row is `AWAITING_PROJECTION`, `NOT_PUBLISHED`,
  `PROJECTION_INCOMPLETE`, next action `AWAIT_CARD_PROJECTION`, null
  tallies. Partial columnar counters stay off the agent read.
- Otherwise the row is `COMPLETE`, `PUBLISHED`, `SEALED_CARDS_TALLIED`,
  next action `READ_CARD_DAY_SYNOPSIS`, and the three tallies sum to
  `sealed_card_count`. A day with no cards publishes zeros.

`max_cards_per_day` is greater than 0 and less than 1,000,000. The
budget cannot be widened into a million-row fold.

### 3.3 Replay

Projecting the same card again returns the original bucket and does
not increment a tally or a session budget. Publishing a `COMPLETE` day
again returns the same digest. A `REFUSED_OVER_BUDGET` day may refresh
its sealed-card count and digest, and it may not grow tallies or
become `COMPLETE`.

## 4. Deterministic invariants

Classification is a pure function of the card columns. The same card
always yields the same bucket. The digest is MD5 of the canonical
string `account_id|utc_day|profile_id|profile_version|completeness|admitted|refused|omitted|sealed`,
with null tallies written as `null`. `utc_day` in that string, in the
audit ticket, in the publish entity key, and in the tenant-day lock
is `YYYY-MM-DD`. Those four functions set `DateStyle` to `ISO, YMD`
for that cast. A session display setting does not retarget the lock
or rewrite the trace. The tenant-day advisory key is the high and low
halves of a 64-bit hash of `account_id|utc_day`, in the two-integer
lock namespace. A 32-bit hash of that string is not the key. No clock
and no model output enters the digest.

The plane does not open another nested expiry. `opens_nested_expiry`
is stored only so a true value can be rejected. `executes_tool`,
`inlines_fact_body`, `packet_scan_used`, and `ack_promoted_to_trust`
are rejected the same way. `attested_key_kind` stays
`AWAITING_CONFIRMATION`. `TRUSTED_ENROLLED` is rejected.
`body_visibility` is `OMITTED`. Metadata tags are
`UNTRUSTED_METADATA`: they describe the row, they do not authorize it.

A card whose reader or consumer is `principal:accs-a` or
`principal:accs-b` is not projected. That collision would make a
synopsis steward a second reader of the card.

## 5. Execution model

1. Upstream inserts one immutable sealed card. The insert takes the
   tenant-day advisory lock, then increments
   `agent_accs_day_counter.sealed_card_count` by 1. It does not scan
   siblings.
2. `project_agent_accs_card` takes that same lock, point-looks up that
   card, appends one ledger row, and adds 1 to one columnar bucket and
   to `projected_count`. It then clears `accs.projecting` before the
   session budget write, the audit append, and the return.
3. `publish_agent_accs_day_synopsis` takes that same lock, point-looks
   up the counter, and, only when the day is complete, copies the three
   tallies onto the synopsis row.
4. `read_agent_accs_rollup` returns those synopsis tallies only when
   the synopsis is `COMPLETE`. It does not read the card table.

There is no recursive CTE, no join, and no board iterator. A plan
whose estimated board cardinality is missing, negative, or 1,000,000
or greater, or which arrives without an account key and a day key, is
`FULL SCAN REJECTED`.

## 6. Lifecycle

Profiles start `DRAFT` and become `APPROVED` only when the definition
hash matches. Approved budgets, stewards, and the procedure ref are
immutable, including on the transition to `REVOKED`. The approved row's
`account_id`, `profile_id`, and `profile_version` stay with that budget.
Delete and truncate of an approved or revoked profile are rejected.
A draft can still be deleted. Reviewed 2026-11-25 without a version
bump. A profile insert whose `account_id` disagrees with
`app.account_id` is `TENANT SCOPE REJECTED` before the trigger checks
that the row starts `DRAFT`. The check is the session setting. It
does not read a profile, a card, or a board. A planted draft and a
missing account return that same error. A non-`DRAFT` insert for
another account returns `TENANT SCOPE REJECTED`, not `PROFILE MUST
START DRAFT`. A same-tenant insert still commits when the row starts
`DRAFT`. A same-tenant insert that is already `APPROVED` stays
`PROFILE MUST START DRAFT`. A same-tenant direct `DRAFT` to
`APPROVED` update still commits. Delete of a draft on the session
account still removes it. Truncate stays `APPROVED PROFILE
IMMUTABLE`. Reviewed 2026-11-26 without a version bump. A profile
update whose old `account_id` disagrees with `app.account_id` is
`TENANT SCOPE REJECTED` before the trigger checks the status
transition. A `DRAFT` to `APPROVED` update whose new `account_id`
disagrees with `app.account_id` is that same error, and that
comparison runs only on that transition. An account move of the
session account's approved profile stays `APPROVED PROFILE
IMMUTABLE`. The check is the session setting. It does not read a
profile, a card, or a board. A neighbor-authored draft approval, an
`approved_at` touch, a `created_at` touch, and a revoke return that
error. A key change on that foreign row returns `TENANT SCOPE
REJECTED`, not `APPROVED PROFILE IMMUTABLE`. A same-tenant direct
`DRAFT` to `APPROVED` update still commits, including a definition
hash rewrite. Reviewed 2026-12-29 without a version bump.
`approve_agent_accs_profile` locks the profile primary key, then
approves that row only when it is still `DRAFT` and the stored
`definition_hash` is still the argument. A replacement draft cannot
commit while that lock is held. A replacement that commits first stays
`DRAFT`, and the call is `DEFINITION HASH REJECTED`. The read and the
write are that primary key. They do not walk
`agent_accs_profile_status_idx` and they do not scan a board. The
direct update is unchanged. A same-tenant `approved_at` touch still
commits. A same-tenant `created_at` touch still commits. A same-tenant revoke
still commits. Delete of a draft on the session account still removes
it. Delete of another account's approved profile stays `APPROVED
PROFILE IMMUTABLE`. Truncate stays `APPROVED PROFILE IMMUTABLE`.
Reviewed 2026-12-23 without a version bump. Deleting a draft profile
asks whether a session or an embedding cites that `(account_id,
profile_id, profile_version)`. The session primary key is
`(account_id, session_id)`. `agent_accs_session_profile_idx` answers
the session question, and the embedding primary key answers the
embedding question. `random_page_cost`, `cpu_operator_cost`,
`cpu_tuple_cost`, or `cpu_index_tuple_cost` at `1.79769e+308`, with
sequential scans left on, makes each foreign-key check a sequential
scan. On 8000 sessions and 8000 embeddings, 4000 in the session
account and 4000 in the neighbor account, each scan removed 8000
rows. The foreign-key check does not apply row security, so the
neighbor's rows are in that scan. At 1,000,000 sessions that walk
reads every session. With sequential scans disabled, those same costs
use `agent_accs_session_profile_idx` and
`agent_accs_profile_embedding_pkey` on all three key columns. The
protect trigger's draft-delete path sets the same eight pins with
`set_config` for the rest of the statement, after `APPROVED PROFILE
IMMUTABLE` would have been raised. It does not use a `SET` clause,
because a `SET` clause restores the session cost before the check.
It does not add a profile delete trigger, and it does not fire
`zz_pin_agent_accs_profile_fk` on delete, because that function
returns `NEW` and a before-delete trigger that returns null skips the
row. It does not add a tenant check. It does not read a session or an
embedding to reject the delete. A same-tenant delete of an uncited
draft still removes the row. A cited draft still fails the session or
embedding foreign key. After the statement commits, `random_page_cost`
and `enable_seqscan` are the values the session set. The pins are not
added to `bump_agent_accs_day_counter`. `accs_pin_point_lookup` still
has no `SET` clause. The evidence index stays. This is not an evidence
delete trigger.
The evidence row a profile cites keeps
the `principal_id` recorded at insert. Changing that principal is
`EVIDENCE IMMUTABLE`, so an approved profile cannot be left citing a
different author. A lookup by the original principal still finds that
evidence row. The evidence digest stays editable. The trigger compares
`principal_id` on the row. It does not read a card or a board. An
insert whose `account_id` disagrees with `app.account_id` is `TENANT
SCOPE REJECTED` before that comparison. An update whose old or new
`account_id` disagrees with `app.account_id` is the same error, still
before that comparison. The check is the session setting. It does not
read a profile, a card, or a board. A same-tenant insert still
commits, and a second row may repeat `principal_id`. A same-tenant
digest edit still commits. Reviewed 2026-12-20 without a version
bump. Deleting an evidence row asks which profiles cite that
`(account_id, evidence_id)`. The profile primary key is
`(account_id, profile_id, profile_version)`, so that question was a
sequential scan of `agent_accs_profile`. On an account with 1M
profile versions the scan reads every profile page. With sequential
scans disabled it becomes a bitmap walk of
`agent_accs_profile_status_idx` on `account_id` alone.
`agent_accs_profile_evidence_idx` keeps the check on an index-only
scan of `(account_id, evidence_id)` at the default page cost. The
extra index is written when a profile row is inserted. A same-tenant
delete of an uncited row still removes it. A cited row still fails
the profile foreign key. The agent still perceives the evidence row
by its primary key and its principal, or the absence of that row
after the delete. The index is not a tally and not a new fact.
Reviewed 2026-12-24 without a version bump. Deleting an evidence row,
or changing its `evidence_id`, asks that same citing-profile
question after the trigger returns. `random_page_cost`,
`cpu_operator_cost`, `cpu_tuple_cost`, or `cpu_index_tuple_cost` at
`1.79769e+308`, with sequential scans left on, makes the check a
sequential scan of `agent_accs_profile`. On 8000 profiles, 4000 in
the session account and 4000 in the neighbor account, that scan
removed 8000 rows. The foreign-key check does not apply row
security, so the neighbor's profiles are in that scan. At 1,000,000
profiles that walk reads every profile. With sequential scans
disabled, `random_page_cost` at that top still chooses the sequential
scan for the delete: a disabled sequential scan is cheaper than an
index scan whose page cost is at the top of the real range. The
protect trigger sets the same eight pins with `set_config` for the
rest of the statement, on delete and on an update that changes
`evidence_id` or `account_id`, after `TENANT SCOPE REJECTED` or
`EVIDENCE IMMUTABLE` would have been raised. It does not use a `SET`
clause, because a `SET` clause restores the session cost before the
check. It does not read a profile to reject the delete or the rekey.
It does not add a tenant check on delete. A same-tenant delete of an
uncited row still removes it. A same-tenant `evidence_id` change of
an uncited row still commits. A cited row still fails the profile
foreign key. A digest edit and a `created_at` touch still commit and
do not pin. After the statement commits, `random_page_cost` and
`enable_seqscan` are the values the session set. The pins are not
added to `bump_agent_accs_day_counter`. `accs_pin_point_lookup` still
has no `SET` clause. The evidence index stays. The agent still
perceives the evidence row by its primary key, the
new key after an uncited rekey, or the absence of that row after the
delete. A neighbor profile is not part of that perception. Reviewed
2026-12-21 without a version bump. Inserting a profile asks whether that
`(account_id, evidence_id)` exists. The evidence primary key answers
it. `random_page_cost` or `cpu_operator_cost` at the top of the real
range, with sequential scans left on, makes that foreign-key check a
sequential scan of `agent_accs_authorization_evidence`. On 4000
evidence rows that check read 8002000 tuples and did not use the
evidence primary key. With sequential scans disabled, the same
overflow uses `agent_accs_evidence_principal_idx` on `account_id`
alone. A session insert and an embedding insert ask the same question
of `agent_accs_profile`. With sequential scans disabled and those
costs overflowed, the check uses `agent_accs_profile_evidence_idx` on
`account_id` alone. The ten stored-row readers already pin those
costs for their own statements. The foreign-key check runs after the
protect trigger returns, so that pin does not cover it.
`accs_pin_point_lookup` sets the same eight pins with `set_config`
for the rest of the statement. It does not use a `SET` clause,
because a `SET` clause restores the session cost before the check.
The trigger name sorts after the protect trigger, so a foreign
account is still rejected before the pin. A same-tenant profile
insert, session insert, and embedding insert still commit. After the
statement commits, `random_page_cost` and `enable_seqscan` are the
values the session set. The pins are not added to
`bump_agent_accs_day_counter`. The evidence index stays. This is not
an evidence delete trigger and not a profile delete trigger. The
agent still perceives the evidence row and the profile row by primary
key. An
embedding of that profile stores the same definition hash. A different
hash is `DEFINITION HASH REJECTED` on insert and on update. The
comparison reads the profile by primary key. It does not scan a board.
That read happens only after the row's account matches `app.account_id`.
A foreign account is `TENANT SCOPE REJECTED` before the profile lookup.
A same-tenant tag-vector change still commits, and deleting the session
account's own row still removes the hit.
A session copies
the budget at open. Projection consumes
one budget unit per new card. Reviewed 2026-11-27 without a version
bump. A session insert whose `account_id` disagrees with
`app.account_id` is `TENANT SCOPE REJECTED` before the profile
foreign key. An update compares the old account and the new account.
A delete compares the old account. The check is the session setting.
It does not read a profile, a card, or a board. A budget rewrite, a
status change, a `created_at` touch, a planted session, a missing
account, and a delete return that error. A key change on that foreign
row returns `TENANT SCOPE REJECTED`, not the profile foreign key. A
same-tenant budget reset or widen still commits. A same-tenant status
change still commits. A same-tenant `created_at` touch still commits.
A same-tenant `opened_by` edit still commits. A same-tenant
`session_id` rekey still commits. A same-tenant insert still commits.
A same-tenant delete still removes the row. Projection still adds one
consumed unit on the session account. `opened_by` is not read by
project or publish. Reviewed 2026-11-28 without a version bump.
`TRUNCATE` on `agent_accs_session` is `TENANT SCOPE REJECTED` before
any row is removed. The statement names no account. The trigger does
not read a session, a profile, a card, or a board. A same-tenant
delete still removes that row. A same-tenant budget reset or widen, a
same-tenant status change, a same-tenant `created_at` touch, a
same-tenant `opened_by` edit, a same-tenant `session_id` rekey, and a
same-tenant insert still commit. Projection still adds one consumed
unit on the session account. `opened_by` is not read by project or
publish. Reviewed 2026-11-29 without a version bump.
`accs_lock_tenant_day` raises `TENANT SCOPE REJECTED` before it takes
the advisory lock when the account disagrees with `app.account_id`.
The check is the session setting. It does not read a session, a
profile, a card, or a board. A missing account is the same error. A
same-tenant card insert, projection, and publish still take that
lock. A same-tenant direct call still waits on the session account's
own day. The ledger is insert-only. A `COMPLETE`
synopsis rejects later cards for that tenant-day with
`SYNOPSIS ALREADY SEALED`. The next day is a new key.

## 7. TypeScript contracts

```ts
export const FULL_SCAN_ROW_THRESHOLD = 1_000_000;

export type SynopsisBucket = "ADMITTED" | "REFUSED" | "OMITTED";

export interface SealedAckHoldCardHead {
  accountId: string;
  utcDay: string;
  consumerPrincipalId: string;
  ackHoldCardId: string;
  holdCardClass: "HOLD_PERCEIVED" | "NOT_HOLD_PERCEIVED";
  holdCardReason:
    | "ACK_HELD_HOLD_PERCEIVED"
    | "NOT_ACK_HELD_HOLD_CANNOT_PERCEIVE";
  holdCardRecorded: boolean;
  trustedNextAction:
    | "PERCEIVE_ACK_HELD_HOLD"
    | "STOP_ACK_HOLD_CARD"
    | "OMIT_ACK_HOLD_CARD";
  ackHoldClass: "ACK_HELD" | "NOT_ACK_HELD";
  ackHoldReason:
    | "ACKNOWLEDGED_ACKNOWLEDGEMENT_HELD"
    | "NOT_ACKNOWLEDGED_ACKNOWLEDGEMENT_CANNOT_HOLD";
  ackHoldRecorded: boolean;
  effectObservation: "ACKED" | "UNKNOWN_EFFECT";
  attestedKeyKind: "AWAITING_CONFIRMATION" | "TRUSTED_ENROLLED";
  inlinesFactBody: boolean;
  executesTool: boolean;
  opensNestedExpiry: boolean;
  packetScanUsed: boolean;
  ackPromotedToTrust: boolean;
  readerPrincipalId: string;
}

export function classifySealedCard(
  card: SealedAckHoldCardHead,
): SynopsisBucket | "REJECT" {
  if (
    card.inlinesFactBody ||
    card.executesTool ||
    card.opensNestedExpiry ||
    card.packetScanUsed ||
    card.ackPromotedToTrust ||
    card.attestedKeyKind === "TRUSTED_ENROLLED"
  ) {
    return "REJECT";
  }
  if (
    card.holdCardRecorded &&
    card.holdCardClass === "HOLD_PERCEIVED" &&
    card.holdCardReason === "ACK_HELD_HOLD_PERCEIVED" &&
    card.trustedNextAction === "PERCEIVE_ACK_HELD_HOLD" &&
    card.ackHoldRecorded &&
    card.ackHoldClass === "ACK_HELD" &&
    card.ackHoldReason === "ACKNOWLEDGED_ACKNOWLEDGEMENT_HELD" &&
    card.effectObservation === "ACKED"
  ) {
    return "ADMITTED";
  }
  if (
    card.trustedNextAction === "OMIT_ACK_HOLD_CARD" ||
    card.effectObservation === "UNKNOWN_EFFECT"
  ) {
    return "OMITTED";
  }
  if (
    card.trustedNextAction === "STOP_ACK_HOLD_CARD" ||
    card.holdCardClass === "NOT_HOLD_PERCEIVED"
  ) {
    return "REFUSED";
  }
  return "REJECT";
}

export interface DayFold {
  sealedCardCount: number;
  projectedCount: number;
  maxCardsPerDay: number;
  admittedTally: number;
  refusedTally: number;
  omittedTally: number;
}

export interface SynopsisDecision {
  completeness: "COMPLETE" | "REFUSED_OVER_BUDGET" | "AWAITING_PROJECTION";
  synopsisClass: "PUBLISHED" | "NOT_PUBLISHED";
  reason:
    | "SEALED_CARDS_TALLIED"
    | "DAY_OVER_CARD_BUDGET"
    | "PROJECTION_INCOMPLETE";
  nextAction:
    | "READ_CARD_DAY_SYNOPSIS"
    | "STOP_CARD_DAY_SYNOPSIS"
    | "AWAIT_CARD_PROJECTION";
  admittedTally: number | null;
  refusedTally: number | null;
  omittedTally: number | null;
}

export function decideSynopsis(fold: DayFold): SynopsisDecision {
  if (fold.maxCardsPerDay >= FULL_SCAN_ROW_THRESHOLD) {
    throw new Error("FULL SCAN REJECTED");
  }
  if (fold.sealedCardCount > fold.maxCardsPerDay) {
    return {
      completeness: "REFUSED_OVER_BUDGET",
      synopsisClass: "NOT_PUBLISHED",
      reason: "DAY_OVER_CARD_BUDGET",
      nextAction: "STOP_CARD_DAY_SYNOPSIS",
      admittedTally: null,
      refusedTally: null,
      omittedTally: null,
    };
  }
  if (fold.projectedCount !== fold.sealedCardCount) {
    return {
      completeness: "AWAITING_PROJECTION",
      synopsisClass: "NOT_PUBLISHED",
      reason: "PROJECTION_INCOMPLETE",
      nextAction: "AWAIT_CARD_PROJECTION",
      admittedTally: null,
      refusedTally: null,
      omittedTally: null,
    };
  }
  if (
    fold.admittedTally + fold.refusedTally + fold.omittedTally !==
    fold.sealedCardCount
  ) {
    throw new Error("SYNOPSIS DRIFT REJECTED");
  }
  return {
    completeness: "COMPLETE",
    synopsisClass: "PUBLISHED",
    reason: "SEALED_CARDS_TALLIED",
    nextAction: "READ_CARD_DAY_SYNOPSIS",
    admittedTally: fold.admittedTally,
    refusedTally: fold.refusedTally,
    omittedTally: fold.omittedTally,
  };
}
```

```ts
export interface AgentSynopsisPerception {
  accountId: string;
  utcDay: string;
  admittedTally: number | null;
  refusedTally: number | null;
  omittedTally: number | null;
  completeness: SynopsisDecision["completeness"];
  synopsisClass: SynopsisDecision["synopsisClass"];
  nextAction: SynopsisDecision["nextAction"];
  bodyVisibility: "OMITTED";
  secondReaderPrincipalId: null;
  executesTool: false;
  inlinesFactBody: false;
  opensNestedExpiry: false;
  accessPath: "COLUMN_PRUNE";
  proceduralMemoryRef: "procedure:fold-admitted-count-card-day";
  semanticTags: [
    "plane:admitted-count-card-synopsis",
    "grain:account-day",
    "tallies:admitted-refused-omitted",
  ];
  metadataTrust: "UNTRUSTED_METADATA";
}

export function perceiveSynopsis(
  decision: SynopsisDecision,
  scope: { accountId: string; utcDay: string },
): AgentSynopsisPerception {
  return {
    accountId: scope.accountId,
    utcDay: scope.utcDay,
    admittedTally: decision.admittedTally,
    refusedTally: decision.refusedTally,
    omittedTally: decision.omittedTally,
    completeness: decision.completeness,
    synopsisClass: decision.synopsisClass,
    nextAction: decision.nextAction,
    bodyVisibility: "OMITTED",
    secondReaderPrincipalId: null,
    executesTool: false,
    inlinesFactBody: false,
    opensNestedExpiry: false,
    accessPath: "COLUMN_PRUNE",
    proceduralMemoryRef: "procedure:fold-admitted-count-card-day",
    semanticTags: [
      "plane:admitted-count-card-synopsis",
      "grain:account-day",
      "tallies:admitted-refused-omitted",
    ],
    metadataTrust: "UNTRUSTED_METADATA",
  };
}

export function rejectUnscopedBoardScan(input: {
  accountId: string;
  utcDay: string;
  boardRowEstimate: number;
}): "FULL SCAN REJECTED" | "COLUMN_PRUNE" {
  if (
    input.accountId.length === 0 ||
    input.utcDay.length === 0 ||
    !Number.isFinite(input.boardRowEstimate) ||
    input.boardRowEstimate < 0 ||
    input.boardRowEstimate >= FULL_SCAN_ROW_THRESHOLD
  ) {
    return "FULL SCAN REJECTED";
  }
  return "COLUMN_PRUNE";
}
```

An agent perceives `AgentSynopsisPerception`. The TypeScript classifier
is the contract twin of `project_agent_accs_card`. It does not return
`readerPrincipalId`. `perceiveSynopsis` copies tallies only from a
`SynopsisDecision`, so an awaiting or refused day cannot leak a
partial columnar count into the perception card.

## 8. SQL row and columnar schema

The card table is the row store. `agent_accs_day_column` is the
columnar segment: one row per bucket, at most three per tenant-day.
`agent_accs_day_counter` is the O(1) cardinality gate. The reference
check executes this schema, including `accs_bucket` and
`publish_agent_accs_day_synopsis`, as one database session.

```sql
CREATE TYPE accs_profile_status AS ENUM ('DRAFT', 'APPROVED', 'REVOKED');
CREATE TYPE accs_session_status AS ENUM ('OPEN', 'SEALED');
CREATE TYPE accs_bucket AS ENUM ('ADMITTED', 'REFUSED', 'OMITTED');
CREATE TYPE accs_hold_card_class AS ENUM ('HOLD_PERCEIVED', 'NOT_HOLD_PERCEIVED');
CREATE TYPE accs_hold_card_reason AS ENUM (
  'ACK_HELD_HOLD_PERCEIVED',
  'NOT_ACK_HELD_HOLD_CANNOT_PERCEIVE'
);
CREATE TYPE accs_hold_card_next AS ENUM (
  'PERCEIVE_ACK_HELD_HOLD',
  'STOP_ACK_HOLD_CARD',
  'OMIT_ACK_HOLD_CARD'
);
CREATE TYPE accs_ack_hold_class AS ENUM ('ACK_HELD', 'NOT_ACK_HELD');
CREATE TYPE accs_ack_hold_reason AS ENUM (
  'ACKNOWLEDGED_ACKNOWLEDGEMENT_HELD',
  'NOT_ACKNOWLEDGED_ACKNOWLEDGEMENT_CANNOT_HOLD'
);
CREATE TYPE accs_effect_observation AS ENUM ('ACKED', 'UNKNOWN_EFFECT');
CREATE TYPE accs_key_kind AS ENUM ('AWAITING_CONFIRMATION', 'TRUSTED_ENROLLED');
CREATE TYPE accs_body_visibility AS ENUM ('OMITTED');
CREATE TYPE accs_access_path AS ENUM ('POINT_LOOKUP', 'COLUMN_PRUNE', 'BOARD_SCAN');
CREATE TYPE accs_completeness AS ENUM (
  'COMPLETE',
  'REFUSED_OVER_BUDGET',
  'AWAITING_PROJECTION'
);
CREATE TYPE accs_synopsis_class AS ENUM ('PUBLISHED', 'NOT_PUBLISHED');
CREATE TYPE accs_synopsis_reason AS ENUM (
  'SEALED_CARDS_TALLIED',
  'DAY_OVER_CARD_BUDGET',
  'PROJECTION_INCOMPLETE'
);
CREATE TYPE accs_synopsis_next AS ENUM (
  'READ_CARD_DAY_SYNOPSIS',
  'STOP_CARD_DAY_SYNOPSIS',
  'AWAIT_CARD_PROJECTION'
);
CREATE TYPE accs_metadata_trust AS ENUM ('UNTRUSTED_METADATA');

CREATE TABLE agent_accs_authorization_evidence (
  account_id BIGINT NOT NULL,
  evidence_id UUID NOT NULL,
  principal_id TEXT NOT NULL,
  evidence_digest TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (account_id, evidence_id),
  CHECK (char_length(evidence_digest) = 32)
);

CREATE TABLE agent_accs_profile (
  account_id BIGINT NOT NULL,
  profile_id UUID NOT NULL,
  profile_version INTEGER NOT NULL,
  status accs_profile_status NOT NULL,
  definition_hash TEXT NOT NULL,
  max_cards_per_day INTEGER NOT NULL,
  budget_project_units INTEGER NOT NULL,
  synopsis_steward_a TEXT NOT NULL,
  synopsis_steward_b TEXT NOT NULL,
  procedure_ref TEXT NOT NULL,
  evidence_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  approved_at TIMESTAMPTZ,
  PRIMARY KEY (account_id, profile_id, profile_version),
  FOREIGN KEY (account_id, evidence_id)
    REFERENCES agent_accs_authorization_evidence (account_id, evidence_id),
  CHECK (profile_version > 0),
  CHECK (char_length(definition_hash) = 32),
  CHECK (max_cards_per_day > 0 AND max_cards_per_day < 1000000),
  CHECK (budget_project_units > 0 AND budget_project_units < 1000000),
  CHECK (synopsis_steward_a = 'principal:accs-a'),
  CHECK (synopsis_steward_b = 'principal:accs-b'),
  CHECK (procedure_ref = 'procedure:fold-admitted-count-card-day'),
  CHECK (
    (status = 'DRAFT' AND approved_at IS NULL)
    OR (status = 'APPROVED' AND approved_at IS NOT NULL)
    OR status = 'REVOKED'
  )
);

CREATE TABLE agent_accs_session (
  account_id BIGINT NOT NULL,
  session_id UUID NOT NULL,
  profile_id UUID NOT NULL,
  profile_version INTEGER NOT NULL,
  status accs_session_status NOT NULL,
  budget_project_units INTEGER NOT NULL,
  consumed_project_units INTEGER NOT NULL,
  max_cards_per_day INTEGER NOT NULL,
  opened_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (account_id, session_id),
  FOREIGN KEY (account_id, profile_id, profile_version)
    REFERENCES agent_accs_profile (account_id, profile_id, profile_version),
  CHECK (consumed_project_units >= 0),
  CHECK (consumed_project_units <= budget_project_units),
  CHECK (max_cards_per_day > 0 AND max_cards_per_day < 1000000),
  CHECK (char_length(opened_by) > 0)
);

CREATE TABLE agent_accs_sealed_card (
  account_id BIGINT NOT NULL,
  utc_day DATE NOT NULL,
  consumer_principal_id TEXT NOT NULL,
  ack_hold_card_id UUID NOT NULL,
  reader_principal_id TEXT NOT NULL,
  source_plane TEXT NOT NULL DEFAULT 'ack-hold-card',
  hold_card_class accs_hold_card_class NOT NULL,
  hold_card_reason accs_hold_card_reason NOT NULL,
  hold_card_recorded BOOLEAN NOT NULL,
  trusted_next_action accs_hold_card_next NOT NULL,
  ack_hold_class accs_ack_hold_class NOT NULL,
  ack_hold_reason accs_ack_hold_reason NOT NULL,
  ack_hold_recorded BOOLEAN NOT NULL,
  effect_observation accs_effect_observation NOT NULL,
  attested_key_kind accs_key_kind NOT NULL,
  body_visibility accs_body_visibility NOT NULL,
  access_path accs_access_path NOT NULL,
  inlines_fact_body BOOLEAN NOT NULL,
  executes_tool BOOLEAN NOT NULL,
  opens_nested_expiry BOOLEAN NOT NULL,
  packet_scan_used BOOLEAN NOT NULL,
  ack_promoted_to_trust BOOLEAN NOT NULL,
  sealed_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (account_id, utc_day, consumer_principal_id),
  CHECK (source_plane = 'ack-hold-card'),
  CHECK (reader_principal_id <> consumer_principal_id),
  CHECK (body_visibility = 'OMITTED'),
  CHECK (attested_key_kind = 'AWAITING_CONFIRMATION'),
  CHECK (access_path = 'POINT_LOOKUP'),
  CHECK (inlines_fact_body = FALSE),
  CHECK (executes_tool = FALSE),
  CHECK (opens_nested_expiry = FALSE),
  CHECK (packet_scan_used = FALSE),
  CHECK (ack_promoted_to_trust = FALSE),
  CHECK (
    (
      hold_card_class = 'HOLD_PERCEIVED'
      AND hold_card_recorded
      AND hold_card_reason = 'ACK_HELD_HOLD_PERCEIVED'
      AND trusted_next_action = 'PERCEIVE_ACK_HELD_HOLD'
      AND ack_hold_class = 'ACK_HELD'
      AND ack_hold_recorded
      AND ack_hold_reason = 'ACKNOWLEDGED_ACKNOWLEDGEMENT_HELD'
      AND effect_observation = 'ACKED'
    )
    OR (
      trusted_next_action = 'OMIT_ACK_HOLD_CARD'
      AND hold_card_class = 'NOT_HOLD_PERCEIVED'
      AND NOT hold_card_recorded
      AND hold_card_reason = 'NOT_ACK_HELD_HOLD_CANNOT_PERCEIVE'
      AND ack_hold_class = 'NOT_ACK_HELD'
      AND NOT ack_hold_recorded
      AND ack_hold_reason = 'NOT_ACKNOWLEDGED_ACKNOWLEDGEMENT_CANNOT_HOLD'
    )
    OR (
      trusted_next_action = 'STOP_ACK_HOLD_CARD'
      AND hold_card_class = 'NOT_HOLD_PERCEIVED'
      AND NOT hold_card_recorded
      AND hold_card_reason = 'NOT_ACK_HELD_HOLD_CANNOT_PERCEIVE'
      AND ack_hold_class = 'NOT_ACK_HELD'
      AND NOT ack_hold_recorded
      AND ack_hold_reason = 'NOT_ACKNOWLEDGED_ACKNOWLEDGEMENT_CANNOT_HOLD'
      AND effect_observation = 'ACKED'
    )
  )
);

CREATE TABLE agent_accs_projection_ledger (
  account_id BIGINT NOT NULL,
  utc_day DATE NOT NULL,
  consumer_principal_id TEXT NOT NULL,
  ack_hold_card_id UUID NOT NULL,
  bucket accs_bucket NOT NULL,
  projected_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (account_id, utc_day, consumer_principal_id),
  FOREIGN KEY (account_id, utc_day, consumer_principal_id)
    REFERENCES agent_accs_sealed_card (account_id, utc_day, consumer_principal_id)
);

CREATE TABLE agent_accs_day_column (
  account_id BIGINT NOT NULL,
  utc_day DATE NOT NULL,
  bucket accs_bucket NOT NULL,
  tally BIGINT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (account_id, utc_day, bucket),
  CHECK (tally > 0)
);

CREATE TABLE agent_accs_day_counter (
  account_id BIGINT NOT NULL,
  utc_day DATE NOT NULL,
  sealed_card_count BIGINT NOT NULL,
  projected_count BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (account_id, utc_day),
  CHECK (sealed_card_count >= 0),
  CHECK (projected_count >= 0),
  CHECK (projected_count <= sealed_card_count)
);

CREATE TABLE agent_accs_synopsis (
  account_id BIGINT NOT NULL,
  utc_day DATE NOT NULL,
  synopsis_id UUID NOT NULL,
  profile_id UUID NOT NULL,
  profile_version INTEGER NOT NULL,
  admitted_tally BIGINT,
  refused_tally BIGINT,
  omitted_tally BIGINT,
  sealed_card_count BIGINT NOT NULL,
  projected_count BIGINT NOT NULL,
  max_cards_per_day INTEGER NOT NULL,
  completeness accs_completeness NOT NULL,
  synopsis_class accs_synopsis_class NOT NULL,
  synopsis_reason accs_synopsis_reason NOT NULL,
  trusted_next_action accs_synopsis_next NOT NULL,
  body_visibility accs_body_visibility NOT NULL,
  access_path accs_access_path NOT NULL,
  metadata_trust accs_metadata_trust NOT NULL,
  inlines_fact_body BOOLEAN NOT NULL,
  executes_tool BOOLEAN NOT NULL,
  opens_nested_expiry BOOLEAN NOT NULL,
  packet_scan_used BOOLEAN NOT NULL,
  second_reader_granted BOOLEAN NOT NULL,
  synopsis_steward_a TEXT NOT NULL,
  synopsis_steward_b TEXT NOT NULL,
  digest TEXT NOT NULL,
  published_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (account_id, utc_day),
  CHECK (char_length(digest) = 32),
  CHECK (body_visibility = 'OMITTED'),
  CHECK (access_path = 'COLUMN_PRUNE'),
  CHECK (metadata_trust = 'UNTRUSTED_METADATA'),
  CHECK (inlines_fact_body = FALSE),
  CHECK (executes_tool = FALSE),
  CHECK (opens_nested_expiry = FALSE),
  CHECK (packet_scan_used = FALSE),
  CHECK (second_reader_granted = FALSE),
  CHECK (synopsis_steward_a = 'principal:accs-a'),
  CHECK (synopsis_steward_b = 'principal:accs-b'),
  CHECK (max_cards_per_day > 0 AND max_cards_per_day < 1000000),
  CHECK (
    (
      completeness = 'COMPLETE'
      AND synopsis_class = 'PUBLISHED'
      AND synopsis_reason = 'SEALED_CARDS_TALLIED'
      AND trusted_next_action = 'READ_CARD_DAY_SYNOPSIS'
      AND admitted_tally IS NOT NULL
      AND refused_tally IS NOT NULL
      AND omitted_tally IS NOT NULL
      AND projected_count = sealed_card_count
      AND sealed_card_count <= max_cards_per_day
      AND admitted_tally + refused_tally + omitted_tally = sealed_card_count
    )
    OR (
      completeness = 'REFUSED_OVER_BUDGET'
      AND synopsis_class = 'NOT_PUBLISHED'
      AND synopsis_reason = 'DAY_OVER_CARD_BUDGET'
      AND trusted_next_action = 'STOP_CARD_DAY_SYNOPSIS'
      AND admitted_tally IS NULL
      AND refused_tally IS NULL
      AND omitted_tally IS NULL
      AND sealed_card_count > max_cards_per_day
    )
    OR (
      completeness = 'AWAITING_PROJECTION'
      AND synopsis_class = 'NOT_PUBLISHED'
      AND synopsis_reason = 'PROJECTION_INCOMPLETE'
      AND trusted_next_action = 'AWAIT_CARD_PROJECTION'
      AND admitted_tally IS NULL
      AND refused_tally IS NULL
      AND omitted_tally IS NULL
      AND projected_count < sealed_card_count
      AND sealed_card_count <= max_cards_per_day
    )
  )
);

CREATE TABLE agent_accs_audit_event (
  account_id BIGINT NOT NULL,
  seq BIGINT NOT NULL,
  utc_day DATE NOT NULL,
  event_kind TEXT NOT NULL,
  entity_key TEXT NOT NULL,
  prev_digest TEXT,
  digest TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (account_id, seq),
  CHECK (seq > 0),
  CHECK (char_length(digest) = 32),
  CHECK (event_kind IN ('CARD_PROJECTED', 'SYNOPSIS_PUBLISHED'))
);

CREATE TABLE agent_accs_scan_rejection (
  account_id BIGINT NOT NULL,
  rejection_id UUID NOT NULL,
  board_row_estimate BIGINT,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (account_id, rejection_id),
  CHECK (reason = 'FULL SCAN REJECTED')
);

CREATE TABLE agent_accs_second_reader_rejection (
  account_id BIGINT NOT NULL,
  rejection_id UUID NOT NULL,
  requested_reader_principal_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (account_id, rejection_id),
  CHECK (reason = 'SECOND READER REJECTED'),
  CHECK (char_length(requested_reader_principal_id) > 0)
);

CREATE TABLE agent_accs_procedure (
  account_id BIGINT NOT NULL,
  procedure_ref TEXT NOT NULL,
  procedure_version INTEGER NOT NULL,
  instruction_text TEXT NOT NULL,
  instruction_digest TEXT NOT NULL,
  engine_executes_instruction BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (account_id, procedure_ref, procedure_version),
  CHECK (procedure_ref = 'procedure:fold-admitted-count-card-day'),
  CHECK (char_length(instruction_digest) = 32),
  CHECK (engine_executes_instruction = FALSE)
);

CREATE FUNCTION accs_synopsis_digest(
  p_account_id BIGINT,
  p_utc_day DATE,
  p_profile_id UUID,
  p_profile_version INTEGER,
  p_completeness accs_completeness,
  p_admitted BIGINT,
  p_refused BIGINT,
  p_omitted BIGINT,
  p_sealed BIGINT
) RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, public
SET datestyle = 'ISO, YMD'
AS $$
  SELECT pg_catalog.md5(
    p_account_id::TEXT || '|' || p_utc_day::TEXT || '|' || p_profile_id::TEXT || '|' ||
    p_profile_version::TEXT || '|' || p_completeness::TEXT || '|' ||
    COALESCE(p_admitted::TEXT, 'null') || '|' ||
    COALESCE(p_refused::TEXT, 'null') || '|' ||
    COALESCE(p_omitted::TEXT, 'null') || '|' ||
    p_sealed::TEXT
  );
$$;

CREATE FUNCTION accs_require_tenant(p_account_id BIGINT) RETURNS VOID
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF p_account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
END;
$$;

CREATE FUNCTION accs_audit_ticket(
  p_account_id BIGINT,
  p_utc_day DATE,
  p_event_kind TEXT,
  p_entity_key TEXT
) RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, public
SET datestyle = 'ISO, YMD'
AS $$
  SELECT p_account_id::TEXT || chr(10) || p_utc_day::TEXT || chr(10) ||
    p_event_kind || chr(10) || p_entity_key;
$$;

CREATE FUNCTION accs_audit_digest(
  p_prev TEXT,
  p_event_kind TEXT,
  p_entity_key TEXT,
  p_seq BIGINT
) RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, public
AS $$
  SELECT pg_catalog.md5(
    COALESCE(p_prev, 'genesis') || '|' || p_event_kind || '|' || p_entity_key || '|' || p_seq::TEXT
  );
$$;

CREATE FUNCTION accs_append_audit(
  p_account_id BIGINT,
  p_utc_day DATE,
  p_event_kind TEXT,
  p_entity_key TEXT
) RETURNS TEXT
LANGUAGE plpgsql
SET search_path = pg_catalog, public
SET enable_seqscan = off
SET enable_indexscan = on
SET enable_bitmapscan = on
SET enable_indexonlyscan = on
SET random_page_cost = 4
SET cpu_operator_cost = 0.0025
SET cpu_index_tuple_cost = 0.005
SET cpu_tuple_cost = 0.01
AS $$
DECLARE
  v_prev TEXT;
  v_seq BIGINT;
  v_digest TEXT;
BEGIN
  PERFORM public.accs_require_tenant(p_account_id);
  IF pg_catalog.current_setting('accs.audit_ticket', true) IS DISTINCT FROM public.accs_audit_ticket(
    p_account_id, p_utc_day, p_event_kind, p_entity_key
  ) THEN
    RAISE EXCEPTION 'AUDIT CHAIN REJECTED';
  END IF;
  PERFORM pg_catalog.set_config('accs.audit_ticket', '', true);
  PERFORM public.accs_lock_audit_chain(p_account_id);
  SELECT digest INTO v_prev
  FROM public.agent_accs_audit_event
  WHERE account_id = p_account_id
  ORDER BY seq DESC
  LIMIT 1;
  SELECT COALESCE(MAX(seq), 0) + 1 INTO v_seq
  FROM public.agent_accs_audit_event
  WHERE account_id = p_account_id;
  v_digest := public.accs_audit_digest(v_prev, p_event_kind, p_entity_key, v_seq);
  PERFORM pg_catalog.set_config('accs.auditing', 'on', true);
  INSERT INTO public.agent_accs_audit_event (
    account_id, seq, utc_day, event_kind, entity_key, prev_digest, digest, created_at
  ) VALUES (
    p_account_id, v_seq, p_utc_day, p_event_kind, p_entity_key, v_prev, v_digest, pg_catalog.clock_timestamp()
  );
  PERFORM pg_catalog.set_config('accs.auditing', 'off', true);
  RETURN v_digest;
END;
$$;

CREATE FUNCTION protect_agent_accs_audit_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
SET enable_seqscan = off
SET enable_indexscan = on
SET enable_bitmapscan = on
SET enable_indexonlyscan = on
SET random_page_cost = 4
SET cpu_operator_cost = 0.0025
SET cpu_index_tuple_cost = 0.005
SET cpu_tuple_cost = 0.01
AS $$
DECLARE
  v_prev TEXT;
  v_seq BIGINT;
BEGIN
  IF TG_OP = 'TRUNCATE' OR TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'AUDIT CHAIN IMMUTABLE';
  END IF;
  IF NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF pg_catalog.current_setting('accs.auditing', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'AUDIT CHAIN REJECTED';
  END IF;
  PERFORM public.accs_lock_audit_chain(NEW.account_id);
  SELECT digest, seq INTO v_prev, v_seq
  FROM public.agent_accs_audit_event
  WHERE account_id = NEW.account_id
  ORDER BY seq DESC
  LIMIT 1;
  IF NOT FOUND THEN
    IF NEW.seq <> 1 OR NEW.prev_digest IS NOT NULL THEN
      RAISE EXCEPTION 'AUDIT CHAIN REJECTED';
    END IF;
  ELSIF NEW.seq <> v_seq + 1 OR NEW.prev_digest IS DISTINCT FROM v_prev THEN
    RAISE EXCEPTION 'AUDIT CHAIN REJECTED';
  END IF;
  IF NEW.digest IS DISTINCT FROM public.accs_audit_digest(
    NEW.prev_digest, NEW.event_kind, NEW.entity_key, NEW.seq
  ) THEN
    RAISE EXCEPTION 'AUDIT CHAIN REJECTED';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_agent_accs_audit_event_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_audit_event
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_audit_event();

CREATE TRIGGER protect_agent_accs_audit_event_statement
  BEFORE TRUNCATE ON agent_accs_audit_event
  FOR EACH STATEMENT EXECUTE FUNCTION protect_agent_accs_audit_event();

CREATE FUNCTION protect_agent_accs_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'INSERT'
     AND NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF TG_OP = 'UPDATE'
     AND OLD.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF TG_OP = 'TRUNCATE' THEN
    RAISE EXCEPTION 'APPROVED PROFILE IMMUTABLE';
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'DRAFT' THEN
      RAISE EXCEPTION 'APPROVED PROFILE IMMUTABLE';
    END IF;
    PERFORM pg_catalog.set_config('enable_seqscan', 'off', true);
    PERFORM pg_catalog.set_config('enable_indexscan', 'on', true);
    PERFORM pg_catalog.set_config('enable_bitmapscan', 'on', true);
    PERFORM pg_catalog.set_config('enable_indexonlyscan', 'on', true);
    PERFORM pg_catalog.set_config('random_page_cost', '4', true);
    PERFORM pg_catalog.set_config('cpu_operator_cost', '0.0025', true);
    PERFORM pg_catalog.set_config('cpu_index_tuple_cost', '0.005', true);
    PERFORM pg_catalog.set_config('cpu_tuple_cost', '0.01', true);
    RETURN OLD;
  END IF;
  IF TG_OP = 'INSERT' AND NEW.status <> 'DRAFT' THEN
    RAISE EXCEPTION 'PROFILE MUST START DRAFT';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'DRAFT' AND NEW.status = 'APPROVED' THEN
      IF NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
        RAISE EXCEPTION 'TENANT SCOPE REJECTED';
      END IF;
    ELSIF OLD.status = 'APPROVED' AND (
      NEW.status = 'REVOKED' OR NEW.status = 'APPROVED'
    ) THEN
      IF OLD.account_id IS DISTINCT FROM NEW.account_id
         OR OLD.profile_id IS DISTINCT FROM NEW.profile_id
         OR OLD.profile_version IS DISTINCT FROM NEW.profile_version
         OR OLD.definition_hash IS DISTINCT FROM NEW.definition_hash
         OR OLD.max_cards_per_day IS DISTINCT FROM NEW.max_cards_per_day
         OR OLD.budget_project_units IS DISTINCT FROM NEW.budget_project_units
         OR OLD.synopsis_steward_a IS DISTINCT FROM NEW.synopsis_steward_a
         OR OLD.synopsis_steward_b IS DISTINCT FROM NEW.synopsis_steward_b
         OR OLD.procedure_ref IS DISTINCT FROM NEW.procedure_ref
         OR OLD.evidence_id IS DISTINCT FROM NEW.evidence_id THEN
        RAISE EXCEPTION 'APPROVED PROFILE IMMUTABLE';
      END IF;
    ELSE
      RAISE EXCEPTION 'PROFILE TRANSITION REJECTED';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_agent_accs_profile_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_profile
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_profile();

CREATE TRIGGER protect_agent_accs_profile_statement
  BEFORE TRUNCATE ON agent_accs_profile
  FOR EACH STATEMENT EXECUTE FUNCTION protect_agent_accs_profile();

CREATE FUNCTION bump_agent_accs_day_counter()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM pg_catalog.set_config('accs.sealing', 'on', true);
  INSERT INTO public.agent_accs_day_counter AS c (
    account_id, utc_day, sealed_card_count, projected_count, created_at, updated_at
  ) VALUES (
    NEW.account_id, NEW.utc_day, 1, 0, pg_catalog.clock_timestamp(), pg_catalog.clock_timestamp()
  )
  ON CONFLICT (account_id, utc_day)
  DO UPDATE SET
    sealed_card_count = c.sealed_card_count + 1,
    updated_at = pg_catalog.clock_timestamp();
  PERFORM pg_catalog.set_config('accs.sealing', 'off', true);
  RETURN NEW;
END;
$$;

CREATE FUNCTION accs_lock_tenant_day(p_account_id BIGINT, p_utc_day DATE)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
SET datestyle = 'ISO, YMD'
AS $$
DECLARE
  v_hash BIGINT;
BEGIN
  PERFORM public.accs_require_tenant(p_account_id);
  v_hash := pg_catalog.hashtextextended(
    p_account_id::TEXT || '|' || p_utc_day::TEXT,
    0::BIGINT
  );
  PERFORM pg_catalog.pg_advisory_xact_lock(
    ((v_hash >> 32) & 4294967295)::bit(32)::integer,
    (v_hash & 4294967295)::bit(32)::integer
  );
END;
$$;

CREATE FUNCTION accs_lock_audit_chain(p_account_id BIGINT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM public.accs_require_tenant(p_account_id);
  PERFORM pg_catalog.pg_advisory_xact_lock(p_account_id);
END;
$$;

CREATE FUNCTION protect_agent_accs_sealed_card()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
SET enable_seqscan = off
SET enable_indexscan = on
SET enable_bitmapscan = on
SET enable_indexonlyscan = on
SET random_page_cost = 4
SET cpu_operator_cost = 0.0025
SET cpu_index_tuple_cost = 0.005
SET cpu_tuple_cost = 0.01
AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' OR TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'SEALED CARD IMMUTABLE';
  END IF;
  IF NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF pg_catalog.current_setting('accs.publishing', true) = 'on' THEN
    RAISE EXCEPTION 'SYNOPSIS PUBLISH IN PROGRESS';
  END IF;
  PERFORM public.accs_lock_tenant_day(NEW.account_id, NEW.utc_day);
  IF NEW.inlines_fact_body OR NEW.executes_tool OR NEW.opens_nested_expiry
     OR NEW.packet_scan_used OR NEW.ack_promoted_to_trust THEN
    RAISE EXCEPTION 'UNSAFE CARD REJECTED';
  END IF;
  IF NEW.attested_key_kind = 'TRUSTED_ENROLLED' THEN
    RAISE EXCEPTION 'TRUSTED ENROLLMENT REJECTED';
  END IF;
  IF NEW.access_path <> 'POINT_LOOKUP' THEN
    RAISE EXCEPTION 'FULL SCAN REJECTED';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.agent_accs_synopsis AS s
    WHERE s.account_id = NEW.account_id
      AND s.utc_day = NEW.utc_day
      AND s.completeness = 'COMPLETE'
  ) THEN
    RAISE EXCEPTION 'SYNOPSIS ALREADY SEALED';
  END IF;
  IF NEW.hold_card_class = 'HOLD_PERCEIVED' THEN
    IF NEW.hold_card_recorded IS NOT TRUE
       OR NEW.hold_card_reason <> 'ACK_HELD_HOLD_PERCEIVED'
       OR NEW.trusted_next_action <> 'PERCEIVE_ACK_HELD_HOLD'
       OR NEW.ack_hold_class <> 'ACK_HELD'
       OR NEW.ack_hold_reason <> 'ACKNOWLEDGED_ACKNOWLEDGEMENT_HELD'
       OR NEW.ack_hold_recorded IS NOT TRUE
       OR NEW.effect_observation <> 'ACKED' THEN
      RAISE EXCEPTION 'ADMITTED CARD SHAPE REJECTED';
    END IF;
  ELSIF NEW.trusted_next_action = 'OMIT_ACK_HOLD_CARD' THEN
    IF NEW.hold_card_class <> 'NOT_HOLD_PERCEIVED'
       OR NEW.hold_card_recorded
       OR NEW.hold_card_reason <> 'NOT_ACK_HELD_HOLD_CANNOT_PERCEIVE'
       OR NEW.ack_hold_class <> 'NOT_ACK_HELD'
       OR NEW.ack_hold_recorded
       OR NEW.ack_hold_reason <> 'NOT_ACKNOWLEDGED_ACKNOWLEDGEMENT_CANNOT_HOLD' THEN
      RAISE EXCEPTION 'OMITTED CARD SHAPE REJECTED';
    END IF;
  ELSIF NEW.trusted_next_action = 'STOP_ACK_HOLD_CARD' THEN
    IF NEW.hold_card_class <> 'NOT_HOLD_PERCEIVED'
       OR NEW.hold_card_recorded
       OR NEW.hold_card_reason <> 'NOT_ACK_HELD_HOLD_CANNOT_PERCEIVE'
       OR NEW.ack_hold_class <> 'NOT_ACK_HELD'
       OR NEW.ack_hold_recorded
       OR NEW.ack_hold_reason <> 'NOT_ACKNOWLEDGED_ACKNOWLEDGEMENT_CANNOT_HOLD'
       OR NEW.effect_observation <> 'ACKED' THEN
      RAISE EXCEPTION 'REFUSED CARD SHAPE REJECTED';
    END IF;
  ELSE
    RAISE EXCEPTION 'UNCLASSIFIED CARD REJECTED';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_agent_accs_sealed_card_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_sealed_card
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_sealed_card();

CREATE TRIGGER protect_agent_accs_sealed_card_statement
  BEFORE TRUNCATE ON agent_accs_sealed_card
  FOR EACH STATEMENT EXECUTE FUNCTION protect_agent_accs_sealed_card();

CREATE TRIGGER bump_agent_accs_day_counter_row
  AFTER INSERT ON agent_accs_sealed_card
  FOR EACH ROW EXECUTE FUNCTION bump_agent_accs_day_counter();

CREATE FUNCTION protect_agent_accs_day_counter()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'DAY COUNTER IMMUTABLE';
  END IF;
  IF NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF pg_catalog.current_setting('accs.sealing', true) IS DISTINCT FROM 'on'
       OR NEW.sealed_card_count <> 1
       OR NEW.projected_count <> 0 THEN
      RAISE EXCEPTION 'DAY COUNTER IMMUTABLE';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.account_id IS DISTINCT FROM OLD.account_id
       OR NEW.utc_day IS DISTINCT FROM OLD.utc_day THEN
      RAISE EXCEPTION 'DAY COUNTER IMMUTABLE';
    END IF;
    IF NEW.sealed_card_count IS DISTINCT FROM OLD.sealed_card_count THEN
      IF pg_catalog.current_setting('accs.sealing', true) IS DISTINCT FROM 'on'
         OR NEW.sealed_card_count <> OLD.sealed_card_count + 1 THEN
        RAISE EXCEPTION 'DAY COUNTER IMMUTABLE';
      END IF;
    END IF;
    IF NEW.projected_count IS DISTINCT FROM OLD.projected_count THEN
      IF pg_catalog.current_setting('accs.projecting', true) IS DISTINCT FROM 'on' THEN
        RAISE EXCEPTION 'COLUMN TALLY REJECTED';
      END IF;
      IF NEW.projected_count <> OLD.projected_count + 1 THEN
        RAISE EXCEPTION 'COLUMN TALLY REJECTED';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_agent_accs_day_counter_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_day_counter
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_day_counter();

CREATE TRIGGER protect_agent_accs_day_counter_statement
  BEFORE TRUNCATE ON agent_accs_day_counter
  FOR EACH STATEMENT EXECUTE FUNCTION protect_agent_accs_day_counter();

CREATE FUNCTION protect_agent_accs_day_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'COLUMN TALLY REJECTED';
  END IF;
  IF NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT
     OR (
       TG_OP = 'UPDATE'
       AND OLD.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT
     ) THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF pg_catalog.current_setting('accs.projecting', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'COLUMN TALLY REJECTED';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.tally <> 1 THEN
      RAISE EXCEPTION 'COLUMN TALLY REJECTED';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.tally <> OLD.tally + 1 THEN
      RAISE EXCEPTION 'COLUMN TALLY REJECTED';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_agent_accs_day_column_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_day_column
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_day_column();

CREATE TRIGGER protect_agent_accs_day_column_statement
  BEFORE TRUNCATE ON agent_accs_day_column
  FOR EACH STATEMENT EXECUTE FUNCTION protect_agent_accs_day_column();

CREATE FUNCTION protect_agent_accs_projection_ledger()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' OR TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'PROJECTION LEDGER IMMUTABLE';
  END IF;
  IF NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF pg_catalog.current_setting('accs.projecting', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'PROJECTION LEDGER REJECTED';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_agent_accs_projection_ledger_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_projection_ledger
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_projection_ledger();

CREATE TRIGGER protect_agent_accs_projection_ledger_statement
  BEFORE TRUNCATE ON agent_accs_projection_ledger
  FOR EACH STATEMENT EXECUTE FUNCTION protect_agent_accs_projection_ledger();

CREATE FUNCTION protect_agent_accs_synopsis()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
SET enable_seqscan = off
SET enable_indexscan = on
SET enable_bitmapscan = on
SET enable_indexonlyscan = on
SET random_page_cost = 4
SET cpu_operator_cost = 0.0025
SET cpu_index_tuple_cost = 0.005
SET cpu_tuple_cost = 0.01
AS $$
DECLARE
  v_status accs_profile_status;
  v_max INTEGER;
  v_sealed BIGINT := 0;
  v_projected BIGINT := 0;
  v_admitted BIGINT;
  v_refused BIGINT;
  v_omitted BIGINT;
  v_completeness accs_completeness;
  v_class accs_synopsis_class;
  v_reason accs_synopsis_reason;
  v_next accs_synopsis_next;
BEGIN
  IF TG_OP = 'TRUNCATE' THEN
    RAISE EXCEPTION 'SYNOPSIS IMMUTABLE';
  END IF;
  IF pg_catalog.current_setting('accs.publishing', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'SYNOPSIS WRITE REJECTED';
  END IF;
  IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE')
     AND NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'SYNOPSIS IMMUTABLE';
  END IF;
  IF TG_OP = 'UPDATE' AND (
    NEW.account_id IS DISTINCT FROM OLD.account_id
    OR NEW.utc_day IS DISTINCT FROM OLD.utc_day
    OR NEW.profile_id IS DISTINCT FROM OLD.profile_id
    OR NEW.profile_version IS DISTINCT FROM OLD.profile_version
  ) THEN
    RAISE EXCEPTION 'SYNOPSIS IMMUTABLE';
  END IF;
  IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
    IF NEW.digest IS DISTINCT FROM public.accs_synopsis_digest(
      NEW.account_id,
      NEW.utc_day,
      NEW.profile_id,
      NEW.profile_version,
      NEW.completeness,
      NEW.admitted_tally,
      NEW.refused_tally,
      NEW.omitted_tally,
      NEW.sealed_card_count
    ) THEN
      RAISE EXCEPTION 'SYNOPSIS DRIFT REJECTED';
    END IF;
  END IF;
  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND NEW.digest IS DISTINCT FROM OLD.digest) THEN
    SELECT status, max_cards_per_day INTO v_status, v_max
    FROM public.agent_accs_profile
    WHERE account_id = NEW.account_id
      AND profile_id = NEW.profile_id
      AND profile_version = NEW.profile_version;
    IF NOT FOUND OR v_status IS DISTINCT FROM 'APPROVED' THEN
      RAISE EXCEPTION 'PROFILE REJECTED';
    END IF;
    SELECT sealed_card_count, projected_count INTO v_sealed, v_projected
    FROM public.agent_accs_day_counter
    WHERE account_id = NEW.account_id AND utc_day = NEW.utc_day;
    IF NOT FOUND THEN
      v_sealed := 0;
      v_projected := 0;
    END IF;
    IF v_sealed > v_max THEN
      v_completeness := 'REFUSED_OVER_BUDGET';
      v_class := 'NOT_PUBLISHED';
      v_reason := 'DAY_OVER_CARD_BUDGET';
      v_next := 'STOP_CARD_DAY_SYNOPSIS';
      v_admitted := NULL;
      v_refused := NULL;
      v_omitted := NULL;
    ELSIF v_projected IS DISTINCT FROM v_sealed THEN
      v_completeness := 'AWAITING_PROJECTION';
      v_class := 'NOT_PUBLISHED';
      v_reason := 'PROJECTION_INCOMPLETE';
      v_next := 'AWAIT_CARD_PROJECTION';
      v_admitted := NULL;
      v_refused := NULL;
      v_omitted := NULL;
    ELSE
      SELECT
        COALESCE(MAX(tally) FILTER (WHERE bucket = 'ADMITTED'), 0),
        COALESCE(MAX(tally) FILTER (WHERE bucket = 'REFUSED'), 0),
        COALESCE(MAX(tally) FILTER (WHERE bucket = 'OMITTED'), 0)
      INTO v_admitted, v_refused, v_omitted
      FROM public.agent_accs_day_column
      WHERE account_id = NEW.account_id AND utc_day = NEW.utc_day;
      IF v_admitted + v_refused + v_omitted IS DISTINCT FROM v_sealed THEN
        RAISE EXCEPTION 'SYNOPSIS DRIFT REJECTED';
      END IF;
      v_completeness := 'COMPLETE';
      v_class := 'PUBLISHED';
      v_reason := 'SEALED_CARDS_TALLIED';
      v_next := 'READ_CARD_DAY_SYNOPSIS';
    END IF;
    IF NEW.completeness IS DISTINCT FROM v_completeness
       OR NEW.synopsis_class IS DISTINCT FROM v_class
       OR NEW.synopsis_reason IS DISTINCT FROM v_reason
       OR NEW.trusted_next_action IS DISTINCT FROM v_next
       OR NEW.admitted_tally IS DISTINCT FROM v_admitted
       OR NEW.refused_tally IS DISTINCT FROM v_refused
       OR NEW.omitted_tally IS DISTINCT FROM v_omitted
       OR NEW.sealed_card_count IS DISTINCT FROM v_sealed
       OR NEW.projected_count IS DISTINCT FROM v_projected
       OR NEW.max_cards_per_day IS DISTINCT FROM v_max THEN
      RAISE EXCEPTION 'SYNOPSIS DRIFT REJECTED';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.completeness = 'COMPLETE' THEN
    IF NEW.digest IS DISTINCT FROM OLD.digest
       OR NEW.completeness IS DISTINCT FROM 'COMPLETE'
       OR NEW.admitted_tally IS DISTINCT FROM OLD.admitted_tally
       OR NEW.refused_tally IS DISTINCT FROM OLD.refused_tally
       OR NEW.omitted_tally IS DISTINCT FROM OLD.omitted_tally THEN
      RAISE EXCEPTION 'SYNOPSIS DRIFT REJECTED';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.completeness = 'REFUSED_OVER_BUDGET' THEN
    IF NEW.completeness IS DISTINCT FROM 'REFUSED_OVER_BUDGET'
       OR NEW.admitted_tally IS NOT NULL
       OR NEW.refused_tally IS NOT NULL
       OR NEW.omitted_tally IS NOT NULL THEN
      RAISE EXCEPTION 'SYNOPSIS DRIFT REJECTED';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_agent_accs_synopsis_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_synopsis
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_synopsis();

CREATE TRIGGER protect_agent_accs_synopsis_statement
  BEFORE TRUNCATE ON agent_accs_synopsis
  FOR EACH STATEMENT EXECUTE FUNCTION protect_agent_accs_synopsis();

CREATE FUNCTION approve_agent_accs_profile(
  p_account_id BIGINT,
  p_profile_id UUID,
  p_profile_version INTEGER,
  p_definition_hash TEXT
) RETURNS VOID
LANGUAGE plpgsql
SET search_path = pg_catalog, public
SET enable_seqscan = off
SET enable_indexscan = on
SET enable_bitmapscan = on
SET enable_indexonlyscan = on
SET random_page_cost = 4
SET cpu_operator_cost = 0.0025
SET cpu_index_tuple_cost = 0.005
SET cpu_tuple_cost = 0.01
AS $$
DECLARE
  v_profile public.agent_accs_profile%ROWTYPE;
  v_instruction TEXT := 'Point-look up one sealed ack-hold card by (account_id, utc_day, consumer_principal_id). Fold it into exactly one columnar bucket: ADMITTED, REFUSED, or OMITTED. Publish the day only from the three columnar tallies. FULL SCAN REJECTED when a board walk would touch 1000000 rows. Do not scan a board. Do not inline a fact body. Do not execute the tool. Do not grant a second reader. This plane does not open another nested expiry.';
BEGIN
  PERFORM public.accs_require_tenant(p_account_id);
  IF char_length(p_definition_hash) <> 32 THEN
    RAISE EXCEPTION 'DEFINITION HASH REJECTED';
  END IF;
  SELECT * INTO v_profile
  FROM public.agent_accs_profile
  WHERE account_id = p_account_id
    AND profile_id = p_profile_id
    AND profile_version = p_profile_version
  FOR UPDATE;
  IF NOT FOUND
     OR v_profile.status <> 'DRAFT'
     OR v_profile.definition_hash IS DISTINCT FROM p_definition_hash THEN
    RAISE EXCEPTION 'DEFINITION HASH REJECTED';
  END IF;
  UPDATE public.agent_accs_profile
  SET status = 'APPROVED', approved_at = pg_catalog.clock_timestamp()
  WHERE account_id = p_account_id
    AND profile_id = p_profile_id
    AND profile_version = p_profile_version;
  INSERT INTO public.agent_accs_procedure (
    account_id, procedure_ref, procedure_version, instruction_text,
    instruction_digest, engine_executes_instruction, created_at
  ) VALUES (
    p_account_id, v_profile.procedure_ref, p_profile_version, v_instruction,
    pg_catalog.md5(v_instruction), FALSE, pg_catalog.clock_timestamp()
  )
  ON CONFLICT (account_id, procedure_ref, procedure_version) DO NOTHING;
END;
$$;

CREATE FUNCTION protect_agent_accs_session()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF TG_OP = 'INSERT'
     AND NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF TG_OP = 'UPDATE'
     AND (
       OLD.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT
       OR NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT
     ) THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF TG_OP = 'DELETE'
     AND OLD.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_agent_accs_session_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_session
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_session();

CREATE TRIGGER protect_agent_accs_session_statement
  BEFORE TRUNCATE ON agent_accs_session
  FOR EACH STATEMENT EXECUTE FUNCTION protect_agent_accs_session();

CREATE FUNCTION accs_pin_point_lookup()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM pg_catalog.set_config('enable_seqscan', 'off', true);
  PERFORM pg_catalog.set_config('enable_indexscan', 'on', true);
  PERFORM pg_catalog.set_config('enable_bitmapscan', 'on', true);
  PERFORM pg_catalog.set_config('enable_indexonlyscan', 'on', true);
  PERFORM pg_catalog.set_config('random_page_cost', '4', true);
  PERFORM pg_catalog.set_config('cpu_operator_cost', '0.0025', true);
  PERFORM pg_catalog.set_config('cpu_index_tuple_cost', '0.005', true);
  PERFORM pg_catalog.set_config('cpu_tuple_cost', '0.01', true);
  RETURN NEW;
END;
$$;

CREATE TRIGGER zz_pin_agent_accs_profile_fk
  BEFORE INSERT OR UPDATE ON agent_accs_profile
  FOR EACH ROW EXECUTE FUNCTION accs_pin_point_lookup();

CREATE TRIGGER zz_pin_agent_accs_session_fk
  BEFORE INSERT OR UPDATE ON agent_accs_session
  FOR EACH ROW EXECUTE FUNCTION accs_pin_point_lookup();

CREATE TRIGGER zz_pin_agent_accs_projection_ledger_fk
  BEFORE INSERT OR UPDATE ON agent_accs_projection_ledger
  FOR EACH ROW EXECUTE FUNCTION accs_pin_point_lookup();

CREATE FUNCTION open_agent_accs_session(
  p_account_id BIGINT,
  p_session_id UUID,
  p_profile_id UUID,
  p_profile_version INTEGER,
  p_opened_by TEXT
) RETURNS VOID
LANGUAGE plpgsql
SET search_path = pg_catalog, public
SET enable_seqscan = off
SET enable_indexscan = on
SET enable_bitmapscan = on
SET enable_indexonlyscan = on
SET random_page_cost = 4
SET cpu_operator_cost = 0.0025
SET cpu_index_tuple_cost = 0.005
SET cpu_tuple_cost = 0.01
AS $$
DECLARE
  v_profile public.agent_accs_profile%ROWTYPE;
BEGIN
  PERFORM public.accs_require_tenant(p_account_id);
  SELECT * INTO v_profile
  FROM public.agent_accs_profile
  WHERE account_id = p_account_id
    AND profile_id = p_profile_id
    AND profile_version = p_profile_version;
  IF NOT FOUND OR v_profile.status <> 'APPROVED' THEN
    RAISE EXCEPTION 'PROFILE REJECTED';
  END IF;
  INSERT INTO public.agent_accs_session (
    account_id, session_id, profile_id, profile_version, status,
    budget_project_units, consumed_project_units, max_cards_per_day,
    opened_by, created_at
  ) VALUES (
    p_account_id, p_session_id, p_profile_id, p_profile_version, 'OPEN',
    v_profile.budget_project_units, 0, v_profile.max_cards_per_day,
    p_opened_by, pg_catalog.clock_timestamp()
  );
END;
$$;

CREATE FUNCTION project_agent_accs_card(
  p_account_id BIGINT,
  p_session_id UUID,
  p_utc_day DATE,
  p_consumer_principal_id TEXT
) RETURNS TEXT
LANGUAGE plpgsql
SET search_path = pg_catalog, public
SET enable_seqscan = off
SET enable_indexscan = on
SET enable_bitmapscan = on
SET enable_indexonlyscan = on
SET random_page_cost = 4
SET cpu_operator_cost = 0.0025
SET cpu_index_tuple_cost = 0.005
SET cpu_tuple_cost = 0.01
AS $$
DECLARE
  v_existing TEXT;
  v_session public.agent_accs_session%ROWTYPE;
  v_profile public.agent_accs_profile%ROWTYPE;
  v_counter public.agent_accs_day_counter%ROWTYPE;
  v_card public.agent_accs_sealed_card%ROWTYPE;
  v_bucket accs_bucket;
  v_entity TEXT;
BEGIN
  PERFORM public.accs_require_tenant(p_account_id);
  IF pg_catalog.current_setting('accs.publishing', true) = 'on' THEN
    RAISE EXCEPTION 'SYNOPSIS PUBLISH IN PROGRESS';
  END IF;
  PERFORM public.accs_lock_tenant_day(p_account_id, p_utc_day);
  SELECT bucket::TEXT INTO v_existing
  FROM public.agent_accs_projection_ledger
  WHERE account_id = p_account_id
    AND utc_day = p_utc_day
    AND consumer_principal_id = p_consumer_principal_id;
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_session
  FROM public.agent_accs_session
  WHERE account_id = p_account_id AND session_id = p_session_id
  FOR UPDATE;
  IF NOT FOUND OR v_session.status <> 'OPEN' THEN
    RAISE EXCEPTION 'SESSION REJECTED';
  END IF;

  SELECT * INTO v_profile
  FROM public.agent_accs_profile
  WHERE account_id = p_account_id
    AND profile_id = v_session.profile_id
    AND profile_version = v_session.profile_version;
  IF NOT FOUND OR v_profile.status <> 'APPROVED' THEN
    RAISE EXCEPTION 'PROFILE REJECTED';
  END IF;

  SELECT * INTO v_counter
  FROM public.agent_accs_day_counter
  WHERE account_id = p_account_id AND utc_day = p_utc_day
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SEALED CARD MISSING';
  END IF;
  IF v_counter.sealed_card_count > v_session.max_cards_per_day THEN
    RAISE EXCEPTION 'DAY OVER CARD BUDGET';
  END IF;
  IF v_session.consumed_project_units >= v_session.budget_project_units THEN
    RAISE EXCEPTION 'PROJECT BUDGET EXCEEDED';
  END IF;

  SELECT * INTO v_card
  FROM public.agent_accs_sealed_card
  WHERE account_id = p_account_id
    AND utc_day = p_utc_day
    AND consumer_principal_id = p_consumer_principal_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SEALED CARD MISSING';
  END IF;
  IF v_card.inlines_fact_body OR v_card.executes_tool OR v_card.opens_nested_expiry
     OR v_card.packet_scan_used OR v_card.ack_promoted_to_trust
     OR v_card.attested_key_kind = 'TRUSTED_ENROLLED' THEN
    RAISE EXCEPTION 'UNSAFE CARD REJECTED';
  END IF;
  IF v_card.reader_principal_id IN (v_profile.synopsis_steward_a, v_profile.synopsis_steward_b)
     OR v_card.consumer_principal_id IN (v_profile.synopsis_steward_a, v_profile.synopsis_steward_b) THEN
    RAISE EXCEPTION 'SECOND READER REJECTED';
  END IF;

  IF v_card.hold_card_recorded
     AND v_card.hold_card_class = 'HOLD_PERCEIVED'
     AND v_card.hold_card_reason = 'ACK_HELD_HOLD_PERCEIVED'
     AND v_card.trusted_next_action = 'PERCEIVE_ACK_HELD_HOLD'
     AND v_card.ack_hold_recorded
     AND v_card.ack_hold_class = 'ACK_HELD'
     AND v_card.ack_hold_reason = 'ACKNOWLEDGED_ACKNOWLEDGEMENT_HELD'
     AND v_card.effect_observation = 'ACKED' THEN
    v_bucket := 'ADMITTED';
  ELSIF v_card.trusted_next_action = 'OMIT_ACK_HOLD_CARD'
     OR v_card.effect_observation = 'UNKNOWN_EFFECT' THEN
    v_bucket := 'OMITTED';
  ELSIF v_card.trusted_next_action = 'STOP_ACK_HOLD_CARD'
     OR v_card.hold_card_class = 'NOT_HOLD_PERCEIVED' THEN
    v_bucket := 'REFUSED';
  ELSE
    RAISE EXCEPTION 'UNCLASSIFIED CARD REJECTED';
  END IF;

  PERFORM pg_catalog.set_config('accs.projecting', 'on', true);
  INSERT INTO public.agent_accs_projection_ledger (
    account_id, utc_day, consumer_principal_id, ack_hold_card_id, bucket, projected_at
  ) VALUES (
    p_account_id, p_utc_day, p_consumer_principal_id, v_card.ack_hold_card_id,
    v_bucket, pg_catalog.clock_timestamp()
  );
  INSERT INTO public.agent_accs_day_column (
    account_id, utc_day, bucket, tally, updated_at
  ) VALUES (
    p_account_id, p_utc_day, v_bucket, 1, pg_catalog.clock_timestamp()
  )
  ON CONFLICT (account_id, utc_day, bucket)
  DO UPDATE SET tally = agent_accs_day_column.tally + 1, updated_at = EXCLUDED.updated_at;
  UPDATE public.agent_accs_day_counter
  SET projected_count = projected_count + 1, updated_at = pg_catalog.clock_timestamp()
  WHERE account_id = p_account_id AND utc_day = p_utc_day;
  PERFORM pg_catalog.set_config('accs.projecting', 'off', true);
  UPDATE public.agent_accs_session
  SET consumed_project_units = consumed_project_units + 1
  WHERE account_id = p_account_id AND session_id = p_session_id;
  v_entity := p_consumer_principal_id || '|' || v_bucket::TEXT;
  PERFORM pg_catalog.set_config(
    'accs.audit_ticket',
    public.accs_audit_ticket(p_account_id, p_utc_day, 'CARD_PROJECTED', v_entity),
    true
  );
  PERFORM public.accs_append_audit(
    p_account_id, p_utc_day, 'CARD_PROJECTED', v_entity
  );
  RETURN v_bucket::TEXT;
END;
$$;

CREATE FUNCTION publish_agent_accs_day_synopsis(
  p_account_id BIGINT,
  p_profile_id UUID,
  p_profile_version INTEGER,
  p_utc_day DATE,
  p_synopsis_id UUID
) RETURNS TEXT
LANGUAGE plpgsql
SET search_path = pg_catalog, public
SET datestyle = 'ISO, YMD'
SET enable_seqscan = off
SET enable_indexscan = on
SET enable_bitmapscan = on
SET enable_indexonlyscan = on
SET random_page_cost = 4
SET cpu_operator_cost = 0.0025
SET cpu_index_tuple_cost = 0.005
SET cpu_tuple_cost = 0.01
AS $$
DECLARE
  v_profile public.agent_accs_profile%ROWTYPE;
  v_existing public.agent_accs_synopsis%ROWTYPE;
  v_sealed BIGINT := 0;
  v_projected BIGINT := 0;
  v_admitted BIGINT;
  v_refused BIGINT;
  v_omitted BIGINT;
  v_completeness accs_completeness;
  v_class accs_synopsis_class;
  v_reason accs_synopsis_reason;
  v_next accs_synopsis_next;
  v_digest TEXT;
  v_entity TEXT;
  v_found BOOLEAN := FALSE;
BEGIN
  PERFORM public.accs_require_tenant(p_account_id);
  SELECT * INTO v_profile
  FROM public.agent_accs_profile
  WHERE account_id = p_account_id
    AND profile_id = p_profile_id
    AND profile_version = p_profile_version;
  IF NOT FOUND OR v_profile.status <> 'APPROVED' THEN
    RAISE EXCEPTION 'PROFILE REJECTED';
  END IF;

  PERFORM public.accs_lock_tenant_day(p_account_id, p_utc_day);
  PERFORM pg_catalog.set_config('accs.publishing', 'on', true);
  SELECT sealed_card_count, projected_count INTO v_sealed, v_projected
  FROM public.agent_accs_day_counter
  WHERE account_id = p_account_id AND utc_day = p_utc_day
  FOR UPDATE;
  IF NOT FOUND THEN
    v_sealed := 0;
    v_projected := 0;
  END IF;

  IF v_sealed > v_profile.max_cards_per_day THEN
    v_completeness := 'REFUSED_OVER_BUDGET';
    v_class := 'NOT_PUBLISHED';
    v_reason := 'DAY_OVER_CARD_BUDGET';
    v_next := 'STOP_CARD_DAY_SYNOPSIS';
    v_admitted := NULL;
    v_refused := NULL;
    v_omitted := NULL;
  ELSIF v_projected IS DISTINCT FROM v_sealed THEN
    v_completeness := 'AWAITING_PROJECTION';
    v_class := 'NOT_PUBLISHED';
    v_reason := 'PROJECTION_INCOMPLETE';
    v_next := 'AWAIT_CARD_PROJECTION';
    v_admitted := NULL;
    v_refused := NULL;
    v_omitted := NULL;
  ELSE
    SELECT
      COALESCE(MAX(tally) FILTER (WHERE bucket = 'ADMITTED'), 0),
      COALESCE(MAX(tally) FILTER (WHERE bucket = 'REFUSED'), 0),
      COALESCE(MAX(tally) FILTER (WHERE bucket = 'OMITTED'), 0)
    INTO v_admitted, v_refused, v_omitted
    FROM public.agent_accs_day_column
    WHERE account_id = p_account_id AND utc_day = p_utc_day;
    IF v_admitted + v_refused + v_omitted IS DISTINCT FROM v_sealed THEN
      RAISE EXCEPTION 'SYNOPSIS DRIFT REJECTED';
    END IF;
    v_completeness := 'COMPLETE';
    v_class := 'PUBLISHED';
    v_reason := 'SEALED_CARDS_TALLIED';
    v_next := 'READ_CARD_DAY_SYNOPSIS';
  END IF;

  v_digest := public.accs_synopsis_digest(
    p_account_id, p_utc_day, p_profile_id, p_profile_version,
    v_completeness, v_admitted, v_refused, v_omitted, v_sealed
  );

  SELECT * INTO v_existing
  FROM public.agent_accs_synopsis
  WHERE account_id = p_account_id AND utc_day = p_utc_day
  FOR UPDATE;
  v_found := FOUND;
  IF v_found AND (
    v_existing.profile_id IS DISTINCT FROM p_profile_id
    OR v_existing.profile_version IS DISTINCT FROM p_profile_version
  ) THEN
    RAISE EXCEPTION 'SYNOPSIS PROFILE REJECTED';
  END IF;
  IF v_found AND v_existing.completeness = 'COMPLETE' AND v_existing.digest IS DISTINCT FROM v_digest THEN
    RAISE EXCEPTION 'SYNOPSIS DRIFT REJECTED';
  END IF;
  IF v_found AND v_existing.digest = v_digest THEN
    PERFORM pg_catalog.set_config('accs.publishing', 'off', true);
    RETURN v_existing.digest;
  END IF;

  IF v_found THEN
    UPDATE public.agent_accs_synopsis
    SET
      admitted_tally = v_admitted,
      refused_tally = v_refused,
      omitted_tally = v_omitted,
      sealed_card_count = v_sealed,
      projected_count = v_projected,
      max_cards_per_day = v_profile.max_cards_per_day,
      completeness = v_completeness,
      synopsis_class = v_class,
      synopsis_reason = v_reason,
      trusted_next_action = v_next,
      digest = v_digest,
      published_at = pg_catalog.clock_timestamp()
    WHERE account_id = p_account_id AND utc_day = p_utc_day;
  ELSE
    INSERT INTO public.agent_accs_synopsis (
      account_id, utc_day, synopsis_id, profile_id, profile_version,
      admitted_tally, refused_tally, omitted_tally, sealed_card_count,
      projected_count, max_cards_per_day, completeness, synopsis_class,
      synopsis_reason, trusted_next_action, body_visibility, access_path,
      metadata_trust, inlines_fact_body, executes_tool, opens_nested_expiry,
      packet_scan_used, second_reader_granted, synopsis_steward_a,
      synopsis_steward_b, digest, published_at
    ) VALUES (
      p_account_id, p_utc_day, p_synopsis_id, p_profile_id, p_profile_version,
      v_admitted, v_refused, v_omitted, v_sealed, v_projected,
      v_profile.max_cards_per_day, v_completeness, v_class, v_reason, v_next,
      'OMITTED', 'COLUMN_PRUNE', 'UNTRUSTED_METADATA', FALSE, FALSE, FALSE,
      FALSE, FALSE, v_profile.synopsis_steward_a, v_profile.synopsis_steward_b,
      v_digest, pg_catalog.clock_timestamp()
    );
  END IF;
  v_entity := p_utc_day::TEXT || '|' || v_completeness::TEXT || '|' || v_digest;
  PERFORM pg_catalog.set_config(
    'accs.audit_ticket',
    public.accs_audit_ticket(p_account_id, p_utc_day, 'SYNOPSIS_PUBLISHED', v_entity),
    true
  );
  PERFORM public.accs_append_audit(
    p_account_id, p_utc_day, 'SYNOPSIS_PUBLISHED', v_entity
  );
  PERFORM pg_catalog.set_config('accs.publishing', 'off', true);
  RETURN v_digest;
END;
$$;

CREATE FUNCTION read_agent_accs_rollup(
  p_account_id BIGINT,
  p_utc_day DATE
) RETURNS TABLE (bucket accs_bucket, tally BIGINT)
LANGUAGE plpgsql
SET search_path = pg_catalog, public
SET enable_seqscan = off
SET enable_indexscan = on
SET enable_bitmapscan = on
SET enable_indexonlyscan = on
SET random_page_cost = 4
SET cpu_operator_cost = 0.0025
SET cpu_index_tuple_cost = 0.005
SET cpu_tuple_cost = 0.01
AS $$
DECLARE
  v_row public.agent_accs_synopsis%ROWTYPE;
BEGIN
  PERFORM public.accs_require_tenant(p_account_id);
  SELECT * INTO v_row
  FROM public.agent_accs_synopsis
  WHERE account_id = p_account_id AND utc_day = p_utc_day;
  IF NOT FOUND OR v_row.completeness <> 'COMPLETE' THEN
    RETURN;
  END IF;
  bucket := 'ADMITTED';
  tally := v_row.admitted_tally;
  RETURN NEXT;
  bucket := 'REFUSED';
  tally := v_row.refused_tally;
  RETURN NEXT;
  bucket := 'OMITTED';
  tally := v_row.omitted_tally;
  RETURN NEXT;
END;
$$;

CREATE FUNCTION reject_agent_accs_board_scan(
  p_account_id BIGINT,
  p_board_row_estimate BIGINT,
  p_has_account BOOLEAN,
  p_has_day BOOLEAN
) RETURNS TEXT
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM public.accs_require_tenant(p_account_id);
  IF p_has_account IS DISTINCT FROM TRUE
     OR p_has_day IS DISTINCT FROM TRUE
     OR p_board_row_estimate IS NULL
     OR p_board_row_estimate < 0
     OR p_board_row_estimate >= 1000000 THEN
    PERFORM pg_catalog.set_config('accs.rejecting', 'on', true);
    INSERT INTO public.agent_accs_scan_rejection (
      account_id, rejection_id, board_row_estimate, reason, created_at
    ) VALUES (
      p_account_id, pg_catalog.gen_random_uuid(), p_board_row_estimate,
      'FULL SCAN REJECTED', pg_catalog.clock_timestamp()
    );
    PERFORM pg_catalog.set_config('accs.rejecting', 'off', true);
    RETURN 'FULL SCAN REJECTED';
  END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION reject_agent_accs_second_reader(
  p_account_id BIGINT,
  p_requested_reader_principal_id TEXT
) RETURNS TEXT
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  PERFORM public.accs_require_tenant(p_account_id);
  PERFORM pg_catalog.set_config('accs.rejecting', 'on', true);
  INSERT INTO public.agent_accs_second_reader_rejection (
    account_id, rejection_id, requested_reader_principal_id, reason, created_at
  ) VALUES (
    p_account_id, pg_catalog.gen_random_uuid(), p_requested_reader_principal_id,
    'SECOND READER REJECTED', pg_catalog.clock_timestamp()
  );
  PERFORM pg_catalog.set_config('accs.rejecting', 'off', true);
  RETURN 'SECOND READER REJECTED';
END;
$$;

CREATE FUNCTION protect_agent_accs_rejection()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' OR TG_OP = 'UPDATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'REJECTION IMMUTABLE';
  END IF;
  IF pg_catalog.current_setting('accs.rejecting', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'REJECTION REJECTED';
  END IF;
  IF NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_agent_accs_scan_rejection_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_scan_rejection
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_rejection();

CREATE TRIGGER protect_agent_accs_scan_rejection_statement
  BEFORE TRUNCATE ON agent_accs_scan_rejection
  FOR EACH STATEMENT EXECUTE FUNCTION protect_agent_accs_rejection();

CREATE TRIGGER protect_agent_accs_second_reader_rejection_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_second_reader_rejection
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_rejection();

CREATE TRIGGER protect_agent_accs_second_reader_rejection_statement
  BEFORE TRUNCATE ON agent_accs_second_reader_rejection
  FOR EACH STATEMENT EXECUTE FUNCTION protect_agent_accs_rejection();

CREATE FUNCTION protect_agent_accs_authorization_evidence()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'INSERT'
     AND NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF TG_OP = 'UPDATE'
     AND (
       OLD.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT
       OR NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT
     ) THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.principal_id IS DISTINCT FROM NEW.principal_id THEN
    RAISE EXCEPTION 'EVIDENCE IMMUTABLE';
  END IF;
  IF TG_OP = 'DELETE'
     OR (
       TG_OP = 'UPDATE'
       AND (
         OLD.account_id IS DISTINCT FROM NEW.account_id
         OR OLD.evidence_id IS DISTINCT FROM NEW.evidence_id
       )
     ) THEN
    PERFORM pg_catalog.set_config('enable_seqscan', 'off', true);
    PERFORM pg_catalog.set_config('enable_indexscan', 'on', true);
    PERFORM pg_catalog.set_config('enable_bitmapscan', 'on', true);
    PERFORM pg_catalog.set_config('enable_indexonlyscan', 'on', true);
    PERFORM pg_catalog.set_config('random_page_cost', '4', true);
    PERFORM pg_catalog.set_config('cpu_operator_cost', '0.0025', true);
    PERFORM pg_catalog.set_config('cpu_index_tuple_cost', '0.005', true);
    PERFORM pg_catalog.set_config('cpu_tuple_cost', '0.01', true);
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_agent_accs_authorization_evidence_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_authorization_evidence
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_authorization_evidence();

CREATE FUNCTION protect_agent_accs_procedure()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'INSERT'
     AND NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF TG_OP = 'UPDATE'
     AND (
       OLD.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT
       OR NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT
     ) THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  IF TG_OP = 'TRUNCATE' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'PROCEDURE IMMUTABLE';
  END IF;
  IF TG_OP = 'UPDATE' AND (
    OLD.account_id IS DISTINCT FROM NEW.account_id
    OR OLD.procedure_ref IS DISTINCT FROM NEW.procedure_ref
    OR OLD.procedure_version IS DISTINCT FROM NEW.procedure_version
  ) THEN
    RAISE EXCEPTION 'PROCEDURE IMMUTABLE';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_agent_accs_procedure_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_procedure
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_procedure();

CREATE TRIGGER protect_agent_accs_procedure_statement
  BEFORE TRUNCATE ON agent_accs_procedure
  FOR EACH STATEMENT EXECUTE FUNCTION protect_agent_accs_procedure();

CREATE UNIQUE INDEX agent_accs_card_id_idx ON agent_accs_sealed_card (
  account_id,
  ack_hold_card_id
);
CREATE INDEX agent_accs_session_profile_idx ON agent_accs_session (
  account_id,
  profile_id,
  profile_version
);
CREATE INDEX agent_accs_profile_status_idx ON agent_accs_profile (
  account_id,
  status
);
CREATE INDEX agent_accs_profile_evidence_idx ON agent_accs_profile (
  account_id,
  evidence_id
);
CREATE INDEX agent_accs_ledger_card_idx ON agent_accs_projection_ledger (
  account_id,
  ack_hold_card_id
);
CREATE INDEX agent_accs_audit_day_idx ON agent_accs_audit_event (
  account_id,
  utc_day
);
CREATE INDEX agent_accs_synopsis_class_idx ON agent_accs_synopsis (
  account_id,
  synopsis_class
);
CREATE INDEX agent_accs_scan_reason_idx ON agent_accs_scan_rejection (
  account_id,
  reason
);
CREATE INDEX agent_accs_second_reader_reason_idx ON agent_accs_second_reader_rejection (
  account_id,
  reason
);
CREATE INDEX agent_accs_evidence_principal_idx ON agent_accs_authorization_evidence (
  account_id,
  principal_id
);

DO $rls$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'agent_accs_authorization_evidence',
    'agent_accs_profile',
    'agent_accs_session',
    'agent_accs_sealed_card',
    'agent_accs_projection_ledger',
    'agent_accs_day_column',
    'agent_accs_day_counter',
    'agent_accs_synopsis',
    'agent_accs_audit_event',
    'agent_accs_scan_rejection',
    'agent_accs_second_reader_rejection',
    'agent_accs_procedure'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (account_id = NULLIF(pg_catalog.current_setting(''app.account_id'', true), '''')::BIGINT) WITH CHECK (account_id = NULLIF(pg_catalog.current_setting(''app.account_id'', true), '''')::BIGINT)',
      t
    );
  END LOOP;
END
$rls$;

REVOKE ALL ON FUNCTION pg_advisory_lock(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_advisory_lock(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_advisory_lock_shared(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_advisory_lock_shared(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_advisory_xact_lock(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_advisory_xact_lock(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_advisory_xact_lock_shared(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_advisory_xact_lock_shared(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_try_advisory_lock(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_try_advisory_lock(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_try_advisory_lock_shared(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_try_advisory_lock_shared(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_try_advisory_xact_lock(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_try_advisory_xact_lock(integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_try_advisory_xact_lock_shared(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION pg_try_advisory_xact_lock_shared(integer, integer) FROM PUBLIC;
```

Direct writes that skip the functions still pass through the triggers.
A fact body, a tool flag, a packet scan, a trusted key, or a nested
expiry flag is rejected. A board access path is `FULL SCAN REJECTED`.
A second reader is not a column on the ledger, the columnar segment,
or the synopsis. The ledger key is the fold identity, not a grant.

## 9. Open API GraphQL contract

Every operation takes `accountId`. Resolvers set `app.account_id` from
the authenticated session, then pass that same account into SQL.
The agent does not choose the tenant setting. `admittedCountCardRollup`
is the `COMPLETE` synopsis only. It is not a board aggregate.
`rejectAdmittedCountSecondReader` has no success arm that grants a
reader.

```graphql
scalar Date

enum AccsBucket {
  ADMITTED
  REFUSED
  OMITTED
}

enum AccsCompleteness {
  COMPLETE
  REFUSED_OVER_BUDGET
  AWAITING_PROJECTION
}

enum AccsSynopsisClass {
  PUBLISHED
  NOT_PUBLISHED
}

enum AccsSynopsisNext {
  READ_CARD_DAY_SYNOPSIS
  STOP_CARD_DAY_SYNOPSIS
  AWAIT_CARD_PROJECTION
}

enum AccsRejectionReason {
  FULL_SCAN_REJECTED
  SECOND_READER_REJECTED
}

type AdmittedCountCardSynopsis {
  accountId: ID!
  utcDay: Date!
  admittedTally: Int
  refusedTally: Int
  omittedTally: Int
  completeness: AccsCompleteness!
  synopsisClass: AccsSynopsisClass!
  nextAction: AccsSynopsisNext!
  bodyVisibility: String!
  secondReaderGranted: Boolean!
  digest: String!
}

type AdmittedCountCardRollupBucket {
  accountId: ID!
  utcDay: Date!
  bucket: AccsBucket!
  tally: Int!
}

type AdmittedCountCardProjection {
  accountId: ID!
  utcDay: Date!
  consumerPrincipalId: ID!
  bucket: AccsBucket!
}

type AdmittedCountCardSynopsisAudit {
  accountId: ID!
  seq: Int!
  digest: String!
  eventKind: String!
}

type AccsRejection {
  accountId: ID!
  reason: AccsRejectionReason!
}

type Query {
  admittedCountCardSynopsis(accountId: ID!, utcDay: Date!): AdmittedCountCardSynopsis
  admittedCountCardRollup(accountId: ID!, utcDay: Date!): [AdmittedCountCardRollupBucket!]!
  admittedCountCardProjection(
    accountId: ID!
    utcDay: Date!
    consumerPrincipalId: ID!
  ): AdmittedCountCardProjection
  admittedCountCardSynopsisAudit(accountId: ID!, seq: Int!): AdmittedCountCardSynopsisAudit
}

type Mutation {
  projectAdmittedCountCard(
    accountId: ID!
    sessionId: ID!
    utcDay: Date!
    consumerPrincipalId: ID!
  ): AdmittedCountCardProjection!
  publishAdmittedCountCardSynopsis(accountId: ID!, utcDay: Date!): AdmittedCountCardSynopsis!
  rejectAdmittedCountBoardScan(accountId: ID!, boardRowEstimate: Int!): AccsRejection
  rejectAdmittedCountSecondReader(
    accountId: ID!
    requestedReaderPrincipalId: ID!
  ): AccsRejection!
  approveAdmittedCountCardSynopsisProfile(
    accountId: ID!
    profileId: ID!
    profileVersion: Int!
    definitionHash: String!
  ): Boolean!
  openAdmittedCountCardSynopsisSession(
    accountId: ID!
    sessionId: ID!
    profileId: ID!
    profileVersion: Int!
  ): Boolean!
}
```

## 10. Procedural memory

Approval stores one procedural memory row. The ref is
`procedure:fold-admitted-count-card-day`. The instruction text tells
the agent the fold order: point-look up one card, choose one bucket,
publish from the columnar tallies, and stop. `engine_executes_instruction`
is false. The SQL functions are the deterministic implementation. The
engine does not eval the instruction text, and an agent cannot change
the bucket rules by editing that sentence. A new instruction is a new
profile version that stays `DRAFT` until the definition hash is
approved.

The row approval stored stays on that key. Delete, truncate, and a
change of `procedure_ref` or `procedure_version` are `PROCEDURE
IMMUTABLE`. A change of `account_id` is `TENANT SCOPE REJECTED`
before that check. Editing the instruction text or its digest does
not change a bucket. The engine still does not eval the sentence. An
insert whose `account_id` disagrees with `app.account_id` is `TENANT
SCOPE REJECTED` before that immutability check. An update whose old
or new `account_id` disagrees with `app.account_id` is `TENANT SCOPE
REJECTED` before that same check. The check is the session setting.
It does not read a profile, a card, or a board. A rewritten
instruction, a digest change, a `created_at` touch, and a move onto
the session account return that error. A key change on that foreign
row returns `TENANT SCOPE REJECTED`, not `PROCEDURE IMMUTABLE`. A
same-tenant insert still commits, including a later
`procedure_version`. Editing the instruction text or its digest still
commits. A same-tenant `created_at` touch still commits.

The upstream hold next action `HOLD_ACKNOWLEDGED_RECEIPT` is not
stored as an instruction here. This plane does not replay it.

## 11. Semantic retrieval and HNSW compatibility

Profile discovery can use pgvector. The embedding stores a fixed tag
vector for the synopsis profile, not a fact body and not a card. The
reference width is 4 so the contract runs without a model call.
Production partitions may use the model width. Queries filter
`account_id` before any topK. A global ANN index would mix tenants.
The reference schema does not build an HNSW index. HNSW, when added
later, is one index per account partition.

```sql
CREATE TABLE agent_accs_profile_embedding (
  account_id BIGINT NOT NULL,
  profile_id UUID NOT NULL,
  profile_version INTEGER NOT NULL,
  embedding_model TEXT NOT NULL,
  embedding_dims INTEGER NOT NULL,
  embedding vector(4) NOT NULL,
  definition_hash TEXT NOT NULL,
  source_watermark TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (account_id, profile_id, profile_version),
  FOREIGN KEY (account_id, profile_id, profile_version)
    REFERENCES agent_accs_profile (account_id, profile_id, profile_version),
  CHECK (embedding_model = 'reference-synopsis-tags-v1'),
  CHECK (embedding_dims = 4),
  CHECK (char_length(definition_hash) = 32),
  CHECK (source_watermark = 'ack-hold-card-seal')
);

ALTER TABLE agent_accs_profile_embedding ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_accs_profile_embedding FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON agent_accs_profile_embedding
  USING (account_id = NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT)
  WITH CHECK (account_id = NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT);

CREATE FUNCTION protect_agent_accs_profile_embedding()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
SET enable_seqscan = off
SET enable_indexscan = on
SET enable_bitmapscan = on
SET enable_indexonlyscan = on
SET random_page_cost = 4
SET cpu_operator_cost = 0.0025
SET cpu_index_tuple_cost = 0.005
SET cpu_tuple_cost = 0.01
AS $$
DECLARE
  v_hash TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT THEN
      RAISE EXCEPTION 'TENANT SCOPE REJECTED';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT
     OR (
       TG_OP = 'UPDATE'
       AND OLD.account_id IS DISTINCT FROM NULLIF(pg_catalog.current_setting('app.account_id', true), '')::BIGINT
     ) THEN
    RAISE EXCEPTION 'TENANT SCOPE REJECTED';
  END IF;
  SELECT definition_hash INTO v_hash
  FROM public.agent_accs_profile
  WHERE account_id = NEW.account_id
    AND profile_id = NEW.profile_id
    AND profile_version = NEW.profile_version;
  IF NOT FOUND OR v_hash IS DISTINCT FROM NEW.definition_hash THEN
    RAISE EXCEPTION 'DEFINITION HASH REJECTED';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_agent_accs_profile_embedding_row
  BEFORE INSERT OR UPDATE OR DELETE ON agent_accs_profile_embedding
  FOR EACH ROW EXECUTE FUNCTION protect_agent_accs_profile_embedding();

CREATE TRIGGER zz_pin_agent_accs_profile_embedding_fk
  BEFORE INSERT OR UPDATE ON agent_accs_profile_embedding
  FOR EACH ROW EXECUTE FUNCTION accs_pin_point_lookup();
```

An embedding hit returns a profile id. The caller still opens a
session and projects one card at a time. Discovery never writes
`agent_accs_day_column`. The stored `definition_hash` is the cited
profile's hash, not a second definition. Insert and update read that
profile by `(account_id, profile_id, profile_version)` and raise
`DEFINITION HASH REJECTED` when the hashes differ. That read is the
primary key. It does not scan a board and it does not count cards.
`zz_pin_agent_accs_profile_embedding_fk` then pins the foreign-key
check that follows, so an overflowed `random_page_cost` does not walk
`agent_accs_profile_evidence_idx` by `account_id` alone.
A hit therefore returns a profile id with the hash approval already
accepted. The tag vector can still change. Deleting the row removes
the hit. It does not store a rejected hash. An insert, update, or
delete whose account disagrees with `app.account_id` is `TENANT SCOPE
REJECTED` before that profile read. On update the old account is
compared too, so the row cannot move onto the session account. The
check is the session setting. It does not read a card or a board. A
neighbor vector, a planted vector, and a missing profile return that
same error. A same-tenant tag-vector change still commits. A delete of
the session account's own row still removes the hit. Truncate still
commits. An update that moves the embedding onto another profile of
the same account still commits when the hash matches that profile.

## 12. Agent perception

The perception card is the only payload an LLM should see for this
plane:

- `account_id` and `utc_day`
- `admitted_tally`, `refused_tally`, `omitted_tally` (null unless the
  synopsis is `COMPLETE`)
- `completeness`, `synopsis_class`, `trusted_next_action`
- `body_visibility = OMITTED`
- `second_reader_granted = false`
- semantic tags `plane:admitted-count-card-synopsis`,
  `grain:account-day`, `tallies:admitted-refused-omitted`
- procedural memory ref `procedure:fold-admitted-count-card-day`
- `metadata_trust = UNTRUSTED_METADATA`

The card does not include a consumer list, a reader principal, a fact
body, the upstream observation triple, or the unprojected card count.
A late card written against a temporary synopsis is not a card on the
published day. The tallies stay the ones stored for that account and
day. A temporary synopsis whose columns sit in a different order is
not the rollup. The admitted tally the agent reads is the stored
admitted tally. A schema placed ahead of `pg_catalog` is not the
session account. A schema that supplies its own `=` is not that
account either. A session `DateStyle` is not a different day and not
a different digest. A 32-bit hash shared with another account's day
is not that account's lock. A session that turns index scans off, or
that prices a sequential page at zero, is not a different tally.
A session that prices a random page or an operator at the top of the
real range is not a different tally either. A session that prices an
index tuple or a heap tuple at the top of the real range is not a
different tally either. Projection still reads
one sealed card by primary key. The rollup for another account stays `TENANT SCOPE
REJECTED`. The rollup for this account stays the stored admitted,
refused, and omitted tallies. An evidence row another account tried
to plant is not a principal the agent can read.
A tag is not an authorization decision. Operators may read that gap
from `agent_accs_day_counter` by primary key. The perception card
must not copy it into a tally. The profile id behind that card is the
approved row that account stored. A draft another account tried to
plant is not a profile id the agent can read. A deleted uncited draft
is the absence of that profile id. The child checks do not hand the
agent a neighbor session or a neighbor embedding. The insert check is the
session setting. It does not read a card or a board. The session
budget behind a projection is the budget that account opened. A
budget another account rewrote, a status it sealed, and a session it
planted are not that budget or that session id. A truncate another
account issued is not a missing budget. That check is the
same session setting. It does not read a session, a profile, a card,
or a board.

## 13. ACID and consistency

Card insert, counter bump, and the later projection each run in a
transaction. The projection writes the ledger, the columnar tally, the
counter, the session budget, and the audit event together. A conflict
rolls all five back, so a tally cannot move without a ledger row.
`accs.projecting` is on only for the ledger insert, the tally
increment, and the projected-count increment. The function turns it
off before the session write and the audit append. A following
statement in that transaction is `COLUMN TALLY REJECTED` or
`PROJECTION LEDGER REJECTED`. A ledger insert whose account disagrees
with the session is `TENANT SCOPE REJECTED` before that flag is
checked. A session insert, update, or delete whose account disagrees
with the session is `TENANT SCOPE REJECTED` before the profile
foreign key. The projection function's consumed increment is the
session account, and that update still commits.

Publish holds the tenant-day lock from the counter read through the
synopsis write. Card insert and projection take that lock first. A
card inserted in the publish transaction raises
`SYNOPSIS PUBLISH IN PROGRESS` and rolls back with the publish. The
audit append holds the tenant audit lock only while it writes the next
link, then clears `accs.auditing` before it returns. Project and
publish set `accs.audit_ticket` to `accs_audit_ticket` for that one
link. The append checks the ticket and clears it before the insert.
A following call to `accs_append_audit` is `AUDIT CHAIN REJECTED`.
A following statement cannot insert, update, delete, or truncate that
chain. An audit insert whose account disagrees with the session is
`TENANT SCOPE REJECTED` before that flag is checked and before the
trigger locks or reads the other account's tip. The tenant-day
lock key is one account and one day. `accs_lock_tenant_day` compares
that account with `app.account_id` before it takes the lock. A direct
call for another account, including an account that has no rows, is
`TENANT SCOPE REJECTED`. The check does not read a session, a profile,
a card, or a board. Board reads do not take the lock, and another
account's own session still waits on its own key. The seal check
reads `public.agent_accs_synopsis` by `(account_id, utc_day)`. A
temporary table of that name is not the stored day, so a `COMPLETE`
day still raises `SYNOPSIS ALREADY SEALED`. The day fold reads
`public.agent_accs_profile`, `public.agent_accs_day_counter`, and
`public.agent_accs_day_column` by those primary keys. A temporary
counter cannot publish a tally the stored counter does not hold.
Writers of that
tenant-day wait so a `COMPLETE` tally cannot tear. That wait is the consistency
side of the trade. The consistency choice is closed-day stability.
`COMPLETE` does not move. Callers that still expect cards leave the
synopsis in `AWAITING_PROJECTION`. That is a fresher answer withheld on purpose,
so two agents cannot observe different tallies for a day that was
already published. The row store that serves board writes is not
waiting on this publish, which is the availability side of the same
trade. The 99.99% target applies to that row path. Synopsis lag is
visible as `AWAITING_PROJECTION` rather than as a timeout on a
neighbor's board query.

## 14. Guardrails and neighbor protection

- Tenant scope: `accs_require_tenant` compares the argument with
  `app.account_id`. A mismatch raises `TENANT SCOPE REJECTED` before
  any read of another tenant's cards. A direct sealed-card insert does
  the same comparison before it locks the day or reads a synopsis, so
  a neighbor's `COMPLETE` day and an empty day return the same error.
  A direct synopsis insert or update does the same comparison before it
  reads an approved profile, a day counter, or a columnar tally. A
  neighbor's true fold, a forged tally, and a missing profile return
  `TENANT SCOPE REJECTED`. A day-counter insert or update does the same
  comparison before it checks `accs.sealing` or `accs.projecting`. A
  neighbor counter and a missing day return `TENANT SCOPE REJECTED`.
  A columnar insert or update does the same comparison before it checks
  `accs.projecting`. On update it compares the old account and the new
  account. A neighbor tally and a missing day return `TENANT SCOPE
  REJECTED`. A same-tenant update can still move the bucket or the day
  while adding 1. Delete and truncate stay `COLUMN TALLY REJECTED`.
  A projection-ledger insert does the same comparison before it checks
  `accs.projecting`. A neighbor card and a missing card return `TENANT
  SCOPE REJECTED`. Update, delete, and truncate stay `PROJECTION LEDGER
  IMMUTABLE`. A hand-set `accs.projecting` insert for the session
  account still commits.
  An audit insert does the same comparison before it checks
  `accs.auditing`, locks the chain, or reads the tip. A well-formed
  link, a malformed digest, and a missing account return `TENANT SCOPE
  REJECTED`. Update, delete, and truncate stay `AUDIT CHAIN IMMUTABLE`.
  A hand-set `accs.auditing` insert for the session account still
  commits when the link is well-formed.
  An embedding insert, update, or delete does the same comparison
  before it reads the cited profile. On update it compares the old
  account and the new account. A neighbor vector, a planted vector,
  and a missing profile return `TENANT SCOPE REJECTED`. A same-tenant
  tag-vector change still commits. A delete of the session account's
  own row still removes the hit. Truncate still commits. The profile
  key can still move when the hash matches that profile.
  An evidence insert does the same comparison before it compares
  `principal_id`. An evidence update compares the old account and the
  new account before that same principal check. A planted principal, a
  neighbor digest, a `created_at` touch, a move onto the session
  account, and a missing account return `TENANT SCOPE REJECTED`. A
  same-tenant insert still commits, including a second row that
  repeats `principal_id`. A same-tenant principal rewrite stays
  `EVIDENCE IMMUTABLE`. A same-tenant digest edit still commits. A
  same-tenant `created_at` touch still commits. A delete of the
  session account's own uncited row still removes it. That delete,
  and a change of `evidence_id`, checks
  `agent_accs_profile_evidence_idx` for a citing profile. The index
  condition is `account_id` and `evidence_id`. It does not walk the
  profile primary key and it does not walk
  `agent_accs_profile_status_idx`. With `random_page_cost`,
  `cpu_operator_cost`, `cpu_tuple_cost`, or `cpu_index_tuple_cost` at
  `1.79769e+308` and sequential scans left on, the protect trigger's
  `set_config` pins keep that check on the evidence index. A digest
  edit does not pin. Truncate still raises `APPROVED PROFILE
  IMMUTABLE`.
  A procedure insert does the same comparison before it checks delete,
  truncate, or a key change. A procedure update compares the old
  account and the new account before that same check. A planted
  instruction, a rewritten instruction, a digest change, a
  `created_at` touch, a move onto the session account, and a missing
  account return `TENANT SCOPE REJECTED`. A key change on that foreign
  row returns `TENANT SCOPE REJECTED`, not `PROCEDURE IMMUTABLE`. A
  same-tenant insert still commits, including a later
  `procedure_version`. Editing the instruction text or its digest
  still commits. A same-tenant `created_at` touch still commits.
  Delete, truncate, and a same-tenant change of `procedure_ref` or
  `procedure_version` stay `PROCEDURE IMMUTABLE`. The engine does not
  eval the instruction text.
  A profile insert does the same comparison before it checks that the
  row starts `DRAFT`. A planted draft and a missing account return
  `TENANT SCOPE REJECTED`. A non-`DRAFT` insert for another account
  returns `TENANT SCOPE REJECTED`, not `PROFILE MUST START DRAFT`. A
  same-tenant insert still commits when the row starts `DRAFT`. A
  same-tenant insert that is already `APPROVED` stays `PROFILE MUST
  START DRAFT`. A same-tenant direct `DRAFT` to `APPROVED` update
  still commits. Delete of a draft on the session account still
  removes it. That delete pins the session and embedding foreign-key
  checks onto `agent_accs_session_profile_idx` and
  `agent_accs_profile_embedding_pkey`. Truncate stays `APPROVED PROFILE IMMUTABLE`. The check
  is the session setting. It does not read a profile, a card, or a
  board. A profile update compares the old account before the status
  transition. A neighbor-authored draft approval, an `approved_at`
  touch, a `created_at` touch, a revoke, and a missing account return
  `TENANT SCOPE REJECTED`. A key change on that foreign row returns
  `TENANT SCOPE REJECTED`, not `APPROVED PROFILE IMMUTABLE`. A
  `DRAFT` to `APPROVED` update whose new account disagrees with the
  session returns `TENANT SCOPE REJECTED` on that transition only. An
  account move of the session account's approved profile stays
  `APPROVED PROFILE IMMUTABLE`. A same-tenant `approved_at` touch, a
  same-tenant `created_at` touch, and a same-tenant revoke still
  commit. Delete of another account's approved profile stays
  `APPROVED PROFILE IMMUTABLE`.
  A session insert, update, or delete does the same comparison before
  the profile foreign key. On update it compares the old account and
  the new account. A budget rewrite, a status change, a `created_at`
  touch, a planted session, a missing account, and a delete return
  `TENANT SCOPE REJECTED`. A key change on that foreign row returns
  `TENANT SCOPE REJECTED`, not the profile foreign key. A same-tenant
  budget reset or widen still commits. A same-tenant status change
  still commits. A same-tenant `created_at` touch still commits. A
  same-tenant `opened_by` edit still commits. A same-tenant
  `session_id` rekey still commits. A same-tenant insert still
  commits. A same-tenant delete still removes the row. `TRUNCATE`
  returns `TENANT SCOPE REJECTED` before any row is removed. The
  statement names no account. Projection still adds one consumed unit
  on the session account. The check is the session setting. It does
  not read a session, a profile, a card, or a board.
- Session projection budget: one unit per new card. The unit cap is
  below 1,000,000.
- Day card budget: a day over the cap is `DAY OVER CARD BUDGET` on
  project and `REFUSED_OVER_BUDGET` on publish. Tallies stay null.
- Board gate: `reject_agent_accs_board_scan` records `FULL SCAN REJECTED`
  and returns that reason when the account key or the day key is
  missing, or when the estimate is null, negative, or at least
  1,000,000. It does not start a scan. A missing estimate is stored
  as null on that rejection row. A finite estimate from 0 through
  999,999 with both keys returns null and still does not scan.
- Second reader: `reject_agent_accs_second_reader` records the attempt
  and returns `SECOND READER REJECTED`. There is no grant function.
- Rejection trace: the alert count is the trace. Purging it would let
  an agent treat a refused scan as if it had never been asked. Update,
  delete, and truncate of `agent_accs_scan_rejection` and
  `agent_accs_second_reader_rejection` raise `REJECTION IMMUTABLE`.
  A direct insert raises `REJECTION REJECTED`. Each reject function
  sets `accs.rejecting` for that one insert and clears it before
  return, so a later statement in the transaction cannot add a row.
  The trigger compares `account_id` with `app.account_id`. It does not
  read the card table, the ledger, or a board. A caller who sets
  `accs.rejecting` by hand can still insert one row for the current
  tenant. That is the same boundary as a hand-set `accs.auditing`
  flag. Do not add a ticket for it.
- Recursive expansion is not representable. The SQL has no recursive
  common table expression and no join.
- Tool execution, fact bodies, packet scans, trusted enrollment, and
  nested expiry are rejected at the card boundary.
- Advisory lock on audit append serializes one tenant's hash chain
  without locking another tenant's rows. The audit trigger takes that
  same one-integer lock before it reads the tip. The call is
  `accs_lock_audit_chain`. It compares the account with `app.account_id`
  before the lock. A direct catalog call is not granted to a non-owner.
- Tenant-day lock: `accs_lock_tenant_day` serializes card insert,
  projection, and publish for one `(account_id, utc_day)`. The two
  integers are the high and low 32 bits of a 64-bit hash of
  `account_id|utc_day`. The audit chain keeps the one-integer lock.
  A 32-bit `hashtext` of that string is not the lock. Account 101 on
  2032-12-22 and account 303 on 2024-03-09 share that 32-bit hash and
  do not share this key. The function compares the account with
  `app.account_id` before the lock. A mismatch, including a missing
  account, is `TENANT SCOPE REJECTED`. It does not read a session, a
  profile, a card, or a board. Another account's own session waits on
  its own key. A same-tenant direct call still waits on that key. A
  non-owner call to `pg_advisory_lock`, `pg_advisory_xact_lock`, or their
  shared and try forms is permission denied, for the day key and for
  the audit-chain key. That denial takes neither lock.
- Stored day, not a temporary name: card insert, synopsis write,
  audit append, projection, and the embedding hash read `public`
  relations. A temporary table with the same name is not the stored
  row. A `COMPLETE` day stays `SYNOPSIS ALREADY SEALED`. A fold that
  does not match the stored counter is `SYNOPSIS DRIFT REJECTED`. An
  embedding hash the stored profile does not have is `DEFINITION HASH
  REJECTED`. An audit link that does not extend the stored tip is
  `AUDIT CHAIN REJECTED`. Each read is a primary key. It does not
  scan a board. Rollup, publish, project, approve, and session open
  name `public` row types. A temporary table with the same columns in
  a different order does not move `max_cards_per_day` into the admitted
  tally. The rollup still returns the stored three tallies. That read
  is one primary key. It does not scan a board. A session that turns
  index scans off, or that sets `seq_page_cost` to zero, would
  otherwise plan that primary-key read as a sequential scan of
  `agent_accs_sealed_card`. A session that sets `random_page_cost` or
  `cpu_operator_cost` to the top of the real range keeps index scans
  on and still leaves the primary key: those costs become non-finite,
  and the planner uses `agent_accs_card_id_idx`, whose condition is
  only `account_id`. That walk still visits every sealed card for the
  account. The functions that read a stored row set `enable_seqscan`
  off, turn index scans back on, and pin `random_page_cost` to 4,
  `cpu_operator_cost` to 0.0025, `cpu_index_tuple_cost` to 0.005, and
  `cpu_tuple_cost` to 0.01 for that call. On 200 sealed cards, either
  tuple cost at `1.79769e+308` still plans `agent_accs_card_id_idx`
  by `account_id` only. Pinning one of those tuple costs does not keep
  the primary key while the other stays at the top of the real range.
  The tradeoff is planner flexibility against neighbor latency: the
  session cannot retune that lookup, and the call does not walk a
  board while it holds the tenant-day lock. The tallies stay the
  stored tallies.

## 15. Performance check for boards with 1M+ rows

`FULL SCAN REJECTED` is the planned outcome for an unscoped board walk,
a missing estimate, a negative estimate, or an estimate of 1,000,000
rows or more. Publish and rollup read
`agent_accs_synopsis` and `agent_accs_day_counter` by
`(account_id, utc_day)`. The columnar segment primary key is
`(account_id, utc_day, bucket)`, so a complete day touches at most
three tally rows. Projection reads one sealed card by
`(account_id, utc_day, consumer_principal_id)`. On a board of 20,000
sealed cards, turning index scans off plans the lookup as a sequential
scan, and so does setting `seq_page_cost` to zero while index scans
stay available. Either plan walks every sealed card. At 1,000,000
rows it walks the board while the tenant-day lock is held.
`project_agent_accs_card` and the other functions that read a stored
row set `enable_seqscan` off and set `enable_indexscan`,
`enable_bitmapscan`, and `enable_indexonlyscan` on for the call. They
also pin `random_page_cost` to 4, `cpu_operator_cost` to 0.0025,
`cpu_index_tuple_cost` to 0.005, and `cpu_tuple_cost` to 0.01.
On four sealed cards, `random_page_cost` or `cpu_operator_cost` at
`1.79769e+308` plans an index scan of `agent_accs_card_id_idx` with
`Index Cond: (account_id = 101)` and removes the other three rows in
the filter. On 200 sealed cards, `cpu_index_tuple_cost` or
`cpu_tuple_cost` at `1.79769e+308` plans that same account-only index
scan. Pinning only one of those tuple costs still leaves the account
index when the other cost stays at the top of the real range. At
1,000,000 cards for that account it walks the board while the
tenant-day lock is held. With the four costs pinned, the same lookup
is an index scan on `agent_accs_sealed_card_pkey`. The session's
planner flags and costs are restored when the call returns. The tradeoff is plan flexibility
versus neighbor latency: an operator cannot retune this lookup from
the session, and a neighbor's card pages stay out of the scan. The
agent still perceives the stored admitted, refused, and omitted
tallies. A direct projection-ledger insert asks the same primary key
after its protect trigger has returned. Without
`zz_pin_agent_accs_projection_ledger_fk`, `random_page_cost` at
`1.79769e+308` with sequential scans left on reads every sealed card,
including a neighbor's, because that foreign-key check does not apply
row security. The pin keeps that check on
`agent_accs_sealed_card_pkey`. A hand-set `accs.projecting` insert for
the session account still commits. Deleting a draft profile asks
`agent_accs_session` and `agent_accs_profile_embedding` for that
profile key after the immutability check has returned. Without the
eight `set_config` pins on that draft-delete path, `random_page_cost`
at `1.79769e+308` with sequential scans left on reads every session
and every embedding, including a neighbor's, because those
foreign-key checks do not apply row security. The pins keep the
session check on `agent_accs_session_profile_idx` and the embedding
check on `agent_accs_profile_embedding_pkey`. A same-tenant delete of
an uncited draft still removes the row. Deleting an evidence row, or
changing its `evidence_id`, asks `agent_accs_profile` which profiles
cite that key. Without the eight `set_config` pins on that path,
`random_page_cost` at `1.79769e+308` reads every profile, including a
neighbor's, because the foreign-key check does not apply row
security. Disabling sequential scans is not enough: the disabled
sequential scan is still cheaper than the index scan at that page
cost. The pins keep the check on `agent_accs_profile_evidence_idx`.
A same-tenant delete of an uncited evidence row still removes it. A
same-tenant `evidence_id` change of an uncited row still commits.

The card table can grow with consumers. The publish path never walks
it and never issues `COUNT` against it. The tenant-day gate is an
advisory lock on `(account_id, utc_day)`. The key is the high and low
halves of a 64-bit hash of that pair. Building the key does not read
a card or a board. A 32-bit collision does not park one tenant on
another tenant's day. Publish still reads the
counter and at most three tally rows by primary key. The seal check
reads `public.agent_accs_synopsis` by that same key. It does not follow
a temporary relation, so a session-local copy cannot turn the check
into a scan. The counter is
maintained on insert. A tenant that seals more cards than `max_cards_per_day` still
pays one index update per insert, then one point read that refuses the
day. Neighbor board queries do not share that fold. Indexes in this
schema lead with `account_id`. The session tenant check compares
`account_id` with `app.account_id`. `TRUNCATE` is refused before any
row is removed. `accs_lock_tenant_day` does that same comparison
before the advisory lock. It does not read
`agent_accs_session`, a profile, a card, or a board, so it cannot
become a full scan of a 1M-row board. A non-owner cannot call the
advisory-lock catalog functions, so that caller cannot wait on a
neighbor key. `accs_lock_audit_chain` is the same comparison on the
one-integer chain lock. Neither function reads a card or a board.

## 16. Auditability and replay

Every new projection and every synopsis insert or transition appends
`agent_accs_audit_event`. The digest chains to the previous digest for
that `account_id` only. The entity key is the consumer id plus bucket,
or the day plus completeness plus synopsis digest. It is not a fact
body. Replaying `project_agent_accs_card` does not append a second
event. Replaying a `COMPLETE` publish does not append a second event
and does not change the digest. An auditor recomputes
`accs_synopsis_digest` from the synopsis columns and
`accs_audit_digest` from the previous digest, the event kind, the
entity key, and the sequence. The append reads that tip by primary
key `(account_id, seq)`. It does not walk a board. `accs.auditing` is
on only for that insert. Update, delete, and truncate are rejected
even if the flag is on. An insert whose `account_id` disagrees with
`app.account_id` is `TENANT SCOPE REJECTED` before that flag is
checked and before the trigger locks or reads the tip. That
comparison is the session setting. It does not read a card or a
board. A hand-set `accs.auditing` insert for the session account
still commits when the link is well-formed. The neighbor's next
append is genesis for that account, so
`admittedCountCardSynopsisAudit` of sequence 1 is that account's own
event. The append consumes `accs.audit_ticket` before
it writes. A later call without a new ticket, or a later insert in
the same transaction, is `AUDIT CHAIN REJECTED`. A caller who sets
`accs.audit_ticket` by hand can still append one well-formed link.
That is the same boundary as a hand-set `accs.auditing` flag. The
ticket check is a primary-key-sized comparison. It does not walk the
ledger or the card table. A synopsis insert or update whose stored
digest disagrees with `accs_synopsis_digest` of its columns is
`SYNOPSIS DRIFT REJECTED`. That comparison is the digest function. It
does not read the card table. `projected_count` is not an input, so an
awaiting republish can still leave that copy unchanged. The synopsis
primary key and the profile it cites do not move. An update of
`account_id`, `utc_day`, `profile_id`, or `profile_version` is
`SYNOPSIS IMMUTABLE` even when `accs.publishing` is on and the stored
digest is recomputed for the new key. That comparison is the old row
against the new row. It does not read the card table. An insert, or an
update whose digest changes, must match the day fold. The trigger reads
the approved profile by `(account_id, profile_id, profile_version)`, the
day counter by `(account_id, utc_day)`, and, only when that counter is
closed and inside the budget, at most three columnar tallies by the
same account and day. A profile that is missing or not approved is
`PROFILE REJECTED`. A tally, sealed count, projected count, budget, or
completeness that is not that fold is `SYNOPSIS DRIFT REJECTED`. The
check does not read the card table and does not scan a board. Before
those reads, the trigger compares `account_id` with `app.account_id`.
A mismatch is `TENANT SCOPE REJECTED`. A digest-preserving rewrite
does not take those reads. A hand-set `accs.publishing` flag can still
rewrite an `AWAITING` synopsis of the session account when the stored
digest still matches, including `published_at` and the copied
`projected_count`. Do not add another gate for that rewrite.

## 17. Threat and failure analysis

| Failure | Result |
| --- | --- |
| Account argument, or a sealed-card `account_id`, disagrees with the session setting | `TENANT SCOPE REJECTED` |
| Schema placed ahead of `pg_catalog` supplies bigint `=` | the catalog operator still compares the account ids |
| Session `DateStyle` is `German`, `SQL`, or `Postgres` | the ISO day still forms the digest, the audit ticket, and the tenant-day lock |
| Session turns index scans off, or sets `seq_page_cost` to zero | the primary-key read stays an index scan |
| Session sets `random_page_cost` or `cpu_operator_cost` to the top of the real range | the sealed-card read stays on `agent_accs_sealed_card_pkey` |
| Session sets `cpu_index_tuple_cost` or `cpu_tuple_cost` to the top of the real range | the sealed-card read stays on `agent_accs_sealed_card_pkey` |
| Draft profile delete while a page, operator, index-tuple, or heap-tuple cost is at the top of the real range and sequential scans are left on | the session and embedding checks stay on `agent_accs_session_profile_idx` and `agent_accs_profile_embedding_pkey` |
| Card enables a fact body, tool, packet scan, trusted key, or nested expiry | `UNSAFE CARD REJECTED` or `TRUSTED ENROLLMENT REJECTED` |
| Card access path is a board scan | `FULL SCAN REJECTED` |
| Reader or consumer is a synopsis steward | `SECOND READER REJECTED` |
| Explicit second-reader request | row in `agent_accs_second_reader_rejection`, no grant |
| Day cardinality over budget | null tallies, `STOP_CARD_DAY_SYNOPSIS` |
| Direct tally, projected increment, or synopsis write, including one after project returns | `COLUMN TALLY REJECTED` or `SYNOPSIS WRITE REJECTED` |
| Direct day-counter insert or sealed increment | `DAY COUNTER IMMUTABLE` |
| Day-counter insert or update whose account disagrees with the session | `TENANT SCOPE REJECTED` |
| Columnar insert or update whose account disagrees with the session | `TENANT SCOPE REJECTED` |
| Projection-ledger insert whose account disagrees with the session | `TENANT SCOPE REJECTED` |
| Direct audit insert, a call to `accs_append_audit` without a ticket, or an audit insert after the append returns | `AUDIT CHAIN REJECTED` |
| Audit insert whose account disagrees with the session | `TENANT SCOPE REJECTED` |
| Audit update, delete, or truncate | `AUDIT CHAIN IMMUTABLE` |
| Truncate of a sealed card, day counter, columnar tally, ledger, or synopsis | the same immutability error as delete |
| Card insert while publish holds the day | `SYNOPSIS PUBLISH IN PROGRESS` |
| Card inserted after `COMPLETE` | `SYNOPSIS ALREADY SEALED` |
| Temporary table named like the synopsis, the day counter, the profile, or the audit tip | the same error as the stored row |
| Temporary synopsis whose column order differs from the stored row | the rollup still returns the stored tallies |
| Approved budget mutated, including on revoke | `APPROVED PROFILE IMMUTABLE` |
| Approved or revoked profile deleted, truncated, or re-keyed | `APPROVED PROFILE IMMUTABLE` |
| Synopsis digest does not recompute from its columns | `SYNOPSIS DRIFT REJECTED` |
| Synopsis day or profile key moved, including under the publish flag | `SYNOPSIS IMMUTABLE` |
| Synopsis insert or digest-changing update disagrees with the day fold | `SYNOPSIS DRIFT REJECTED` |
| Synopsis digest change cites a profile that is not approved | `PROFILE REJECTED` |
| Synopsis insert or update whose account disagrees with the session | `TENANT SCOPE REJECTED` |
| Board estimate null or negative | `FULL SCAN REJECTED` |
| Direct rejection update, delete, or truncate | `REJECTION IMMUTABLE` |
| Direct rejection insert, or one after the reject function returns | `REJECTION REJECTED` |
| Rejection insert whose account disagrees with the session | `TENANT SCOPE REJECTED` |
| Procedure row deleted, truncated, or re-keyed on the session account | `PROCEDURE IMMUTABLE` |
| Procedure insert whose account disagrees with the session | `TENANT SCOPE REJECTED` |
| Procedure update whose old or new account disagrees with the session | `TENANT SCOPE REJECTED` |
| Profile insert whose account disagrees with the session | `TENANT SCOPE REJECTED` |
| Profile update whose old account disagrees with the session, including a key change, an approved_at touch, a created_at touch, or a revoke | `TENANT SCOPE REJECTED` |
| Draft approval whose new account disagrees with the session | `TENANT SCOPE REJECTED` |
| Approve call whose stored draft was replaced with another hash | `DEFINITION HASH REJECTED` |
| Session insert whose account disagrees with the session | `TENANT SCOPE REJECTED` |
| Session update whose old or new account disagrees with the session, including a budget rewrite, a status change, a created_at touch, or a key change | `TENANT SCOPE REJECTED` |
| Session delete whose account disagrees with the session | `TENANT SCOPE REJECTED` |
| Session truncate | `TENANT SCOPE REJECTED` |
| Tenant-day lock whose account disagrees with the session | `TENANT SCOPE REJECTED` |
| Evidence principal rewritten | `EVIDENCE IMMUTABLE` |
| Evidence insert whose account disagrees with the session | `TENANT SCOPE REJECTED` |
| Evidence update whose old or new account disagrees with the session | `TENANT SCOPE REJECTED` |
| Embedding definition hash differs from the cited profile | `DEFINITION HASH REJECTED` |
| Embedding insert, update, or delete whose account disagrees with the session | `TENANT SCOPE REJECTED` |

A stolen agent prompt cannot widen `app.account_id`. The resolver sets
that value from the credential. The prompt can still ask for a scan.
The scan function refuses it and leaves a tenant-scoped rejection row.

## 18. Observability and SLOs

Count `AWAITING_PROJECTION` days, `REFUSED_OVER_BUDGET` days, scan
rejections, and second-reader rejections per `account_id`. Alert on
those counts. A direct delete does not lower them. Do not alert by
running a board scan, and do not alert
on a wall-clock age of an awaiting row. `published_at` on an
`AWAITING_PROJECTION` row is the time publish was attempted, not how
far the fold is behind. Awaiting freshness is the integer unprojected
card count, `sealed_card_count - projected_count`, on
`agent_accs_day_counter`, read by primary key `(account_id, utc_day)`.
That gap is stable under replay. It is the operator watermark already
stored on the counter. It is not an agent field.
`admittedCountCardSynopsis` does not expose `projectedCount`,
`sealedCardCount`, or the unprojected card count. The synopsis row
copies `projected_count` only when the digest changes, so a later
projection that leaves the day awaiting does not move that copy.
Operators read the counter. The sealed increment is the card-insert
trigger, and it adds one. A direct insert or a direct change of
`sealed_card_count` is `DAY COUNTER IMMUTABLE` when the row's account
is the session account. An insert or update whose `account_id`
disagrees with `app.account_id` is `TENANT SCOPE REJECTED` before the
trigger checks `accs.sealing` or `accs.projecting`. That comparison
does not read a card or a board. A hand-set `accs.sealing` insert for
the session account still commits. Delete and truncate stay
`DAY COUNTER IMMUTABLE`. A columnar insert or update whose old or new
`account_id` disagrees with `app.account_id` is `TENANT SCOPE REJECTED`
before the trigger checks `accs.projecting`. That comparison does not
read a card or a board. A hand-set `accs.projecting` insert for the
session account still commits. A same-tenant update can still move the
bucket or the day while adding 1. Delete and truncate stay
`COLUMN TALLY REJECTED`. A projection-ledger insert whose
`account_id` disagrees with `app.account_id` is `TENANT SCOPE REJECTED`
before the trigger checks `accs.projecting`. That comparison does not
read a card or a board. A hand-set `accs.projecting` insert for the
session account still commits. Update, delete, and truncate stay
`PROJECTION LEDGER IMMUTABLE`. An audit insert whose `account_id`
disagrees with `app.account_id` is `TENANT SCOPE REJECTED` before the
trigger checks `accs.auditing`, locks the chain, or reads the tip.
That comparison does not read a card or a board. A hand-set
`accs.auditing` insert for the session account still commits when the
link is well-formed. Update, delete, and truncate stay `AUDIT CHAIN
IMMUTABLE`. An embedding insert, update, or delete whose old or new
`account_id` disagrees with `app.account_id` is `TENANT SCOPE REJECTED`
before the trigger reads the cited profile. That comparison does not
read a card or a board. A same-tenant tag-vector change still commits.
A delete of the session account's own row still removes the hit.
Truncate still commits. An update can still move the embedding onto
another profile of the same account when the hash matches. An evidence
insert or update whose old or new `account_id` disagrees with
`app.account_id` is `TENANT SCOPE REJECTED` before the trigger
compares `principal_id`. That comparison does not read a profile, a
card, or a board. A same-tenant insert still commits, including a
second row that repeats `principal_id`. A same-tenant principal
rewrite stays `EVIDENCE IMMUTABLE`. A same-tenant digest edit still
commits. A same-tenant `created_at` touch still commits. A delete of
the session account's own uncited row still removes it. Truncate still
raises `APPROVED PROFILE IMMUTABLE`. A procedure
insert or update whose old or new `account_id` disagrees with
`app.account_id` is `TENANT SCOPE REJECTED` before the trigger checks
delete, truncate, or a key change. That comparison does not read a
profile, a card, or a board. A same-tenant insert still commits,
including a later `procedure_version`. Editing the instruction text
or its digest still commits. A same-tenant `created_at` touch still
commits. Delete, truncate, and a same-tenant change of
`procedure_ref` or `procedure_version` stay `PROCEDURE IMMUTABLE`.
The engine does not eval the instruction text. A profile insert whose
`account_id` disagrees with `app.account_id` is `TENANT SCOPE
REJECTED` before the trigger checks that the row starts `DRAFT`. That
comparison does not read a profile, a card, or a board. A planted
draft and a missing account return that same error. A non-`DRAFT`
insert for another account returns `TENANT SCOPE REJECTED`, not
`PROFILE MUST START DRAFT`. A same-tenant insert still commits when
the row starts `DRAFT`. A same-tenant insert that is already
`APPROVED` stays `PROFILE MUST START DRAFT`. A same-tenant direct
`DRAFT` to `APPROVED` update still commits. Delete of a draft on the
session account still removes it. Truncate stays `APPROVED PROFILE
IMMUTABLE`. A profile update whose old `account_id` disagrees with
`app.account_id` is `TENANT SCOPE REJECTED` before the trigger checks
the status transition. A `DRAFT` to `APPROVED` update whose new
`account_id` disagrees is that same error on that transition only.
An account move of the session account's approved profile stays
`APPROVED PROFILE IMMUTABLE`. A neighbor-authored draft approval, an
`approved_at` touch, a `created_at` touch, and a revoke return
`TENANT SCOPE REJECTED`. A same-tenant `approved_at` touch, a
same-tenant `created_at` touch, and a same-tenant revoke still
commit. Delete of another account's approved profile stays `APPROVED
PROFILE IMMUTABLE`. The projected
increment is the projection function, and it adds one for the ledger
row it just inserted. The function clears `accs.projecting` before
return. A later statement in that transaction cannot move
`projected_count` or a columnar tally. The gap stays the
number of inserted cards minus the number of projected cards.

The board path's availability target is 99.99%. The timestamp delta
from `agent_accs_day_counter.updated_at` to
`agent_accs_synopsis.published_at` applies for COMPLETE rows only.

## 19. Rollout

Ship the tables and functions dark. Approve one profile per tenant.
Project from the existing sealed-card stream one primary key at a
time. Publish when the operator closes the day. Point the agent read
API at `admittedCountCardSynopsis` only after a tenant has a
`COMPLETE` digest that replays. Keep the ack-hold card plane's own
reader path unchanged. This synopsis does not replace that point
lookup.

## 20. Ship criteria

- `npm run validate` executes the SQL, the GraphQL schema, and the
  TypeScript contracts.
- A four-card day publishes admitted 2, refused 1, omitted 1, and the
  digest replays.
- An empty day publishes zeros.
- An unprojected day publishes null tallies and `AWAITING_PROJECTION`.
- A day over budget publishes null tallies.
- A second project does not double-count.
- A second reader, a board scan of 1,000,000 rows, a fact body, a tool
  flag, and a nested expiry flag are rejected.
- A direct audit insert, update, delete, or truncate is rejected, a
  later `accs_append_audit` without a new ticket is rejected, and a
  replay does not append a second event.
- A null or negative board estimate is rejected.
- A direct rejection insert, update, delete, or truncate is rejected,
  and a later insert in the same transaction does not add a row.
- A procedure row cannot be deleted or truncated. A same-tenant
  change of `procedure_version` stays `PROCEDURE IMMUTABLE`. Moving
  `account_id` is `TENANT SCOPE REJECTED`. Editing its instruction
  text does not change a bucket.
- A procedure insert for another account is `TENANT SCOPE REJECTED`
  before the trigger checks delete, truncate, or a key change. The
  neighbor's own read still returns the instruction that account
  stored. A same-tenant insert still commits, including a later
  `procedure_version`. Editing the instruction text or its digest
  still commits. Delete, truncate, and a re-key stay `PROCEDURE
  IMMUTABLE`. The engine does not eval the instruction text.
- A procedure update for another account is `TENANT SCOPE REJECTED`
  before the trigger checks delete, truncate, or a key change. The
  neighbor's stored instruction and digest stay the ones that account
  wrote. A same-tenant text or digest edit still commits, and a
  same-tenant `created_at` touch still commits. A same-tenant change
  of `procedure_version` stays `PROCEDURE IMMUTABLE`. A delete of
  that neighbor row stays `PROCEDURE IMMUTABLE`.
- A profile insert for another account is `TENANT SCOPE REJECTED`
  before the trigger checks that the row starts `DRAFT`. The
  neighbor's own read still returns the approved profile that account
  stored. A planted draft is not a profile id on that account. A
  same-tenant insert still commits when the row starts `DRAFT`. A
  same-tenant insert that is already `APPROVED` stays `PROFILE MUST
  START DRAFT`. A same-tenant direct   `DRAFT` to `APPROVED` update
  still commits. Delete of a draft on the session account still
  removes it, and the child checks stay on the session profile index
  and the embedding primary key. Truncate stays `APPROVED PROFILE IMMUTABLE`.
- A profile update for another account is `TENANT SCOPE REJECTED`
  before the trigger checks the status transition. The neighbor's
  stored definition hash, `approved_at`, `created_at`, and status stay
  the ones that account wrote. A neighbor-authored draft stays
  `DRAFT`. A key change on that foreign row returns `TENANT SCOPE
  REJECTED`, not `APPROVED PROFILE IMMUTABLE`. A `DRAFT` to
  `APPROVED` update that moves the row onto another account returns
  `TENANT SCOPE REJECTED`. An account move of the session account's
  approved profile stays `APPROVED PROFILE IMMUTABLE`. A same-tenant
  `approved_at` touch, a same-tenant `created_at` touch, and a
  same-tenant revoke still commit. Delete of that neighbor's approved
  profile stays `APPROVED PROFILE IMMUTABLE`.
- A session insert, update, or delete for another account is
  `TENANT SCOPE REJECTED` before the profile foreign key. The
  neighbor's own read still returns the budget, status, and
  `opened_by` that account opened. A planted session is not a
  session id on that account. A same-tenant budget reset or widen
  still commits. A same-tenant status change still commits. A
  same-tenant `created_at` touch still commits. A same-tenant
  `opened_by` edit still commits. A same-tenant `session_id` rekey
  still commits. A same-tenant insert still commits. A same-tenant
  delete still removes the row. `TRUNCATE` is `TENANT SCOPE REJECTED`
  before any row is removed. The statement names no account. Projection
  still adds one consumed unit on the session account.
- `accs_lock_tenant_day` for another account is `TENANT SCOPE REJECTED`
  before the advisory lock. A missing account is the same error. The
  check does not read a session, a profile, a card, or a board. A
  same-tenant card insert, projection, and publish still take that
  lock. A same-tenant direct call still waits on the session account's
  own day. `accs_lock_audit_chain` for another account is the same
  error before the one-integer chain lock. A non-owner direct call to
  the advisory-lock catalog functions is permission denied and does
  not take either key.
- An evidence principal cannot be rewritten. Editing the evidence
  digest does not move that principal.
- An evidence insert for another account is `TENANT SCOPE REJECTED`
  before the trigger compares `principal_id`. The neighbor's own read
  still returns the principal that account stored. A same-tenant insert
  still commits, including a second row that repeats `principal_id`. A
  same-tenant digest edit still commits, and a delete of the session
  account's own uncited row still removes it. Truncate still raises
  `APPROVED PROFILE IMMUTABLE`.
- An evidence update for another account is `TENANT SCOPE REJECTED`
  before the trigger compares `principal_id`. The neighbor's stored
  digest stays the one that account wrote. A same-tenant digest edit
  still commits, and a same-tenant `created_at` touch still commits.
  A same-tenant principal rewrite stays `EVIDENCE IMMUTABLE`.
- An embedding cannot store a definition hash the cited profile does
  not have. A nearest hit still returns that profile id with the
  approved hash.
- An embedding insert, update, or delete for another account is
  `TENANT SCOPE REJECTED` before the trigger reads that profile. The
  neighbor's stored vector stays the one that account wrote. A
  same-tenant tag-vector change still commits, and a delete of the
  session account's own row still removes the hit. Truncate still
  commits.
- A synopsis row cannot move its account, day, or profile. A
  `published_at` touch that keeps the digest still commits.
- A synopsis insert or a digest-changing update cannot publish tallies
  the day fold does not hold. The agent rollup stays empty while the
  day is awaiting.
- A synopsis insert or update for another account is `TENANT SCOPE REJECTED`
  before the trigger reads that account's fold. A `published_at` touch
  on the session account still commits.
- A day-counter insert or update for another account is `TENANT SCOPE REJECTED`
  before the sealing or projecting flag is checked. The neighbor's empty
  day still publishes zeros. A hand-set `accs.sealing` insert for the
  session account still commits.
- A columnar insert or update for another account is `TENANT SCOPE REJECTED`
  before the projecting flag is checked. The neighbor's empty day still
  publishes zeros. A hand-set `accs.projecting` insert for the session
  account still commits, and that update can still move the bucket or
  the day while adding 1.
- A projection-ledger insert for another account is `TENANT SCOPE REJECTED`
  before the projecting flag is checked. The neighbor's project returns
  that card's bucket, and the day can publish `COMPLETE`. A hand-set
  `accs.projecting` insert for the session account still commits.
  Update, delete, and truncate stay `PROJECTION LEDGER IMMUTABLE`.
- An audit insert for another account is `TENANT SCOPE REJECTED`
  before the auditing flag is checked. The neighbor's next append is
  genesis for that account. A hand-set `accs.auditing` insert for the
  session account still commits when the link is well-formed. Update,
  delete, and truncate stay `AUDIT CHAIN IMMUTABLE`.
- Revoking a profile does not change its approved budget.
- `approve_agent_accs_profile` locks the profile primary key, then
  approves that row only when it is still `DRAFT` and its
  `definition_hash` is still the argument. A replacement that commits
  first stays `DRAFT` and the call is `DEFINITION HASH REJECTED`. The
  read and the write are that primary key. A same-tenant direct
  `DRAFT` to `APPROVED` update still commits, including a definition
  hash rewrite.
- A reader role under row-level security sees only its `account_id`.

## 21. Product decision

Ship the columnar day synopsis as the agent-facing summary of sealed
ack-hold cards. Do not wrap this synopsis in another acknowledgement,
hold, perception seal, expiry, or watermark plane. Reviewed
2026-10-28: operators do not need a new freshness watermark. Awaiting
freshness is the unprojected card count already stored on
`agent_accs_day_counter`. `admittedCountCardSynopsis` does not expose
that gap. Reviewed 2026-10-31: the projection gate closes before
`project_agent_accs_card` returns. Reviewed 2026-11-01: the audit
chain rejects a direct insert, update, or delete. Reviewed
2026-11-02: a later `accs_append_audit` needs a one-shot ticket,
truncate is rejected on the immutable tables, revoke keeps the
approved budget, and an unknown or negative board estimate is
rejected. Reviewed 2026-11-04: a scan rejection and a second-reader
rejection cannot be updated, deleted, or truncated, and a direct
insert is rejected. Reviewed 2026-11-05: the procedure row approval
stored cannot be deleted, truncated, or re-keyed. Its instruction
text can still be edited, and that edit does not change a bucket.
Reviewed 2026-11-06: the principal on an evidence row cannot be
rewritten. The evidence digest can still be edited, and that edit
does not move the principal an approved profile cites. Reviewed
2026-11-07: an embedding cannot store a definition hash different
from the profile it cites. Discovery cannot return that profile id
with a hash approval would have rejected. Reviewed 2026-11-08: the
synopsis row cannot move to another account, day, or profile. The
publish flag can still touch `published_at` when the digest matches.
Reviewed 2026-11-09: a digest-changing synopsis write has to be the day
fold. A self-consistent digest cannot publish tallies the columnar
segment does not hold. A touch that keeps the digest still commits.
Reviewed 2026-11-10: a synopsis insert or update whose account
disagrees with `app.account_id` is `TENANT SCOPE REJECTED` before the
trigger reads a profile, a counter, or a tally. A neighbor's true fold
is the same error as a forged tally. A `published_at` touch that keeps
the digest still commits for the session account. Reviewed
2026-11-11: a day-counter insert or update whose account disagrees
with `app.account_id` is `TENANT SCOPE REJECTED` before the trigger
checks the sealing or projecting flag. The neighbor's empty day still
publishes zeros. A hand-set `accs.sealing` insert for the session
account still commits. Reviewed 2026-11-12: a columnar insert or update
whose account disagrees with `app.account_id` is `TENANT SCOPE REJECTED`
before the trigger checks the projecting flag. The neighbor's empty day
still publishes zeros. A hand-set `accs.projecting` insert for the
session account still commits, and a same-tenant update can still move
the bucket or the day while adding 1. Reviewed 2026-11-14: a
projection-ledger insert whose account disagrees with `app.account_id`
is `TENANT SCOPE REJECTED` before the trigger checks the projecting
flag. The neighbor's `projectAdmittedCountCard` returns that card's
bucket. A `COMPLETE` synopsis of that day is the three columnar
tallies. A hand-set `accs.projecting` insert for the session account
still commits. Update, delete, and truncate stay `PROJECTION LEDGER
IMMUTABLE`. Reviewed 2026-11-15: an audit insert whose account
disagrees with `app.account_id` is `TENANT SCOPE REJECTED` before the
trigger checks the auditing flag, locks the chain, or reads the tip.
The neighbor's next append is genesis for that account.
`admittedCountCardSynopsisAudit` of that first sequence is the
neighbor's own event. A hand-set `accs.auditing` insert for the
session account still commits when the link is well-formed. Update,
delete, and truncate stay `AUDIT CHAIN IMMUTABLE`. Reviewed
2026-11-16: an embedding insert, update, or delete whose account
disagrees with `app.account_id` is `TENANT SCOPE REJECTED` before the
trigger reads the cited profile. The neighbor's own read still returns
the vector that account stored. A same-tenant tag-vector change still
commits, and a delete of the session account's own row still removes
the hit. Truncate still commits. Discovery of the neighbor is that
profile id with the approved hash. Reviewed 2026-11-18: an evidence
insert whose account disagrees with `app.account_id` is `TENANT SCOPE
REJECTED` before the trigger compares `principal_id`. The neighbor's
own read still returns the principal that account stored. A same-tenant
insert still commits, including a second row that repeats
`principal_id`. A same-tenant digest edit still commits, and a delete
of the session account's own uncited row still removes it. Truncate
still raises `APPROVED PROFILE IMMUTABLE`. Reviewed 2026-11-19: an
evidence update whose old or new account disagrees with
`app.account_id` is `TENANT SCOPE REJECTED` before the trigger
compares `principal_id`. The neighbor's own read still returns the
digest that account stored. A same-tenant digest edit still commits,
and a same-tenant `created_at` touch still commits. A same-tenant
principal rewrite stays `EVIDENCE IMMUTABLE`.
Reviewed 2026-11-20: a procedure insert whose account disagrees with
`app.account_id` is `TENANT SCOPE REJECTED` before the trigger checks
delete, truncate, or a key change. The neighbor's own read still
returns the instruction that account stored. A same-tenant insert
still commits, including a later `procedure_version`. Editing the
instruction text or its digest still commits. Delete, truncate, and a
re-key stay `PROCEDURE IMMUTABLE`. The engine does not eval that text.
Reviewed 2026-11-24: a procedure update whose old or new account
disagrees with `app.account_id` is `TENANT SCOPE REJECTED` before the
trigger checks delete, truncate, or a key change. The neighbor's own
read still returns the instruction and digest that account stored. A
same-tenant text or digest edit still commits, and a same-tenant
`created_at` touch still commits. A same-tenant change of
`procedure_version` stays `PROCEDURE IMMUTABLE`. The engine does not
eval that text.
Reviewed 2026-11-25: a profile insert whose account disagrees with
`app.account_id` is `TENANT SCOPE REJECTED` before the trigger checks
that the row starts `DRAFT`. The neighbor's own read still returns
the approved profile and definition hash that account stored. A
planted draft is not a profile id an agent can perceive for that
account. A same-tenant insert still commits when the row starts
`DRAFT`. A same-tenant insert that is already `APPROVED` stays
`PROFILE MUST START DRAFT`. A same-tenant direct `DRAFT` to
`APPROVED` update still commits. Delete of a draft on the session
account still removes it. Truncate stays `APPROVED PROFILE
IMMUTABLE`.
Reviewed 2026-11-26: a profile update whose old account disagrees
with `app.account_id` is `TENANT SCOPE REJECTED` before the trigger
checks the status transition. A `DRAFT` to `APPROVED` update whose
new account disagrees is that same error on that transition only.
The neighbor's own read still returns the approved profile and
definition hash that account stored, and a neighbor-authored draft
stays `DRAFT`. An account move of the session account's approved
profile stays `APPROVED PROFILE IMMUTABLE`. A same-tenant
`approved_at` touch, a same-tenant `created_at` touch, and a
same-tenant revoke still commit. Delete of another account's
approved profile stays `APPROVED PROFILE IMMUTABLE`.
Reviewed 2026-11-27: a session insert, update, or delete whose
account disagrees with `app.account_id` is `TENANT SCOPE REJECTED`
before the profile foreign key. On update the old account and the
new account are both compared. The neighbor's own read still returns
the budget, status, and `opened_by` that account opened. A planted
session is not a session id. A same-tenant budget reset or widen
still commits. A same-tenant status change still commits. A
same-tenant `created_at` touch still commits. A same-tenant
`opened_by` edit still commits. A same-tenant `session_id` rekey
still commits. A same-tenant delete still removes the row. Projection
still adds one consumed unit on the session account.
Reviewed 2026-11-28: `TRUNCATE` on `agent_accs_session` is `TENANT
SCOPE REJECTED` before any row is removed. The statement names no
account. The neighbor's own read still returns the budget, status,
and `opened_by` that account opened. A same-tenant delete still
removes the row. A same-tenant budget reset or widen, a same-tenant
status change, a same-tenant `created_at` touch, a same-tenant
`opened_by` edit, a same-tenant `session_id` rekey, and a same-tenant
insert still commit. Projection still adds one consumed unit on the
session account.
Reviewed 2026-11-29: `accs_lock_tenant_day` raises `TENANT SCOPE
REJECTED` before it takes the advisory lock when the account disagrees
with `app.account_id`. A missing account is the same error. The
neighbor's own card insert, projection, and publish still take that
account's day lock. A same-tenant direct call still waits on the
session account's own day.
Reviewed 2026-12-03: a non-owner direct call to the advisory-lock
catalog functions is permission denied. The day key and the
audit-chain key stay untaken. `accs_lock_tenant_day` and
`accs_lock_audit_chain` still take those locks for the session account
after the same tenant comparison. A call for another account, including
a missing account, stays `TENANT SCOPE REJECTED`. The comparison does
not read a card or a board.
Reviewed 2026-12-04: a temporary table named like the synopsis, the
day counter, the profile, or the audit tip is not the stored row.
A card insert on a `COMPLETE` day stays `SYNOPSIS ALREADY SEALED`.
A fold the stored counter does not hold stays `SYNOPSIS DRIFT
REJECTED`. An embedding hash the stored profile does not have stays
`DEFINITION HASH REJECTED`. An audit link that does not extend the
stored tip stays `AUDIT CHAIN REJECTED`. The reads are primary keys
on `public` relations. They do not scan a board. A same-tenant card
insert on a day that is not `COMPLETE` still commits.
Reviewed 2026-12-05: a temporary synopsis whose columns sit in a
different order is not the rollup shape. `read_agent_accs_rollup`
returns the stored admitted, refused, and omitted tallies. It does
not return `max_cards_per_day` as the admitted tally. The row
variables name `public` row types. The read is the primary key. It
does not scan a board. A same-tenant card insert on a day that is
not `COMPLETE` still commits.
Reviewed 2026-12-06: tenant checks, gate flags, and digest helpers
call `pg_catalog.current_setting`, `pg_catalog.set_config`, and the
`public` functions. A schema placed ahead of `pg_catalog` is not the
session account. `read_agent_accs_rollup` for another account stays
`TENANT SCOPE REJECTED`. A profile insert for another account stays
`TENANT SCOPE REJECTED`. A same-tenant card insert on a day that is
not `COMPLETE` still commits.
Reviewed 2026-12-07: every function sets `search_path` to
`pg_catalog, public` before it compares account ids. `=` is the
catalog operator. A schema placed ahead of `pg_catalog` is not that
operator. `read_agent_accs_rollup` for the session account stays the
stored admitted, refused, and omitted tallies. `read_agent_accs_rollup`
for another account stays `TENANT SCOPE REJECTED`. A profile insert
and an evidence insert for another account stay `TENANT SCOPE
REJECTED`. A same-tenant card insert on a day that is not `COMPLETE`
still commits. The read is the primary key. It does not scan a board.
Reviewed 2026-12-09: `accs_synopsis_digest`, `accs_audit_ticket`,
`accs_lock_tenant_day`, and `publish_agent_accs_day_synopsis` set
`DateStyle` to `ISO, YMD` before they format `utc_day`. A session
`DateStyle` of `German`, `SQL`, or `Postgres` keeps the ISO digest,
the ISO audit ticket, and the same tenant-day advisory key. The
rollup read is the primary key. It does not scan a board. A
same-tenant card insert on a day that is not `COMPLETE` still
commits.
Reviewed 2026-12-10: `accs_lock_tenant_day` locks the high and low
halves of a 64-bit hash of `account_id|utc_day`. Account 101 on
2032-12-22 and account 303 on 2024-03-09 share a 32-bit `hashtext`
and do not share the advisory key. The lock stays in the two-integer
namespace. The audit chain keeps the one-integer lock. A session
`TimeZone` keeps the ISO digest, the ISO audit ticket, and that same
key. The rollup read is the primary key. It does not scan a board. A
same-tenant card insert on a day that is not `COMPLETE` still
commits.
Reviewed 2026-12-14: a session that disables index scans, or that sets
`seq_page_cost` to zero, sequentially scans `agent_accs_sealed_card`
when that lookup is planned in the session. The functions that read a
stored row set `enable_seqscan` off and re-enable index scans for the
call. Projecting one admitted card still returns `ADMITTED`. The
stored rollup stays admitted 2, refused 1, omitted 1. That read is
the primary key. It does not scan a board. A same-tenant card insert
on a day that is not `COMPLETE` still commits.
Reviewed 2026-12-15: `random_page_cost` or `cpu_operator_cost` at
`1.79769e+308` makes the primary-key cost non-finite. The planner
then scans `agent_accs_card_id_idx` by `account_id` only and filters
the day and the consumer. The functions that read a stored row pin
`random_page_cost` to 4 and `cpu_operator_cost` to 0.0025 for the
call. Projecting one admitted card still returns `ADMITTED`. The
stored rollup stays admitted 2, refused 1, omitted 1. That read is
the primary key. It does not scan a board. A same-tenant card insert
on a day that is not `COMPLETE` still commits.
Reviewed 2026-12-16: on 200 sealed cards, `cpu_index_tuple_cost` or
`cpu_tuple_cost` at `1.79769e+308` plans `agent_accs_card_id_idx` by
`account_id` only. Pinning one of those costs does not keep the
primary key while the other stays at the top of the real range. The
functions that read a stored row pin `cpu_index_tuple_cost` to 0.005
and `cpu_tuple_cost` to 0.01 for the call. Projecting one admitted
card still returns `ADMITTED`. The stored rollup stays admitted 2,
refused 1, omitted 1. That read is the primary key. It does not scan
a board. A same-tenant card insert on a day that is not `COMPLETE`
still commits.
Reviewed 2026-12-29: `approve_agent_accs_profile` locks the profile
primary key before it compares the draft and the definition hash.
A draft deleted and inserted again with another hash stays `DRAFT`.
The call is `DEFINITION HASH REJECTED`. The read and the write are
that primary key, not `agent_accs_profile_status_idx`. They do not
scan a board. A same-tenant direct `DRAFT` to `APPROVED` hash rewrite
still commits. A same-tenant card insert on a day that is not
`COMPLETE` still commits.
This contract does
not add a table, a GraphQL field, or a plane to answer it. The engine
remains deterministic, tenant scoped, and unwilling to scan a 1M-row
board to answer a daily tally.
