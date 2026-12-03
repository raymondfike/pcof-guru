# PCOF Guru

Source for the Guru suite that runs PAINT CORPS of Frisco. Each app is a single-page Claude artifact; this repo is the backup, the change history, and the starting point for the move to Lovable.

Start here for the big picture: **[PCOF Guru – Master Index](https://claude.ai/artifact/TbkyVnXtuSU45KSjHyUMZ4)** (where everything lives, what runs when, open items).

## What's in here

| Path | What it is | Live app |
| --- | --- | --- |
| `apps/pcof-guru/index.html` | Umbrella app: Budget, Sales, Chief of Staff and Ops Guru tabs; Process Map in the Guru menu (source for the Ops tab in `apps/pcof-guru/src/`) | https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae |
| `apps/paint-guru/index.html` | Paint Guru: coatings chat, field reference, estimator | https://claude.ai/artifact/XbYe7V6C8wDEQ8LRU6dm3E |
| `apps/ops-guru/index.html` | Old standalone Ops Guru board (retired Dec 3, 2026; kept for history). Live page is now `apps/ops-guru/moved.html`, pointing to the Ops tab | https://claude.ai/artifact/UWBZ3XeWBPFwjjbqhEPv69 |
| `scheduled-tasks/*.md` | Instructions for each scheduled task (the automation "code") | claude.ai scheduled tasks |
| `patches/` | Changes written but not yet published to a live app | |

## Data

App data (estimates, leads, actuals, jobs) lives in each artifact's database, not in this repo. Collections by app:

- **PCOF Guru:** `cos_briefs`; `ops_jobs`; `sales_calls`, `sales_leads`, `sales_estimates`, `sales_settings`, `sales_sync_log`; `budget_actuals`, `budget_settings`, `budget_sync_log`; `shared_metrics`
- **Paint Guru:** `estimates`, `sessions`, `notes`, `data/pricing/history`
- **Ops Guru (retired):** `jobs` (3 jobs, copied to PCOF Guru `ops_jobs` Dec 3)

## Runtime capabilities declared

- **Paint Guru:** `db` (rule: `data/pricing` read view, write admin), `downloads`, `mcp` (Claude browser, Google Calendar, Gmail, Google Drive), `sample` (images), `user`
- **Ops Guru (retired):** `db`, `user`
- **PCOF Guru:** `db`, `user`, `mcp` (Asana: `create_tasks`, `update_tasks`, `get_task`)

## Guru session rules (decided Dec 2, 2026)

- **Every Guru session, voice or text:** at the start, load the [Master Index](https://claude.ai/artifact/TbkyVnXtuSU45KSjHyUMZ4). At the end, update BOTH the Master Index and this repo so they stay in sync.
- **Driving (voice) sessions:** always end in an Asana task in "Frisco Operations" holding a ready-to-paste text-chat prompt with everything needed to finish at the desk, including the Master Index and GitHub update.
- **Fail-safe:** create that Asana task as soon as the session turns into real Guru work, and update it as you go, so nothing is lost if the session or usage runs out.
- **Rule of thumb:** Asana holds the tasks, the Gurus hold the workflow, checklists and sign-offs, and signing off in a Guru closes the Asana task (phase 2). The morning brief is the front door.

## Chief of Staff ("Clyde")

Runs as the PCOF Morning Run (`scheduled-tasks/pcof-morning-run.md`, v3 Dec 3, 2026) and shows in the PCOF Guru app's Chief of Staff tab (`cos_briefs`).

- Tasks live in Asana ("Frisco Operations", GID 1220937299370410). The calendar gets purple `TO-DO:` blocks that link each task; red 🚨 for hard deadlines. A block turns gray once every task in it is done in Asana; open tasks roll into today's blocks.
- Event prep presets: one Asana task plus checklist for consults (day before), colors appointments (day before), material pickups (day before), job starts (3 days before) and final walk-throughs (day before).
- Hand-offs: assign the Asana task to Stephen. It stays on Ray's blocks tagged "→ Stephen" and leads the daily "Stephen Brief" doc, which Ray reviews and sends.
- Ops Guru sign-offs: "+ Asana" or "→ Stephen" on a step creates its Asana task (This Week, linked in `job.asana[stepId]`). Ticking the step in Ops Guru closes that task; unticking reopens it.
- Email: never sends. VSB staff are tagged and listed first; Rainy Day mail is labelled and archived.

## Working rules

- The live artifact is the source of truth until the Lovable move. After any change to a live app or a scheduled task, re-export it here and commit.
- Never commit secrets or customer data.
- Workbook and model files stay in OneDrive (versioned by date), not here.

## User notes

Ray's list of new features and bug fixes (mirrors section 9 of the Master Index). Not started unless marked.

1. Weather checker for exterior projects.
2. Materials list connection from the quote (Paint Guru) into Ops Guru.
3. Drop-down button for the task assignee that includes Ray.

## Pending

- Process Map (Lovable): database and sign-in built; the map screen is waiting on Lovable credits. See `apps/process-map/STATUS.md`.


- Chief of Staff phase 2: Ops Guru is done (Dec 3). Next: the same sign-off link for the other Gurus.

- `patches/paint-guru-save-sold-price.patch`: Paint Guru saves each Sold package's price, tier and package so Ops Guru can pick up job values. Written Dec 1, 2026; not yet published to the live app.
