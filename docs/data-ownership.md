# Data ownership: Housecall Pro and the Paint Guru suite

Decided Dec 4, 2026 ("go with it for now; we can change it").

**Goal:** Housecall Pro (HCP) and the Gurus are not mirrors with different screens. Nothing is entered twice. The two always agree.

**Principle: one home per fact.** Each fact is entered and edited in exactly one app. The other side reads it, or never stores it. "Agree" means the two never contradict, not that both hold the same copy.

HCP owns everything the customer touches and everything involving money. The Gurus own the thinking and internal workflow that HCP doesn't do.

## Who owns what

| Fact | Home (entered and edited here) | Other side |
| --- | --- | --- |
| Customer, address, phone | HCP | Gurus show it read-only |
| Lead arrival and lead source | HCP | Sales Guru reads it, then adds call history, follow-up cadence and channel stats |
| Estimate pricing logic (rooms, rates, tiers, GP) | Estimate Guru | HCP never sees how the price was built |
| Customer-facing estimate and its approval | HCP | Estimate Guru sends it to HCP once (HCP `create_estimate`); approval is read back |
| Job, schedule (start/end dates), dispatch, customer reminders | HCP | Ops Guru shows dates read-only |
| Checklists, crew offers, materials list, hardware log, sign-offs, callbacks | Ops Guru | HCP never needs them |
| Final material quantities and job cost | Ops Guru captures them | Pushed to HCP once (`bulk_update_job_input_materials`); job costing happens in HCP |
| Invoices and payments | HCP, then QuickBooks | Budget Guru reads them; no Guru records a payment |
| Plan, forecast, variance | Budget Guru | |

## Rules

1. **HCP job number is the spine.** Every Guru record carries it (`ops_jobs.source.hcpJob`; `sales_estimates.jobNumber`), plus links between Gurus (`ops_jobs.source.salesEstimateId` and `leadId`; `sales_estimates.opsJobId`). Lead to estimate to job to money joins without retyping.
2. **HCP data cached in a Guru is a labeled, read-only snapshot.** It's refreshed by sync and links to HCP for changes (`source.hcpStatus`, `hcpTotal`, `hcpOwed`, `syncedFromHcp`; job `start`/`end`/`value`). Editable copies of HCP fields are what cause drift, so they get removed.
3. **Writes go one direction per field.** Almost everything flows HCP to Gurus. Only two Guru-to-HCP writes are planned: sending an estimate, and sending final quantities and job cost.
4. **"Agree" is checked, not assumed.** The nightly HCP sync flags contradictions on an exceptions list in the morning brief, never silently overwriting. Examples: HCP complete while Ops Guru is at Crew; a payment on a canceled job; a Guru value that differs from HCP.
5. **No Guru screen duplicates an HCP screen.** If a view only re-shows what HCP shows, it shouldn't exist.

## Decisions

- **Deletes never cross over** (Dec 4, 2026). Deleting a customer, estimate, job or anything else in a Guru deletes it in that Guru only; nothing in HCP is touched. The other way, a job canceled or removed in HCP never deletes a Guru record: the nightly sync flags it as an exception and the Guru keeps its history.
- **Guru to HCP writes are manual buttons only** (Dec 4, 2026). No automatic push. Each button shows exactly what will be sent and asks for a yes. It writes once, saves the HCP id back on the Guru record, and then turns into "Open in Housecall Pro". The buttons work only when the app is open in the Claude desktop app on Ray's PC, which is where the HCP connection lives; elsewhere they show as unavailable. Planned buttons: "Send to Housecall Pro" on an Estimate Guru estimate, and "Send job cost to Housecall Pro" in Ops Guru closeout.

- **Scheduling lives in HCP** (Dec 4, 2026). Ops Guru's start and end dates become read-only, filled from HCP.
- **Estimates:** Estimate Guru prices the job and sends the customer-facing estimate to HCP once Ray fully switches to it. Until then, estimates built in HCP are read in. Mismatches between Estimate Guru and HCP estimates are expected during testing.

## Constraints and to-do

- The HCP connection is a local MCP server on Ray's Windows PC (through the Claude desktop app). Any scheduled sync that reads HCP must be tied to that computer, and runs only while it's on. Later fixes: a hosted HCP connector, or HCP webhooks into the app after the Lovable move.
- Built Dec 4, 2026: the HCP nightly sync (`scheduled-tasks/hcp-nightly-sync.md`, 8:52 PM, read-only toward HCP, exceptions in `hcp_sync_log`), and read-only HCP fields in Ops Guru for linked jobs (address, phone, value, dates, with an "Open in Housecall Pro" link).
- To build:
  - Estimate Guru: "Send to Housecall Pro";
  - Ops Guru: push final quantities and job cost to HCP.
- Backfill done Dec 3, 2026: all 21 real HCP jobs are in Ops Guru (`hcp-<n>` ids, or the existing `pg-` ids for 4 jobs) and linked to Sales Guru.


## Manual Guru → Housecall Pro buttons (built Dec 4, 2026)

Both work only in the Claude desktop app on Ray's PC (the local Housecall Pro connection). Each shows a preview first; nothing is written until you confirm. Neither ever deletes anything in Housecall Pro.

- **Estimate Guru: "Send to Housecall Pro"** (summary actions row). Finds the customer in HCP by phone, email or name, or creates one; picks or adds the job address; creates an HCP estimate. Open tiered packages go as three options (Basic / Better / Best); otherwise one "Proposal" option at the picked tiers. Each line carries the scope of work. Discounts go as a negative line (if HCP refuses it, the estimate is created without it and Ray adds it in HCP). Nothing is sent to the customer: Ray sends it from HCP. The HCP estimate id and number are saved on the Guru estimate (`hcp`).
- **Ops Guru: "Send job cost to Housecall Pro"** (job detail, HCP-linked jobs). Writes crew pay as labor unit cost and materials cost onto the job's line items via `bulk_update_job_line_items`; prices are left unchanged. Records `hcpCost` on the job and ticks the closeout checklist item.
