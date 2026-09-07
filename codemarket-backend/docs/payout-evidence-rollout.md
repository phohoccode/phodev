# Payout evidence and reconciliation

## Policy

- Existing payout statuses and wallet rules are unchanged: pending -> approved/rejected; approved -> paid/rejected. Paid, rejected and cancelled are terminal in this workflow.
- Mark paid accepts multipart `proof` plus `payoutReference` and optional internal `adminNote`. The browser supplies neither destination, amount, actor, timestamp nor object key.
- One proof is required for each new approved -> paid transition: JPG/JPEG, PNG, WEBP or PDF, maximum 10 MiB. MIME/extension, byte signature and size are checked. These checks do not certify that a receipt proves bank settlement.
- Receipts are private and readable only by Admin or the payout owner through authenticated endpoints. Admin must upload a receipt for this transaction only and redact unrelated/payer financial details. Downloads use attachment disposition and no-store.
- Proof/reference cannot be edited after payment. Legacy paid payouts without proof remain readable without invented timestamps or evidence.
- Seller sees destination snapshot, actual stored processing times, reference and receipt. Internal admin notes, provider response and admin email are excluded from seller reads. New rejection explanations use sellerVisibleMessage.
- One retained reconciliation case per payout, OPEN -> RESOLVED. Repeated submissions return the existing case. There is no automatic reopen, reversal, wallet credit, or second payout.
- Genuine failed/wrong transfers require the existing separately audited financial correction process; resolving a case does not transfer or credit money.

## Transaction and delivery

Private upload occurs before the transaction. Wallet lock, guarded state change, one ledger record, proof linkage, audit log, user notification and durable email outbox commit together. SMTP and realtime are outside the transaction. Approve/reject use guarded atomic transitions with audit/outbox as well.

Failed or losing uploads enter the reference-aware R2 cleanup queue. An uncertain commit is never followed by a blind delete. Orphan audit recognizes payouts/ with its existing grace period. If both database persistence and cleanup enqueue fail, the orphan audit is the recovery path.

An open reconciliation creates an Admin notification delivery and appears in the payout filter “Cần đối soát” and actionable count. Resolution creates a seller notification and durable email. Existing notification/email configuration still determines delivery availability.

## Deployment order

1. Review migration 20260907000000_payout_evidence_reconciliation. It adds tables, nullable seller-visible copy and notification enum values; no columns or historical evidence are removed/backfilled.
2. Generate Prisma Client while the Windows development process is not holding its engine DLL. This audit encountered EPERM on DLL replacement; emitted client types and the existing engine passed integration tests.
3. Deploy the migration before the backend that reads the new relations. Only localhost codemarket_test was migrated during this task.
4. Deploy backend and web frontend together: old JSON mark-paid callers can no longer make a new payment without proof. No Mini App payout consumer was found.
5. Confirm private R2 bucket configuration and workers, then perform real non-production receipt upload/download and notification delivery tests. No production object was uploaded/deleted during the audit.
6. Complete authenticated Admin/Seller QA at 375/768/1440 px, including missing evidence, duplicate submit, legacy paid data, ownership denial and reconciliation.

## Verification

Prisma format/validate and backend typecheck/build passed. Frontend typecheck and isolated NEXT_DIST_DIR=.next-payout-audit production build passed. Eight focused MySQL integration suites passed (75 tests), including real JWT HTTP authorization and multipart proof handling; storage and SMTP are mocked. Browser access to the temporary production server redirected to login, so authenticated visual QA and real R2/SMTP delivery are not certified.
