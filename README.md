# Paint Guru (suite)

Source for the Paint Guru suite that runs PAINT CORPS of Frisco (called "PCOF Guru" until Dec 4, 2026). Each app is a single-page Claude artifact; this repo is the backup, the change history, and the starting point for the move to Lovable.

Start here for the big picture: **[Paint Guru – Master Index](https://claude.ai/artifact/TbkyVnXtuSU45KSjHyUMZ4)** (where everything lives, what runs when, open items).

Project docs (Paint Corps Project on claude.ai): current reference docs are `claude/ow-interior-rates.md`, `claude/popcorn-labor-hours-research.md`, `claude/dfw-painting-market-data.md` and `claude/local-file-reference.md`. Older handoffs and audits were moved to `archive/` on Dec 12, 2026 and are marked out of date; this README and the Master Index are the current source.

## What's in here

| Path | What it is | Live app |
| --- | --- | --- |
| `apps/paint-guru/index.html` | **Paint Guru**, the umbrella app (was PCOF Guru): Budget, Sales, Chief of Staff and Ops Guru tabs; Estimate Guru and Process Map in the Guru menu (source for the Ops tab in `apps/paint-guru/src/`) | https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae |
| `tests/` | **Test Guru** data set (`fixtures/zztest-dataset.json`), catalog (`TEST-GURU.md`) and build tools | Test Guru in Paint Guru |
| `apps/estimate-guru/index.html` | **Estimate Guru** (was Paint Guru, renamed Dec 4, 2026): opens on the estimator; Ask Her (coatings chat) and Reference open as a side panel on that screen; Controls tab for pricing | https://claude.ai/artifact/XbYe7V6C8wDEQ8LRU6dm3E |
| `apps/ops-guru/index.html` | Old standalone Ops Guru board (retired Dec 3, 2026; kept for history). Live page is now `apps/ops-guru/moved.html`, pointing to the Ops tab | https://claude.ai/artifact/UWBZ3XeWBPFwjjbqhEPv69 |
| `docs/data-ownership.md` | Which app owns which fact: Housecall Pro vs the Gurus (decided Dec 4, 2026) | |
| `scheduled-tasks/hcp-nightly-sync.md` | HCP nightly sync, 8:52 PM, runs on Ray's PC (task trig_018JfdU6g9d6ybXkNyLCiKqB); reads HCP only, updates Ops Guru and Sales Guru copies, logs exceptions to `hcp_sync_log` | |
| `scheduled-tasks/*.md` | Instructions for each scheduled task (the automation "code") | claude.ai scheduled tasks |
| `patches/` | Changes written but not yet published to a live app | |

## Data

App data (estimates, leads, actuals, jobs) lives in each artifact's database, not in this repo. Collections by app:

- **Paint Guru (suite):** `cos_briefs`; `ops_jobs`; `ops_partners` (Trusted Industry Partners, Dec 11, 2026); `sales_calls`, `sales_leads`, `sales_estimates`, `sales_settings`, `sales_sync_log`; `budget_actuals`, `budget_settings`, `budget_sync_log`; `shared_metrics`
- **Estimate Guru:** `estimates`, `sessions`, `notes`, `data/pricing/history`
- **Ops Guru (retired):** `jobs` (3 jobs, copied to `ops_jobs` Dec 3)
- **Linking fields (Dec 3, 2026):** `ops_jobs.source.{hcpJob, salesEstimateId, leadId, hcpStatus, hcpTotal, hcpOwed, syncedFromHcp, pgEstimateId}`; `sales_estimates.opsJobId`. HCP-backfilled jobs use ids `hcp-<job number>`.

## Housecall Pro and the Gurus

One home per fact, nothing entered twice, the two always agree. HCP owns customers, leads, customer-facing estimates, jobs and **scheduling**, invoices and payments. The Gurus own pricing logic, follow-up, checklists, crews, materials and plan vs actual. Deleting something in a Guru never touches HCP, and HCP cancellations never delete Guru records. Guru-to-HCP writes are manual buttons only (desktop app on Ray's PC). Full table and rules: [`docs/data-ownership.md`](docs/data-ownership.md).

## Runtime capabilities declared

- **Estimate Guru:** `db` (rule: `data/pricing` read view, write admin), `downloads`, `mcp` (Claude browser, Google Calendar, Gmail, Google Drive), `sample` (images), `user`
- **Ops Guru (retired):** `db`, `user`
- **Paint Guru (suite):** `db`, `user`, `mcp` (Asana: `create_tasks`, `update_tasks`, `get_task`; Housecall Pro local: `list_job_line_items`, `bulk_update_job_line_items`; Google Drive: `create_file` for partner paperwork folders, `search_files` to find job photo folders)

## Guru session rules (decided Dec 2, 2026)

- **Every Guru session, voice or text:** at the start, load the [Master Index](https://claude.ai/artifact/TbkyVnXtuSU45KSjHyUMZ4). At the end, update BOTH the Master Index and this repo so they stay in sync.
- **Driving (voice) sessions:** always end in an Asana task in "Frisco Operations" holding a ready-to-paste text-chat prompt with everything needed to finish at the desk, including the Master Index and GitHub update.
- **Fail-safe:** create that Asana task as soon as the session turns into real Guru work, and update it as you go, so nothing is lost if the session or usage runs out.
- **Rule of thumb:** Asana holds the tasks, the Gurus hold the workflow, checklists and sign-offs, and signing off in a Guru closes the Asana task (phase 2). The morning brief is the front door.

## Chief of Staff ("Clyde")

Runs as the PCOF Morning Run (`scheduled-tasks/pcof-morning-run.md`, v3 Dec 3, 2026) and shows in the Paint Guru app's Chief of Staff tab (`cos_briefs`).

- Tasks live in Asana ("Frisco Operations", GID 1220937299370410). The calendar gets purple `TO-DO:` blocks that link each task; red 🚨 for hard deadlines. A block turns gray once every task in it is done in Asana; open tasks roll into today's blocks.
- Event prep presets: one Asana task plus checklist for consults (day before), colors appointments (day before), material pickups (day before), job starts (3 days before) and final walk-throughs (day before).
- Hand-offs: assign the Asana task to Stephen. It stays on Ray's blocks tagged "→ Stephen" and leads the daily "Stephen Brief" doc, which Ray reviews and sends.
- Ops Guru sign-offs: "+ Asana" or "→ Stephen" on a step creates its Asana task (This Week, linked in `job.asana[stepId]`). Ticking the step in Ops Guru closes that task; unticking reopens it.
- Email: never sends. VSB staff are tagged and listed first; Rainy Day mail is labelled and archived.

## Estimate Guru recent changes (Dec 11–12, 2026)

- v80: cabinet primer is SW Extreme Bond for every package (STIX removed; $63.34/gal draft price, still 2 coats). Cabinet scope gets a Quantity Summary (pieces, doors by size, glass, drawer fronts, shelves, painted/stained, hardware) and one line per room.
- v81: sold packages save `p.sold` (price, tier, sub labor $, hours, products), which the hourly sync copies to Ops Guru `source.sold`.
- v82: `#est-<id>` in the URL opens that saved estimate (used by Ops Guru's "Open estimate").
- v83: a GC estimate with no company is titled from the contact/customer name, not just "GC".
- v84: Materials sheen is a real dropdown (package default / sheens / Other… with a text box), like Supplier.
- v85: Send interior rooms to a Popcorn package (see below).
- v86: sold packages go to Ops Guru through the Drive inbox (see below).
- v87: sold packages also post a shared-database event (instant in the Lovable app).

## Ask Her knows F7 (Estimate Guru v93, Dec 18, 2026)

- The F7 Winter Sales Boot Camp workbook (Contractor Freedom, 2026) is Paint Corps Frisco's sales playbook. A verified transcription (all 158 pages, tables rebuilt, Ray's handwritten notes kept separate) is in OneDrive `1. Paint Corps\Knowledge\F7 KB`.
- **Internal only** (the book's confidentiality agreement, p. 7): the text lives only on the server in the Lovable app (`src/lib/f7/f7-kb.json`, `f7.server.ts`), never in this repo, `public/` or the browser bundle. Lookups need sign-in and Estimate or Sales Guru access (`f7.functions.ts`). Ask Her never puts it in anything a customer sees.
- Ask Her's prompt now carries an F7 summary (7 steps, Red Zone order, DNS Recovery rule) in place of the older 5-step scripts; F7 wins where they differ, and the Paint Corps promotions stay. Ray quotes proposals as good for 6 months (his change to the Focus script).
- In the Lovable app she gets three tools through the bridge's `window.claude.use('f7')`: `f7_lookup` (situation → plays and pages), `f7_pages` (exact pages) and `f7_ray_notes`. Answers lead with **Say:** the exact line, then **Play:** name and page. In the Claude artifact, F7 isn't available and she says so.
- Field Reference "Sales process" card shows the 7 steps and the Red Zone order.
- Tests: F7-H1…H4 (vitest in pcof-process-map) and HAR-08.

## Ops Guru · Calendar (Dec 12, 2026)

`#ops-cal`, a tab beside the job board (code in `apps/paint-guru/src/ops.js`, "Calendar" block; CSS at the end of `src/ops.css`). Reads `ops_jobs` and `ops_partners`; writes nothing.
- Month grid on desktop, a week-by-week list on phones (under 700 px). ‹ › Today move the month. Tap any job to open its drawer.
- Each job is a bar from `start` to `end`; with no `end`, it runs `days` work days with Sundays skipped. No `days` shows a dashed one-day bar. The bar color is the job's stage (Colors, Schedule, Crew, Materials, On site, Closeout, Warranty).
- Attention flags (red = act now, amber = check), shown as a count on the bar and listed in the "Needs attention" panel:
  - Red: Needs crew (start within 7 days, no crew accepted); Order materials (within 5 days, not ordered); Past finish date while the job is still before Closeout.
  - Amber: Colors not confirmed within 7 days; Materials not on site within 2 days; Crew paperwork missing (the accepted crew's Trusted Industry Partner profile is incomplete); No job length; Final walk-through not signed; Collect final payment; Open callbacks.
- Open callbacks with a date show as 🔧 on that day. Active jobs with no start date are listed under "Unscheduled".

## Lovable migration, phase 1 (Dec 12, 2026)

Lovable project: **PCOF Process Map** (`c8a5543a-35d3-4394-a6b2-4fffd23af113`), synced both ways with GitHub **raymondfike/pcof-process-map** (branch `main`). Claude edits that repo and pushes; Lovable picks up the pushes. Database changes go through Lovable's AI (repo rule), and API keys go in Lovable Secrets.

- **Shared database:** `public.guru_docs (collection, id, data jsonb, version, …)`.
  - Access: approved team members only (`is_approved_member()`); no anonymous access.
  - Realtime is on, and a trigger bumps `version` on every update (migrations 0002/0003, made by Lovable).
  - Every Guru collection lives here, so all apps share one live database.
- **Bridge:** `src/lib/guru-bridge.ts` in the Lovable repo.
  - Gives the unchanged Guru apps `window.claude.use('db' | 'user')`, with the same document API as Claude artifacts (collection/doc/get/set/update/delete/onSnapshot/where/orderBy/limit).
  - `isOwner()` is true for raymond@paintcorps.com and raymond.fike@gmail.com.
  - `mcp`, `sample` and `downloads` resolve null for now; the pages already handle that.
  - Unit tests: `src/lib/guru-bridge.test.ts`.
- **Pages:** `/gurus/estimate` and `/gurus/paint` (route `src/routes/gurus/$app.tsx`) show `public/guru-apps/*.html` in a same-origin frame for approved members. The Process Map header links to both.
- **Export:** after changing either app here, run `python3 tools/export-to-lovable.py ../pcof-process-map`, then commit and push that repo. The export adds the bridge script and points the cross-links at the Lovable routes.
- **Sold → Ops:** Estimate Guru v87 posts `events/sold-<estimateId>-<packageId>` (`kind: "sold-package"`) when a package is sold or changes. Ops Guru applies unprocessed events with `applySold` and marks them `processed`. This is instant in Lovable. In the Claude artifacts the event list stays local and unused, and the Drive inbox and hourly sync carry on.
- **Next:** import the current Claude data (estimates, jobs, partners, Sales/Budget/CoS records) into `guru_docs`, load the ZZTEST data, run Test Guru in Lovable, then wire Housecall Pro, Asana and photo storage through Lovable server functions.

## Test Guru and the ZZTEST test set (Dec 12, 2026)

Test Guru (`#test`, PCOF-07) is in the Paint Guru menu. It runs 92 tests across every Guru: core, the Estimate Guru pricing engine (regression and behaviour), pricing against the PCFW bid sheet, OW rates and three real OW quotes, Ops Guru, partners, Sales, Budget, cross-app handoffs, live data health, and Estimate Guru screen tests that run in Claude's browser harness.

- **Data set:** `tests/fixtures/zztest-dataset.json`, also stored in the Paint Corps Project as `tests/zztest-dataset.json`. It is 100% fictitious, and every name and id starts with `ZZTEST` / `zztest`. See `tests/TEST-GURU.md` for the convention, the contents and the full test index.
- **Build:**
  - `python3 tests/tools/extract-engine.py` copies the engine from Estimate Guru.
  - `node tests/tools/build-fixtures.js` recomputes the golden prices.
  - `python3 tests/tools/inline-testguru.py` inlines the data set, engine copy, `src/testguru.css` and `src/testguru.js` into Paint Guru between the `TESTGURU` markers and adds the menu entry.
- **Hooks:** modules expose their logic for tests on `window.PCOF_TEST_HOOKS`:
  - `ops`: stageOf, tags, sync, spanOf, attn, guess, msg, laborOf, findJob, applySold, and `withState(jobs, partners, fn, mcp)`, which swaps in test data and mutes pop-ups.
  - `sales`: terrOf, estStatus, matchCat, parseCSV, mapHeaders, planMonth.
  - `budget`: bankCash, bookCash, daysIn.
- **Collections:** `test_results/{testId}`, `test_bugs/{testId}` (open / queued / accepted / fixed, with fix, aiFix, acceptNote and asanaGid) and `test_runs/{runId}`. Tests write only ZZTEST records elsewhere and delete them; **Clean up test data** removes leftovers.
- **Bugs:**
  - **Select fix for execution** queues the bug and adds an Asana task; then ask Claude to "run the queued Test Guru fixes".
  - **Ask Claude for a fix** uses the `sample` capability (now declared).
  - **Mark accepted** takes an optional reason.
  - A passing re-run closes an open or queued bug; accepted bugs stay accepted.

## Sold jobs in real time: Estimate Guru → Ops Guru (Dec 12, 2026)

The two apps can't share a database, so a Google Drive folder is the handoff:
**"Paint Guru – Ops inbox (sold jobs)"** (`1dfeaRiknz1gONcsR1ZLNRtOw0Eppr0N8`, in Ray's My Drive).

- **Estimate Guru (v86):** when `stampSold` sets or changes a package's `sold` (marked Sold, or the price, option or labor changes on a sold package), it waits for the estimate to save, then writes `sold-<estimateId>-<packageId>-<ms>.json` to the inbox (`create_file`, `textContent`). The file holds `{v, kind:"sold-package", estimateId, packageId, packageName, tier, customer, address, phone, email, isGc, value, sold, jobType, pkg, products, photosUrl (the package's Drive photo folder), scope}`. The scope is the sync header line, GC contact, job notes and the full Housecall Pro scope of work. If the write fails, it retries every 60 s.
- **Ops Guru:** while it is open, it reads the inbox (`search_files` + `read_file_content`) on open, when the job list loads, every 60 s and when the tab comes back into view.
  - The file's job is matched in this order:
    1. `pg-<estimateId>-<packageId>` or `source.estimateId` + `packageId`
    2. `source.pgEstimateId`
    3. exactly one active Housecall Pro job (`source.app:"hcp"`) with no estimate link and the same customer name and street (street words like Dr/Drive are normalized). It gets linked by setting `pgEstimateId`, `packageId`, `packageName` and `tier`.
  - Found: `source.sold` is replaced, and only empty customer, address, phone, photos and value fields are filled. A machine-written scope ("From Paint/Estimate Guru estimate:") is refreshed. Anything typed in Ops (offers, laborOffer, dates, checks, HCP fields) is never touched.
  - Not found: a new `pg-<estimateId>-<packageId>` job is created with the same shape as the hourly sync, plus `photosUrl` and the full scope.
  - Afterwards the file is renamed `done-…`, or `skipped-…` if unreadable. A toast says what happened.
- Declarations: Paint Guru's Google Drive tools now include `read_file_content` and `update_file`; Estimate Guru already had `create_file`.
- The hourly "Estimate Guru → Ops Guru sold-job sync" stays as the backstop, for sold packages saved where connectors aren't available or while Ops Guru isn't open. It uses the same job id and `pgEstimateId` guard, so it doesn't duplicate inbox jobs.

## Ops Guru · crew offer and estimate link fixes (Dec 12, 2026)

- A crew offer with blank or $0 pay uses the job's labor offer (`laborOf`: `laborOffer`, else `source.sold.labor`). This applies in the pay box (shown as "$X (estimate)"), the Discord offer and the closeout crew-pay total.
- When a crew offer is out but not accepted, the job shows "Waiting on crew to accept" on the board and "Crew offered, not accepted yet" on the calendar. That flag is amber, or red within 2 days of start. "Needs crew" now means no offer has gone out.
- Jobs with no linked estimate (usually backfilled from Housecall Pro) have a "Link estimate" box in the drawer. Paste the Estimate Guru link (`#est-<id>`) or the id, and it sets `source.pgEstimateId`; the hourly sync then copies `source.sold` (its duplicate guard matches on `pgEstimateId`). Without the link, the sync would create a second `pg-…` job for the same customer.
- Sistrunk (`hcp-32`) was linked by hand on Dec 12 to estimate `45lr9e8f8abd4eef0du4`, with its sold details ($342 sub labor, Best, Emerald Interior).

## Estimate Guru · Send rooms to Popcorn (v85, Dec 12, 2026)

In an interior package, "🔁 Send rooms to Popcorn" lists the rooms that have L and W. Ticked rooms go to an existing popcorn package or a new one (name, L, W, plus a `fromPkg`/`fromRoom` link). By default, the ceilings of those rooms are turned off in the interior package so they aren't priced twice. Sending again updates linked rooms instead of adding them twice. In the popcorn package, "Update from Interior" pulls later size or name changes across.

## Ops Guru · Trusted Industry Partners (Dec 11, 2026)

Subcontractor crew profiles at `#ops-partners` (tab beside the job board; source `apps/paint-guru/src/partners.js` and `partners.css`).

- Profile: contact, crew size, status (Onboarding / Active / Paused), products they can produce (the Estimate Guru packages plus fence/deck stain, drywall, wallpaper), paperwork (Sub agreement, W-9, COI with expiration, background check: Missing / Requested / Received, needs review / On file), notes, Gmail label.
- Ready to schedule = Active and every document On file (COI not expired). The future schedule only offers a job to partners who can produce its product.
- Paperwork files: Google Drive "Trusted Industry Partners" (folder `1ElEprGRkzWF5JKUJfCGbnbrrWRQ5PZRW`), one subfolder per partner. New partners get a folder automatically.
- Asana: "Create paperwork checklist" makes `<name>: partner paperwork` in Frisco Operations (This Week) with a subtask per missing document. Setting a document On file closes its subtask.
- Job board crew offers: pick the crew from a dropdown of partners (sorted by who can do the job type and has paperwork complete; "Other" for anyone else), with a warning when paperwork is missing. Each profile lists the jobs it was offered.
- Open estimate (Dec 11): the job drawer has "Open estimate in Estimate Guru" when the job has `source.estimateId`/`pgEstimateId`; it links to `https://claude.ai/artifact/XbYe7V6C8wDEQ8LRU6dm3E#est-<id>`, which Estimate Guru (v82) opens on load.
- Labor offer (Dec 11): defaults to the sold option's sub labor $ from Estimate Guru (`source.sold.labor`, synced hourly), editable on the job (`laborOffer`) and per crew offer; Housecall Pro-backfilled jobs have no estimate labor, so it's typed in.
- Discord offer (Dec 11): job type, package, products and a Drive photos link live on the job (defaulted from the Housecall Pro scope line). "Copy offer" on each offer row copies the Discord template (customer, address, job type, start date and length, labor offer, package, products, PM, scope, photos link, pay terms, accept/decline). "Find job photos in Drive" locates the Estimate Guru photo folder (Google Drive `search_files`).
- Seeded from the Sub Paperwork Tracker sheet (6 subs). The Morning Run still reads the sheet; switching it to `ops_partners` is the next step.

## Working rules

- The live artifact is the source of truth until the Lovable move. After any change to a live app or a scheduled task, re-export it here and commit.
- Never commit secrets or customer data.
- Workbook and model files stay in OneDrive (versioned by date), not here.

## User notes

Ray's list of new features and bug fixes (mirrors section 9 of the Master Index). Not started unless marked.

1. Weather checker for exterior projects.
2. Materials list connection from the quote (Estimate Guru) into Ops Guru.
3. Drop-down button for the task assignee that includes Ray.
4. Budget Guru cash on hand fix (Dec 4, 2026): cash comes from the Navy Federal balance, QuickBooks shown beside it as the book balance with the gap flagged (part 2, built). On hold: part 1, a daily automatic bank balance (Navy Federal email alert read from Gmail; fallback the QuickBooks Banking page; after Lovable, Plaid); part 3, keep the gap small (QuickBooks bank rules, Housecall Pro payments matched to deposits instead of Undeposited funds, Chase card cleanup, Morning Run to-do when the gap is large). Asana: https://app.asana.com/1/1217242453417953/project/1220937299370410/task/1221169704909050

## Pending

- Process Map (Lovable): database and sign-in built; the map screen is waiting on Lovable credits. See `apps/process-map/STATUS.md`.

- Chief of Staff phase 2: Ops Guru is done (Dec 3). Next: the same sign-off link for the other Gurus.

- Done Dec 11, 2026: the sold-job sync now copies `package.sold` (price, option, products, labor $) into the Ops job's `source.sold`, and the Dec 3 duplicate guard is live.

- Data-ownership build-out (see `docs/data-ownership.md`): nightly HCP sync, read-only HCP fields in Ops Guru, "Send to Housecall Pro" in Estimate Guru (v70) and "Send job cost to Housecall Pro" in Ops Guru are built. Still open: the Morning Run should read `hcp_sync_log` exceptions (task edit needs Ray's approval).
- Estimate Guru's public link is pinned to an old version and the artifact is public (its saved estimates hold customer details). Ray to set it private, or move the public link forward, from the Share menu.

### Dec 4, 2026: manual push buttons
Estimate Guru "Send to Housecall Pro" (v70) and Ops Guru "Send job cost to Housecall Pro" are built. Desktop app on the PC only. See docs/data-ownership.md.

### Squadron theme in Lovable (Dec 13, 2026; night look changed Dec 16, 2026)
- **Night (default), since Dec 16: "4a · Steel, Blue Command"**, picked from the night look options canvas (https://claude.ai/artifact/SBE1Q2uyVTiWo1TR4D86wJ): gunmetal background (#11161E), steel cards (#1C2431, borders #34405A), white text (#F4F6FA) with silver secondary text (#AFB8C6), Air Force blue top bar (#0E2A63) with a blood-stripe red line (#C8283F), bright Air Force blue buttons and selected tabs (#1F4FB4, white text), light Air Force blue highlights (#6E9BEA). No gold, coyote or khaki at night.
- The Dec 13 night look ("Coyote Night on Midnight", from https://claude.ai/artifact/PFeXHnWerr4X9RHRHU9TYP) is retired.
- Ops column headers: Marine trouser blue RAL 5002 (#2F4D86) framed in blood-stripe red, in both looks.
- Daytime (unchanged): sand background, white panels, RAL 5002 actions, Marine gold stripe (#FFC72C) under the top bar; switch with the sun/moon button in the Guru bar (saved per browser as `pcof-theme`). Both Gurus follow it.
- Status colors in both looks: red = problem, amber (#E9B949 at night) = needs attention, green = on track.
- Fonts: Chakra Petch (headings, numbers), Manrope (body). Icons: lucide, no emoji.
- Guru apps: `tools/lovable-theme/squadron.css` is copied into the Lovable app and linked only from the Lovable copies; the Claude artifacts keep their own look.
- Lovable shell: tokens in `src/styles.css` (`:root` = daytime, `.dark` = night; at night brand-navy = the Air Force blue bar, brand-gold = the blood-stripe line, brand-khaki/coyote = silver tones), fonts in `src/routes/__root.tsx`.
- Landing (Dec 16): after sign-in, and when opening paint-guru-pcof.lovable.app, everyone who can open the Guru Hub lands there; the Process Map link still opens the map.

### Estimate Guru v92: price bar (Dec 16, 2026)
- The pinned price bar uses the night steel panel (#1C2431) with a 3px blood-stripe top instead of the old navy; daytime follows the day theme.
- New box in the middle of the bar (Internal view only): **OW** and **Sheet** (PCFW bid sheet) prices for the open package at its picked tier, each with "% vs ours". Same rates and math as Test Guru's PRC-OWRATE / PRC-SHEET checks: that tool's hours for the surfaces it has rates for, our hours for the rest, our materials, its GP (OW 55/60/65, sheet 56/59/62), × 1.03, plus consult/partner/add-ons, project minimum kept. Coverage: Interior both; Exterior both (siding at their rates, the rest matches ours); Popcorn and Cabinets sheet only; Epoxy, Repairs, Lime wash n/a. Hover a price for its hours and GP.
- Test: HAR-07 (`tests/tools/estimate/price-bar-refs.py`).

### Stencil icons and the guru suite icon (Dec 16, 2026)
- **No emoji in the app UI.** Every icon is a lucide shape drawn "Stencil" style: stroke 2.4, square line ends, sharp corners. In Lovable a global `svg.lucide` rule does this; in the Guru pages an `ico()` helper (Estimate Guru) / `PG_ICO()` (Guru Hub) draws them.
- Approved list (icons canvas https://claude.ai/artifact/9Nzuw36hpyELy9jBBcntMe): packages Exterior house, Interior sofa, Cabinets archive, **Popcorn popcorn** (changed by Ray), Epoxy grid-2x2, Repairs hammer, Lime wash paintbrush; Notes notebook-pen, photo note sticky-note, Appointments calendar-days, Map map-pin, Directions car-front, Photo camera, no preview image, Drive folder folder-open, Send rooms repeat, Delete trash-2, Download download, Email PDF mail, Done check, Warning triangle-alert; Guru Hub sidebar Home layout-dashboard, Estimate calculator, Budget circle-dollar-sign, Sales trending-up, Chief of Staff star, Ops clipboard-list, Test flask-conical, Process Map workflow, Partners handshake, Callback wrench; Lovable top bar Process Map workflow, Estimate calculator, Guru Hub layout-dashboard, Receipts receipt, Team users, Import upload.
- Stays as text: the Discord crew-offer emoji, the 🚨 in Gmail/Asana/Calendar names, the red PC franchise tile. Copied summaries say "Warning:". The legacy "Export all … (for the Lovable move)" buttons are gone.
- **Suite icon:** the seated guru holding up a red paint can — white guru, blood-stripe red can (#C8283F), gunship tile (#11161E). Used as the Estimate Guru header mark (v91), on the Guru Hub home, on the Lovable sign-in page (`GuruMark.tsx`), and as the favicon, home-screen icon and web-app manifest icon.

### Receipts (Budget Guru feature, Dec 16, 2026)
Live at https://paint-guru-pcof.lovable.app/gurus/receipts. Snap or upload, AI reading, Drive backup, review queue, Send to QuickBooks (manual, Budget Guru only), daily 5:05 AM scan of Gmail and the Drive inbox, unpaid bills to Asana and Budget Guru, Sherwin-Williams account option, Morning Run step 4c. Full notes: docs/receipts.md.

### Moving real data into Lovable (Dec 12, 2026)
- **Estimate Guru v88**: Saved → "⬇ Export all Estimate Guru data" downloads one JSON file (estimates, sessions, notes, pricing history/settings, events).
- **Paint Guru**: Home (owner only) → "⬇ Export all Paint Guru data" downloads one JSON file of every Paint Guru collection (Ops, Partners, Budget, Sales, Chief of Staff, shared metrics, access, Test Guru history).
- Both buttons are hidden when the apps run inside Lovable (`window.__guruLovable`, set by the bridge shim).
- **Lovable `/gurus/import`** (owner only, linked as "Import data" in the Guru bar): drop both files, see record counts per collection and how many already exist, tick what to bring over (events and test history are off by default), then import. Records are upserted into `guru_docs` in batches of 100. Unticking "Replace" keeps records already there.
- Customer data never goes through GitHub: Ray downloads the files and uploads them himself.
