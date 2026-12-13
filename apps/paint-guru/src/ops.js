/* ==== modules/ops/ops.js ==== */
/* PCOF Guru · Ops Guru module
 * Owns collection: ops_jobs/{jobId}  (moved here from the standalone Ops Guru artifact, Dec 3, 2026)
 * Written by: Ray and Stephen in the app; the hourly "Paint Guru → Ops Guru sold-job sync" scheduled task (creates jobs, fills value).
 * Housecall Pro (Dec 4, 2026): via the mcp capability, local server host:housecallpro (list_job_line_items, bulk_update_job_line_items), only for the manual "Job cost to Housecall Pro" send.
 * Asana: via the mcp capability (Asana: create_tasks, update_tasks, get_task). A step sent to Asana is linked in job.asana[stepId];
 *        ticking the step here closes that Asana task, unticking reopens it.
 * Job shape: {id, customer, address, phone, type: painting|decom, value, days, start, end, pm, crewLead, hcpUrl, asanaUrl, scope,
 *             jobType, pkg, products, photosUrl, laborOffer (Dec 11, 2026; defaults: source.sold from Estimate Guru, else the HCP scope line),
 *             checks:{stepId:true}, offers:[{crew,pay,sent,status}], materials:[{item,unit,ordered,final}], hardware:[{item,loc,qty,ret}],
 *             callbacks:[{date,issue,done}], finalWalk, asana:{stepId:{gid,who,created}}, source:{app,estimateId,packageId,...}, created, updated}
 */
(function () {
  "use strict";
  const esc = PCOF.esc;
  const STAGES = [
    { k: "colors", n: "Colors", t: [["col_appt", "Colors appointment set with customer"], ["col_conf", "Colors confirmed and recorded"]] },
    { k: "sched", n: "Schedule", t: [["sch_len", "Job length in days set"], ["sch_dates", "Start and finish dates agreed with customer"]] },
    { k: "crew", n: "Crew", t: [["crew_prop", "Crew proposal built: details, photos, pay, coating systems, scope"], ["crew_offer", "Offered to a crew"], ["crew_acc", "Crew accepted"]] },
    { k: "mat", n: "Materials", t: [["mat_order", "Materials ordered"], ["mat_get", "Pickup or delivery scheduled"], ["mat_site", "Materials on site"]] },
    { k: "job", n: "On site", t: [["job_walk", "Scope walk-through with crew lead, PM and customer"], ["job_prep", "Prep complete"], ["job_exec", "Scope of work executed"], ["job_hw", "Removed hardware reinstalled"]] },
    { k: "close", n: "Closeout", t: [["cl_final", "Final walk-through signed with customer and crew lead"], ["cl_pay", "Final payment collected"], ["cl_review", "Review requested"], ["cl_crew", "Crew paid"], ["cl_qty", "Final material quantities entered"], ["cl_hcp", "Job cost updated in Housecall Pro"]] }
  ];
  const COLS = [...STAGES.map(s => ({ k: s.k, n: s.n })), { k: "warr", n: "Warranty" }];
  const ALL = STAGES.flatMap(s => s.t);
  const NAME = Object.fromEntries([...COLS.map(c => [c.k, c.n]), ["closed", "Closed"], ["decom", "Move Guru"]]);
  const AS = { server: "Asana", project: "1220937299370410", section: "1220937553244147", stephen: "1217244805420253", board: "https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae" };

  const S = { calM: null, root: null, unsub: null, unsubP: null, partners: [], subscribed: false, jobs: new Map(), loaded: false, openId: null, showClosed: false, readOnly: false, mcp: null, mcpAsked: false, keyH: null };
  const aState = {}, aBusy = {}, writing = {}, dirty = {};

  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const iso = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 10); };
  const pd = s => { if (!s) return null; const d = new Date(s + "T00:00:00"); return isNaN(d) ? null : d; };
  const fmt = s => { const d = pd(s); return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""; };
  const money = v => v || v === 0 ? "$" + Number(v).toLocaleString("en-US") : "";
  const days = s => { const d = pd(s); return d ? Math.round((d - today()) / 864e5) : null; };
  const wEnd = j => { const d = pd(j.finalWalk); if (!d) return null; d.setMonth(d.getMonth() + 12); return d; };
  const clone = j => JSON.parse(JSON.stringify(j));
  const $ = sel => S.root ? S.root.querySelector(sel) : null;
  const drawer = () => document.getElementById("ops-drawer");
  const toast = (m, bad) => PCOF.toast(m, bad ? "bad" : undefined);

  function stageOf(j) {
    if (j.type === "decom") return "decom";
    for (const s of STAGES) if (s.t.some(([id]) => !(j.checks && j.checks[id]))) return s.k;
    const e = wEnd(j); return e && e >= today() ? "warr" : "closed";
  }
  const done = j => ALL.filter(([id]) => j.checks && j.checks[id]).length;
  function tags(j) {
    const f = [], st = stageOf(j), dn = days(j.start), ci = COLS.findIndex(c => c.k === st), ck = j.checks || {};
    if (j.type === "decom") return '<span class="pill pill-info">Move Guru</span>';
    if (dn !== null && dn <= 7 && dn >= -1 && ci <= 2 && !ck.crew_acc) f.push((j.offers || []).some(o => o.crew && o.status !== "declined") ? `<span class="pill ${dn <= 2 ? "pill-bad" : "pill-warn"}">Waiting on crew to accept</span>` : '<span class="pill pill-bad">Needs crew</span>');
    if (dn !== null && dn <= 5 && dn >= -1 && !ck.mat_order && ci <= 3) f.push('<span class="pill pill-bad">Order materials</span>');
    const open = (j.callbacks || []).filter(c => !c.done).length;
    if (open) f.push(`<span class="pill pill-warn">${open} callback${open > 1 ? "s" : ""} open</span>`);
    const linked = Object.keys(j.asana || {}).length;
    if (linked) f.push(`<span class="pill pill-info">${linked} in Asana</span>`);
    if (st === "warr") { const e = wEnd(j); f.push(`<span class="pill pill-good">Warranty to ${esc(e.toLocaleDateString("en-US", { month: "short", year: "numeric" }))}</span>`); }
    return f.join("");
  }
  function card(j) {
    const pct = Math.round(done(j) / ALL.length * 100);
    const mt = [j.start ? "Start " + fmt(j.start) : "No start date", money(j.value)].filter(Boolean).join(" · ");
    return `<button class="card" type="button" data-open="${esc(j.id)}"><b>${esc(j.customer || "Unnamed job")}</b>${j.address ? `<span class="ad">${esc(j.address)}</span>` : ""}<span class="mt">${esc(mt)}</span>${j.type === "decom" ? "" : `<div class="bar" aria-label="${pct}% of checklist done"><i style="width:${pct}%"></i></div>`}<div class="tags">${tags(j)}</div></button>`;
  }

  /* ---------------- data ---------------- */
  function subscribe() {
    if (S.subscribed || !PCOF.state.ready) return;
    S.subscribed = true;
    const c = PCOF.collection("ops_jobs");
    if (!c) { S.loaded = true; S.readOnly = true; return; }
    S.unsub = c.onSnapshot(snap => {
      S.jobs.clear(); snap.docs.forEach(d => S.jobs.set(d.id, Object.assign(clone(d.data()), { id: d.id })));
      const first = !S.loaded; S.loaded = true; render(); if (first) { pollInbox(); if (S.evDocs) applyEvents(S.evDocs); }
      if (S.openId) { const a = document.activeElement, dr = drawer(); if (!(a && dr && dr.contains(a) && a.matches("input,textarea,select"))) detail(); }
    }, e => { console.warn("Ops Guru data error", e); S.loaded = true; render(); toast("Couldn't load jobs. Reload to try again.", true); });
    const ce = PCOF.collection("events");
    if (ce) S.unsubE = ce.where("kind", "==", "sold-package").onSnapshot(snap => { S.evDocs = snap.docs; applyEvents(snap.docs); }, () => {});
    // Trusted Industry Partners (Dec 11, 2026): names for the crew-offer box and a paperwork warning.
    const cp = PCOF.collection("ops_partners");
    if (cp) S.unsubP = cp.onSnapshot(snap => {
      const T = window.PCOF_TIP;
      S.partners = snap.docs.map(d => { const p = Object.assign(clone(d.data()), { id: d.id }); return { id: p.id, name: p.name || "", company: p.company || "", status: p.status, ok: T ? T.complete(p) : true, miss: T ? T.missing(p) : [], products: p.products || {} }; });
      if (S.openId) { const a = document.activeElement, dr = drawer(); if (!(a && dr && dr.contains(a) && a.matches("input,textarea,select"))) detail(); }
    }, () => {});
    if (!S.mcpAsked) {
      S.mcpAsked = true;
      Promise.resolve(window.claude && window.claude.use ? window.claude.use("mcp") : null).then(m => { S.mcp = m || null; if (S.openId) { detail(); aRefresh(S.jobs.get(S.openId)); } pollInbox(); }).catch(() => {});
    }
  }
  function sync(j) {
    j.checks = j.checks || {};
    if ((j.offers || []).some(o => o.crew)) j.checks.crew_offer = true;
    const a = (j.offers || []).find(o => o.status === "accepted");
    if (a) { j.checks.crew_acc = true; if (!j.crewLead && a.crew) j.crewLead = a.crew; }
    if (j.checks.cl_final && !j.finalWalk) j.finalWalk = iso(today());
    if (j.days) j.checks.sch_len = true;
  }
  async function save(j) {
    const c = PCOF.collection("ops_jobs");
    if (!c || S.readOnly) return;
    if (writing[j.id]) { dirty[j.id] = j; return; }
    writing[j.id] = 1;
    try { await c.doc(j.id).set(JSON.parse(JSON.stringify(j))); }
    catch (e) {
      if (e && e.code === "invalid_argument") { S.readOnly = true; toast("You can view jobs but not change them.", true); }
      else if (e && e.code === "quota_exceeded") toast("The job list is full. Delete old closed jobs to add more.", true);
      else toast("A change didn't save. Try again in a moment.", true);
    }
    writing[j.id] = 0;
    if (dirty[j.id]) { const d = dirty[j.id]; delete dirty[j.id]; save(d); }
  }
  function change(j, full) { sync(j); j.updated = new Date().toISOString(); S.jobs.set(j.id, j); save(j); render(); if (full) detail(); }

  /* ---------------- Asana ---------------- */
  const aUrl = g => `https://app.asana.com/0/0/${encodeURIComponent(g)}/f`;
  function findGid(v) {
    if (!v || typeof v !== "object") return null;
    if (Array.isArray(v)) { for (const x of v) { const g = findGid(x); if (g) return g; } return null; }
    if (typeof v.gid === "string" && /^\d+$/.test(v.gid)) return v;
    for (const k of ["succeeded", "data", "task", "tasks"]) if (v[k]) { const g = findGid(v[k]); if (g) return g; }
    return null;
  }
  function aErr(e) {
    const c = e && e.code;
    if (c === "needs_reauth") return "Reconnect Asana in claude.ai Settings → Connectors.";
    if (c === "server_not_connected") return "Add the Asana connector in claude.ai Settings → Connectors.";
    if (c === "not_in_manifest" || c === "approval_required") return "Paint Guru needs your OK to use Asana. Try again and choose Allow.";
    if (c === "blocked_by_policy") return "Your organization blocks this Asana action.";
    if (c === "tool_error") return "Asana refused that: " + String(e.message || "unknown reason").slice(0, 160);
    return "Couldn't reach Asana. Try again in a moment.";
  }
  function asnCell(j, id) {
    const l = j.asana && j.asana[id], on = !!(j.checks && j.checks[id]);
    if (l && l.gid) {
      const st = aState[l.gid];
      let chip = "";
      if (st === "err") chip = '<span class="pill pill-warn">Not found in Asana</span>';
      else if (st) chip = st.completed ? (on ? '<span class="pill pill-good">Closed in Asana</span>' : '<span class="pill pill-warn">Done in Asana, sign off?</span>') : (on ? '<span class="pill pill-warn">Still open in Asana</span>' : `<span class="pill pill-info">Open${st.who ? " · " + esc(st.who) : ""}</span>`);
      return `<span class="asn">${chip}<a href="${esc(aUrl(l.gid))}" target="_blank" rel="noopener">Asana ↗</a>${st && st !== "err" && !st.completed && on && !S.readOnly ? `<button class="btn btn-quiet" type="button" data-async="${id}">Close it</button>` : ""}</span>`;
    }
    if (!S.mcp || S.readOnly || on || j.type === "decom") return "";
    const b = aBusy[j.id + id];
    return `<span class="asn"><button class="btn btn-quiet" type="button" data-asend="${id}" data-who="me"${b ? " disabled" : ""}>${b ? "Sending…" : "+ Asana"}</button><button class="btn btn-quiet" type="button" data-asend="${id}" data-who="stephen"${b ? " disabled" : ""}>→ Stephen</button></span>`;
  }
  async function aSend(jid, id, who) {
    const j0 = S.jobs.get(jid); if (!j0 || !S.mcp) return;
    const step = (ALL.find(([k]) => k === id) || [])[1] || id;
    aBusy[jid + id] = 1; detail();
    const pre = ["col_appt", "col_conf", "sch_len", "sch_dates", "crew_prop", "crew_offer", "crew_acc", "mat_order", "mat_get", "mat_site"];
    let due = iso(today());
    const s = pd(j0.start);
    if (s && s > today() && pre.includes(id)) { const d = new Date(s); d.setDate(d.getDate() - (id.startsWith("mat") ? 2 : 3)); if (d > today()) due = iso(d); }
    const nb = x => esc(x).replace(/\n/g, " ");
    const notes = `<body><strong>Mode: Desk</strong>\nJob: ${nb(j0.customer || "")}${j0.address ? " · " + nb(j0.address) : ""}${j0.phone ? "\nPhone: " + nb(j0.phone) : ""}\nOps Guru step: ${nb(step)}\nSign it off in Ops Guru and this task closes: <a href="${AS.board}">PCOF Guru · Ops Guru</a>\nOps Guru job: ${nb(jid)} · step: ${nb(id)}</body>`;
    try {
      const r = await S.mcp.callTool(AS.server, "create_tasks", { default_project: AS.project, tasks: [{ name: `${j0.customer || "Job"}: ${step}`, assignee: who === "stephen" ? AS.stephen : "me", section_id: AS.section, due_on: due, html_notes: notes }] });
      const t = findGid(r && r.payload);
      if (!t) throw { code: "tool_error", message: "No task came back." };
      const j = clone(S.jobs.get(jid)); (j.asana = j.asana || {})[id] = { gid: t.gid, who, created: new Date().toISOString() };
      aState[t.gid] = { completed: false, who: who === "stephen" ? "Stephen" : "" };
      toast(who === "stephen" ? "Sent to Asana for Stephen." : "Sent to Asana. It will show on the next TO-DO block.");
      change(j, true);
    } catch (e) { toast(aErr(e), true); }
    delete aBusy[jid + id]; detail();
  }
  async function aClose(gid, completed) {
    if (!S.mcp) return;
    try { await S.mcp.callTool(AS.server, "update_tasks", { tasks: [{ task: gid, completed }] }); aState[gid] = Object.assign({}, aState[gid] || {}, { completed }); toast(completed ? "Signed off. The Asana task is closed." : "Reopened. The Asana task is open again."); }
    catch (e) { toast(aErr(e) + (completed ? " The sign-off is saved; use Close it to retry." : ""), true); }
    if (S.openId) detail();
  }
  async function aRefresh(j) {
    if (!S.mcp || !j || !j.asana) return;
    await Promise.all(Object.values(j.asana).filter(l => l && l.gid).map(async l => {
      try {
        const r = await S.mcp.callTool(AS.server, "get_task", { task_id: l.gid, include_comments: false, include_subtasks: false, opt_fields: "completed,assignee.name" });
        const d = (r && r.payload && (r.payload.data || r.payload)) || {};
        const nm = d.assignee && d.assignee.name;
        aState[l.gid] = { completed: !!d.completed, who: nm && !/fike/i.test(nm) ? nm.split(" ")[0] : "" };
      } catch (e) { if (e && e.code === "tool_error") aState[l.gid] = "err"; }
    }));
    if (S.openId === j.id) detail();
  }


  /* ---------------- Sold jobs from Estimate Guru, real time (Dec 12, 2026) ----------------
   * Estimate Guru (v86+) drops "sold-<estimateId>-<packageId>-<ms>.json" into the Drive folder
   * "Paint Guru – Ops inbox (sold jobs)" when a package is marked Sold or a sold package changes.
   * While Ops Guru is open it reads that folder (on open, every minute, when the tab comes back) and
   * creates or updates the job, then renames the file "done-…". The hourly sold-job sync stays as the backstop.
   * Never overwrites what Ray or Stephen typed: existing jobs get source.sold and only empty fields filled.
   */
  const INBOX = "1dfeaRiknz1gONcsR1ZLNRtOw0Eppr0N8", GD = "Google Drive";
  const IN = { busy: false, timer: null, vis: null, last: null };
  const plOf = r => { let p = r && r.payload; if (typeof p === "string") { try { p = JSON.parse(p); } catch (e) { p = null; } } return p && typeof p === "object" ? p : null; };
  const norm = s => String(s || "").toLowerCase().replace(/\(gc\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const street = a => norm(String(a || "").split(",")[0]).replace(/\b(drive|dr|lane|ln|street|st|road|rd|court|ct|circle|cir|way|wy|avenue|ave|boulevard|blvd|trail|trl|parkway|pkwy)\b/g, "").replace(/\s+/g, " ").trim();
  /* Sold-package events (Dec 12, 2026): in the Lovable app Estimate Guru and Ops Guru share one database, and
   * Estimate Guru posts events/sold-<estimateId>-<packageId> when a package is sold. Apply each unprocessed one. */
  let evBusy = false;
  async function applyEvents(docs) {
    if (evBusy || S.readOnly || !S.loaded) return; evBusy = true;
    try {
      for (const d of docs) {
        const e = d.data(); if (!e || e.kind !== "sold-package" || e.processed) continue;
        const ok = await applySold(e.payload);
        if (ok) { try { await PCOF.collection("events").doc(d.id).set(Object.assign({}, e, { processed: true, processedAt: new Date().toISOString(), result: ok === true ? "applied" : "skipped" })); } catch (x) {} }
      }
    } finally { evBusy = false; }
  }
  function startInbox() {
    if (IN.timer) return;
    IN.timer = setInterval(pollInbox, 60000);
    IN.vis = () => { if (document.visibilityState === "visible") pollInbox(); };
    document.addEventListener("visibilitychange", IN.vis);
    setTimeout(pollInbox, 1500);
  }
  function stopInbox() { if (IN.timer) clearInterval(IN.timer); IN.timer = null; if (IN.vis) document.removeEventListener("visibilitychange", IN.vis); IN.vis = null; }
  function textOf(r) {
    const p = plOf(r); if (p && typeof (p.fileContent || p.content || p.text) === "string") return p.fileContent || p.content || p.text;
    for (const b of (r && r.content) || []) { if (b && b.type === "text" && typeof b.text === "string") { try { const o = JSON.parse(b.text); if (o && typeof o.fileContent === "string") return o.fileContent; } catch (e) {} if (/^\s*\{/.test(b.text)) return b.text; } }
    return "";
  }
  function findJob(d) {
    const all = [...S.jobs.values()], est = d.estimateId, pk = d.packageId;
    const exact = S.jobs.get(`pg-${est}-${pk}`) || all.find(j => j.source && j.source.estimateId === est && j.source.packageId === pk);
    if (exact) return { j: exact };
    const linked = all.find(j => j.source && j.source.pgEstimateId === est && (!j.source.packageId || j.source.packageId === pk));
    if (linked) return { j: linked };
    // a job backfilled from Housecall Pro for the same customer and street, not linked to any estimate yet
    const n = norm(d.customer), st = street(d.address);
    const hcp = all.filter(j => j.source && j.source.app === "hcp" && !j.source.pgEstimateId && !j.source.estimateId && stageOf(j) !== "closed" && stageOf(j) !== "warr"
      && n && norm(j.customer) === n && (!st || !street(j.address) || street(j.address) === st));
    if (hcp.length === 1) return { j: hcp[0], link: true };
    return null;
  }
  async function applySold(d) {
    const c = PCOF.collection("ops_jobs"); if (!c) return false;
    if (!d || d.kind !== "sold-package" || !/^[A-Za-z0-9_-]+$/.test(d.estimateId || "") || !/^[A-Za-z0-9_-]+$/.test(d.packageId || "")) return "skip";
    const sold = d.sold && typeof d.sold === "object" ? d.sold : null;
    const hit = findJob(d), now = new Date().toISOString();
    let j, msg;
    if (!hit) {
      j = { id: `pg-${d.estimateId}-${d.packageId}`, customer: String(d.customer || ""), address: String(d.address || ""), phone: String(d.phone || ""), type: "painting",
        value: typeof d.value === "number" ? d.value : "", start: "", end: "", pm: "", crewLead: "", scope: String(d.scope || ""), photosUrl: /^https:\/\//.test(d.photosUrl || "") ? d.photosUrl : "",
        checks: {}, offers: [], materials: [], hardware: [], callbacks: [],
        source: { app: "paint-guru", estimateId: d.estimateId, packageId: d.packageId, packageName: d.packageName || "", tier: d.tier || null, sold: sold || undefined, via: "inbox" }, created: now, updated: now };
      msg = `New sold job: ${j.customer || "customer"}`;
    } else {
      j = clone(hit.j); const s0 = j.source || {};
      j.source = Object.assign({}, s0, { sold: sold || s0.sold });
      if (hit.link) Object.assign(j.source, { pgEstimateId: d.estimateId, packageId: d.packageId, packageName: d.packageName || "", tier: d.tier || null });
      if ((j.value === "" || j.value == null) && typeof d.value === "number" && !hcpOf(j)) j.value = d.value;
      ["customer", "address", "phone"].forEach(k => { if (!j[k] && d[k]) j[k] = String(d[k]); });
      if (!j.photosUrl && /^https:\/\//.test(d.photosUrl || "")) j.photosUrl = d.photosUrl;
      if (!j.scope || /^From (Paint|Estimate) Guru estimate:/.test(j.scope)) j.scope = String(d.scope || j.scope || "");
      j.updated = now;
      const same = JSON.stringify(hit.j.source || {}) === JSON.stringify(j.source) && hit.j.scope === j.scope && hit.j.photosUrl === j.photosUrl && hit.j.value === j.value;
      if (same) return true;
      msg = hit.link ? `Linked ${j.customer || "the job"} to its sold estimate` : `Sold details updated: ${j.customer || "job"}`;
    }
    if (j.source && j.source.sold === undefined) delete j.source.sold;
    try { await c.doc(j.id).set(JSON.parse(JSON.stringify(j))); } catch (e) { return false; }
    S.jobs.set(j.id, j); if (!S.quiet) toast(msg); return true;
  }
  async function pollInbox() {
    if (IN.busy || !S.mcp || S.readOnly || !S.loaded || !PCOF.collection("ops_jobs")) return;
    IN.busy = true;
    try {
      const r = await S.mcp.callTool(GD, "search_files", { query: `parentId = '${INBOX}' and title contains 'sold-' and trashed = false`, pageSize: 50, excludeContentSnippets: true }, { cache: false });
      const files = ((plOf(r) || {}).files || []).filter(f => f && f.id && /^sold-[A-Za-z0-9_-]+\.json$/.test(f.title || "")).sort((a, b) => String(a.title).localeCompare(String(b.title)));
      for (const f of files) {
        let d = null;
        try { d = JSON.parse(textOf(await S.mcp.callTool(GD, "read_file_content", { fileId: f.id }, { cache: false }))); } catch (e) { d = null; }
        const ok = d ? await applySold(d) : "skip";
        if (ok) { try { await S.mcp.callTool(GD, "update_file", { fileId: f.id, title: (ok === "skip" ? "skipped-" : "done-") + f.title }, { cache: false }); } catch (e) {} }
      }
      IN.last = new Date();
      if (files.length) render();
    } catch (e) { console.warn("Ops inbox", e); }
    IN.busy = false;
  }

  /* ---------------- Calendar (Dec 12, 2026) ----------------
   * #ops-cal: jobs on a month grid (phone: week list) from start to finish, colored by stage,
   * with attention flags. Finish = job.end if set, else start + job length in work days (Sundays skipped).
   */
  const STC = { colors: "Colors", sched: "Schedule", crew: "Crew", mat: "Materials", job: "On site", close: "Closeout", warr: "Warranty", closed: "Closed", decom: "Move Guru" };
  function spanOf(j) {
    const s = pd(j.start); if (!s) return null;
    const e0 = pd(j.end);
    if (e0 && e0 >= s) return { s, e: e0, guessed: false };
    let n = Math.max(1, Math.ceil(Number(j.days) || 1)), d = new Date(s);
    if (d.getDay() === 0) d.setDate(d.getDate() + 1);
    const first = new Date(d);
    while (--n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() === 0) d.setDate(d.getDate() + 1); }
    return { s: first, e: d, guessed: !j.days }; // a Sunday start begins Monday (fixed Dec 13, 2026; OPS-03)
  }
  function attn(j) {
    const f = [], st = stageOf(j), ci = COLS.findIndex(c => c.k === st), ck = j.checks || {}, dn = days(j.start);
    if (["closed", "warr", "decom"].includes(st)) { const o = (j.callbacks || []).filter(c => !c.done).length; if (o) f.push({ l: "warn", t: o + " open callback" + (o > 1 ? "s" : "") }); return f; }
    const sp = spanOf(j), dEnd = sp ? Math.round((sp.e - today()) / 864e5) : null;
    const offOut = (j.offers || []).some(o => o.crew && o.status !== "declined");
    if (dn !== null && dn <= 7 && ci <= 2 && !ck.crew_acc) f.push(offOut ? { l: dn <= 2 ? "bad" : "warn", t: "Crew offered, not accepted yet" } : { l: "bad", t: dn < 0 ? "Started with no crew" : "Needs crew" });
    if (dn !== null && dn <= 5 && ci <= 3 && !ck.mat_order) f.push({ l: "bad", t: "Order materials" });
    if (dn !== null && dn <= 7 && !ck.col_conf) f.push({ l: "warn", t: "Colors not confirmed" });
    if (dn !== null && dn <= 2 && ck.mat_order && !ck.mat_site && ci <= 3) f.push({ l: "warn", t: "Materials not on site" });
    const acc = (j.offers || []).find(o => o.status === "accepted");
    if (acc) { const p = S.partners.find(x => x.id === acc.partnerId) || S.partners.find(x => String(x.name).toLowerCase() === String(acc.crew || "").toLowerCase()); if (p && !p.ok) f.push({ l: "warn", t: "Crew paperwork missing" }); }
    if (j.start && !j.days && !pd(j.end)) f.push({ l: "warn", t: "No job length (shown as 1 day)" });
    if (dEnd !== null && dEnd < 0 && ci <= 4) f.push({ l: "bad", t: "Past finish date, still " + STC[st] });
    if (st === "close" && !ck.cl_final && dEnd !== null && dEnd < -1) f.push({ l: "warn", t: "Final walk-through not signed" });
    if (st === "close" && ck.cl_final && !ck.cl_pay) f.push({ l: "warn", t: "Collect final payment" });
    const o = (j.callbacks || []).filter(c => !c.done).length; if (o) f.push({ l: "warn", t: o + " open callback" + (o > 1 ? "s" : "") });
    return f;
  }
  const lvl = f => f.some(x => x.l === "bad") ? "bad" : f.length ? "warn" : "";
  function calMonth() { if (!S.calM) { const t = today(); S.calM = new Date(t.getFullYear(), t.getMonth(), 1); } return S.calM; }
  function renderCal() {
    const m = calMonth(), y = m.getFullYear(), mo = m.getMonth(), t0 = today();
    const all = [...S.jobs.values()];
    const live = all.filter(j => !["closed"].includes(stageOf(j)) || pd(j.start));
    const gStart = new Date(y, mo, 1); gStart.setDate(1 - gStart.getDay());
    const gEnd = new Date(y, mo + 1, 0); gEnd.setDate(gEnd.getDate() + (6 - gEnd.getDay()));
    const placed = live.map(j => ({ j, sp: spanOf(j), f: attn(j) })).filter(x => x.sp);
    const weeks = [];
    for (let w = new Date(gStart); w <= gEnd; w.setDate(w.getDate() + 7)) weeks.push(new Date(w));
    const cbAt = {}; all.forEach(j => (j.callbacks || []).forEach(c => { if (c.date && !c.done) (cbAt[c.date] = cbAt[c.date] || []).push(j); }));
    const bar = (x, ws, we, row) => {
      const a = x.sp.s < ws ? ws : x.sp.s, b = x.sp.e > we ? we : x.sp.e;
      const c1 = a.getDay() + 1, n = Math.round((b - a) / 864e5) + 1, st = stageOf(x.j), lv = lvl(x.f);
      const cls = `cal-bar st-${st}${x.sp.s < ws ? " cont-l" : ""}${x.sp.e > we ? " cont-r" : ""}${lv ? " at-" + lv : ""}${x.sp.guessed ? " guess" : ""}`;
      const tip = `${x.j.customer || "Job"} · ${STC[st]} · ${fmt(iso(x.sp.s))}–${fmt(iso(x.sp.e))}${x.f.length ? " · " + x.f.map(z => z.t).join("; ") : ""}`;
      return `<button type="button" class="${cls}" style="grid-column:${c1} / span ${n};grid-row:${row + 2}" data-open="${esc(x.j.id)}" title="${esc(tip)}" aria-label="${esc(tip)}">${lv ? `<i class="flag f-${lv}" aria-hidden="true">${x.f.length}</i>` : ""}<span>${esc(x.j.customer || "Job")}</span></button>`;
    };
    const weekHtml = weeks.map(ws => {
      const we = new Date(ws); we.setDate(we.getDate() + 6);
      const xs = placed.filter(x => x.sp.s <= we && x.sp.e >= ws).sort((a, b) => a.sp.s - b.sp.s || b.sp.e - a.sp.e);
      const lanes = []; xs.forEach(x => { let L = lanes.findIndex(end => end < x.sp.s); if (L < 0) { L = lanes.length; lanes.push(x.sp.e); } else lanes[L] = x.sp.e; x.L = L; });
      const cells = [...Array(7)].map((_, i) => { const d = new Date(ws); d.setDate(d.getDate() + i); const k = iso(d), cb = cbAt[k] || [];
        const cls = `${d.getMonth() !== mo ? " out" : ""}${+d === +t0 ? " today" : ""}${i === 0 ? " sun" : ""}`;
        return `<div class="cal-day${cls}" style="grid-column:${i + 1};grid-row:1 / span ${Math.max(1, lanes.length) + 2}"></div><div class="cal-dh${cls}" style="grid-column:${i + 1};grid-row:1"><span class="dn">${d.getDate()}</span>${cb.map(j => `<button type="button" class="cal-cb" data-open="${esc(j.id)}" title="Callback: ${esc(j.customer || "")}">🔧 ${esc(j.customer || "Callback")}</button>`).join("")}</div>`; }).join("");
      return `<div class="cal-week" style="grid-template-rows:auto repeat(${Math.max(1, lanes.length)}, 28px) 8px">${cells}${xs.map(x => bar(x, ws, we, x.L)).join("")}</div>`;
    }).join("");
    // phone: week list
    const listHtml = weeks.map(ws => {
      const we = new Date(ws); we.setDate(we.getDate() + 6);
      const xs = placed.filter(x => x.sp.s <= we && x.sp.e >= ws).sort((a, b) => a.sp.s - b.sp.s);
      return `<div class="cal-lw${ws <= t0 && t0 <= we ? " now" : ""}"><h3>Week of ${esc(ws.toLocaleDateString("en-US", { month: "short", day: "numeric" }))}</h3>${xs.length ? xs.map(x => `<button type="button" class="cal-li st-${stageOf(x.j)}" data-open="${esc(x.j.id)}"><b>${esc(x.j.customer || "Job")}</b><span class="mt">${esc(fmt(iso(x.sp.s)))}–${esc(fmt(iso(x.sp.e)))} · ${esc(STC[stageOf(x.j)])}${x.j.crewLead ? " · " + esc(x.j.crewLead) : ""}</span>${x.f.length ? `<span class="tags">${x.f.map(z => `<span class="pill pill-${z.l}">${esc(z.t)}</span>`).join("")}</span>` : ""}</button>`).join("") : '<p class="cal-none">No jobs on site</p>'}</div>`;
    }).join("");
    const need = all.map(j => ({ j, f: attn(j) })).filter(x => x.f.length && stageOf(x.j) !== "closed")
      .sort((a, b) => (lvl(a.f) === "bad" ? 0 : 1) - (lvl(b.f) === "bad" ? 0 : 1) || (a.j.start || "9999").localeCompare(b.j.start || "9999"));
    const unsched = all.filter(j => !pd(j.start) && !["closed", "warr", "decom"].includes(stageOf(j)));
    const nb = need.filter(x => lvl(x.f) === "bad").length;
    const leg = ["colors", "sched", "crew", "mat", "job", "close", "warr"].map(k => `<span class="lg st-${k}"><i></i>${STC[k]}</span>`).join("");
    return `
      <div class="cal-top">
        <div class="cal-nav"><button class="btn btn-quiet" type="button" data-act="cal-prev" aria-label="Previous month">‹</button><h2>${esc(m.toLocaleDateString("en-US", { month: "long", year: "numeric" }))}</h2><button class="btn btn-quiet" type="button" data-act="cal-next" aria-label="Next month">›</button><button class="btn btn-quiet" type="button" data-act="cal-today">Today</button></div>
        <div class="cal-legend">${leg}<span class="lg"><i class="flag f-bad">1</i>Act now</span><span class="lg"><i class="flag f-warn">1</i>Check</span><span class="lg">🔧 Callback</span></div>
      </div>
      <div class="cal-wrap">
        <div class="cal-main">
          <div class="cal-grid"><div class="cal-dow">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => `<span>${d}</span>`).join("")}</div>${weekHtml}</div>
          <div class="cal-list">${listHtml}</div>
        </div>
        <aside class="cal-side">
          <h3>Needs attention <small>${need.length}${nb ? ` · ${nb} urgent` : ""}</small></h3>
          ${need.length ? need.map(x => `<button type="button" class="cal-need at-${lvl(x.f)}" data-open="${esc(x.j.id)}"><b>${esc(x.j.customer || "Job")}</b><span class="mt">${x.j.start ? "Start " + esc(fmt(x.j.start)) : "No start date"} · ${esc(STC[stageOf(x.j)])}</span><span class="tags">${x.f.map(z => `<span class="pill pill-${z.l}">${esc(z.t)}</span>`).join("")}</span></button>`).join("") : '<p class="cal-none">Nothing needs attention right now.</p>'}
          <h3>Unscheduled <small>${unsched.length}</small></h3>
          ${unsched.length ? unsched.map(j => `<button type="button" class="cal-need" data-open="${esc(j.id)}"><b>${esc(j.customer || "Job")}</b><span class="mt">${esc(STC[stageOf(j)])}${j.value ? " · " + esc(money(j.value)) : ""}</span></button>`).join("") : '<p class="cal-none">Every active job has a start date.</p>'}
        </aside>
      </div>
      <p class="cal-foot">Bars run from the start date for the job length in work days (Sundays skipped), or to the finish date when one is set. A dashed bar means no job length yet. Tap a job to open it.</p>`;
  }

  /* ---------------- render ---------------- */
  function tabs() {
    const r = PCOF.route(), t = (h, n) => `<a href="#${h}"${r === h ? ' aria-current="page" class="on"' : ""}>${n}</a>`;
    return `<nav class="tip-tabs" aria-label="Ops Guru">${t("ops", "Job board")}${t("ops-cal", "Calendar")}${t("ops-partners", "Trusted Industry Partners")}</nav>`;
  }
  function render() {
    if (!S.root) return;
    const list = [...S.jobs.values()].sort((a, b) => (a.start || "9999").localeCompare(b.start || "9999"));
    const by = {}; list.forEach(j => (by[stageOf(j)] = by[stageOf(j)] || []).push(j));
    const active = list.filter(j => !["closed", "warr"].includes(stageOf(j))).length;
    const soon = list.filter(j => { const d = days(j.start); return d !== null && d >= 0 && d <= 7 && ["colors", "sched", "crew", "mat"].includes(stageOf(j)); }).length;
    const needCrew = list.filter(j => j.type !== "decom" && COLS.findIndex(c => c.k === stageOf(j)) <= 2 && !(j.checks && j.checks.crew_acc) && j.start).length;
    const cbs = list.reduce((n, j) => n + (j.callbacks || []).filter(c => !c.done).length, 0);
    const cl = by.closed || [], dec = by.decom || [];
    if (PCOF.route() === "ops-cal") {
      S.root.innerHTML = `
      <header class="mod-head">
        <div class="mod-title"><span class="chip-code">PCOF-05</span><h1>Ops Guru</h1></div>
        <div class="mod-meta"><span class="plan-pill">Sold job to warranty</span>${S.readOnly ? "" : '<button class="btn" type="button" data-act="new">New job</button>'}</div>
      </header>
      ${tabs()}
      ${S.loaded ? renderCal() : '<p class="cal-none">Loading…</p>'}`;
      return;
    }
    const kpi = (l, v, sub, hot) => `<div class="kpi${hot ? " hot" : ""}"><div class="kpi-label">${l}</div><div class="kpi-val">${v}</div><div class="kpi-sub">${sub}</div></div>`;
    S.root.innerHTML = `
      <header class="mod-head">
        <div class="mod-title"><span class="chip-code">PCOF-05</span><h1>Ops Guru</h1></div>
        <div class="mod-meta"><span class="plan-pill">Sold job to warranty</span>${S.readOnly ? "" : '<button class="btn" type="button" data-act="new">New job</button>'}</div>
      </header>
      ${tabs()}
      <section class="kpis" aria-label="Jobs at a glance">
        ${kpi("Active jobs", active, "Colors through closeout")}
        ${kpi("Starting in 7 days", soon, "Not yet on site", soon > 0)}
        ${kpi("Waiting on a crew", needCrew, "Start date set, no crew yet", needCrew > 0)}
        ${kpi("In warranty", (by.warr || []).length, "12 months from final walk")}
        ${kpi("Open callbacks", cbs, "Touch-ups to fix", cbs > 0)}
      </section>
      <div class="board">${COLS.map(c => { const js = by[c.k] || []; return `<div class="col ${c.k}"><h2>${c.n}<small>${js.length}</small></h2>${js.length ? js.map(card).join("") : `<div class="col-empty">${!S.loaded ? "Loading…" : c.k === "colors" && !list.length ? "No jobs yet. Sold estimates in Paint Guru land here within the hour." : "Nothing here"}</div>`}</div>`; }).join("")}</div>
      ${dec.length ? `<div class="lane"><h2 class="h-sec">Move Guru decommissions</h2><p>Placeholder. Store decommission jobs live here until the Move Guru checklist is built.</p><div class="cards">${dec.map(card).join("")}</div></div>` : ""}
      <div class="foot">${cl.length ? `<button class="btn btn-quiet" type="button" data-act="closed">${S.showClosed ? "Hide" : "Show"} closed jobs (${cl.length})</button>` : ""}<span>Checklist sign-offs move each job to its next stage. Warranty runs 12 months from the signed final walk-through.</span></div>
      ${S.showClosed && cl.length ? `<div class="board">${cl.map(card).join("")}</div>` : ""}`;
  }

  // Housecall Pro owns customer, dates and value for linked jobs (data ownership, Dec 4, 2026): read-only here, refreshed by the nightly HCP sync.
  const hcpOf = j => (j.source && j.source.hcpJob) ? j.source : null;
  const HRO = j => hcpOf(j) ? ' readonly title="From Housecall Pro. Change it there; the nightly sync brings it here."' : "";
  function hcpNote(j) {
    const h = hcpOf(j); if (!h) return "";
    const st = h.hcpStatus ? esc(h.hcpStatus) : "";
    const owed = h.hcpOwed || h.hcpOwed === 0 ? ` · balance due ${money(h.hcpOwed)}` : "";
    const when = h.syncedFromHcp ? ` · synced ${esc(String(h.syncedFromHcp).slice(0, 10))}` : "";
    const open = /^https:\/\//.test(j.hcpUrl || "") ? ` <a href="${esc(j.hcpUrl)}" target="_blank" rel="noopener">Open in Housecall Pro</a>` : "";
    return `<p class="f wide" style="margin:0;font-size:13px">Housecall Pro job #${esc(String(h.hcpJob))}${st ? ` · ${st}` : ""}${owed}${when}.${open} Customer, dates and value come from Housecall Pro.</p>`;
  }
  // Dec 11, 2026: the estimate this job was sold from opens in Estimate Guru (deep link #est-<id>)
  const EG = "https://claude.ai/artifact/XbYe7V6C8wDEQ8LRU6dm3E";
  const estIdOf = j => { const s = j.source || {}, id = s.estimateId || s.pgEstimateId || ""; return /^[A-Za-z0-9_-]+$/.test(id) ? id : ""; };
  function estLink(j) {
    const id = estIdOf(j);
    if (id) return `<div class="f wide ops-est"><a class="btn" href="${EG}#est-${esc(id)}" target="_blank" rel="noopener">Open estimate in Estimate Guru ↗</a></div>`;
    return `<p class="f wide ops-hint" style="margin:0">No Estimate Guru estimate is linked to this job${hcpOf(j) ? " (it came from Housecall Pro)" : ""}. Link it so the sold option, products and sub labor come over within the hour.</p>
      <label class="f wide">Link estimate: paste the Estimate Guru link or estimate id<input data-linkest="1" type="text" inputmode="url" placeholder="https://claude.ai/artifact/…#est-…"${S.readOnly ? " disabled" : ""}></label>`;
  }
  function fld(j, f, label, type, extra) { return `<label class="f">${label}<input data-f="${f}" type="${type || "text"}" value="${esc(j[f])}" ${extra || ""}></label>`; }
  function link(j, f, label) { const v = j[f] || ""; return `<label class="f">${label}<input data-f="${f}" type="url" placeholder="https://" value="${esc(v)}">${/^https:\/\//.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener">Open</a>` : ""}</label>`; }
  function detail() {
    const dr = drawer(); if (!dr) return;
    const j = S.jobs.get(S.openId); if (!j) { closeD(); return; }
    const st = stageOf(j), ci = COLS.findIndex(c => c.k === st), e = wEnd(j);
    const offers = j.offers || [], mats = j.materials || [], hw = j.hardware || [], cb = j.callbacks || [];
    const hwRet = hw.filter(h => h.ret).length;
    const ro = S.readOnly ? "disabled" : "";
    const ck = j.checks || {};
    const x = '<span aria-hidden="true">×</span>';
    dr.innerHTML = `
    <div class="dh"><input data-f="customer" value="${esc(j.customer)}" aria-label="Customer" ${ro}><button class="btn btn-icon" id="ops-dclose" type="button" aria-label="Close">×</button></div>
    ${j.type === "decom" ? '<p class="now">Move Guru decommission. Its checklist is coming; use notes and links for now.</p>' : `<div class="track">${COLS.map((c, i) => `<span class="${i < ci || st === "closed" ? "d" : i === ci ? "c" : ""}" title="${c.n}"></span>`).join("")}</div>
    <p class="now">Now at <b>${esc(NAME[st])}</b> · ${done(j)} of ${ALL.length} sign-offs done${e ? ` · warranty ends ${esc(e.toLocaleDateString("en-US"))}` : ""}</p>`}
    <fieldset style="border:0;padding:0;margin:0;min-width:0" ${ro}>
    <div class="fgrid">
      ${hcpNote(j)}
      <label class="f wide">Address<input data-f="address" value="${esc(j.address)}"${HRO(j)}></label>
      ${fld(j, "phone", "Customer phone", "tel", HRO(j))}
      <label class="f">Work type<select data-f="type"><option value="painting"${j.type !== "decom" ? " selected" : ""}>Painting</option><option value="decom"${j.type === "decom" ? " selected" : ""}>Store decommission (Move Guru)</option></select></label>
      ${fld(j, "value", "Job value ($)", "number", 'min="0" step="1"' + HRO(j))}
      ${fld(j, "days", "Job length (days)", "number", 'min="0" step="0.5"' + HRO(j))}
      ${fld(j, "start", "Start date", "date", HRO(j))}
      ${fld(j, "end", "Finish date", "date", HRO(j))}
      ${fld(j, "crewLead", "Crew lead")}
      ${fld(j, "pm", "Project manager")}
      ${estLink(j)}
      ${hcpOf(j) ? "" : link(j, "hcpUrl", "Housecall Pro job link")}
      ${link(j, "asanaUrl", "Asana task link")}
      <label class="f wide">Scope of work and coating systems<textarea data-f="scope">${esc(j.scope)}</textarea></label>
    </div>
    ${j.type === "decom" ? "" : `<section><h3>Sign-offs<small>${done(j)}/${ALL.length}</small></h3>
    ${STAGES.map(s => { const n = s.t.filter(([id]) => ck[id]).length; return `<div class="grp"><h4>${s.n}<small>${n}/${s.t.length}</small></h4>${s.t.map(([id, t]) => `<div class="crow"><label class="chk${ck[id] ? " on" : ""}"><input type="checkbox" data-c="${id}"${ck[id] ? " checked" : ""}><span>${t}</span></label>${asnCell(j, id)}</div>`).join("")}</div>`; }).join("")}
    ${S.mcp ? '<p class="now" style="margin-top:8px">Send a step to Asana to put it on the morning TO-DO blocks. Signing it off here closes the Asana task.</p>' : ""}</section>`}
    <section><h3>Crew offers<small>a decline usually goes to the next crew</small></h3>
      ${offerDetails(j)}
      ${offers.length ? '<div class="orow r-off rh"><span>Crew</span><span>Labor offer ($)</span><span>Sent</span><span>Status</span><span></span><span></span></div>' : ""}
      ${offers.map((o, i) => `<div class="orow r-off">${crewPick(j, o, i)}<input data-l="offers" data-i="${i}" data-k="pay" type="number" min="0" value="${esc(Number(o.pay) > 0 ? o.pay : "")}" placeholder="${laborOf(j) ? esc(laborOf(j)) + " (estimate)" : "Pay"}" aria-label="Labor offer"><input data-l="offers" data-i="${i}" data-k="sent" type="date" value="${esc(o.sent)}" aria-label="Sent"><select data-l="offers" data-i="${i}" data-k="status" aria-label="Status">${["offered", "accepted", "declined"].map(s => `<option${o.status === s ? " selected" : ""}>${s}</option>`).join("")}</select><button class="btn btn-quiet btn-sm" type="button" data-copy="offer" data-i="${i}" title="Copy this offer for Discord">Copy offer</button><button class="btn btn-icon" type="button" data-del="offers" data-i="${i}" aria-label="Remove">${x}</button></div>`).join("")}
      ${tipWarn(offers)}
      <div class="acts"><button class="btn btn-quiet" type="button" data-add="offers">Add crew offer</button><a class="btn btn-quiet" href="#ops-partners">Trusted Industry Partners</a>${offers.length ? "" : '<button class="btn btn-quiet" type="button" data-copy="offer">Copy offer for Discord</button>'}${S.mcp && !j.photosUrl ? '<button class="btn btn-quiet" type="button" data-act="photos">Find job photos in Drive</button>' : ""}</div>
      <details class="ops-offer-prev"><summary>Preview the Discord offer</summary><pre class="cp">${esc(msg(j, "offer", offers.length ? offers.length - 1 : -1))}</pre></details>
    </section>
    <section><h3>Materials<small>final quantities feed job costing</small></h3>
      ${mats.length ? '<div class="orow r-mat rh"><span>Product</span><span>Unit</span><span>Ordered</span><span>Final used</span><span>$ / unit (cost)</span><span></span></div>' : ""}
      ${mats.map((m, i) => `<div class="orow r-mat"><input data-l="materials" data-i="${i}" data-k="item" value="${esc(m.item)}" placeholder="Product" aria-label="Product"><input data-l="materials" data-i="${i}" data-k="unit" value="${esc(m.unit)}" placeholder="gal" aria-label="Unit"><input data-l="materials" data-i="${i}" data-k="ordered" type="number" min="0" step="0.25" value="${esc(m.ordered)}" placeholder="Ordered" aria-label="Ordered"><input data-l="materials" data-i="${i}" data-k="final" type="number" min="0" step="0.25" value="${esc(m.final)}" placeholder="Final" aria-label="Final used"><input data-l="materials" data-i="${i}" data-k="cost" type="number" min="0" step="0.01" value="${esc(m.cost)}" placeholder="$ cost" aria-label="Cost per unit in dollars"><button class="btn btn-icon" type="button" data-del="materials" data-i="${i}" aria-label="Remove">${x}</button></div>`).join("")}
      <div class="acts"><button class="btn btn-quiet" type="button" data-add="materials">Add material</button></div>
    </section>
    <section><h3>Hardware removed<small>${hw.length ? `${hwRet} of ${hw.length} returned` : "track it so it all goes back"}</small></h3>
      ${hw.length ? '<div class="orow r-hw rh"><span>Item</span><span>Room or location</span><span>Qty</span><span>Returned</span><span></span></div>' : ""}
      ${hw.map((h, i) => `<div class="orow r-hw"><input data-l="hardware" data-i="${i}" data-k="item" value="${esc(h.item)}" placeholder="Outlet covers" aria-label="Item"><input data-l="hardware" data-i="${i}" data-k="loc" value="${esc(h.loc)}" placeholder="Kitchen" aria-label="Location"><input data-l="hardware" data-i="${i}" data-k="qty" type="number" min="0" value="${esc(h.qty)}" aria-label="Quantity"><label class="ret"><input type="checkbox" data-l="hardware" data-i="${i}" data-k="ret"${h.ret ? " checked" : ""}>Back on</label><button class="btn btn-icon" type="button" data-del="hardware" data-i="${i}" aria-label="Remove">${x}</button></div>`).join("")}
      <div class="acts"><button class="btn btn-quiet" type="button" data-add="hardware">Add hardware</button></div>
    </section>
    ${hcpOf(j) && !S.readOnly ? `<section><h3>Job cost to Housecall Pro<small>${j.hcpCost && j.hcpCost.at ? `sent ${esc(fmt(String(j.hcpCost.at).slice(0, 10)))}` : "you confirm before anything is sent"}</small></h3>
      <p class="now">Crew pay from the accepted offer goes on the labor line's cost. Final materials used, at their $ / unit cost, go on the material lines. Prices and the scope text the customer sees don't change. Nothing changes in Housecall Pro until you press Send.</p>
      <div id="ops-hc-out" aria-live="polite"></div>
      <div class="acts"><button class="btn btn-quiet" type="button" data-hc="preview">${j.hcpCost ? "Preview again" : "Preview job cost"}</button></div>
    </section>` : ""}
    <section><h3>Warranty and callbacks</h3>
      <div class="fgrid">${fld(j, "finalWalk", "Final walk-through signed", "date")}<label class="f">Warranty ends<input value="${e ? esc(iso(e)) : ""}" type="date" disabled></label></div>
      ${cb.map((c, i) => `<div class="orow r-cb" style="margin-top:8px"><input data-l="callbacks" data-i="${i}" data-k="date" type="date" value="${esc(c.date)}" aria-label="Date"><input data-l="callbacks" data-i="${i}" data-k="issue" value="${esc(c.issue)}" placeholder="Touch-up or issue" aria-label="Issue"><label class="ret"><input type="checkbox" data-l="callbacks" data-i="${i}" data-k="done"${c.done ? " checked" : ""}>Fixed</label><button class="btn btn-icon" type="button" data-del="callbacks" data-i="${i}" aria-label="Remove">${x}</button></div>`).join("")}
      <div class="acts"><button class="btn btn-quiet" type="button" data-add="callbacks">Log a callback</button></div>
    </section>
    <section><h3>Crew updates</h3>
      <p class="now">Discord can't be posted to from here yet. Copy a ready-made update and paste it in the crew channel.</p>
      <div class="acts"><button class="btn btn-quiet" type="button" data-copy="update">Copy status update</button></div>
      <pre class="cp" id="ops-cp" hidden></pre>
    </section>
    <section><button class="btn btn-quiet danger" type="button" id="ops-del">Delete job</button></section>
    </fieldset>`;
  }
  function tipWarn(offers) {
    const lc = v => String(v || "").trim().toLowerCase();
    const bad = offers.filter(o => o.status !== "declined" && o.crew).map(o => S.partners.find(p => lc(p.name) === lc(o.crew))).filter(p => p && !p.ok);
    const unknown = offers.filter(o => o.status !== "declined" && o.crew && !S.partners.some(p => lc(p.name) === lc(o.crew))).map(o => o.crew);
    const L = [];
    bad.forEach(p => L.push(`<b>${esc(p.name)}</b> is missing paperwork (${esc(p.miss.map(k => ({ agreement: "agreement", w9: "W-9", coi: "COI", background: "background check" })[k] || k).join(", "))}).`));
    if (unknown.length && S.partners.length) L.push(`${esc(unknown.join(", "))} ${unknown.length > 1 ? "aren't" : "isn't"} a Trusted Industry Partner yet.`);
    return L.length ? `<p class="now" style="color:var(--bad)">${L.join(" ")} <a href="#ops-partners">Open partner profiles</a></p>` : "";
  }
  // Crew offer (Dec 11, 2026): pick a Trusted Industry Partner; details default from the Housecall Pro scope line
  // ("Best Interior Package - Emerald Acrylic & Emerald Urethane") until set on the job.
  const JOB_TYPES = (window.PCOF_TIP && window.PCOF_TIP.products) || [["interior", "Interior painting"], ["exterior", "Exterior painting"], ["cabinets", "Cabinet refinishing"]];
  const soldOf = j => (j.source && j.source.sold) || null;
  function guess(j) {
    const t = String(j.scope || ""), g = {}, so = soldOf(j);
    if (so) {   // the sold option from Estimate Guru, copied in by the hourly sold-job sync
      if (so.tierLabel) g.pkg = so.tierLabel; if (so.products) g.products = so.products;
      g.jobType = { interior: "interior", exterior: "exterior", cabinets: "cabinets", popcorn: "popcorn", epoxy: "epoxy", repairs: "repairs", limewash: "limewash" }[so.type] || "";
      if (g.jobType) return g;
    }
    const m = /(Basic|Better|Best)\s+(Interior|Exterior|Cabinet|Popcorn|Epoxy|Lime ?wash)\w*\s+Package\s*-\s*([^\n]+)/i.exec(t);
    if (m) { g.pkg = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(); g.products = m[3].trim(); g.jobType = { interior: "interior", exterior: "exterior", cabinet: "cabinets", popcorn: "popcorn", epoxy: "epoxy" }[m[2].toLowerCase()] || (/lime/i.test(m[2]) ? "limewash" : ""); }
    else if (/cabinet/i.test(t)) g.jobType = "cabinets"; else if (/interior/i.test(t)) g.jobType = "interior"; else if (/exterior|siding|fence|pergola|deck/i.test(t)) g.jobType = /fence|pergola|deck|stain/i.test(t) ? "fence" : "exterior";
    return g;
  }
  const od = (j, k) => j[k] || guess(j)[k] || "";
  // Labor offer: the sub labor $ the sold option was priced with (Estimate Guru), editable on the job; each crew offer can differ.
  const soldLabor = j => { const so = soldOf(j); return so && so.labor > 0 ? so.labor : ""; };
  const laborOf = j => j.laborOffer !== undefined && j.laborOffer !== "" ? j.laborOffer : soldLabor(j);
  function offerDetails(j) {
    const g = guess(j), sel = (k, list) => list.map(([v, n]) => `<option value="${esc(v)}"${od(j, k) === v ? " selected" : ""}>${esc(n)}</option>`).join("");
    const hint = k => !j[k] && g[k] ? ' title="Filled in from the Housecall Pro scope. Change it if needed."' : "";
    return `<div class="fgrid ops-offer-f">
      <label class="f">Job type<select data-f="jobType"${hint("jobType")}><option value="">Pick one</option>${sel("jobType", JOB_TYPES)}</select></label>
      <label class="f">Package<select data-f="pkg"${hint("pkg")}><option value="">Pick one</option>${sel("pkg", [["Basic", "Basic"], ["Better", "Better"], ["Best", "Best"]])}</select></label>
      <label class="f">Labor offer ($)<input data-f="laborOffer" type="number" min="0" step="1" value="${esc(laborOf(j))}" placeholder="${soldLabor(j) ? "" : "Not in the sold estimate"}">${laborNote(j)}</label>
      <label class="f wide">Products<input data-f="products" value="${esc(od(j, "products"))}" placeholder="Emerald Acrylic & Emerald Urethane"${hint("products")}></label>
      <label class="f wide">Job photos (Drive folder link)<input data-f="photosUrl" type="url" placeholder="https://drive.google.com/…" value="${esc(j.photosUrl || "")}">${/^https:\/\//.test(j.photosUrl || "") ? `<a href="${esc(j.photosUrl)}" target="_blank" rel="noopener">Open photos</a>` : ""}</label>
    </div>`;
  }
  function laborNote(j) {
    const so = soldOf(j), sl = soldLabor(j);
    if (!sl) return `<small class="ops-hint">${j.source && j.source.app === "hcp" ? "This job came from Housecall Pro, so there's no estimate labor. Type the offer." : "Fills in once the sold estimate is synced."}</small>`;
    const base = `${money(sl)}${so.tierLabel ? " · " + esc(so.tierLabel) : ""}${so.hours ? " · " + so.hours + " hrs" : ""}`;
    return `<small class="ops-hint">${j.laborOffer !== undefined && j.laborOffer !== "" && Number(j.laborOffer) !== sl ? `Edited (estimate: ${base}). <button class="ops-linkbtn" type="button" data-act="laborReset">Use estimate</button>` : `From the sold estimate: ${base}`}</small>`;
  }
  function crewPick(j, o, i) {
    const jt = od(j, "jobType"), lc = v => String(v || "").trim().toLowerCase();
    const list = S.partners.filter(p => p.status !== "paused" || p.id === o.partnerId || lc(p.name) === lc(o.crew));
    const cur = list.find(p => p.id === o.partnerId) || list.find(p => lc(p.name) === lc(o.crew));
    const other = !cur && (o.other || o.crew);
    const lbl = p => [p.name + (p.company ? " (" + p.company + ")" : ""), jt && !(p.products || {})[jt] ? "can't do this job type" : "", p.ok ? "" : "paperwork missing"].filter(Boolean).join(" · ");
    const rank = p => (jt && (p.products || {})[jt] ? 0 : 2) + (p.ok ? 0 : 1);
    const opts = list.slice().sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).map(p => `<option value="${esc(p.id)}"${cur && cur.id === p.id ? " selected" : ""}>${esc(lbl(p))}</option>`).join("");
    return `<div class="ops-crew"><select data-l="offers" data-i="${i}" data-k="crewSel" aria-label="Crew"><option value="">Select a crew</option>${opts}<option value="__other"${other ? " selected" : ""}>Other (type a name)</option></select>${other ? `<input data-l="offers" data-i="${i}" data-k="crew" value="${esc(o.crew)}" placeholder="Crew name" aria-label="Crew name">` : ""}</div>`;
  }
  function msg(j, kind, idx) {
    const offers = j.offers || [], o = (idx != null && idx >= 0 ? offers[idx] : offers.slice(-1)[0]) || {};
    if (kind === "offer") {
      const jt = (JOB_TYPES.find(x => x[0] === od(j, "jobType")) || [])[1] || "";
      const scope = String(j.scope || "").split("\n").filter(l => l.trim() && !/^Backfilled from Housecall Pro/i.test(l) && !/^(From Housecall Pro job #\d+:\s*)?(Basic|Better|Best)\s+\w+\s+Package\s*-/i.test(l)).map(l => l.replace(/^From Housecall Pro job #\d+:\s*/, "")).join("\n");
      const start = pd(j.start), dates = start ? start.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) + (j.days ? ` · about ${j.days} day${j.days === 1 ? "" : "s"}` : "") + (j.end ? ` · finish by ${fmt(j.end)}` : "") : "TBD";
      const L = [
        "**🎨 NEW JOB OFFER: PAINT CORPS OF FRISCO**",
        o.crew ? `For: ${o.crew}` : null,
        "",
        `**Customer Name:** ${j.customer || ""}`,
        `**Address:** ${j.address || "TBD"}`,
        `**Job Type:** ${jt || "TBD"}`,
        `**Project Start Date:** ${dates}`,
        `**Labor offer is:** ${Number(o.pay) > 0 ? money(o.pay) : laborOf(j) ? money(laborOf(j)) : "TBD"}`,
        `**Package choice:** ${od(j, "pkg") || "TBD"}`,
        `**Products:** ${od(j, "products") || "TBD"} (Sherwin-Williams unless noted)`,
        j.pm ? `**Production manager:** ${j.pm}` : null,
        "",
        "**Scope:**",
        scope || "See the attached photos and scope walk-through.",
        "",
        j.photosUrl ? `**Photos:** ${j.photosUrl} (photos below)` : "**Photos:** attached below",
        "",
        "⚠️ Once you accept, you are responsible for ALL of the work included on this project. If ALL the work is not completed to standard, pay will not be issued.",
        "",
        "**Before we can pay you on this job, you need to:**",
        "1. Complete the final walk-through with the production manager and the customer",
        "2. Submit final photos",
        "3. Confirm through Discord that the project is complete",
        "",
        "**Do you accept this job offer?** Reply ✅ ACCEPT or ❌ DECLINE."
      ];
      return L.filter(x => x !== null).join("\n");
    }
    const st = stageOf(j); return `${j.customer || "Job"}: now at ${NAME[st]}. ${done(j)} of ${ALL.length} sign-offs done.${j.start ? ` Start ${fmt(j.start)}.` : ""}${j.crewLead ? ` Crew lead: ${j.crewLead}.` : ""}`;
  }
  // Estimate Guru saves job photos to Drive under the PCOF Guru folder, one folder per customer ("Name – Address").
  async function findPhotos(j) {
    if (!S.mcp) return;
    const words = String(j.customer || "").replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(w => w.length > 1);
    const key = (words.slice(-1)[0] || "").replace(/'/g, "\\'");
    if (!key) { toast("Add the customer name first.", true); return; }
    try {
      const r = await S.mcp.callTool("Google Drive", "search_files", { query: `'1Ok2kYkKJH2L4AYpctoD8l8Sd_N2nc0te' in ancestors and mimeType = 'application/vnd.google-apps.folder' and title contains '${key}'`, excludeContentSnippets: true, pageSize: 10 });
      const files = ((r && r.payload && (r.payload.files || (r.payload.data && r.payload.data.files))) || []).filter(f => f && f.id);
      const top = files.find(f => f.parentId === "1Ok2kYkKJH2L4AYpctoD8l8Sd_N2nc0te") || files[0];
      if (!top) { toast("No photo folder found in Drive for " + (j.customer || "this job") + ". Paste the link instead.", true); return; }
      const j2 = clone(S.jobs.get(j.id)); j2.photosUrl = top.viewUrl || ("https://drive.google.com/drive/folders/" + top.id); change(j2, true);
      toast("Found the photos: " + (top.title || "Drive folder") + ".");
    } catch (e) { toast(e && e.code === "not_in_manifest" || e && e.code === "approval_required" ? "Paint Guru needs your OK to search Google Drive. Try again and choose Allow." : "Couldn't search Google Drive. Paste the photos link instead.", true); }
  }


  /* ---------------- drawer + dialog ---------------- */
  function ensureChrome() {
    if (!document.getElementById("ops-drawer")) {
      const sc = document.createElement("div"); sc.id = "ops-scrim"; sc.className = "ops-scrim"; sc.hidden = true; sc.addEventListener("click", closeD);
      const dr = document.createElement("aside"); dr.id = "ops-drawer"; dr.className = "ops-d"; dr.hidden = true; dr.setAttribute("aria-label", "Job detail");
      dr.addEventListener("click", onDrawerClick); dr.addEventListener("change", onDrawerChange);
      const dl = document.createElement("dialog"); dl.id = "ops-dlg"; dl.className = "ops-dlg";
      dl.innerHTML = `<form id="ops-new"><h3>New sold job</h3><div class="fgrid">
        <label class="f">Customer *<input id="ops-nc" required maxlength="80"></label>
        <label class="f">Address<input id="ops-na" maxlength="140"></label>
        <label class="f">Work type<select id="ops-nt"><option value="painting">Painting</option><option value="decom">Store decommission (Move Guru)</option></select></label>
        <label class="f">Job value ($)<input id="ops-nv" type="number" min="0" step="1"></label>
        <label class="f">Start date<input id="ops-ns" type="date"></label></div>
        <div class="acts"><button class="btn btn-quiet" type="button" id="ops-ncancel">Cancel</button><button class="btn" type="submit">Add job</button></div></form>`;
      dl.querySelector("#ops-ncancel").addEventListener("click", () => dl.close());
      dl.querySelector("#ops-new").addEventListener("submit", ev => {
        ev.preventDefault();
        const c = PCOF.collection("ops_jobs"); const cust = dl.querySelector("#ops-nc").value.trim(); if (!c || !cust) return;
        const ref = c.doc(); const v = dl.querySelector("#ops-nv").value;
        const j = { id: ref.id, customer: cust, address: dl.querySelector("#ops-na").value.trim(), type: dl.querySelector("#ops-nt").value, value: v === "" ? "" : Number(v), start: dl.querySelector("#ops-ns").value, checks: {}, offers: [], materials: [], hardware: [], callbacks: [], created: new Date().toISOString() };
        dl.close(); change(j, false); openD(j.id);
      });
      document.body.append(sc, dr, dl);
    }
  }
  function removeChrome() { ["ops-scrim", "ops-drawer", "ops-dlg"].forEach(id => { const n = document.getElementById(id); if (n) n.remove(); }); }
  function openD(id) { S.openId = id; const dr = drawer(); dr.hidden = false; document.getElementById("ops-scrim").hidden = false; detail(); dr.scrollTop = 0; aRefresh(S.jobs.get(id)); const i = dr.querySelector("#ops-dclose"); if (i) i.focus(); }
  function closeD() { const was = S.openId; S.openId = null; const dr = drawer(); if (dr) dr.hidden = true; const sc = document.getElementById("ops-scrim"); if (sc) sc.hidden = true; if (was && S.root) { const b = S.root.querySelector(`[data-open="${CSS.escape(was)}"]`); if (b) b.focus(); } }

  // ---- Job cost to Housecall Pro (manual, Dec 4, 2026) ----
  // Reads the job's line items from the local Housecall Pro server (Claude desktop app on Ray's PC), shows the change,
  // and only on Send writes them back with costs filled in. Prices, descriptions and discounts are sent back unchanged.
  const HCP = "host:housecallpro";
  let HC = null;
  const hcpJobId = j => { const m = /jobs\/(job_[0-9a-f]+)/.exec(j.hcpUrl || ""); return m ? m[1] : null; };
  const cents = v => Math.round(Number(v || 0) * 100);
  const usd = c => "$" + (Number(c || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function hcErr(e) {
    const c = e && e.code;
    if (c === "server_not_connected" || !S.mcp) return "Housecall Pro isn't reachable from here. Open the Paint Guru app in the Claude desktop app on your PC (where the Housecall Pro connection lives) and try again.";
    if (c === "not_in_manifest" || c === "approval_required" || c === "consent_required") return "The app needs your OK to use Housecall Pro. Try again and choose Allow.";
    return "Housecall Pro returned an error: " + (e && e.message ? e.message : "unknown") + ". Nothing was changed.";
  }
  function hcPlan(j, items) {
    const keep = it => ({ id: it.id, name: it.name, description: it.description == null ? "" : it.description, unit_price: it.unit_price || 0, unit_cost: it.unit_cost || 0, quantity: it.quantity == null ? 1 : it.quantity, kind: it.kind, taxable: !!it.taxable });
    const next = items.map(keep), rows = [], warn = [];
    const pay = (j.offers || []).filter(o => o.status === "accepted").reduce((s, o) => s + (Number(o.pay) > 0 ? Number(o.pay) : (Number(laborOf(j)) || 0)), 0);
    const labor = next.filter(it => it.kind === "labor");
    let laborCost = 0;
    if (!labor.length) warn.push("No labor line on this job in Housecall Pro, so crew pay can't be placed.");
    else if (!pay) warn.push("No accepted crew offer with pay, so labor cost is left as it is.");
    else {
      const base = labor.reduce((s, it) => s + it.unit_price * it.quantity, 0), payC = cents(pay);
      let left = payC;
      labor.forEach((it, i) => {
        const share = i === labor.length - 1 ? left : Math.round(base ? payC * (it.unit_price * it.quantity) / base : payC / labor.length);
        left -= share;
        const before = it.unit_cost * it.quantity; it.unit_cost = Math.round(share / (it.quantity || 1));
        rows.push({ name: it.name, kind: "Labor", qty: it.quantity, before, after: it.unit_cost * it.quantity });
      });
      laborCost = payC;
    }
    let matCost = 0;
    (j.materials || []).filter(m => m.item && m.final !== "" && m.final != null).forEach(m => {
      const q = Number(m.final) || 0, uc = m.cost === "" || m.cost == null ? null : cents(m.cost);
      if (uc == null) warn.push(`${m.item}: no $ / unit cost entered, so it goes over at $0.`);
      const nm = String(m.item).toLowerCase();
      const hit = next.find(it => it.kind === "materials" && !it._used && !it.unit_price && (String(it.name).toLowerCase().includes(nm) || nm.includes(String(it.name).toLowerCase())));
      if (hit) {
        const before = hit.unit_cost * hit.quantity; hit._used = true; hit.quantity = q; hit.unit_cost = uc || 0;
        rows.push({ name: hit.name, kind: "Material (existing line)", qty: q, before, after: hit.unit_cost * q });
      } else {
        next.push({ name: m.item + (m.unit ? ` (${m.unit})` : ""), description: "Final material used (from Ops Guru)", unit_price: 0, unit_cost: uc || 0, quantity: q, kind: "materials", taxable: false, _new: true });
        rows.push({ name: m.item, kind: "Material (new line, $0 price)", qty: q, before: 0, after: (uc || 0) * q });
      }
      matCost += (uc || 0) * q;
    });
    if (!(j.materials || []).some(m => m.item && m.final !== "" && m.final != null)) warn.push("No final material quantities entered in Materials above.");
    const payload = next.map(it => { const o = Object.assign({}, it); delete o._used; delete o._new; return o; });
    return { rows, warn, laborCost, matCost, payload, changed: rows.length > 0 };
  }
  async function hcPreview() {
    const j = S.jobs.get(S.openId), out = document.getElementById("ops-hc-out"); if (!j || !out) return;
    HC = null;
    const id = hcpJobId(j);
    if (!id) { out.textContent = "This job has no Housecall Pro job link, so there's nothing to send to."; return; }
    if (!S.mcp) { out.textContent = hcErr(null); return; }
    out.textContent = "Reading this job's line items from Housecall Pro…";
    let items;
    try { const r = await S.mcp.callTool(HCP, "list_job_line_items", { job_id: id }); const p = r && r.payload; items = (p && (p.data || p.line_items)) || []; }
    catch (e) { out.textContent = hcErr(e); return; }
    if (S.openId !== j.id) return;
    const plan = hcPlan(j, items);
    HC = { jid: j.id, id, plan };
    out.innerHTML = `<div class="orow rh" style="grid-template-columns:2fr 1.3fr .6fr 1fr 1fr"><span>Housecall Pro line</span><span>Change</span><span>Qty</span><span>Cost before</span><span>Cost after</span></div>`
      + plan.rows.map(r => `<div class="orow" style="grid-template-columns:2fr 1.3fr .6fr 1fr 1fr"><span>${esc(r.name)}</span><span>${esc(r.kind)}</span><span>${esc(String(r.qty))}</span><span>${usd(r.before)}</span><span><b>${usd(r.after)}</b></span></div>`).join("")
      + `<p class="now">Labor cost ${usd(plan.laborCost)} · materials cost ${usd(plan.matCost)} · total job cost ${usd(plan.laborCost + plan.matCost)}. The job's other ${items.length - plan.rows.filter(r => !/new line/.test(r.kind)).length} line(s), including any discount, go back unchanged.</p>`
      + (plan.warn.length ? `<ul class="now">${plan.warn.map(w => `<li>${esc(w)}</li>`).join("")}</ul>` : "")
      + (plan.changed ? `<div class="acts"><button class="btn" type="button" data-hc="send">Send to Housecall Pro</button></div>` : `<p class="now">Nothing to send yet.</p>`);
  }
  async function hcSend(btn) {
    const j0 = S.jobs.get(S.openId), out = document.getElementById("ops-hc-out");
    if (!HC || !j0 || HC.jid !== j0.id || !out) return;
    btn.disabled = true; btn.textContent = "Sending…";
    try { await S.mcp.callTool(HCP, "bulk_update_job_line_items", { job_id: HC.id, line_items: HC.plan.payload }); }
    catch (e) { btn.disabled = false; btn.textContent = "Send to Housecall Pro"; out.insertAdjacentHTML("beforeend", `<p class="now">${esc(hcErr(e))}</p>`); return; }
    const j = clone(j0), p = HC.plan;
    j.hcpCost = { at: new Date().toISOString(), labor: p.laborCost / 100, materials: p.matCost / 100, lines: p.payload.length };
    j.checks = j.checks || {}; j.checks.cl_hcp = true; if ((j.materials || []).some(m => m.final !== "" && m.final != null)) j.checks.cl_qty = true;
    HC = null; change(j, true);
    toast(`Sent to Housecall Pro: ${usd(p.laborCost)} labor, ${usd(p.matCost)} materials.`);
  }

  async function onDrawerClick(ev) {
    const el = ev.target.closest("button"); if (!el) return;
    if (el.id === "ops-dclose") { closeD(); return; }
    if (el.dataset.asend) { aSend(S.openId, el.dataset.asend, el.dataset.who); return; }
    if (el.dataset.hc === "preview") { hcPreview(); return; }
    if (el.dataset.hc === "send") { hcSend(el); return; }
    if (el.dataset.async) { const l = ((S.jobs.get(S.openId) || {}).asana || {})[el.dataset.async]; if (l && l.gid) { el.disabled = true; aClose(l.gid, true); } return; }
    const j0 = S.jobs.get(S.openId); if (!j0) return; const j = clone(j0);
    if (el.dataset.add) { (j[el.dataset.add] = j[el.dataset.add] || []).push(el.dataset.add === "offers" ? { status: "offered", sent: iso(today()), pay: laborOf(j) } : el.dataset.add === "callbacks" ? { date: iso(today()) } : {}); change(j, true); return; }
    if (el.dataset.del) { j[el.dataset.del].splice(+el.dataset.i, 1); change(j, true); return; }
    if (el.dataset.copy) {
      const txt = msg(j, el.dataset.copy, el.dataset.i == null ? ((j.offers || []).length - 1) : +el.dataset.i), out = document.getElementById("ops-cp"), label = el.textContent;
      try { await navigator.clipboard.writeText(txt); el.textContent = "Copied"; setTimeout(() => { el.textContent = label; }, 1600); if (out) out.hidden = true; }
      catch (e) { if (out) { out.textContent = txt; out.hidden = false; out.scrollIntoView({ block: "nearest" }); } }
      if (el.dataset.copy === "offer" && j.photosUrl) toast("Offer copied. Paste it in Discord, then drag the photos in from the Drive folder.");
      return;
    }
    if (el.dataset.act === "photos") { findPhotos(j); return; }
    if (el.dataset.act === "laborReset") { delete j.laborOffer; change(j, true); return; }
    if (el.id === "ops-del") {
      if (el.dataset.arm) { const id = S.openId; closeD(); S.jobs.delete(id); render(); try { await PCOF.collection("ops_jobs").doc(id).delete(); } catch (e) { toast("Couldn't delete that job. Try again.", true); } }
      else { el.dataset.arm = 1; el.textContent = "Tap again to delete for good"; }
    }
  }
  function onDrawerChange(ev) {
    const el = ev.target, j0 = S.jobs.get(S.openId); if (!j0) return; const j = clone(j0);
    const val = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value;
    if (el.dataset.linkest) {
      const m = String(val || "").trim().match(/#est-([A-Za-z0-9_-]+)/) || String(val || "").trim().match(/^([A-Za-z0-9_-]{12,40})$/);
      if (!m) { toast("That doesn't look like an Estimate Guru link. Open the estimate, copy its link from Saved, and paste it here.", true); return; }
      j.source = Object.assign({}, j.source || {}, { pgEstimateId: m[1] });
      change(j, true); toast("Estimate linked. Sold details arrive with the next hourly sync."); return;
    }
    if (el.dataset.f) { j[el.dataset.f] = val; change(j, ["type", "finalWalk", "days", "jobType", "pkg", "products", "photosUrl", "laborOffer", "start", "end", "scope", "address", "customer", "pm"].includes(el.dataset.f)); }
    else if (el.dataset.c) {
      (j.checks = j.checks || {})[el.dataset.c] = val; change(j, true);
      const l = j.asana && j.asana[el.dataset.c];
      if (l && l.gid && S.mcp) { const st = aState[l.gid]; if (!(st && st !== "err" && st.completed === !!val)) aClose(l.gid, !!val); }
    }
    else if (el.dataset.l) {
      if (el.dataset.k === "crewSel") { const o = j.offers[+el.dataset.i]; if (val === "__other") { o.crew = ""; o.partnerId = ""; o.other = true; } else { const p = S.partners.find(x => x.id === val); o.crew = p ? p.name : ""; o.partnerId = p ? p.id : ""; o.other = false; } change(j, true); return; }
      j[el.dataset.l][+el.dataset.i][el.dataset.k] = val; change(j, el.type === "checkbox" || el.tagName === "SELECT");
    }
  }
  function onRootClick(ev) {
    const o = ev.target.closest("[data-open]"); if (o) { openD(o.dataset.open); return; }
    const a = ev.target.closest("[data-act]"); if (!a) return;
    if (a.dataset.act === "closed") { S.showClosed = !S.showClosed; render(); }
    if (a.dataset.act === "cal-prev" || a.dataset.act === "cal-next") { const m = calMonth(); S.calM = new Date(m.getFullYear(), m.getMonth() + (a.dataset.act === "cal-next" ? 1 : -1), 1); render(); }
    if (a.dataset.act === "cal-today") { S.calM = null; render(); }
    if (a.dataset.act === "new") { const dl = document.getElementById("ops-dlg"); if (!PCOF.collection("ops_jobs")) { toast("Saving isn't available in this view.", true); return; } dl.querySelector("form").reset(); dl.showModal(); }
  }


  // Test Guru hook (Dec 12, 2026): read-only access to Ops Guru's logic for automated tests.
  (window.PCOF_TEST_HOOKS = window.PCOF_TEST_HOOKS || {}).ops = {
    stageOf, tags, sync, spanOf, attn, lvl, guess, msg, laborOf, findJob, applySold, pollInbox, INBOX, STAGES, COLS,
    async withState(jobs, partners, fn, mcp) {
      const keepJ = S.jobs, keepP = S.partners, keepL = S.loaded, keepM = S.mcp;
      if (mcp !== undefined) S.mcp = mcp; S.quiet = true;
      S.jobs = new Map((jobs || []).map(j => [j.id, clone(j)]));
      const T = window.PCOF_TIP;
      S.partners = (partners || []).map(p => ({ id: p.id, name: p.name || "", company: p.company || "", status: p.status, ok: T ? T.complete(p) : true, miss: T ? T.missing(p) : [], products: p.products || {} }));
      S.loaded = true;
      try { return await fn(S); } finally { S.jobs = keepJ; S.partners = keepP; S.loaded = keepL; S.mcp = keepM; S.quiet = false; }
    }
  };
  PCOF.registerModule({
    id: "ops", code: "PCOF-05", name: "Ops Guru", tagline: "Sold job to warranty: sign-offs, crews, materials, callbacks",
    tokens: ["ops", "ops-cal"], home: "ops",
    mount(el) {
      S.root = el; el.classList.add("ops");
      el.addEventListener("click", onRootClick);
      ensureChrome();
      S.keyH = e => { if (e.key === "Escape" && S.openId) closeD(); };
      document.addEventListener("keydown", S.keyH);
      subscribe(); render(); startInbox();
    },
    update() { subscribe(); render(); },
    unmount() {
      if (S.unsub) { try { S.unsub(); } catch (e) {} }
      if (S.unsubP) { try { S.unsubP(); } catch (e) {} }
      if (S.unsubE) { try { S.unsubE(); } catch (e) {} } S.unsubE = null;
      S.unsub = null; S.unsubP = null; S.subscribed = false; S.openId = null; S.root = null; stopInbox();
      if (S.keyH) document.removeEventListener("keydown", S.keyH);
      removeChrome();
    }
  });
})();
