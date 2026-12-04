# PCOF Process Map — spec (v1, Dec 3, 2026)

The master working document for the PAINT CORPS of Frisco lead-to-warranty process. Part of the PCOF Guru suite. Built in Lovable (React + Lovable Cloud database). This file is the source of the build prompt and the seed data.

Purpose: (a) understand the full flow, (b) attach metrics to each step, (c) let Ray and Stephen decide who owns what.

## Design rules
- Visual, not a spreadsheet. Swimlanes run top to bottom (one lane per phase); steps run left to right inside a lane as cards joined by arrows.
- Each card: step title, one-line description, owner badge (editable), artifact chips (clickable), metric tiles, and an ownership status ("Proposed" until Ray and Stephen agree, then "Agreed").
- Missing artifacts and missing metric data are dashed red placeholders: the visible to-do list.
- Drag to reorder steps inside a lane or move them to another lane. Add, edit, delete steps, artifacts and metrics in a side panel.
- A "View by owner" toggle regroups the same cards into lanes by owner (Ray, Stephen, Service center, Craig Kish's team, Crew, Customer) for the ownership conversation.
- A "To-do" counter in the header: number of missing artifacts + missing data sources + unagreed owners.

## Owners
Ray (CEO: everything but ops), Stephen (COO: ops), Service center (Five9 / Service Center Pro), Craig Kish's team (Front Porch Solutions), Crew / sub, Customer, Clyde (automation). Step-level owners below are proposals to confirm with Stephen.

## Lanes and steps (seed)

### 1. Lead generation
1. **Paid and inbound lead sources** — Facebook ads, Google Ads, Google LSA, website, main line. Owner: Ray. Artifacts: Marketing plan / budget by channel (MISSING).
2. **Warm leads** — referrals, business development (incl. BNI), repeat customers. Handled differently from cold inbound; flow not mapped yet. Owner: Ray. Artifacts: Warm lead process (MISSING), Referral program (MISSING).

### 2. Booking
3. **Lead intake by Craig Kish's team** — converts the lead to an outbound request in Housecall Pro. Owner: Craig Kish's team. Artifacts: Craig Kish's intake process (MISSING; black box).
4. **Service center outbound calls (5–6 attempts)** — scripted calls until the customer is reached. Owner: Service center. Artifacts: PAINT CORPS of Frisco Script (Service Center Pro) https://docs.google.com/document/d/1jprh1qpGrD7VSXyOgpClrzq3hEBeTerl9DImF4YHSwE/edit ; PAINT CORPS – Appointment Setter Scripts https://docs.google.com/document/d/1pB-5cJdPA3QXT8jeQsMWQzqKxJHHZKOJaUV_4G2T1Cw/edit ; Attempt cadence (timing of each attempt) (MISSING).
5. **Estimate booked on Ray's calendar** — Acuity booking with name, phone, address, ZIP, service, source. Owner: Service center. Artifacts: Appointment Scheduling SOP https://claude.ai/artifact/4zLNebfnW7832aUqctHB9p ; Territory ZIP rules (Frisco vs Paint Corps DFW) (MISSING as a shareable doc).
6. **Warm lead booking** — Ray books warm leads directly. Owner: Ray. Artifacts: Warm lead booking steps (MISSING).

### 3. Sales
7. **Day-before consult prep** — lead notes, Google Maps, territory ZIP, confirm appointment, pre-fill the estimator. Created automatically by Clyde (Morning Run). Owner: Ray. Artifacts: Morning Run preset task sets https://github.com/raymondfike/pcof-guru/blob/main/scheduled-tasks/pcof-morning-run.md ; Sales Guru https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae.
8. **On-site appointment: F7 sales script** — Owner: Ray. Artifacts: Step 1 – Focus https://drive.google.com/file/d/1rlR5vpTv8MEHnWpmcvaIp-HUuaEyVajg/view ; Step 2 – Fast-Resolution https://drive.google.com/file/d/1dZiwRqyWitnOhlAWjBp51LfUxG4Z9V6d/view ; Step 3 – Faith Pitch Deck https://drive.google.com/file/d/1ZK_wRPeX2KB-NBCC6ClYX_cFq7Ylgrbb/view ; Step 4 – Fix Pitch Deck https://drive.google.com/file/d/12c1dvpreK4ZFphfwpCbNiC2PT_SX0_hW/view ; Step 5 – Finance https://drive.google.com/file/d/15JV_8m1X1SAJ9s-IZU7AlERcl5usofuN/view ; Be Back Script https://drive.google.com/file/d/1gead-6aDsH-T9feLBgG1FUE5tuOvEXP4/view ; F7 steps 6–7 (MISSING: confirm what they are).
9. **Estimate on site** — one or more options (Basic/Better/Best). Owner: Ray. Artifacts: Paint Guru estimator https://claude.ai/artifact/XbYe7V6C8wDEQ8LRU6dm3E.
10. **Close: deposit and contract** — Owner: Ray. Artifacts: Contract / signing process (MISSING); Deposit policy (MISSING).
11. **Follow-up cadence v1** — same day, day 2, day 5, day 10, day 21, then quarterly nurture. Owner: Ray. Artifacts: PCOF Job Lifecycle – Lead to Warranty https://claude.ai/artifact/Hud5jU7RVYSciMR1e15EEE ; Follow-up message templates (MISSING); Quarterly nurture list (MISSING).

### 4. Ops pre-start
12. **Hand-off to ops** — sold package becomes an Ops Guru job (hourly sync). Owner: Clyde (automation), accountable Stephen. Artifacts: Ops Guru https://claude.ai/artifact/UWBZ3XeWBPFwjjbqhEPv69 ; Ops Guru – Design Notes https://claude.ai/artifact/DRej4aDUwfeKc7jokDg4nm.
13. **Colors** — colors appointment, colors confirmed and recorded. Owner: Stephen. Artifacts: Colors consult checklist (MISSING).
14. **Schedule** — job length in days, start and finish dates agreed with the customer. Owner: Stephen. Artifacts: Production rates / job-length guide (MISSING).
15. **Crew proposal and offer** — details, pictures, pay, coating systems, scope; crew accepts or declines (on a decline, offer to the next crew). Owner: Stephen. Artifacts: Frisco Subcontractor Agreement https://docs.google.com/document/d/1Wx1PX4ngVzBnSN2g9Hf_r14BQNSh7MlHCAjHasePwb4/edit ; Subcontractor Phone Interview Script https://drive.google.com/file/d/1IUTTiWf1uTeHPIDWwnohCm8k59UhFRh_/view ; Sub Paperwork Tracker https://docs.google.com/spreadsheets/d/1KHeX4qrczmjL4gszf1gB1iP5CfzEeiOEXg9GOd7XIV4/edit ; Crew proposal template (MISSING); Crew pay rates (MISSING).
16. **Materials** — order, pick up or deliver, on site. Owner: Stephen. Artifacts: Materials list from the estimate (MISSING: user note #2).

### 5. Execution
17. **Scope walk-through** — crew lead, PM and customer. Owner: Stephen. Artifacts: Walk-through checklist (MISSING).
18. **Prep** — Owner: Crew. Artifacts: Prep standards (MISSING); Hardware removal log (in Ops Guru).
19. **Execute scope** — Owner: Crew. Artifacts: Coating systems / specs (Paint Guru) https://claude.ai/artifact/XbYe7V6C8wDEQ8LRU6dm3E ; Daily update template for Discord (MISSING).
20. **Final walk-through signed** — customer and crew lead; starts the warranty (Best 5 years, Better 3, Basic 2, against paint failure). Owner: Stephen. Artifacts: Final walk-through sign-off form (MISSING).

### 6. Closeout and warranty
21. **Final payment** — collected in Housecall Pro. Owner: Stephen. Artifacts: Payment terms (MISSING).
22. **Review request** — Owner: Stephen. Artifacts: Review request template (MISSING).
23. **Pay crew** — Owner: Stephen. Artifacts: Sub pay process (MISSING).
24. **Job costing** — final material quantities entered; job cost in Housecall Pro. Owner: Stephen. Artifacts: Job costing steps (MISSING).
25. **Warranty callbacks and touch-ups** — Best 5 years, Better 3, Basic 2 from the signed final walk-through. Owner: Stephen. Artifacts: Warranty terms (in the HCP estimate templates and the Estimate Guru scope); Callback log (in Ops Guru).

## Metrics (seed), attached to steps

Each metric has: name, step, formula, unit, breakdown (by channel or not), data source, source status (Live / Partial / Missing), and monthly values (entered by hand in v1; a nightly sync from the Gurus later).

| Metric | Step | Formula | Data source | Status |
| --- | --- | --- | --- | --- |
| Leads by channel | 1 + 2 | count of new leads per month, by channel | Sales Guru `sales_leads` (Service Center emails, Acuity "How did you hear", HCP) | Partial: many leads have source "Not captured" |
| Marketing spend by channel | 1 | dollars per channel per month | QuickBooks via Budget Guru; Facebook Ads, Google Ads, LSA billing | Missing: spend isn't split by channel in QuickBooks yet |
| Cost per lead, by channel | 1 | marketing spend (channel) ÷ leads (channel) | the two above | Missing (needs spend by channel) |
| Booking-function spend | 4 | Service Center Pro / Five9 + Zirtual + Craig Kish's team, per month | QuickBooks via Budget Guru | Partial |
| Cost per booked appointment, by channel | 5 | (marketing spend (channel) + allocated booking spend (channel)) ÷ booked appointments (channel) | spend + allocation below + Sales Guru `appt_set` leads | Missing (needs spend by channel) |
| Set rate | 5 | booked estimates ÷ leads, by channel | Sales Guru | Live (monthly) |
| Lead in → 1st contact | 4 | median minutes from lead created to first outbound call | lead timestamp (Craig Kish's team / HCP request) + Five9 call emails (Sales Guru `sales_calls`) | Partial: true lead-in time isn't captured |
| 1st → 2nd contact, and each scripted attempt | 4 | median hours between attempt n and n+1; attempts per lead | Five9 call emails | Live |
| Time to booking | 5 | median days from lead in to "Appointment Scheduled" | Sales Guru | Partial |
| Conversion rate (estimate → sold) | 9–11 | sold ÷ estimates given, overall and by follow-up step | Sales Guru `sales_estimates`, HCP approvals | Live |
| Close rate by follow-up step | 11 | share of sales won at each cadence step | follow-up tasks in Asana + HCP | Missing |
| Time to job start | 12–14 | median days from sold to job start | HCP approval date + Ops Guru `start` | Partial |
| Time to job completion | 17–20 | median days from start to final walk-through signed | Ops Guru `start` → `finalWalk` | Partial |
| Warranty issues | 25 | callbacks per completed job; open callbacks | Ops Guru `callbacks` | Live |

### Allocating booking-function spend to channels (proposed)
Pool the month's booking spend, then split it by the work each channel's leads created:
1. **Service center (Five9 / Service Center Pro, Zirtual):** split by Five9 talk minutes per channel (sum of call durations for leads from that channel, from the per-call emails Sales Guru already stores). If minutes are missing, use the number of call attempts per channel. If both are missing, use share of leads.
2. **Craig Kish's team:** split by share of cold leads (they handle each cold lead once, so lead count is the fair driver).
3. **Warm channels** (referral, BD, repeat) get no booking spend when Ray books them directly.
4. Show the method used on the tile ("by minutes", "by attempts", "by lead share").
