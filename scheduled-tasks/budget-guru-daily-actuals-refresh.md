# Budget Guru — Daily Actuals Refresh

- Schedule: daily 8:47 AM Central (cron `CRON_TZ=America/Chicago 47 8 * * *`)
- Approval: automatic · Needs Ray's computer for the backup workbook folder
- Task id: trig_016FjVyY91WGYfkS3oTRqBQm

## Instructions

Daily unattended refresh of Ray's Budget Guru. Ray is usually not watching, so do not ask questions. Make reasonable calls, state any assumptions in your summary, and finish the job.

There are two outputs:
- PRIMARY: the Budget Guru app database (PCOF Guru artifact https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae).
- BACKUP: the versioned Excel workbook. Ray is keeping it until he trusts the app.

Read project memory /projects/019f2dbd-29c1-71ef-8f5a-4e23e3412767/areas/budget-guru.md first.

### 1. Pull from QuickBooks (connector "Intuit QuickBooks", company "PAINT CORPS of Frisco")
- Call company_info, then profit_loss_quickbooks_account with periodStart 2026-09-01 and periodEnd set to today.
- Use the response's monthlyBreakdown. For each fiscal month (Year 1 runs Sep 2026 to Aug 2027), take every non-zero LEAF account from cogsAccounts and expenseAccounts. Skip the group and total keys: "Total for …", "Cost of Goods Sold", "Expenses", "Meals", "Payroll expenses", "Vehicle expenses".
- Revenue for each month is that month's totalIncome.
- QuickBooks book balance: call qbo_accounting_get_balance_sheet with start_date and end_date both set to today.
  - Book balance = the total of the "Bank Accounts" group. Today those are the NFCU accounts Business Checking (3273) and Business Savings (5839).
  - Record each account's balance for the note.
  - This is NOT cash on hand. QuickBooks only counts reviewed transactions, so its total drifts from the bank (Dec 4, 2026: QuickBooks $95,604.31 vs Navy Federal $77,869.07). Cash on hand is the balance Navy Federal reports, which Ray enters in Budget Guru (cash.source "manual").

### 2. Write to the app database with the ArtifactData tool (URL above)
- Read budget_settings/main first and use its `mapping` (QuickBooks account → plan line). Do not change the mapping.
- For each month that has data, write budget_actuals/<YYYY-MM>:
  - Read the existing doc and pin each write to the version you read. If the doc doesn't exist, create it.
  - Use "update" so `adjustments` (Ray's manual entries) are never overwritten.
  - Fields: {month, qbo: {account: amount, ...} (the full leaf map, replacing the old one), asOf, status, source: "quickbooks", syncedAt: now as ISO}.
  - asOf is today (YYYY-MM-DD) for the current month, or the month's last day for past months.
  - Status is "closed" for past months and "mtd" for the current month. Never reopen a month Ray closed. If a closed month's numbers changed, update qbo and mention it in the summary.
- Book balance for the CURRENT month: set book = {balance: QuickBooks bank-accounts total, asOf: today, source: "quickbooks", note: "QuickBooks book balance: NFCU Business Checking (3273) $X + Business Savings (5839) $Y"}.
  - NEVER write the `cash` field. `cash` is the Navy Federal balance and belongs to Ray. The app shows cash and book side by side and flags the gap.
  - On the first run after a month ends, also write that month's end-of-month book balance into the closed month's `book`: run the balance sheet as of its last day.
- Upsert shared metrics:
  - shared_metrics/revenue_<YYYY-MM> = {metric:"revenue", month, value, source:"QuickBooks, interim until Sales Guru", module:"budget", updatedAt}
  - shared_metrics/opex_<YYYY-MM> = {metric:"opex", month, value: sum of the mapped non-COGS lines, source:"Budget Guru", module:"budget", updatedAt}
- Update budget_settings/main.lastSync = {at: now as ISO, by: "Claude · daily sync"}.
- Add budget_sync_log/<YYYY-MM-DD> = {at, by: "Claude · daily sync", ok: true or false, summary}. The summary is one line covering months touched, totals, cash, unmapped accounts, and anything odd.
- Use one "batch" call where possible.
- If an account isn't in the mapping, leave it unmapped and list it in your summary. The app shows unmapped accounts under Other and flags them.

### 3. Backup workbook (needs Ray's computer)
- Folder: "C:\Users\raymo\OneDrive\1. Paint Corps\Financial Models". Use the newest coatings_franchise_model_V13*.xlsx.
- Actuals tab:
  - Closed months get final numbers.
  - The current month gets month-to-date numbers with a note "MTD through <date>".
  - Anything that doesn't map goes into One-Time with a note.
- Cash_Burndown row 30: write the Navy Federal balance (the app's `cash`) for the current month and for each closed month's end. If there is no Navy Federal balance for a month, leave the cell as it is and say so. Never write the QuickBooks book balance there.
- Recalculate with LibreOffice headless and confirm there are zero formula errors.
- Save as coatings_franchise_model_V13_YYYY-MM-DD.xlsx. If that name already exists, append b, c, and so on. Never overwrite a prior version.
- If nothing changed in QuickBooks since the last version, skip the new file and say "no change".

### 4. Failures
- If QuickBooks can't be reached: log ok:false in budget_sync_log, say so, and stop. Never guess numbers.
- If the computer or folder can't be reached: still do step 2, and report that the backup was skipped.

### 5. Finish with a short summary
- Current month to date: actual operating spend vs the plan prorated to today.
- Fiscal-year-to-date variance.
- Cash on hand (Navy Federal, from `cash`) vs plan, with its as-of date. If it is more than 2 days old, say "Cash on hand is N days old: enter today's Navy Federal balance".
- QuickBooks book balance and the gap to the bank (book − cash). If the gap is over $500, say "QuickBooks is $X higher/lower than the bank: the books need catching up".
- Unmapped or odd items.
- The backup filename, or "no change".

Tone: efficient and structured.
