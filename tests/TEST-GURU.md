# Test Guru: ZZTEST test set and catalog

Permanent test set for the Paint Guru suite, used before and after the Lovable migration. Everything here is fictitious.

**Where it lives:**
- Test Guru is in the Paint Guru app menu (`#test`).
- The data set is `tests/zztest-dataset.json` in this Project and `tests/fixtures/zztest-dataset.json` in GitHub raymondfike/pcof-guru.
- The builders are in `tests/tools/` in GitHub.

## Naming convention
- Customers, partners, rooms and cases are named `ZZTEST-<AREA>-<NN> <what it tests>`, e.g. `ZZTEST-JOB-02 Crew Offered` or `ZZTEST-TIP-02 Missing COI`.
- Rooms are named `ZZTEST <Room>`.
- Ids start with `zztest-` (Ops jobs `zztest-job-NN`, partners `zztest-tip-NN`). Sold-job ids are `pg-zztest…`, and Drive inbox files are `sold-zztest…`.
- Phones are `(000) 000-00NN`, addresses are `<n> ZZTEST Way, Testville, TX 00001`, and emails are `zztestNN@example.com`.
- Search for `ZZTEST` or `zztest` anywhere to find test data. Tests delete what they create; **Clean up test data** in Test Guru removes anything left over.

## What the data set holds
- **18 Estimate Guru engine cases** (ZZTEST-EST-01…18): interior roll and spray, primer with spot primer, a small job at the minimum, heavy trim, sundries out, color consult, exterior siding, doors only, a fence, two cabinet jobs, two popcorn jobs, two epoxy jobs, lime wash and repairs. Each carries golden prices from today's engine as the regression baseline.
- **3 real OW quotes rebuilt with ZZTEST names** (ZZTEST-OWREF-01…03; measurements only): six rooms, walls and ceilings (OW 25 h, $2,781 / $3,497 / $4,300); 20 large cabinet doors (OW 45 h, $4,275 / $4,818 / $5,649); ten rooms with primer + 1 coat (OW $10,899 / $13,068 / $15,634).
- **Pricing references:**
  - PCFW bid sheet: interior walls and ceilings 140/182 sq ft/hr, base and crown 75/97, doors 40/75, frames 30/150; primer at the first-coat speed; GP 56/59/62; cabinet hours per piece; popcorn removal 30 and skim 60; siding 130/450.
  - OW: walls and ceilings 140/365, primer 365, base and crown 75/195, doors and frames 22/38; GP 55/60/65.
  - Tolerance: ±10% on price, ±15% on hours.
- **11 Ops Guru jobs** covering every stage and every calendar flag. Dates are offsets from the day the test runs.
- **3 partners:** complete, missing COI, and expired COI.
- **2 sold-package handoff payloads:** one new job, and one that should link a Housecall Pro job instead of duplicating it.
- **Sales:** ZIP territory cases, status and category wording, and a CSV with quoted commas.
- **Budget:** cash documents, bank vs QuickBooks.

## Rebuild after an intended pricing change
```
python3 tests/tools/extract-engine.py      # copy the engine out of Estimate Guru
node tests/tools/build-fixtures.js         # recompute golden prices
python3 tests/tools/inline-testguru.py     # put data set + engine + Test Guru into Paint Guru
```
Then publish Paint Guru. If a price changes on purpose and the data set isn't rebuilt, the EST-REG tests fail.

## Bugs
- A failing test opens a bug (`test_bugs/<testId>`) with a proposed fix.
- **Select fix for execution** queues it and creates an Asana task in Frisco Operations; then ask Claude: "run the queued Test Guru fixes".
- **Ask Claude for a fix** writes a plain-English proposal.
- **Mark accepted** (with an optional reason) keeps a known or intended difference out of the open list.
- A passing re-run closes an open or queued bug.

## Rule: every new feature ships with tests (Dec 16, 2026)
Ray's standing rule: whenever new functionality is built, its Test Guru tests are added in the same change.
- **In-app tests** go in `apps/paint-guru/src/testguru.js` (then `python3 tests/tools/inline-testguru.py`). They cover logic and, where it makes sense, a live read or a ZZTEST write-and-delete as the signed-in person.
- **Harness tests** (`kind: "harness"`) cover what Test Guru can't do from inside the app: screens in Playwright, database rules, and server code. Their scripts live in `tests/tools/<area>/` with a README. Claude runs them and records each result as `test_results/<id>` with `harness: true`.
- **Lovable app code** gets vitest unit tests in raymondfike/pcof-process-map, referenced by a harness test id.
- This index, the Master Index change log and the Project doc `tests/test-guru-catalog.md` are updated with the new ids.

## Test index (116 tests)

### Core app (4)

- `CORE-01` Money and percent formatting _(logic)_
- `CORE-02` Escaping text before it goes on screen _(logic)_
- `CORE-03` Every Guru is registered and reachable from the menu _(logic)_
- `CORE-04` Test data set is loaded _(logic)_

### Estimate Guru engine (30)

- `EST-REG-EST-01` Price unchanged: Interior three rooms brush and roll _(regression)_
- `EST-REG-EST-02` Price unchanged: Same three rooms, spray and back-roll _(regression)_
- `EST-REG-EST-03` Price unchanged: Primer plus two coats, 50% spot primer _(regression)_
- `EST-REG-EST-04` Price unchanged: One small bath (below minimum, labor floor) _(regression)_
- `EST-REG-EST-05` Price unchanged: Trim heavy: crown, windows, 3 doors _(regression)_
- `EST-REG-EST-06` Price unchanged: Interior sundries switched out _(regression)_
- `EST-REG-EST-07` Price unchanged: Interior with $300 color consult _(regression)_
- `EST-REG-EST-08` Price unchanged: Exterior siding 4 sides, fascia, trim, wash _(regression)_
- `EST-REG-EST-09` Price unchanged: Exterior doors only (entry + garage, no minimum) _(regression)_
- `EST-REG-EST-10` Price unchanged: Exterior with 150 LF fence _(regression)_
- `EST-REG-EST-11` Price unchanged: Kitchen cabinets 20 medium doors + 10 drawers _(regression)_
- `EST-REG-EST-12` Price unchanged: Cabinets with box interiors and glass doors _(regression)_
- `EST-REG-EST-13` Price unchanged: Popcorn 1,040 sq ft removal + coating _(regression)_
- `EST-REG-EST-14` Price unchanged: Popcorn painted + asbestos _(regression)_
- `EST-REG-EST-15` Price unchanged: Epoxy 1,200 sq ft flake _(regression)_
- `EST-REG-EST-16` Price unchanged: Epoxy 300 sq ft (below minimum) _(regression)_
- `EST-REG-EST-17` Price unchanged: Lime wash 486 sq ft feature wall _(regression)_
- `EST-REG-EST-18` Price unchanged: Repairs: wood plank, stucco, partner price _(regression)_
- `EST-REG-OWREF-01` Price unchanged: Six rooms, walls + ceilings 2 coats, no trim (OW 2026-11-23) _(regression)_
- `EST-REG-OWREF-02` Price unchanged: Cabinets, 20 large doors, no consult (OW 2026-11-23) _(regression)_
- `EST-REG-OWREF-03` Price unchanged: Ten rooms, primer + 1 coat, GC primer supplied (OW 2026-11-14) _(regression)_
- `EST-INV-01` Basic ≤ Better ≤ Best on every tiered job _(logic)_
- `EST-INV-02` Price = (labor + materials) ÷ (1 − GP) × 1.03 when no minimum applies _(logic)_
- `EST-INV-03` Small jobs get the project minimum and the sub labor floor _(logic)_
- `EST-INV-04` Sundries switch lowers the price; consult adds exactly $300 _(logic)_
- `EST-INV-05` Spray + back-roll is faster than brush and roll _(logic)_
- `EST-INV-06` Exterior doors are priced outside the project minimum _(logic)_
- `EST-INV-07` Cabinet box interiors add 15% labor _(logic)_
- `EST-INV-08` Popcorn: painted and asbestos raise removal hours only _(logic)_
- `EST-INV-09` Cabinet primer is SW Extreme Bond (no STIX) _(logic)_

### Pricing vs bid sheet & OW (27)

- `PRC-SHEET-01` vs PCFW bid sheet: Interior three rooms brush and roll _(pricing)_
- `PRC-OWRATE-01` vs OW rates: Interior three rooms brush and roll _(pricing)_
- `PRC-SHEET-02` vs PCFW bid sheet: Same three rooms, spray and back-roll _(pricing)_
- `PRC-OWRATE-02` vs OW rates: Same three rooms, spray and back-roll _(pricing)_
- `PRC-SHEET-03` vs PCFW bid sheet: Primer plus two coats, 50% spot primer _(pricing)_
- `PRC-OWRATE-03` vs OW rates: Primer plus two coats, 50% spot primer _(pricing)_
- `PRC-SHEET-04` vs PCFW bid sheet: One small bath (below minimum, labor floor) _(pricing)_
- `PRC-OWRATE-04` vs OW rates: One small bath (below minimum, labor floor) _(pricing)_
- `PRC-SHEET-05` vs PCFW bid sheet: Trim heavy: crown, windows, 3 doors _(pricing)_
- `PRC-OWRATE-05` vs OW rates: Trim heavy: crown, windows, 3 doors _(pricing)_
- `PRC-SHEET-06` vs PCFW bid sheet: Interior sundries switched out _(pricing)_
- `PRC-OWRATE-06` vs OW rates: Interior sundries switched out _(pricing)_
- `PRC-SHEET-07` vs PCFW bid sheet: Interior with $300 color consult _(pricing)_
- `PRC-OWRATE-07` vs OW rates: Interior with $300 color consult _(pricing)_
- `PRC-SHEET-08` vs PCFW bid sheet: Exterior siding 4 sides, fascia, trim, wash _(pricing)_
- `PRC-OWRATE-08` vs OW rates: Exterior siding 4 sides, fascia, trim, wash _(pricing)_
- `PRC-SHEET-09` vs PCFW bid sheet: Exterior doors only (entry + garage, no minimum) _(pricing)_
- `PRC-OWRATE-09` vs OW rates: Exterior doors only (entry + garage, no minimum) _(pricing)_
- `PRC-SHEET-10` vs PCFW bid sheet: Exterior with 150 LF fence _(pricing)_
- `PRC-OWRATE-10` vs OW rates: Exterior with 150 LF fence _(pricing)_
- `PRC-SHEET-11` vs PCFW bid sheet: Kitchen cabinets 20 medium doors + 10 drawers _(pricing)_
- `PRC-SHEET-12` vs PCFW bid sheet: Cabinets with box interiors and glass doors _(pricing)_
- `PRC-SHEET-13` vs PCFW bid sheet: Popcorn 1,040 sq ft removal + coating _(pricing)_
- `PRC-SHEET-14` vs PCFW bid sheet: Popcorn painted + asbestos _(pricing)_
- `PRC-OWQUOTE-01` vs a real OW quote: Six rooms, walls + ceilings 2 coats, no trim (OW 2026-11-23) _(pricing)_
- `PRC-OWQUOTE-02` vs a real OW quote: Cabinets, 20 large doors, no consult (OW 2026-11-23) _(pricing)_
- `PRC-OWQUOTE-03` vs a real OW quote: Ten rooms, primer + 1 coat, GC primer supplied (OW 2026-11-14) _(pricing)_

### Ops Guru (7)

- `OPS-01` Each test job lands in the right stage _(logic)_
- `OPS-02` Attention flags match each test job _(logic)_
- `OPS-03` Calendar spans skip Sundays and default to one day _(logic)_
- `OPS-04` Labor offer: typed amount wins, else the sold estimate's labor _(logic)_
- `OPS-05` Discord crew offer has the labor, package and products _(logic)_
- `OPS-06` Accepting a crew offer signs off the crew step and sets the crew lead _(logic)_
- `OPS-07` Board pill: 'Waiting on crew to accept' vs 'Needs crew' _(logic)_

### Trusted Industry Partners (1)

- `TIP-01` Paperwork complete / missing, including an expired COI _(logic)_

### Sales Guru (4)

- `SALES-01` Territory by ZIP (Frisco / DFW / outside / open) _(logic)_
- `SALES-02` Estimate status and category from Housecall Pro wording _(logic)_
- `SALES-03` CSV import: quoted commas, $ amounts and header mapping _(logic)_
- `SALES-04` Sales plan ramp comes from the Budget model _(logic)_

### Budget Guru (2)

- `BUD-01` Budget model: 12 months, revenue = jobs × average sale _(logic)_
- `BUD-02` Cash on hand uses the bank number, never QuickBooks' book balance _(logic)_

### Cross-app (end to end) (5)

- `X-01` Sold package from Estimate Guru creates the Ops job with all details _(e2e)_
- `X-02` Sold package for a Housecall Pro job links it instead of duplicating _(e2e)_
- `X-03` Drive inbox round trip (Estimate Guru → Drive → Ops Guru) _(e2e)_
- `X-04` Partner paperwork shows up on the Ops job and calendar _(e2e)_
- `X-05` Ops job database round trip (write, read, delete a ZZTEST job) _(e2e)_

### Live data health (6)

- `DATA-01` Ops jobs are well formed _(data)_
- `DATA-02` No duplicate active jobs for the same customer and street _(data)_
- `DATA-03` Estimate-linked jobs have their sold details _(data)_
- `DATA-04` Scheduled active jobs have a job length _(data)_
- `DATA-05` Active partners have complete paperwork _(data)_
- `DATA-06` No ZZTEST records left behind _(data)_

### Team & access (8)

- `ACC-01` Team Gurus map to the right Hub tabs (and Estimate Guru link) _(logic)_
- `ACC-02` Your Hub tabs match your Team page access _(e2e, Lovable app only)_
- `ACC-03` The database lets you read only your Gurus' data _(e2e, Lovable app only)_
- `ACC-04` Writes are allowed in your Gurus and refused outside them _(e2e, Lovable app only; a ZZTEST write is deleted straight away)_
- `ACC-H1` Hub shows only a member's Gurus (Ops-only, Estimate+Sales+Budget, admin) _(harness: tests/tools/access/hub-access.py)_
- `ACC-H2` Database rules for a ZZTEST member _(harness: tests/tools/access/rls-check.sql, rolled back)_
- `ACC-H3` Top bar and landing page follow access _(harness: vitest src/lib/access.test.ts)_
- `ACC-H4` Team page guards: can't remove yourself or the last admin _(harness: vitest src/lib/team-rules.test.ts)_

### Receipts (Budget Guru feature) (10)

All are harness tests: vitest in raymondfike/pcof-process-map, `src/lib/receipts.test.ts`, with ZZTEST data. Added Dec 16, 2026.

- `REC-01` Paid or still owed, from the wording (payment received, card ending, amount due, zero balance due, unclear) _(harness)_
- `REC-02a` A clear paid receipt is ready to review _(harness)_
- `REC-02b` A non-expense email is dropped; an unpaid invoice becomes a bill _(harness)_
- `REC-02c` Needs clarification: missing total, Job materials without a job, AI and wording disagree, unknown card, personal purchase without a payer _(harness)_
- `REC-02d` Job picked at capture wins; an unknown AI job id is ignored _(harness)_
- `REC-03` A person's edits: fixing the total clears the question, marking a bill paid moves it to review, ignore and restore _(harness)_
- `REC-04` Duplicates across sources: vendor, total and date within a day, or the same file _(harness)_
- `REC-05` Drive file name, Gmail search from Sep 1, bills by month, queue counts, Send-to-QuickBooks rules, the Asana "Pay" task _(harness)_
- `REC-06` Who can open Receipts: Receipts-only, Budget, others _(harness)_
- `REC-07` Sherwin-Williams account: an SW charge is a paid purchase even with balance-due wording, skips the card check, and the monthly SW statement stays a bill _(harness)_

Database rule check (Lovable migration 0006, rolled back): a Receipts-only member can read and write receipt_items but not budget_actuals; a Budget-only member can read receipt_items.

### Estimate Guru screens (Claude harness) (7)

- `HAR-01` Send interior rooms to a Popcorn package (no duplicates on re-send; ceilings turned off) _(harness)_
- `HAR-02` Materials sheen dropdown saves default / listed / Other… _(harness)_
- `HAR-03` Marking a package Sold writes one inbox file; no file when nothing changed _(harness)_
- `HAR-04` Cabinet rooms, combine and undo keep prices identical _(harness)_
- `HAR-05` Deep link #est-<id> opens the saved estimate _(harness)_
- `HAR-06` GC estimate with no company keeps the customer name as title _(harness)_
- `HAR-07` Price bar shows OW and spreadsheet prices (with % vs ours) for the open package; hidden in Customer view _(harness, tests/tools/estimate/price-bar-refs.py)_
- `HAR-08` Ask Her gets the F7 tools (f7_lookup, f7_pages, f7_ray_notes), the F7 summary and the Say/Play answer format; none of it where F7 isn't available; Field Reference shows the 7 steps and no book script _(harness, tests/tools/estimate/ask-her-f7.py)_

### F7 sales playbook in Ask Her (4)

Added Dec 18, 2026. The book text lives only on the server in the Lovable app (`src/lib/f7/f7-kb.json`, read by `f7.server.ts`), behind sign-in and Estimate or Sales Guru access. Vitest in raymondfike/pcof-process-map, `src/lib/f7-search.test.ts`.

- `F7-H1` The knowledge base has all 158 pages with text, the rebuilt tables (Red Zone flow, Play Finder, worksheet, scorecard), and Ray's notes kept apart from the book _(harness)_
- `F7-H2` A homeowner's words find the right play (spouse, think about it, email it, ChatGPT, most expensive, other quotes, just as good, another project first, Red Zone flow, OLD CARTS), with plays and pages named, size capped _(harness)_
- `F7-H3` The book never sits in a public file, and only server code imports it _(harness)_
- `F7-H4` Who can look it up: signed-in members with Estimate or Sales Guru access; others get "needs Estimate Guru or Sales Guru access" _(harness: server function check in src/lib/f7.functions.ts; run by hand with a member who has neither)_

## First run, Dec 12, 2026 (test harness, mock database)
Results: 76 passed, 8 skipped (6 browser-harness tests, plus 2 siding checks skipped on a doors-only job), and 8 failed. All 8 failures are real pricing differences to review:
- PRC-OWQUOTE-01: Basic is +12.4% over OW on the six-room job.
- PRC-OWQUOTE-03: Best is −14.6% under OW on the ten-room job.
- PRC-SHEET-02 and PRC-OWRATE-02: spray + back-roll is 27–29% faster than the roll rates in the sheet and OW (intended: spray ×1.6).
- PRC-SHEET-03 and PRC-OWRATE-03: primer runs at 365 sq ft/hr against the sheet's 140 (intended since v45, from OW).
- PRC-OWRATE-04: the small bath is 15.2% fewer hours than OW rates.
- PRC-OWRATE-05: on the trim-heavy room, Best is −11.7% under OW (OW doors and frames are slower).
The live data-health tests run against the real database when Ray runs Test Guru.
