# PCOF Guru

Source for the Guru suite that runs PAINT CORPS of Frisco. Each app is a single-page Claude artifact; this repo is the backup, the change history, and the starting point for the move to Lovable.

Start here for the big picture: **[PCOF Guru – Master Index](https://claude.ai/artifact/TbkyVnXtuSU45KSjHyUMZ4)** (where everything lives, what runs when, open items).

## What's in here

| Path | What it is | Live app |
| --- | --- | --- |
| `apps/pcof-guru/index.html` | Umbrella app: Chief of Staff, Sales Guru and Budget Guru tabs | https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae |
| `apps/paint-guru/index.html` | Paint Guru: coatings chat, field reference, estimator | https://claude.ai/artifact/XbYe7V6C8wDEQ8LRU6dm3E |
| `apps/ops-guru/index.html` | Ops Guru: sold job to warranty board | https://claude.ai/artifact/UWBZ3XeWBPFwjjbqhEPv69 |
| `scheduled-tasks/*.md` | Instructions for each scheduled task (the automation "code") | claude.ai scheduled tasks |
| `patches/` | Changes written but not yet published to a live app | |

## Data

App data (estimates, leads, actuals, jobs) lives in each artifact's database, not in this repo. Collections by app:

- **PCOF Guru:** `cos_briefs`; `sales_calls`, `sales_leads`, `sales_estimates`, `sales_settings`, `sales_sync_log`; `budget_actuals`, `budget_settings`, `budget_sync_log`; `shared_metrics`
- **Paint Guru:** `estimates`, `sessions`, `notes`, `data/pricing/history`
- **Ops Guru:** `jobs`

## Runtime capabilities declared

- **Paint Guru:** `db` (rule: `data/pricing` read view, write admin), `downloads`, `mcp` (Claude browser, Google Calendar, Gmail, Google Drive), `sample` (images), `user`
- **Ops Guru:** `db`, `user`
- **PCOF Guru:** see the live artifact's stored declaration

## Working rules

- The live artifact is the source of truth until the Lovable move. After any change to a live app or a scheduled task, re-export it here and commit.
- Never commit secrets or customer data.
- Workbook and model files stay in OneDrive (versioned by date), not here.

## Pending

- `patches/paint-guru-save-sold-price.patch`: Paint Guru saves each Sold package's price, tier and package so Ops Guru can pick up job values. Written Dec 1, 2026; not yet published to the live app.
