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

- **Scheduling lives in HCP** (Dec 4, 2026). Ops Guru's start and end dates become read-only, filled from HCP.
- **Estimates:** Estimate Guru prices the job and sends the customer-facing estimate to HCP once Ray fully switches to it. Until then, estimates built in HCP are read in. Mismatches between Estimate Guru and HCP estimates are expected during testing.

## Constraints and to-do

- The HCP connection is a local MCP server on Ray's Windows PC (through the Claude desktop app). Any scheduled sync that reads HCP must be tied to that computer, and runs only while it's on. Later fixes: a hosted HCP connector, or HCP webhooks into the app after the Lovable move.
- To build:
  - a nightly HCP sync (new sold jobs, dates, balances, completion, exceptions list);
  - read-only HCP fields in Ops Guru;
  - Estimate Guru: "Send to Housecall Pro";
  - Ops Guru: push final quantities and job cost to HCP.
- Backfill done Dec 3, 2026: all 21 real HCP jobs are in Ops Guru (`hcp-<n>` ids, or the existing `pg-` ids for 4 jobs) and linked to Sales Guru.
