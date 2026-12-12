/* ==== modules/ops/partners.js ==== */
/* PCOF Guru · Ops Guru · Trusted Industry Partners (subcontractor crews), Dec 11, 2026
 * Lives inside Ops Guru: registered with module id "ops" (same access as Ops Guru), route #ops-partners.
 * Owns collection: ops_partners/{partnerId}
 * Partner shape: {id, name, company, phone, email, crewSize, status: onboarding|active|paused,
 *   products:{key:true}, docs:{agreement|w9|coi|background:{st: missing|requested|received|on_file, date, exp}},
 *   driveId, driveUrl, gmailLabel, notes,
 *   asana:{gid, items:{docKey:{gid, done}}, created}, created, updated}
 * Paperwork files live in Google Drive: "Trusted Industry Partners" / <partner> (folder 1ElEprGRkzWF5JKUJfCGbnbrrWRQ5PZRW).
 * Asana: "Create paperwork checklist" makes one task in Frisco Operations (This Week) with a subtask per missing document.
 *   Marking a document On file here closes its subtask. Ticking a subtask in Asana shows here as "done in Asana".
 * Google Drive (mcp create_file): "Create Drive folder" for partners added later.
 * Jobs: offers and crew leads on ops_jobs that name a partner are listed on the profile (the schedule will use these profiles).
 */
(function () {
  "use strict";
  const esc = PCOF.esc;
  const PRODUCTS = [
    ["exterior", "Exterior painting"], ["interior", "Interior painting"], ["cabinets", "Cabinet refinishing"],
    ["popcorn", "Popcorn removal + ceiling coating"], ["epoxy", "Epoxy floors"], ["repairs", "Exterior repairs (wood rot, siding)"],
    ["limewash", "Lime wash"], ["fence", "Fence and deck stain"], ["drywall", "Drywall repair and texture"], ["wallpaper", "Wallpaper removal"]
  ];
  const PNAME = Object.fromEntries(PRODUCTS);
  const DOCS = [["agreement", "Sub agreement"], ["w9", "W-9"], ["coi", "Insurance (COI)"], ["background", "Background check"]];
  const DNAME = Object.fromEntries(DOCS);
  const ST = [["missing", "Missing"], ["requested", "Requested"], ["received", "Received, needs review"], ["on_file", "On file"]];
  const STATUS = [["onboarding", "Onboarding"], ["active", "Active"], ["paused", "Paused"]];
  const AS = { server: "Asana", project: "1220937299370410", section: "1220937553244147", app: "https://claude.ai/artifact/55SqL4K2csJfYjLmT9XHae" };
  const DRIVE = { server: "Google Drive", root: "1ElEprGRkzWF5JKUJfCGbnbrrWRQ5PZRW", rootUrl: "https://drive.google.com/drive/folders/1ElEprGRkzWF5JKUJfCGbnbrrWRQ5PZRW" };
  const S = { root: null, unsub: [], subscribed: false, partners: new Map(), jobs: new Map(), loaded: false, openId: null, filter: "", readOnly: false, mcp: null, mcpAsked: false, keyH: null, busy: {}, aState: {} };
  const clone = x => JSON.parse(JSON.stringify(x));
  const toast = (m, bad) => PCOF.toast(m, bad ? "bad" : undefined);
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const iso = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 10); };
  const pd = s => { if (!s) return null; const d = new Date(s + "T00:00:00"); return isNaN(d) ? null : d; };
  const fmt = s => { const d = pd(s); return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""; };
  const tUrl = gid => "https://app.asana.com/0/0/" + gid + "/f";
  const drawer = () => document.getElementById("tip-drawer");
  const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

  /* ---------------- paperwork logic ---------------- */
  function docOf(p, k) { return (p.docs && p.docs[k]) || { st: "missing" }; }
  function coiDays(p) { const d = pd(docOf(p, "coi").exp); return d ? Math.round((d - today()) / 864e5) : null; }
  function docProblem(p, k) {   // null when the document is fine
    const d = docOf(p, k);
    if (d.st !== "on_file") return d.st === "received" ? "needs review" : d.st === "requested" ? "requested" : "missing";
    if (k === "coi") { const n = coiDays(p); if (n === null) return "no expiration date"; if (n < 0) return "expired"; }
    return null;
  }
  const missing = p => DOCS.filter(([k]) => docProblem(p, k)).map(([k]) => k);
  const complete = p => !missing(p).length;
  function paperPill(p) {
    const m = missing(p), n = coiDays(p);
    if (!m.length) return n !== null && n <= 30 ? `<span class="pill pill-warn">COI expires ${esc(fmt(docOf(p, "coi").exp))}</span>` : '<span class="pill pill-good">Paperwork complete</span>';
    if (m.includes("coi") && docProblem(p, "coi") === "expired") return '<span class="pill pill-bad">COI expired</span>';
    return `<span class="pill pill-bad">${m.length} missing</span>`;
  }
  function jobsFor(p) {   // ops_jobs where this partner was offered the job or leads the crew
    const keys = [norm(p.name), norm(p.company)].filter(Boolean);
    const hit = s => { const v = norm(s); return v && keys.some(k => v === k || v.includes(k) || k.includes(v)); };
    return [...S.jobs.values()].map(j => {
      const o = (j.offers || []).filter(x => hit(x.crew)).slice(-1)[0];
      const lead = hit(j.crewLead);
      if (!o && !lead) return null;
      return { j, status: lead || (o && o.status === "accepted") ? "accepted" : (o && o.status) || "offered", pay: o && o.pay };
    }).filter(Boolean).sort((a, b) => String(b.j.start || "").localeCompare(String(a.j.start || "")));
  }

  /* ---------------- data ---------------- */
  function subscribe() {
    if (S.subscribed || !PCOF.state.ready) return;
    S.subscribed = true;
    const c = PCOF.collection("ops_partners"), cj = PCOF.collection("ops_jobs");
    if (!c) { S.loaded = true; S.readOnly = true; return; }
    S.unsub.push(c.onSnapshot(snap => {
      S.partners.clear(); snap.docs.forEach(d => S.partners.set(d.id, Object.assign(clone(d.data()), { id: d.id })));
      S.loaded = true; render(); publishNames();
      if (S.openId) { const a = document.activeElement, dr = drawer(); if (!(a && dr && dr.contains(a) && a.matches("input,textarea,select"))) detail(); }
    }, () => { S.loaded = true; render(); toast("Couldn't load partners. Reload to try again.", true); }));
    if (cj) S.unsub.push(cj.onSnapshot(snap => { S.jobs.clear(); snap.docs.forEach(d => S.jobs.set(d.id, Object.assign(clone(d.data()), { id: d.id }))); render(); if (S.openId) detail(); }, () => {}));
    if (!S.mcpAsked) {
      S.mcpAsked = true;
      Promise.resolve(window.claude && window.claude.use ? window.claude.use("mcp") : null).then(m => { S.mcp = m || null; if (S.openId) { detail(); aRefresh(S.partners.get(S.openId)); } }).catch(() => {});
    }
  }
  // Ops Guru's crew-offer box offers these names (window.PCOF_PARTNERS), so offers name the profile exactly.
  function publishNames() { window.PCOF_PARTNERS = [...S.partners.values()].filter(p => p.status !== "paused").map(p => ({ id: p.id, name: p.name, company: p.company || "", products: Object.keys(p.products || {}).filter(k => p.products[k]), ok: complete(p) })); }
  const writing = {}, dirty = {};
  async function save(p) {
    const c = PCOF.collection("ops_partners");
    if (!c || S.readOnly) return;
    if (writing[p.id]) { dirty[p.id] = p; return; }
    writing[p.id] = 1;
    try { await c.doc(p.id).set(clone(p)); }
    catch (e) { if (e && e.code === "invalid_argument") { S.readOnly = true; toast("You can view partners but not change them.", true); } else toast("A change didn't save. Try again in a moment.", true); }
    writing[p.id] = 0;
    if (dirty[p.id]) { const d = dirty[p.id]; delete dirty[p.id]; save(d); }
  }
  function change(p, full) { p.updated = new Date().toISOString(); S.partners.set(p.id, p); publishNames(); save(p); render(); if (full) detail(); }

  /* ---------------- connectors ---------------- */
  function cErr(e, app) {
    const c = e && e.code;
    if (c === "needs_reauth") return `Reconnect ${app} in claude.ai Settings → Connectors.`;
    if (c === "server_not_connected") return `Add the ${app} connector in claude.ai Settings → Connectors.`;
    if (c === "not_in_manifest" || c === "approval_required") return `Paint Guru needs your OK to use ${app}. Try again and choose Allow.`;
    if (c === "blocked_by_policy") return `Your organization blocks this ${app} action.`;
    if (c === "tool_error") return `${app} refused that: ` + String(e.message || "unknown reason").slice(0, 160);
    return `Couldn't reach ${app}. Try again in a moment.`;
  }
  function findGids(v, out) {
    out = out || [];
    if (!v || typeof v !== "object") return out;
    if (Array.isArray(v)) { v.forEach(x => findGids(x, out)); return out; }
    if (typeof v.gid === "string" && /^\d+$/.test(v.gid) && (v.name || v.resource_type === "task")) { out.push(v); return out; }
    ["succeeded", "data", "task", "tasks"].forEach(k => { if (v[k]) findGids(v[k], out); });
    return out;
  }
  async function makeChecklist(pid) {
    const p0 = S.partners.get(pid); if (!p0 || !S.mcp || S.busy[pid]) return;
    const miss = missing(p0); if (!miss.length) { toast("Nothing is missing for " + p0.name + "."); return; }
    S.busy[pid] = 1; detail();
    const items = ((p0.asana || {}).items) || {};
    const need = miss.filter(k => !(items[k] && items[k].gid && !items[k].done));
    try {
      let parent = p0.asana && p0.asana.gid;
      if (!parent) {
        const nb = x => esc(x).replace(/\n/g, " ");
        const notes = `<body><strong>Trusted Industry Partner paperwork</strong>\nPartner: ${nb(p0.name)}${p0.company ? " · " + nb(p0.company) : ""}${p0.email ? "\nEmail: " + nb(p0.email) : ""}${p0.phone ? "\nPhone: " + nb(p0.phone) : ""}\nSave each document in the partner's Drive folder: <a href="${esc(p0.driveUrl || DRIVE.rootUrl)}">${p0.driveUrl ? nb(p0.name) + " folder" : "Trusted Industry Partners"}</a>\nThen mark it On file in Ops Guru → Trusted Industry Partners and its subtask closes: <a href="${AS.app}">Paint Guru · Ops Guru</a></body>`;
        const r = await S.mcp.callTool(AS.server, "create_tasks", { default_project: AS.project, tasks: [{ name: `${p0.name}: partner paperwork`, assignee: "me", section_id: AS.section, due_on: iso(today()), html_notes: notes }] });
        const t = findGids(r && r.payload)[0]; if (!t) throw { code: "tool_error", message: "No task came back." };
        parent = t.gid;
        const p = clone(S.partners.get(pid)); p.asana = { gid: parent, items: {}, created: new Date().toISOString() }; change(p);
      }
      if (need.length) {
        const why = k => { const pr = docProblem(S.partners.get(pid), k); return pr === "expired" ? "renewed COI" : pr === "no expiration date" ? "COI expiration date" : pr === "needs review" ? "review and file" : "collect"; };
        const r2 = await S.mcp.callTool(AS.server, "create_tasks", { tasks: need.map(k => ({ name: `${DNAME[k]}: ${why(k)}`, parent, assignee: "me" })) });
        const got = findGids(r2 && r2.payload);
        const p = clone(S.partners.get(pid)); p.asana = p.asana || { gid: parent, items: {} }; p.asana.items = p.asana.items || {};
        need.forEach((k, i) => { const t = got.find(g => String(g.name || "").indexOf(DNAME[k]) === 0) || got[i]; if (t) p.asana.items[k] = { gid: t.gid, done: false }; });
        change(p);
      }
      toast("Paperwork checklist is in Asana (Frisco Operations · This Week).");
    } catch (e) { toast(cErr(e, "Asana"), true); }
    delete S.busy[pid]; detail();
  }
  async function closeItem(gid, completed) {
    if (!S.mcp || !gid) return;
    try { await S.mcp.callTool(AS.server, "update_tasks", { tasks: [{ task: gid, completed }] }); S.aState[gid] = completed; }
    catch (e) { toast(cErr(e, "Asana") + " The document status is saved.", true); }
  }
  async function aRefresh(p) {
    if (!S.mcp || !p || !p.asana || !p.asana.gid) return;
    try {
      const r = await S.mcp.callTool(AS.server, "get_task", { task_id: p.asana.gid, include_comments: false, include_subtasks: true, opt_fields: "completed,subtasks.completed,subtasks.name" });
      const d = (r && r.payload && (r.payload.data || r.payload)) || {};
      S.aState[p.asana.gid] = !!d.completed;
      (d.subtasks || []).forEach(s => { if (s && s.gid) S.aState[s.gid] = !!s.completed; });
    } catch (e) { S.aState[p.asana.gid] = "err"; }
    if (S.openId === p.id) detail();
  }
  async function makeFolder(pid) {
    const p0 = S.partners.get(pid); if (!p0 || !S.mcp || S.busy["d" + pid]) return;
    S.busy["d" + pid] = 1; detail();
    try {
      const title = p0.company ? `${p0.name} – ${p0.company}` : p0.name;
      const r = await S.mcp.callTool(DRIVE.server, "create_file", { title, contentMimeType: "application/vnd.google-apps.folder", parentId: DRIVE.root });
      const f = (r && r.payload && (r.payload.data || r.payload)) || {};
      if (!f.id) throw { code: "tool_error", message: "No folder came back." };
      const p = clone(S.partners.get(pid)); p.driveId = f.id; p.driveUrl = f.viewUrl || ("https://drive.google.com/drive/folders/" + f.id); change(p);
      toast("Drive folder made in Trusted Industry Partners.");
    } catch (e) { toast(cErr(e, "Google Drive"), true); }
    delete S.busy["d" + pid]; detail();
  }

  /* ---------------- render ---------------- */
  function row(p) {
    const prods = Object.keys(p.products || {}).filter(k => p.products[k]);
    const js = jobsFor(p), acc = js.filter(x => x.status === "accepted").length;
    return `<tr data-open="${esc(p.id)}" tabindex="0">
      <td><b>${esc(p.name || "Unnamed")}</b>${p.company ? `<span class="sub">${esc(p.company)}</span>` : ""}</td>
      <td>${p.status === "active" ? '<span class="pill pill-good">Active</span>' : p.status === "paused" ? '<span class="pill">Paused</span>' : '<span class="pill pill-info">Onboarding</span>'}</td>
      <td class="prods">${prods.length ? prods.map(k => `<span class="tag">${esc(PNAME[k] || k)}</span>`).join("") : '<span class="muted">Not set</span>'}</td>
      <td>${paperPill(p)}</td>
      <td class="r hide-sm">${js.length ? `${acc} of ${js.length}` : '<span class="muted">—</span>'}</td>
      <td class="lk">${p.driveUrl ? `<a href="${esc(p.driveUrl)}" target="_blank" rel="noopener">Drive</a>` : ""}${p.asana && p.asana.gid ? `<a href="${tUrl(p.asana.gid)}" target="_blank" rel="noopener">Asana</a>` : ""}</td>
    </tr>`;
  }
  function render() {
    if (!S.root) return;
    const all = [...S.partners.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const list = S.filter ? all.filter(p => p.products && p.products[S.filter]) : all;
    const active = all.filter(p => p.status === "active").length;
    const ok = all.filter(complete).length, miss = all.length - ok;
    const exp = all.filter(p => { const n = coiDays(p); return docOf(p, "coi").st === "on_file" && n !== null && n <= 30; }).length;
    const ready = S.filter ? list.filter(p => complete(p) && p.status !== "paused").length : null;
    const kpi = (l, v, sub, hot) => `<div class="kpi${hot ? " hot" : ""}"><div class="kpi-label">${l}</div><div class="kpi-val">${v}</div><div class="kpi-sub">${sub}</div></div>`;
    S.root.innerHTML = `
      <header class="mod-head">
        <div class="mod-title"><span class="chip-code">PCOF-05</span><h1>Trusted Industry Partners</h1></div>
        <div class="mod-meta"><a class="btn btn-quiet" href="#ops">← Job board</a>${S.readOnly ? "" : '<button class="btn" type="button" data-act="new">Add partner</button>'}</div>
      </header>
      <nav class="tip-tabs" aria-label="Ops Guru"><a href="#ops">Job board</a><a href="#ops-cal">Calendar</a><a href="#ops-partners" aria-current="page" class="on">Trusted Industry Partners</a></nav>
      <section class="kpis" aria-label="Partners at a glance">
        ${kpi("Partners", all.length, `${active} active`)}
        ${kpi("Paperwork complete", ok, "Agreement, W-9, COI, background")}
        ${kpi("Missing paperwork", miss, "Can't be scheduled until filed", miss > 0)}
        ${kpi("COI expiring", exp, "Within 30 days or past", exp > 0)}
        ${kpi("Products covered", PRODUCTS.filter(([k]) => all.some(p => p.products && p.products[k] && p.status !== "paused")).length + " of " + PRODUCTS.length, "At least one partner can do it")}
      </section>
      <div class="tip-bar">
        <label class="f">Who can produce<select id="tip-filter"><option value="">Any product</option>${PRODUCTS.map(([k, n]) => `<option value="${k}"${S.filter === k ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
        ${S.filter ? `<span class="muted">${list.length} partner${list.length === 1 ? "" : "s"} can do ${esc(PNAME[S.filter].toLowerCase())}; ${ready} with paperwork complete.</span>` : ""}
        <a class="muted" href="${DRIVE.rootUrl}" target="_blank" rel="noopener">Paperwork folder in Drive ↗</a>
      </div>
      ${!S.loaded ? '<div class="empty"><p>Loading…</p></div>' : list.length ? `<div class="tablewrap"><table class="grid tip-table"><thead><tr><th>Partner</th><th>Status</th><th>Can produce</th><th>Paperwork</th><th class="r hide-sm">Jobs accepted</th><th></th></tr></thead><tbody>${list.map(row).join("")}</tbody></table></div>`
        : `<div class="empty"><p>${S.filter ? "No partner is set up for this product yet." : "No partners yet. Add your first crew."}</p></div>`}
      <p class="foot muted">A crew is ready to schedule when it's Active and every document is On file. The schedule will only offer jobs to partners who can produce that product.</p>`;
  }
  function opt(list, v) { return list.map(([k, n]) => `<option value="${k}"${v === k ? " selected" : ""}>${esc(n)}</option>`).join(""); }
  function detail() {
    const dr = drawer(); if (!dr) return;
    const p = S.partners.get(S.openId); if (!p) { closeD(); return; }
    const ro = S.readOnly ? "disabled" : "", m = missing(p), js = jobsFor(p), items = (p.asana && p.asana.items) || {};
    const fld = (f, label, type, extra) => `<label class="f">${label}<input data-f="${f}" type="${type || "text"}" value="${esc(p[f])}" ${extra || ""}></label>`;
    const aLine = k => {
      const it = items[k]; if (!it || !it.gid) return "";
      const st = S.aState[it.gid];
      return `<a href="${tUrl(it.gid)}" target="_blank" rel="noopener">Asana item${st === true ? " · done in Asana" : ""}</a>`;
    };
    dr.innerHTML = `
    <div class="dh"><input data-f="name" value="${esc(p.name)}" aria-label="Partner name" ${ro}><button class="btn btn-icon" id="tip-dclose" type="button" aria-label="Close">×</button></div>
    <p class="now">${paperPill(p)} ${p.status === "active" && !m.length ? "Ready to schedule." : m.length ? "Not ready to schedule: " + esc(m.map(k => DNAME[k]).join(", ")) + "." : "Set to Active when they're ready for jobs."}</p>
    <fieldset style="border:0;padding:0;margin:0;min-width:0" ${ro}>
    <div class="fgrid">
      ${fld("company", "Company")}
      <label class="f">Status<select data-f="status">${opt(STATUS, p.status || "onboarding")}</select></label>
      ${fld("phone", "Phone", "text", 'inputmode="tel" autocomplete="off"')}
      ${fld("email", "Email", "text", 'inputmode="email" autocomplete="off"')}
      ${fld("crewSize", "Crew size", "number", 'min="0" step="1"')}
      ${fld("gmailLabel", "Gmail label")}
    </div>
    <section><h3>Products they can produce<small>${Object.values(p.products || {}).filter(Boolean).length} of ${PRODUCTS.length}</small></h3>
      <div class="tip-prods">${PRODUCTS.map(([k, n]) => `<label class="chk${p.products && p.products[k] ? " on" : ""}"><input type="checkbox" data-p="${k}"${p.products && p.products[k] ? " checked" : ""}><span>${esc(n)}</span></label>`).join("")}</div>
    </section>
    <section><h3>Paperwork<small>${DOCS.length - m.length} of ${DOCS.length} on file</small></h3>
      ${DOCS.map(([k, n]) => { const d = docOf(p, k), pr = docProblem(p, k); return `<div class="tip-doc${pr ? " bad" : ""}">
        <b>${esc(n)}</b>
        <select data-d="${k}" data-k="st" aria-label="${esc(n)} status">${opt(ST, d.st || "missing")}</select>
        <span class="lk">${pr ? `<em>${esc(pr)}</em>` : "<em class=\"ok\">on file</em>"}${aLine(k)}</span>
        <label class="dt">Received<input data-d="${k}" data-k="date" type="date" value="${esc(d.date || "")}"></label>
        ${k === "coi" ? `<label class="dt">Expires<input data-d="coi" data-k="exp" type="date" value="${esc(d.exp || "")}"></label>` : ""}</div>`; }).join("")}
      <div class="acts">
        ${p.driveUrl ? `<a class="btn btn-quiet" href="${esc(p.driveUrl)}" target="_blank" rel="noopener">Open paperwork folder ↗</a>` : S.mcp ? `<button class="btn btn-quiet" type="button" data-act="folder"${S.busy["d" + p.id] ? " disabled" : ""}>${S.busy["d" + p.id] ? "Making folder…" : "Create Drive folder"}</button>` : ""}
        ${p.asana && p.asana.gid ? `<a class="btn btn-quiet" href="${tUrl(p.asana.gid)}" target="_blank" rel="noopener">Paperwork checklist in Asana ↗</a>` : ""}
        ${S.mcp && m.length && m.some(k => !(items[k] && items[k].gid && !items[k].done)) ? `<button class="btn btn-quiet" type="button" data-act="asana"${S.busy[p.id] ? " disabled" : ""}>${S.busy[p.id] ? "Sending…" : p.asana && p.asana.gid ? "Add missing items to the Asana checklist" : "Create paperwork checklist in Asana"}</button>` : ""}
      </div>
      <label class="f wide" style="margin-top:10px">Drive folder link<input data-f="driveUrl" type="url" placeholder="https://drive.google.com/…" value="${esc(p.driveUrl || "")}"></label>
      <p class="now" style="margin-top:8px">Save the files in the Drive folder, then set each one to On file here. That closes its Asana item.</p>
    </section>
    <section><h3>Jobs<small>from crew offers on the job board</small></h3>
      ${js.length ? `<div class="tablewrap"><table class="grid"><tbody>${js.map(x => `<tr><td><a href="#ops" data-job="${esc(x.j.id)}">${esc(x.j.customer || "Job")}</a></td><td>${esc(x.j.start ? fmt(x.j.start) : "No start date")}</td><td>${esc(x.status)}</td><td class="r">${x.pay ? "$" + Number(x.pay).toLocaleString("en-US") : ""}</td></tr>`).join("")}</tbody></table></div>`
        : '<p class="now">No jobs offered yet. Pick this partner in a job\'s Crew offers and it shows here.</p>'}
    </section>
    <section><label class="f wide">Notes<textarea data-f="notes">${esc(p.notes)}</textarea></label></section>
    <section><button class="btn btn-quiet danger" type="button" id="tip-del">Delete partner</button></section>
    </fieldset>`;
  }
  function openD(id) { S.openId = id; ensureChrome(); detail(); drawer().hidden = false; document.getElementById("tip-scrim").hidden = false; aRefresh(S.partners.get(id)); const i = drawer().querySelector(".dh input"); if (i) i.focus(); }
  function closeD() { S.openId = null; const d = drawer(), s = document.getElementById("tip-scrim"); if (d) d.hidden = true; if (s) s.hidden = true; }

  function onDrawerClick(ev) {
    const el = ev.target.closest("button, a[data-job]"); if (!el) return;
    if (el.dataset.job) { closeD(); return; }
    if (el.id === "tip-dclose") { closeD(); return; }
    if (el.dataset.act === "asana") { makeChecklist(S.openId); return; }
    if (el.dataset.act === "folder") { makeFolder(S.openId); return; }
    if (el.id === "tip-del") {
      if (el.dataset.arm) { const id = S.openId; closeD(); S.partners.delete(id); render(); publishNames(); PCOF.collection("ops_partners").doc(id).delete().catch(() => toast("Couldn't delete. Try again.", true)); }
      else { el.dataset.arm = 1; el.textContent = "Tap again to delete for good (Drive and Asana are left alone)"; }
    }
  }
  function onDrawerChange(ev) {
    const el = ev.target, p0 = S.partners.get(S.openId); if (!p0) return; const p = clone(p0);
    const val = el.type === "checkbox" ? el.checked : el.type === "number" ? (el.value === "" ? "" : Number(el.value)) : el.value;
    if (el.dataset.f) { p[el.dataset.f] = val; change(p, el.tagName === "SELECT" || el.dataset.f === "driveUrl"); return; }
    if (el.dataset.p) { (p.products = p.products || {})[el.dataset.p] = !!val; if (!val) delete p.products[el.dataset.p]; change(p, true); return; }
    if (el.dataset.d) {
      const k = el.dataset.d; p.docs = p.docs || {}; const d = p.docs[k] = Object.assign({ st: "missing" }, p.docs[k] || {});
      d[el.dataset.k] = val;
      if (el.dataset.k === "st" && val === "on_file" && !d.date) d.date = iso(today());
      change(p, true);
      const it = p.asana && p.asana.items && p.asana.items[k];
      if (it && it.gid) {   // close the Asana item once the document is fine; reopen it if it falls back
        const fine = !docProblem(p, k);
        if (fine !== !!it.done) { const q = clone(S.partners.get(p.id)); q.asana.items[k].done = fine; change(q, true); closeItem(it.gid, fine); }
      }
    }
  }
  function onRootClick(ev) {
    const o = ev.target.closest("[data-open]"); if (o && !ev.target.closest("a")) { openD(o.dataset.open); return; }
    const a = ev.target.closest("[data-act]"); if (!a) return;
    if (a.dataset.act === "new") {
      if (!PCOF.collection("ops_partners")) { toast("Saving isn't available in this view.", true); return; }
      const dl = document.getElementById("tip-dlg"); dl.querySelector("form").reset(); dl.showModal(); dl.querySelector("#tip-nn").focus();
    }
  }
  function onRootKey(ev) { if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches("tr[data-open]")) { ev.preventDefault(); openD(ev.target.dataset.open); } }
  function onRootChange(ev) { if (ev.target.id === "tip-filter") { S.filter = ev.target.value; render(); } }
  function ensureChrome() {
    if (document.getElementById("tip-drawer")) return;
    const sc = document.createElement("div"); sc.id = "tip-scrim"; sc.className = "ops-scrim"; sc.hidden = true; sc.addEventListener("click", closeD);
    const dr = document.createElement("aside"); dr.id = "tip-drawer"; dr.className = "ops-d tip-d"; dr.hidden = true; dr.setAttribute("aria-label", "Partner profile");
    dr.addEventListener("click", onDrawerClick); dr.addEventListener("change", onDrawerChange);
    const dl = document.createElement("dialog"); dl.id = "tip-dlg"; dl.className = "ops-dlg";
    dl.innerHTML = `<form><h3>New Trusted Industry Partner</h3><div class="fgrid">
      <label class="f">Crew lead name *<input id="tip-nn" required maxlength="80"></label>
      <label class="f">Company<input id="tip-nc" maxlength="100"></label>
      <label class="f">Phone<input id="tip-np" type="tel" maxlength="30"></label>
      <label class="f">Email<input id="tip-ne" type="email" maxlength="120"></label></div>
      <div class="acts"><button class="btn btn-quiet" type="button" id="tip-ncancel">Cancel</button><button class="btn" type="submit">Add partner</button></div></form>`;
    dl.querySelector("#tip-ncancel").addEventListener("click", () => dl.close());
    dl.querySelector("form").addEventListener("submit", ev => {
      ev.preventDefault();
      const name = dl.querySelector("#tip-nn").value.trim(); if (!name) return;
      const id = "tip-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), now = new Date().toISOString();
      const p = { id, name, company: dl.querySelector("#tip-nc").value.trim(), phone: dl.querySelector("#tip-np").value.trim(), email: dl.querySelector("#tip-ne").value.trim(),
        status: "onboarding", products: {}, docs: Object.fromEntries(DOCS.map(([k]) => [k, { st: "missing" }])), notes: "", created: now, updated: now };
      dl.close(); change(p); openD(id);
      if (S.mcp) makeFolder(id);
    });
    document.body.append(sc, dr, dl);
  }
  function removeChrome() { ["tip-scrim", "tip-drawer", "tip-dlg"].forEach(i => { const e = document.getElementById(i); if (e) e.remove(); }); }

  // Same module id as Ops Guru, so it shares its access and its place in the menu.
  PCOF.registerModule({
    id: "ops", code: "PCOF-05", name: "Ops Guru", tagline: "Sold job to warranty: sign-offs, crews, materials, callbacks",
    tokens: ["ops-partners"], home: "ops",
    mount(el) {
      S.root = el; el.classList.add("ops", "tip");
      el.addEventListener("click", onRootClick); el.addEventListener("change", onRootChange); el.addEventListener("keydown", onRootKey);
      ensureChrome();
      S.keyH = e => { if (e.key === "Escape" && S.openId) closeD(); };
      document.addEventListener("keydown", S.keyH);
      subscribe(); render();
    },
    update() { subscribe(); render(); },
    unmount() {
      S.unsub.forEach(u => { try { u(); } catch (e) {} }); S.unsub = []; S.subscribed = false;
      S.openId = null; S.root = null;
      if (S.keyH) document.removeEventListener("keydown", S.keyH);
      removeChrome();
    }
  });
  window.PCOF_TIP = { products: PRODUCTS, missing, complete, jobsFor, _S: S };
})();
