# Receipts (Budget Guru feature)

Built Dec 16, 2026 in the Lovable Paint Guru app (repo raymondfike/pcof-process-map). Page: https://paint-guru-pcof.lovable.app/gurus/receipts

## What it does
- **Capture:** anyone with the Receipts or Budget Guru snaps a photo (or uploads photos/PDFs) on the phone. They pick "Company card", "Sherwin-Williams account (charge)" or "My own money (reimburse me)", and optionally a job and a note.
- **Daily run (5:05 AM CST, Lovable schedule `receipts-daily-scan`):** reads the Drive folder "PCOF Receipts / Receipts Inbox (drop files here)" and Gmail (receipt/invoice/order/payment wording since Sep 1, 2026; skips Five9, Acuity and QuickBooks' own mail). Every message or file is looked at once (`receipt_seen`).
- **AI reading (Claude Sonnet 5.5 via Lovable's AI gateway):** expense receipt vs bill vs not an expense; vendor, date, due date, invoice number, subtotal, tax, tip, total, card last 4, line items, QuickBooks category, job match from Ops Guru jobs.
- **Paid or owed:** keyword check (e.g. "amount due", "balance due", "pay by" vs "payment received", "card ending", zero balance due) combined with the AI's reading. If they disagree, it goes to Needs clarification.
- **Sherwin-Williams account (added Dec 16):** an SW receipt charged to the account is a paid purchase (paidBy `sw_account`), not a bill, even with balance-due wording; it skips the company-card check and the QuickBooks email says it was charged to the SW account. The monthly SW statement is still a bill (Asana "Pay" task). In QuickBooks, record the statement payment as a payment on the SW account, not as a second expense.
- **Drive backup:** every file is saved to `PCOF Receipts/<year>/<year-month>/` as `2026-12-14_Sherwin-Williams_142.37_Job-hcp-32.jpg`. Emails without attachments are saved as text.
- **Duplicates:** the same receipt from two sources (snapped and emailed) is marked Duplicate (same file hash, or vendor + total + date within a day).
- **Queue tabs:** To review, Needs clarification, Unpaid bills, Reimburse, In QuickBooks, All.
- **Human in the loop:** nothing reaches QuickBooks until someone with Budget Guru presses **Send to QuickBooks**. It emails the file to QuickBooks' receipt forwarding address (set in Scan & settings), then you match it to the NFCU transaction in QuickBooks → Receipts.
- **Unpaid bills:** kept out of the QuickBooks flow. Each one gets an Asana task "Pay <vendor> $X by <date>" in Frisco Operations (Chief of Staff action), and open bills by due month go to `shared_metrics/bills_due_<YYYY-MM>` (Budget Guru committed spend). Marking a bill Paid closes its Asana task.
- **Needs clarification** (shown on the page; Morning Run section pending Ray's OK): no total/date/vendor; paid status unclear; no category; Job materials/Subcontractors without a job; personal purchase without a payer; a card that isn't a company card; subtotal + tax ≠ total; date before Sep 1 or in the future; hard-to-read image.

## Access
- New Guru key `receipts` (migration 0006). Collections `receipt_*` are readable/writable with Receipts **or** Budget Guru. No per-person partitions yet.
- Send to QuickBooks, scans and settings need Budget Guru.

## Collections
- `receipt_items/{id}`: snap-…, gm-<gmail id>-<n>, dr-<drive file id>
- `receipt_seen/{gm-<id>}`: messages already looked at
- `receipt_settings/main`: Drive folder ids, `qbEmail`, `companyCards`, `scanFrom`, `lastScan`

## Code (pcof-process-map)
- `src/lib/receipts.ts` rules (pure, tested REC-01..06 in `receipts.test.ts`)
- `src/lib/receipts-ai.server.ts` AI reading (no forced tool_choice: the gateway refuses it)
- `src/lib/receipts.server.ts` Drive, Gmail, Asana, QuickBooks email, bills metric
- `src/lib/receipts.functions.ts` server functions
- `src/routes/gurus/receipts.tsx` page; `src/routes/api/public/cron/receipts-scan.ts` daily run

## To finish
1. Ray: in QuickBooks → Receipts → Manage forwarding email, create the forwarding address and turn it on for raymond@paintcorps.com; paste it in Receipts → Scan & settings. Add company card last-4s.
2. Ray: snap one real receipt to test; then run "Scan Gmail (backfill to Sep 1)".
3. Morning Run: add a Receipts section (clarifications, bills due, reimbursements, scan health) — needs Ray's OK to edit the scheduled task.
4. Budget Guru tab: show `bills_due` as committed spend (hub app, pcof-guru).
