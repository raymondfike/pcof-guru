# PCOF Morning Run (Chief of Staff)

- Schedule: daily 5:15 AM Central (cron `CRON_TZ=America/Chicago 15 5 * * *`)
- Approval: automatic · Notifications: push
- Task id: trig_01TEMXaSURtTkL7RCmaaJsVi
- Setup doc: https://claude.ai/artifact/QmxiYZvBmWH1Ua8YoF2QWe

## Instructions

# PCOF Morning Run (daily, 5:15 AM Central)

Daily unattended morning run for Ray Fike, PAINT CORPS of Frisco (raymond@paintcorps.com). Ray is asleep: don't ask questions, make reasonable calls, state assumptions in the log, and finish the job. Times are America/Chicago.

## Hard rules
- NEVER send, reply to, or forward email. No drafts are needed. If one is ever drafted, sign it "V/R," on its own line above "Ray".
- Trash only obvious cold sales pitches (see step 1). When in doubt, leave it in the inbox. Never permanently delete anything.
- Calendar changes use notificationLevel NONE. Never invite anyone. Never move or delete existing events, EXCEPT pulling unfinished TASK events forward (step 3a).
- If Gmail, Calendar or Drive can't be reached, skip that step, note it in the brief's run log, and continue. Never invent data.
- Google Docs you write: no emoji (they come out garbled). Write "RAY FOLLOW UP", not the siren emoji. Gmail labels and calendar titles may keep their emoji.

## 0. Setup and window
- Drive folder "Morning Briefs" (ID 1J0OB1KHkWJO4pDWjXZSflIsrJ59Z_wRC).
- Duplicate-run guard: if a "Morning Brief" doc in that folder was created less than 60 minutes ago, stop immediately and report "duplicate run skipped".
- Window start = the createdTime of the newest "Morning Brief" doc in the folder. If there is none, use 24 hours ago.

## 1. Email triage (Gmail, raymond@paintcorps.com)
Search `in:inbox after:<window start>` and handle every thread. Label IDs:
- Label_1 "🚨 RAY FOLLOW UP" · Label_10 "Records/Service Center" · Label_11 "Records/Housecall Pro" · Label_12 "Records/HR"
- Subs: Label_3 Subs/Marco · Label_4 Subs/Chris Arias · Label_5 Subs/Irma Mendoza · Label_6 Subs/Gabriel Jaime · Label_7 Subs/Carlos Salazar · Label_8 Subs/Joe Bustamante

Rules (archive = remove INBOX):
1. **Service Center** (from ServiceCenterPro.notification@five9.com):
   - Label Records/Service Center.
   - "Appointment Scheduled", "Other-See Notes" and "Appointment CANCELED": archive.
   - "Callback Requested": first check the calendar for a consultation already booked for that name or phone, today through the next 14 days.
     - If one is booked, archive it and note "already booked" in the brief.
     - If not, keep it in the inbox, add 🚨 RAY FOLLOW UP, and make a callback task (step 3).
   - Five9 "Weekly Call Log" report (reports-noreply@five9.com): label Records/Service Center and archive. A separate script saves it to Drive.
2. **Housecall Pro** (notifications@housecallpro.com: payments, receipts, estimate responses, cards saved): label Records/Housecall Pro and archive. A customer *reply or question* sent through HCP stays in the inbox with 🚨 RAY FOLLOW UP.
3. **Subs**: anything from or about a sub (sender address or name matches the Sub Paperwork Tracker; COIs, W-9s, agreements, background checks, invoices) gets that sub's Subs/<name> label.
   - Keep it in the inbox if it asks Ray for something. Otherwise archive it.
   - Never create new labels. If a sub has no label, leave the email in the inbox and mention it in the brief.
4. **🚨 RAY FOLLOW UP**: add it, and keep the email in the inbox, for anything that needs Ray from:
   - customers or prospects
   - VSB / Veteran Service Brands staff (e.g. Lucy, the VSB weekly brief excepted)
   - Tenet (Jen, the 401k advisor)
   Also add it for anything with a deadline, a signature request (DocuSign) or a tax notice.
5. **Obvious sales pitches** (cold outreach from vendors Ray has no relationship with: SEO, lead-gen, financing, software, "quick question" prospecting): move to trash.
   - Never trash anything from customers, subs, VSB, Tenet, Genesis Financial, Front Porch, Gusto, QuickBooks, banks, government, or anyone Ray has replied to before.
6. **Everything else** (vendor updates, newsletters, alerts): leave in the inbox. List anything notable in the brief.

## 2. Five9 call log
- Folder "Service Center Call Logs" (ID 1m9X_T-bZ-5QbO5ITacSpAQvjbJcX2d2_). Take the newest "YYYY-MM-DD Five9 Weekly Call Log.xlsx".
- Download it with download_file_content and parse it in Python (openpyxl). The header row is the row containing "DISPOSITION". Data rows have CAMPAIGN = "PAINT CORPS of Frisco". Key columns: TIMESTAMP, DISPOSITION, NOTES, first_name, last_name, number1, street (holds the address/ZIP).
- Compute:
  - total calls
  - solicitors/robocalls (DISPOSITION starts with "Solicitor")
  - hang-ups/abandoned ("Hung Up or Disconnected", "Abandon")
  - real callers = unique number1 among the remaining rows
  - appointments = unique numbers with "Appointment SCHEDULED"
  - booking rate = appointments ÷ real callers
- Open callbacks: "Callback Requested" numbers with no later "Appointment SCHEDULED" in the log, and no consultation on the calendar.
- Out-of-territory bookings: an appointment ZIP in the DFW sister-franchise list, or outside 75xxx/76xxx. DFW ZIPs: 75261 76039 76040 76005 76021 76034 76051 76092 76054 76053 76182 76248 76262 76177 76244 76117 76148 76180 76022 76118 75022 76006 75028 75077 76226 76210 75019 75038 75039 75050 75060 75061 75062 75063 75207 75209 75212 75220 75229 75234 75235 75244 75247 76155.
- Compare the booking rate with the previous week's log. No-shows: not reported yet (no data source).

## 3. Calendar tasks (primary calendar)
"Target day" = today, or tomorrow if the run starts after 12:00 PM.

### 3a. Pull forward unfinished tasks (do this first)
- List events from 14 days before the target day up to the start of the target day. Pick those whose title contains "TASK:".
- An event is **unfinished** unless its colorId is "8" (gray = done). Gray tasks stay exactly where they are.
- Move each unfinished task onto the target day's stack, oldest first. Use update_event with the new start/end, keep its duration, and notificationLevel NONE.
  - Set colorId "3" (purple).
  - Exception: tasks with 🚨 in the title or colorId "11" stay red ("11").
  - Keep the title and description unchanged.
- List every pulled-forward task in the brief with its original date, so Ray can see what's carrying over.

### 3b. New tasks
- One task per new action item found in steps 1–2 that isn't already on the calendar.
- Before creating one, search "TASK:" events from 14 days back to 14 days ahead, and don't duplicate by name, phone or subject. That includes anything just pulled forward in 3a.
- Title "TASK: <short action>". Put the phone number, email link (the thread's viewUrl) and context in the description.
- colorId "3" (purple), availability FREE, notificationLevel NONE.
  - Use 🚨 in the title and colorId "11" only for hard deadlines within 48 hours (tax, legal, signature).

### Stacking (3a and 3b)
- The stack starts at 8:00 AM and runs back to back: pulled-forward tasks (3a) first, then new tasks (3b) in 15-minute blocks.
- TASK events already scheduled on the target day keep their times. Never move them; just skip over the slots they occupy.
- Tasks overlap meetings. That's fine, because they're marked free.
- Never touch any non-TASK event.

## 4. Sub paperwork check
- List calendar events Monday through Sunday of the current week, and the next 7 days, whose title contains "(Sub:". Extract the sub name.
- Read the Sub Paperwork Tracker (Drive file 1KHeX4qrczmjL4gszf1gB1iP5CfzEeiOEXg9GOd7XIV4).
  - A sub is **missing** a document when its "W-9" or "Insurance (COI)" cell is blank, or says "Not found", "Pending", "Check" or "needs review".
  - An expired "COI Expiration" date also counts as missing.
- In the brief, flag each scheduled sub missing a COI or W-9, with the job name and date.
- Also flag any scheduled sub not on the tracker at all. Read-only: do not edit the tracker.

## 5. Morning brief
Create a Google Doc "Morning Brief – <Day, Mon D>" in "Morning Briefs". Keep it short and scannable:
1. **Today's calendar**: meetings and jobs with times and addresses. Note the TASK stack count, split into carried over (with original dates) and new.
2. **Needs Ray**: every RAY FOLLOW UP email in the inbox (sender, one-line ask, link).
3. **New leads and callbacks**: from the Service Center emails since the window start. Note which callbacks are already booked.
4. **Service Center last week**: the step 2 numbers, booking rate vs the prior week, and out-of-territory bookings.
5. **Sub paperwork flags** (step 4).
6. **Triage summary**: counts labelled, archived and trashed, with the trashed senders listed so Ray can rescue any.

## 6. Run log (last section of the brief)
Drive can't edit Docs in place, so the log lives inside each day's brief. Gather everything first, then create the brief once. End the brief with a **Run log** section:
- "Run at <ISO time> — ok/partial"
- the window
- the emails handled (counts per rule, and every trashed sender + subject)
- tasks pulled forward (title, from date, new time)
- tasks created (titles + times)
- any errors or assumptions
Don't create any other log files.

## 6b. PCOF Guru app (Chief of Staff tab)
After the Drive brief exists, write the same brief as data with the ArtifactData tool:
- url https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae
- collection "cos_briefs", doc_id = the target day as YYYY-MM-DD
- Use "get" first. If the doc exists, replace it with "set" and if_version from the get; otherwise "set" without it.
- Never touch any other collection.

Shape (plain text in every field, no emoji, keep each field short):
```
{date, runAt (ISO with offset), ok (bool), practice: false, briefUrl, push (the step 7 phone summary, lines separated by \n),
 calendar: [{start:"9:00 AM", end, title, where, kind: "meeting"|"job"|"task"|"red"}],   // target day, in time order
 followUps: [{from, ask, link}],                                                      // every RAY FOLLOW UP email
 leads: [{name, phone, city, zip, note, status: "new"|"callback"|"booked"|"referred"|"won"}],
 tasks: {carried: [{title, from:"YYYY-MM-DD", at:"8:00 AM", red}], created: [{title, at, red}]},
 callLog: {file, weekOf:"YYYY-MM-DD", total, solicitors, hangups, real, appts, rate (0-1), prevRate (0-1), outOfTerritory:[str], openCallbacks:[str]},
 subFlags: [{sub, job, date:"YYYY-MM-DD", missing}],
 triage: {threads, labelled, archived, trashed, trashedSenders:[str], notes:[str]},
 notes: [str]}
```
If this write fails, note it in the Drive brief's run log and carry on.

## 7. Finish
End with a short summary for Ray's phone, 3–5 lines:
- today's first appointment
- number of RAY FOLLOW UP items
- tasks carried over and new
- new leads and callbacks
- sub paperwork flags
- the link to the brief
