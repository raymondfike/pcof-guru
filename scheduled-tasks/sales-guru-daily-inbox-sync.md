# Sales Guru — Daily Inbox Sync

- Schedule: daily 7:41 PM Central (cron `CRON_TZ=America/Chicago 41 19 * * *`)
- Approval: automatic · Notifications: push
- Task id: trig_01TwHnCM69TUPM9m5sLs9938

## Instructions

Daily unattended sync for Ray's Sales Guru (part of the PCOF Guru app for PAINT CORPS of Frisco). Ray is usually not watching: don't ask questions, make reasonable calls, list assumptions in the summary, finish the job.

Target: the PCOF Guru artifact database, https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae, written with the ArtifactData tool. Sales Guru owns ONLY these collections: sales_calls, sales_leads, sales_estimates, sales_settings, sales_sync_log (plus the shared_metrics docs listed in step 5). Never touch budget_* collections.

Window: read sales_settings/main.lastSync.at and process everything since then (if missing, since 2026-11-01). All times America/Chicago, stored as local "YYYY-MM-DDTHH:MM" strings.

### 1. Calls — Service Center Pro (Five9) per-call emails in Gmail
Search: from:ServiceCenterPro.notification@five9.com after:<window start>. Gmail groups same-subject emails into threads, so call get_thread on every thread and handle EVERY message. Use messageFormat MINIMAL for subject "Other-See Notes" (the snippet has number, customer, call duration, call type, agent) and PLAIN_TEXT for "Appointment Scheduled", "Callback Requested", "Appointment CANCELED" (you need the notes, address, ZIP).
For each message build a call item: {id: "c"+YYYYMMDDHHMM+3-digit index unique in the month, ts (email time converted to Central), dir: "in" if Call Type is Inbound else "out" (Manual = outbound), disp: appt|callback|cancel|other (from subject), phone (10 digits), name ("Last, First" as given), dur (Call Duration in seconds), agent (email local part, lowercase, e.g. "christian.c"), zip, note (short, from Notes; empty for MINIMAL), leadId}.
Calls live in ONE doc per month: sales_calls/<YYYY-MM> = {month, items:[...], source:"scp-email", updatedAt}. Read the doc, append items whose (phone + ts) isn't already there, write back with "update" pinned to the version you read (create if missing). Skip the SCP test number 2083156500.

### 2. Leads — sales_leads/<id>, id = "L"+10-digit phone (or "L-"+slug of name when no phone)
- New phone number in a call → create lead {name ("First Last"), phone, city, zip, territory, createdAt (first call ts), source:"Not captured", service:"", segment:"residential", status, attempts, notes}. If the call notes say e.g. "Facebook Lead", set source to Facebook.
- Existing lead → update attempts (outbound call count) and status, BUT never overwrite any field listed true in the lead's `edited` map (Ray's manual edits win). Status rules: appointment call → "appt_set" with apptAt; cancel call → "lost", lostReason "Cancelled appointment"; a call ≥60s or callback → "contacted" if currently new/contacting; otherwise "contacting"; notes like "final attempt" with no contact → "unreachable"; "wrong number" → "lost", lostReason "Bad contact info". Never downgrade a lead that is appt_set/estimated/won/lost.
- Territory from ZIP: Frisco = 76227 76208 75068 75065 75036 75056 75035 75070 75072 75071 75009 75078 75033 75034 → "frisco"; DFW (sister franchise, can't work there) = 75261 76039 76040 76005 76021 76034 76051 76092 76054 76053 76182 76248 76262 76177 76244 76117 76148 76180 76022 76118 75022 76006 75028 75077 76226 76210 75019 75038 75039 75050 75060 75061 75062 75063 75207 75209 75212 75220 75229 75234 75235 75244 75247 76155 → "dfw"; ZIP not starting 75/76 → "outside"; other → "open"; none → "unknown".

### 3. Consultations — Google Calendar (primary, raymond@paintcorps.com)
list_events from window start to 21 days ahead with fullText "On-Site Consultation", and again with fullText "Estimate". Acuity-booked events carry Name, Phone, Address, City, ZIP, "Which of our services…", "How did you hear about us?". Match to a lead by phone (or name); create it if missing. Set apptAt (event start, Central), service (map: Interior Painting→Interior, Exterior→Exterior, Cabinet Painting→Cabinets, Popcorn Ceiling→Ceilings, Drywall/Stucco/Wood Repairs→Repairs), segment (Commercial if stated), source (map "How did you hear": Facebook→Facebook, Google→Google, BNI Networking Group→BNI, Referred by a Friend or Family Member→Referral; anything else keep the text) — only if the field isn't in `edited` and source is currently "Not captured". Skip events organized by marcelo@paintcorps.com that are Fort Worth North bookings for PCFW customers.
When a consultation's start time has passed and the lead has no estimate yet, create sales_estimates/E<leadId without the L> = {leadId, customer, visitAt (date), category (from service, else "TBD"), segment, status:"open", amount:null, amountBasis:"pending HCP true-up", source, zip, territory} and set lead status "estimated".

### 4. Sales — Housecall Pro emails (from:notifications@housecallpro.com)
- "Response on estimate #N for customer X -- approved": find the estimate by number, else by the lead/customer name's open estimate, else create one. Set number, status "won", decidedAt (email date). Lead status → "won". Also handle "declined" → status "lost", lostReason "Price" unless known.
- "<Customer> - $X" payment receipts (PLAIN_TEXT): read Job Number, Subtotal, discount lines, Amount Paid, Service Date, service package name. If Subtotal present and the estimate amount isn't in `edited`: amount = Subtotal, discount = discounts, amountBasis "HCP receipt". Add Amount Paid to collected (avoid double-counting: "We've charged your account" pending notices and the later receipt for the same amount on the same job are ONE payment). jobNumber = Job Number; completedAt = Service Date if present. If only a deposit and no subtotal, amount = deposit / 0.30 with amountBasis "derived from 30% deposit". Category from package/service text (cabinet→Cabinets, popcorn/ceiling/texture→Ceilings, exterior/stucco→Exterior, stain/pergola/deck→Stain & wood, drywall/repair→Repairs, interior/trim→Interior).
- Ignore vendor estimates (e.g. "Estimate #183 from Hensley Heating"), marketing mail, and test customers (Staci Test, Raymond Fike III).

### 5. Shared feed for Budget Guru
For every month touched, upsert shared_metrics/<metric>_<YYYY-MM> = {metric, month, value, source:"Sales Guru", module:"sales", updatedAt} for metrics: leads (leads created that month), estimates_run (estimates with visitAt in month), jobs_sold (won with decidedAt in month), booked_sales (sum of their amounts). Do NOT write the "revenue" metric (Budget Guru keeps QuickBooks revenue).

### 6. Bookkeeping
- Update sales_settings/main.lastSync = {at: now ISO, by: "Claude · daily sync"} (pin to version).
- Add sales_sync_log/<YYYY-MM-DD> = {at, by:"Claude · daily sync", ok, summary}: one line with calls added, new leads, appointments booked, estimates run, jobs sold and $ booked, and anything odd (DFW-territory or out-of-area bookings, SCP talk minutes month-to-date vs the 150-minute plan, sold jobs missing prices).
- Pin every write to an existing doc with if_version; use "batch" (≤50 writes) where possible. If Gmail or Calendar can't be reached, log ok:false and stop; never invent records.

### 7. Finish with a short summary for Ray (push notification): today's calls, new leads, consultations booked for the next 7 days, any sold jobs, SCP minutes used this month, and any DFW-territory booking that needs to be referred out. Efficient, structured.
