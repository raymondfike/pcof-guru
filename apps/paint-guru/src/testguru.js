/* ==== modules/test/testguru.js ==== */
/* PCOF Guru · Test Guru module (Dec 12, 2026)
 * Runs the ZZTEST test set (tests/fixtures/zztest-dataset.json, inlined as #zztest-fixtures) against every Guru:
 *   unit logic through window.PCOF_TEST_HOOKS, the Estimate Guru pricing engine (inlined copy, window.PCEstimator),
 *   pricing against the PCFW bid sheet and OW, cross-app handoffs, and read-only health checks on live data.
 * Owns collections: test_results/{testId}, test_bugs/{testId}, test_runs/{runId}.
 * Writes only ZZTEST records anywhere else (ops_jobs ids "zztest-…" / "pg-zztest…", Drive inbox files "sold-zztest…"),
 * and deletes them at the end of each test. "Clean up test data" removes any left behind.
 * Bugs: a failing test opens a bug with a proposed fix. "Queue fix" marks it for Claude to build (and adds an Asana task);
 * "Accept" records it as known/intended so it stops counting as open. A passing test closes its open or queued bug.
 */
(function () {
  "use strict";
  const esc = PCOF.esc;
  const FX = (() => { try { return JSON.parse(document.getElementById("zztest-fixtures").textContent); } catch (e) { return null; } })();
  const EST = window.PCEstimator || null;
  const HK = () => window.PCOF_TEST_HOOKS || {};
  const AS = { server: "Asana", project: "1220937299370410", section: "1220937553244147" };
  const S = { root: null, unsub: [], subscribed: false, results: {}, bugs: {}, running: false, progress: "", area: "all", open: {}, mcp: null, mcpAsked: false, sample: null, busy: {}, lastRun: null };
  const T0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const iso = d => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 10); };
  const dayIn = n => { const d = T0(); d.setDate(d.getDate() + n); return iso(d); };
  const clone = o => JSON.parse(JSON.stringify(o));
  const money = v => v == null || !isFinite(v) ? "—" : "$" + Math.round(v).toLocaleString("en-US");
  const pct = v => (v >= 0 ? "+" : "") + (v * 100).toFixed(1) + "%";
  const toast = (m, bad) => PCOF.toast(m, bad ? "bad" : undefined);

  /* ---------------- test registry ---------------- */
  const AREAS = [["core", "Core app"], ["est", "Estimate Guru engine"], ["price", "Pricing vs bid sheet & OW"], ["ops", "Ops Guru"], ["tip", "Trusted Industry Partners"],
    ["sales", "Sales Guru"], ["budget", "Budget Guru"], ["x", "Cross-app (end to end)"], ["data", "Live data health"], ["access", "Team & access"], ["harness", "Estimate Guru screens (Claude harness)"]];
  const AREA = Object.fromEntries(AREAS);
  const TESTS = [];
  function T(id, area, title, run, fix, opt) { TESTS.push(Object.assign({ id, area, title, run, fix, kind: "logic" }, opt || {})); }

  function ctxNew() {
    const c = { n: 0, fails: [], notes: [], metrics: {} };
    c.ok = (cond, label, exp, act) => { c.n++; if (!cond) c.fails.push({ label, expected: exp === undefined ? true : exp, actual: act === undefined ? cond : act }); return !!cond; };
    c.eq = (act, exp, label) => c.ok(JSON.stringify(act) === JSON.stringify(exp), label, exp, act);
    c.near = (act, exp, tol, label) => c.ok(typeof act === "number" && Math.abs(act - exp) <= tol, label, exp, act);
    c.has = (list, item, label) => c.ok(Array.isArray(list) && list.includes(item), label, item, list);
    c.vs = (act, ref, tol, label) => { const v = ref ? (act - ref) / ref : 0; c.ok(Math.abs(v) <= tol, `${label}: ${pct(v)} (limit ±${Math.round(tol * 100)}%)`, Math.round(ref * 100) / 100, Math.round(act * 100) / 100); return v; };
    c.skip = why => { const e = new Error(why); e.skip = true; throw e; };
    c.note = s => c.notes.push(s);
    return c;
  }
  const need = (c, cond, why) => { if (!cond) c.skip(why); };

  /* ---------------- helpers ---------------- */
  function run(job, inputs) { return EST.run(job, clone(inputs)); }
  function sum(r) { return { hours: r.labor_hours, prices: r.tiers ? Object.fromEntries(Object.entries(r.tiers).map(([k, t]) => [k, Math.round(t.price * 100) / 100])) : null, price: r.price && r.price.price != null ? Math.round(r.price.price * 100) / 100 : null }; }
  function fixtureJob(j) {
    const o = clone(j); delete o.expect;
    if (j.startIn != null) o.start = dayIn(j.startIn);
    if (j.startDow != null) { const d = T0(); d.setDate(d.getDate() + 7 + ((j.startDow - d.getDay() + 7) % 7)); o.start = iso(d); }
    if (j.finalWalkIn != null) o.finalWalk = dayIn(j.finalWalkIn);
    o.callbacks = (j.callbacks || []).map(c => ({ date: c.dateIn != null ? dayIn(c.dateIn) : "", issue: c.issue, done: c.done }));
    delete o.startIn; delete o.startDow; delete o.finalWalkIn;
    Object.assign(o, { address: o.address || "9 ZZTEST Way, Testville, TX 00001", type: "painting", value: o.value || "", end: o.end || "", pm: "", crewLead: o.crewLead || "", checks: o.checks || {}, offers: o.offers || [], materials: [], hardware: [] });
    return o;
  }
  function fixturePartner(p) {
    const o = clone(p); delete o.expect;
    Object.values(o.docs || {}).forEach(d => { if (d.expIn != null) { d.exp = dayIn(d.expIn); delete d.expIn; } });
    return o;
  }
  const jobsFx = () => (FX.opsJobs || []).map(fixtureJob);
  const partnersFx = () => (FX.partners || []).map(fixturePartner);
  async function readAll(name) {
    const c = PCOF.collection(name); if (!c) return null;
    return new Promise((res, rej) => { let un = null, done = false; const t = setTimeout(() => { if (!done) { done = true; try { un && un(); } catch (e) {} rej(new Error("Timed out reading " + name)); } }, 12000);
      un = c.onSnapshot(s => { if (done) return; done = true; clearTimeout(t); setTimeout(() => { try { un && un(); } catch (e) {} }, 0); res(s.docs.map(d => Object.assign(clone(d.data()), { id: d.id }))); }, e => { if (!done) { done = true; clearTimeout(t); rej(e); } }); });
  }
  async function delDocs(name, ids) { const c = PCOF.collection(name); if (!c) return 0; let n = 0; for (const id of ids) { try { await c.doc(id).delete(); n++; } catch (e) {} } return n; }
  async function getMcp() { if (!S.mcpAsked) { S.mcpAsked = true; try { S.mcp = window.claude && window.claude.use ? await window.claude.use("mcp") : null; } catch (e) { S.mcp = null; } } return S.mcp; }
  const plOf = r => { let p = r && r.payload; if (typeof p === "string") { try { p = JSON.parse(p); } catch (e) { p = null; } } return p && typeof p === "object" ? p : null; };
  const street = a => String(a || "").split(",")[0].toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(drive|dr|lane|ln|street|st|road|rd|court|ct|circle|cir|way|wy|avenue|ave|boulevard|blvd|trail|trl|parkway|pkwy)\b/g, "").replace(/\s+/g, " ").trim();
  const nameKey = s => String(s || "").toLowerCase().replace(/\(gc\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();

  /* ---------------- pricing references ---------------- */
  const IRATE = { walls: "walls", ceilings: "ceilings", base: "base", crown: "crown", doors: "doors", frames: "frames", windows: "windows" };
  function refInteriorHours(r, rates, spot) {
    let surf = 0, ref = 0; const sp = spot == null ? 1 : spot / 100;
    (r.rooms || []).forEach(rm => Object.keys(IRATE).forEach(k => {
      const s = rm[k]; if (!s || !s.qty) return;
      const [r1, r2] = rates[k], c = s.coats || 0, pr = rm[k + "_primer"] || 0;
      surf += s.hours || 0;
      ref += (c >= 1 ? s.qty / r1 : 0) + Math.max(0, c - 1) * s.qty / r2 + pr * s.qty * (k === "walls" || k === "ceilings" ? sp : 1) / (rates.primerAt === "first" ? r1 : r2);
    }));
    return { surf, ref, other: Math.max(0, (r.labor_hours || 0) - surf) };
  }
  function refPrice(tier, hours, gp) { const cost = hours * 30 + (tier.materials || 0); return cost / (1 - gp) * 1.03 + (tier.color_consult || 0) + (tier.partner_passthrough || 0) + (tier.addon_price || 0); }
  function cabSheetHours(inputs, hrs) { return Object.keys(hrs).reduce((t, k) => t + (Number(inputs[k]) || 0) * hrs[k], 0); }

  /* ---------------- tests: core ---------------- */
  T("CORE-01", "core", "Money and percent formatting", c => {
    c.eq(PCOF.fmt.money(1234.5), "$1,235", "money rounds to dollars"); c.eq(PCOF.fmt.money(-50), "−$50", "negative money"); c.eq(PCOF.fmt.money(1234.5, { cents: true }), "$1,234.50", "money with cents");
    c.eq(PCOF.fmt.pct(0.256), "26%", "percent"); c.eq(PCOF.fmt.money(null), "—", "missing money shows a dash");
  }, () => "Fix PCOF.fmt in core/core.js so it formats as the checks expect.");
  T("CORE-02", "core", "Escaping text before it goes on screen", c => {
    c.eq(PCOF.esc('<b>"ZZTEST" & \'x\'</b>'), "&lt;b&gt;&quot;ZZTEST&quot; &amp; &#39;x&#39;&lt;/b&gt;", "all five characters escaped");
  }, () => "PCOF.esc must escape & < > \" ' (core/core.js).");
  T("CORE-03", "core", "Every Guru is registered and reachable from the menu", c => {
    const ids = PCOF.modules().map(m => m.id);
    ["budget", "sales", "cos", "ops", "test"].forEach(id => c.has(ids, id, `module ${id} registered`));
    ["ops", "ops-cal", "ops-partners", "test"].forEach(t => c.ok(PCOF.modules().some(m => m.tokens.includes(t)), `route #${t} has a module`));
  }, () => "Register the missing module with PCOF.registerModule and add it to the shell CATALOG (core/shell.js).");
  T("CORE-04", "core", "Test data set is loaded", c => {
    c.ok(!!FX, "fixtures parsed"); c.ok(!!EST, "pricing engine loaded");
    c.ok((FX.estimates || []).length >= 18 && (FX.opsJobs || []).length >= 10, "fixture counts", ">= 18 estimates, >= 10 jobs", `${(FX.estimates || []).length} estimates, ${(FX.opsJobs || []).length} jobs`);
    const names = [].concat(FX.estimates.map(x => x.title), FX.owRefs.map(x => x.title), FX.opsJobs.map(x => x.customer), FX.partners.map(x => x.name),
      FX.soldPayloads.map(x => x.payload.customer), FX.soldPayloads.filter(x => x.hcpJob).map(x => x.hcpJob.customer), FX.estimates.flatMap(x => (x.inputs.rooms || []).map(r => r.name)));
    const bad = names.filter(n => !/^ZZTEST/.test(n || "")); c.eq(bad, [], "every customer, partner, room and case name starts with ZZTEST");
  }, () => "Rebuild tests/fixtures/zztest-dataset.json (node tests/tools/build-fixtures.js) and re-inline it into Paint Guru.");

  /* ---------------- tests: Estimate Guru engine (regression + behaviour) ---------------- */
  (FX ? FX.estimates.concat(FX.owRefs) : []).forEach(cs => {
    T(`EST-REG-${cs.id.replace("ZZTEST-", "")}`, "est", `Price unchanged: ${cs.title.replace(/^ZZTEST-[A-Z]+-\d+ /, "")}`, c => {
      const r = run(cs.job, cs.inputs); c.ok(!r.error, "engine ran", "no error", r.error); const s = sum(r), g = cs.golden;
      if (g.hours != null) c.near(s.hours, g.hours, 0.05, "labor hours");
      if (g.prices) Object.keys(g.prices).forEach(k => c.near(s.prices[k], g.prices[k], 1, `${k} price`));
      if (g.price != null) c.near(s.price, g.price, 1, "price");
      c.metrics = s;
    }, res => `Pricing moved for ${cs.id}. If the change was intended (a rate or product price was updated on purpose), rebuild the golden values: python3 tests/tools/extract-engine.py && node tests/tools/build-fixtures.js, then re-inline. If not intended, find the change in the estimator engine (EST_CONFIG or the ${cs.job} function) and revert it.`, { kind: "regression" });
  });
  const tiered = () => FX.estimates.filter(x => x.golden && x.golden.prices);
  T("EST-INV-01", "est", "Basic ≤ Better ≤ Best on every tiered job", c => {
    tiered().forEach(cs => { const p = sum(run(cs.job, cs.inputs)).prices; c.ok(p.basic <= p.better + 0.01 && p.better <= p.best + 0.01, `${cs.id} tier order`, "basic ≤ better ≤ best", `${money(p.basic)} / ${money(p.better)} / ${money(p.best)}`); });
  }, () => "A higher tier priced lower usually means a product price is out of order in EST_CONFIG.products (see v54 door paint fix). Check the tier products for the failing job type.");
  T("EST-INV-02", "est", "Price = (labor + materials) ÷ (1 − GP) × 1.03 when no minimum applies", c => {
    tiered().forEach(cs => { const r = run(cs.job, cs.inputs); Object.entries(r.tiers).forEach(([k, t]) => { if (t.min_applied || t.labor_floor || typeof t.gp_target !== "number") return;
      const flatCost = t.flat_price && r.fence && r.fence.cost ? r.fence.cost : 0;
      const exp = (t.cost - (t.addon_cost || 0) - flatCost) / (1 - t.gp_target) * 1.03 + (t.color_consult || 0) + (t.partner_passthrough || 0) + (t.addon_price || 0) + (t.flat_price || 0);
      c.near(t.price, exp, Math.max(2, t.price * 0.002), `${cs.id} ${k} price math`); }); });
  }, () => "priceTiers no longer follows the core formula. Compare priceTiers in the engine with the bid-sheet formula: MAX(minimum, (labor + materials)/(1 − GP) × 1.03) + consult + partner.");
  T("EST-INV-03", "est", "Small jobs get the project minimum and the sub labor floor", c => {
    const r = run("interior", FX.estimates.find(x => x.id === "ZZTEST-EST-04").inputs);
    c.ok(r.tiers.basic.min_applied, "minimum applied on the small bath", true, r.tiers.basic.min_applied);
    c.ok(r.tiers.basic.price >= 1500 - 0.01, "price at least the interior minimum", ">= $1,500", money(r.tiers.basic.price));
    c.ok((r.tiers.basic.labor + (r.tiers.basic.labor_floor || 0)) >= 300 - 0.01, "sub labor at least $300 (8 hrs or less)", ">= $300", r.tiers.basic.labor + (r.tiers.basic.labor_floor || 0));
  }, () => "Check projectMinimum and subLaborFloor in EST_CONFIG and the minimum check in priceTiers.");
  T("EST-INV-04", "est", "Sundries switch lowers the price; consult adds exactly $300", c => {
    const base = FX.estimates.find(x => x.id === "ZZTEST-EST-06").inputs, on = Object.assign(clone(base), { exclude_sundries: false });
    const a = run("interior", base).tiers.better.price, b = run("interior", on).tiers.better.price; c.ok(a < b, "sundries out is cheaper", `< ${money(b)}`, money(a));
    const cons = Object.assign(clone(on), { color_consult: true }); c.near(run("interior", cons).tiers.better.price - b, 300, 0.5, "consult adds $300");
  }, () => "Check exclude_sundries handling in finishLedger and colorConsult (300) in EST_CONFIG.");
  T("EST-INV-05", "est", "Spray + back-roll is faster than brush and roll", c => {
    const a = run("interior", FX.estimates.find(x => x.id === "ZZTEST-EST-01").inputs), b = run("interior", FX.estimates.find(x => x.id === "ZZTEST-EST-02").inputs);
    c.ok(b.labor_hours < a.labor_hours, "spray hours < roll hours", `< ${a.labor_hours}`, b.labor_hours);
  }, () => "interior.spray speed factor (×1.6) or setup hours changed in EST_CONFIG.");
  T("EST-INV-06", "est", "Exterior doors are priced outside the project minimum", c => {
    const r = run("exterior", FX.estimates.find(x => x.id === "ZZTEST-EST-09").inputs);
    c.ok(r.doors && r.doors.items && r.doors.items.length === 2, "two door items", 2, r.doors && r.doors.items && r.doors.items.length);
    c.ok(!r.tiers.basic.min_applied, "minimum not applied to a doors-only job", false, r.tiers.basic.min_applied);
  }, () => "Doors should be an add-on after the minimum check (priceTiers opts.addOn, v51/v55).");
  T("EST-INV-07", "est", "Cabinet box interiors add 15% labor", c => {
    const i = clone(FX.estimates.find(x => x.id === "ZZTEST-EST-12").inputs), off = Object.assign(clone(i), { box_interiors: false });
    const a = run("cabinets", i).labor_hours, b = run("cabinets", off).labor_hours; c.near(a / b, 1.15, 0.01, "labor ratio with/without box interiors");
  }, () => "cabinets.boxInteriors.laborPct should be 0.15 (OW).");
  T("EST-INV-08", "est", "Popcorn: painted and asbestos raise removal hours only", c => {
    const plain = { sqft: 600, finish_coats: 2, primer: true, finish_texture: "orange_peel", apply_minimum: true }, hard = FX.estimates.find(x => x.id === "ZZTEST-EST-14").inputs;
    const a = run("popcorn", plain), b = run("popcorn", hard);
    c.ok(b.removal_hours > a.removal_hours, "removal hours go up", `> ${a.removal_hours}`, b.removal_hours); c.near(b.coating_hours, a.coating_hours, 0.05, "coating hours unchanged");
  }, () => "Popcorn multipliers must apply to removal only (v58).");
  T("EST-INV-09", "est", "Cabinet primer is SW Extreme Bond (no STIX)", c => {
    const r = run("cabinets", FX.estimates.find(x => x.id === "ZZTEST-EST-11").inputs), names = JSON.stringify(r.materials_list || []);
    c.ok(/Extreme Bond/i.test(names), "Extreme Bond on the materials list", true, /Extreme Bond/i.test(names)); c.ok(!/STIX/i.test(names), "no STIX", false, /STIX/i.test(names));
  }, () => "Set cabinets.primer to 'extreme_bond' and remove 'stix' from the products (v80).");

  /* ---------------- tests: pricing vs PCFW bid sheet and OW ---------------- */
  function pricingAgainst(c, cs, refName) {
    const R = FX.references[refName], tol = FX.references.tolerance, r = run(cs.job, cs.inputs);
    if (cs.job === "interior") {
      const h = refInteriorHours(r, R.interior, cs.inputs.primer_spot_pct), refHrs = h.ref + h.other;
      c.vs(r.labor_hours, refHrs, tol.hours, "labor hours vs " + (refName === "ow" ? "OW rates" : "bid sheet"));
      Object.entries(r.tiers).forEach(([k, t]) => { if (t.min_applied || t.labor_floor) { c.note(`${k}: project minimum or labor floor applies, price not compared`); return; } c.vs(t.price, refPrice(t, refHrs, R.gp[k]), tol.price, `${k} price`); });
      c.metrics = { pg: r.labor_hours, ref: Math.round(refHrs * 10) / 10 };
    } else if (cs.job === "cabinets" && refName === "bidSheet") {
      const refHrs = cabSheetHours(cs.inputs, R.cabinetsHrs) * (cs.inputs.box_interiors ? 1.15 : 1);
      c.vs(r.labor_hours, refHrs, tol.hours, "labor hours vs bid sheet");
      Object.entries(r.tiers).forEach(([k, t]) => c.vs(t.price, refPrice(t, refHrs, R.gp[k]), tol.price, `${k} price`));
    } else if (cs.job === "popcorn" && refName === "bidSheet") {
      const sf = cs.inputs.sqft, vol = sf <= 1000 ? 1 : sf <= 1500 ? 0.85 : 0.65, mult = (cs.inputs.previously_painted ? 1.5 : 1) * (cs.inputs.asbestos ? 1.5 : 1);
      const refRem = sf * (1 / R.popcorn.removal + 1 / R.popcorn.skim) * vol * mult;
      c.vs(r.removal_hours, refRem, tol.hours, "removal + skim hours vs bid sheet");
    } else if (cs.job === "exterior") {
      const sid = (r.lines || []).find(l => l.item === "Siding"); if (!sid) c.skip("no siding on this job");
      const [r1, r2] = R.exterior.siding, refH = sid.qty / r1 + Math.max(0, sid.coats - 1) * sid.qty / r2;
      c.vs(sid.hours, refH, tol.hours, "siding hours vs " + (refName === "ow" ? "OW" : "bid sheet"));
    } else c.skip("no reference for this job type");
  }
  const priceFix = (ref) => res => {
    const f = (res.fails || [])[0]; const what = f ? f.label : "a price";
    return `Our price is outside ±${Math.round(FX.references.tolerance.price * 100)}% of ${ref} (${what}). Either (a) accept it as an intended difference (for example our faster 2nd coat at 365/275 sq ft/hr, Extreme Bond primer or our 55/60/63 GP), or (b) move the rate in Estimate Guru Controls toward ${ref}. Ask Claude to show which rate drives the gap before changing anything.`;
  };
  (FX ? FX.estimates : []).filter(cs => ["interior", "cabinets", "popcorn", "exterior"].includes(cs.job)).forEach(cs => {
    T(`PRC-SHEET-${cs.id.replace("ZZTEST-EST-", "")}`, "price", `vs PCFW bid sheet: ${cs.title.replace(/^ZZTEST-[A-Z]+-\d+ /, "")}`, c => pricingAgainst(c, cs, "bidSheet"), priceFix("the PCFW bid sheet"), { kind: "pricing" });
    if (cs.job === "interior" || cs.job === "exterior") T(`PRC-OWRATE-${cs.id.replace("ZZTEST-EST-", "")}`, "price", `vs OW rates: ${cs.title.replace(/^ZZTEST-[A-Z]+-\d+ /, "")}`, c => pricingAgainst(c, cs, "ow"), priceFix("OW"), { kind: "pricing" });
  });
  (FX ? FX.owRefs : []).forEach(cs => {
    T(`PRC-OWQUOTE-${cs.id.replace("ZZTEST-OWREF-", "")}`, "price", `vs a real OW quote: ${cs.title.replace(/^ZZTEST-[A-Z]+-\d+ /, "")}`, c => {
      const r = run(cs.job, cs.inputs), tol = FX.references.tolerance;
      if (cs.ow.hours) c.vs(r.labor_hours, cs.ow.hours, tol.hours, "labor hours vs OW");
      Object.keys(cs.ow.prices).forEach(k => c.vs(r.tiers[k].price, cs.ow.prices[k], tol.price, `${k} price vs OW`));
    }, priceFix("the OW quote"), { kind: "pricing" });
  });

  /* ---------------- tests: Ops Guru ---------------- */
  const ops = () => HK().ops;
  T("OPS-01", "ops", "Each test job lands in the right stage", async c => {
    need(c, ops(), "Ops Guru hook missing");
    await ops().withState(jobsFx(), partnersFx(), () => FX.opsJobs.forEach(j => { if (j.expect && j.expect.stage) c.eq(ops().stageOf(fixtureJob(j)), j.expect.stage, `${j.customer} stage`); }));
  }, () => "stageOf in Ops Guru walks STAGES in order; the first step not signed off decides the stage. Check the checklist ids in the fixture against STAGES.");
  T("OPS-02", "ops", "Attention flags match each test job", async c => {
    need(c, ops(), "Ops Guru hook missing");
    await ops().withState(jobsFx(), partnersFx(), () => FX.opsJobs.forEach(j => {
      if (!j.expect || !j.expect.flags) return; const f = ops().attn(fixtureJob(j)).map(x => x.t);
      j.expect.flags.forEach(x => c.has(f, x, `${j.customer}: "${x}"`));
      if (j.expect.flags.length === 0) c.eq(f, [], `${j.customer}: no flags`);
      if (j.expect.level) c.eq(ops().lvl(ops().attn(fixtureJob(j))), j.expect.level, `${j.customer}: flag level`);
    }));
  }, res => `attn() in the Ops Guru calendar returned different flags: ${((res.fails || [])[0] || {}).label || ""}. Compare the rule in attn() with the expectation in the fixture (opsJobs[].expect.flags).`);
  T("OPS-03", "ops", "Calendar spans skip Sundays and default to one day", async c => {
    need(c, ops(), "Ops Guru hook missing");
    FX.opsJobs.filter(j => j.expect && j.expect.spanDays).forEach(j => { const sp = ops().spanOf(fixtureJob(j)); c.ok(!!sp, `${j.customer} has a span`); if (sp) { c.eq(Math.round((sp.e - sp.s) / 864e5) + 1, j.expect.spanDays, `${j.customer} calendar days`); c.ok(sp.e.getDay() !== 0, `${j.customer} doesn't end on a Sunday`); } });
    c.eq(ops().spanOf(fixtureJob(FX.opsJobs.find(j => j.id === "zztest-job-06"))), null, "no start date → not on the calendar");
  }, () => "spanOf: finish = end date, else start + job length in work days with Sundays skipped; no length = 1 day.");
  T("OPS-04", "ops", "Labor offer: typed amount wins, else the sold estimate's labor", c => {
    need(c, ops(), "Ops Guru hook missing");
    FX.opsJobs.filter(j => j.expect && j.expect.laborOf != null).forEach(j => c.eq(Number(ops().laborOf(fixtureJob(j))), j.expect.laborOf, `${j.customer} labor offer`));
  }, () => "laborOf: job.laborOffer if set, else source.sold.labor.");
  T("OPS-05", "ops", "Discord crew offer has the labor, package and products", async c => {
    need(c, ops(), "Ops Guru hook missing");
    const j = fixtureJob(FX.opsJobs.find(x => x.id === "zztest-job-10"));
    await ops().withState([j], partnersFx(), () => { const t = ops().msg(j, "offer", 0);
      j0Expect("zztest-job-10").forEach(s => c.ok(t.includes(s), `offer text includes "${s}"`, s, t.slice(0, 160)));
      ["Do you accept this job offer", "final walk-through", "ACCEPT"].forEach(s => c.ok(t.toLowerCase().includes(s.toLowerCase()), `offer text includes "${s}"`, s)); });
  }, () => "msg(j, 'offer') builds the Discord template; a blank or $0 offer pay must fall back to laborOf(j) (Dec 12 fix).");
  function j0Expect(id) { return FX.opsJobs.find(x => x.id === id).expect.offerText || []; }
  T("OPS-06", "ops", "Accepting a crew offer signs off the crew step and sets the crew lead", c => {
    need(c, ops(), "Ops Guru hook missing");
    const j = fixtureJob(FX.opsJobs.find(x => x.id === "zztest-job-02")); j.offers[0].status = "accepted"; ops().sync(j);
    c.ok(j.checks.crew_acc, "crew_acc ticked"); c.ok(j.checks.crew_offer, "crew_offer ticked"); c.eq(j.crewLead, "ZZTEST-TIP-01 Complete Crew", "crew lead filled");
  }, () => "sync(j) in Ops Guru should tick crew_offer/crew_acc and copy the accepted crew into crewLead.");
  T("OPS-07", "ops", "Board pill: 'Waiting on crew to accept' vs 'Needs crew'", async c => {
    need(c, ops(), "Ops Guru hook missing");
    await ops().withState(jobsFx(), partnersFx(), () => {
      c.ok(/Needs crew/.test(ops().tags(fixtureJob(FX.opsJobs.find(j => j.id === "zztest-job-01")))), "no offer → Needs crew");
      c.ok(/Waiting on crew to accept/.test(ops().tags(fixtureJob(FX.opsJobs.find(j => j.id === "zztest-job-02")))), "offer out → Waiting on crew to accept"); });
  }, () => "tags(j): an offer that is out and not declined shows 'Waiting on crew to accept'; no offer shows 'Needs crew'.");

  /* ---------------- tests: partners ---------------- */
  T("TIP-01", "tip", "Paperwork complete / missing, including an expired COI", c => {
    const P = window.PCOF_TIP; need(c, P, "Trusted Industry Partners not loaded");
    FX.partners.forEach(p0 => { const p = fixturePartner(p0), e = p0.expect;
      c.eq(P.complete(p), e.complete, `${p.name} complete`);
      if (e.missing) c.eq(P.missing(p).map(x => x.k || x.key || x.id || x).sort(), e.missing.slice().sort(), `${p.name} missing`);
      (e.missingIncludes || []).forEach(k => c.ok(P.missing(p).map(x => x.k || x.key || x.id || x).includes(k), `${p.name} missing ${k}`, k, P.missing(p))); });
  }, () => "missing()/complete() in partners.js: a COI with no expiry or an expired one counts as missing.");

  /* ---------------- tests: Sales Guru ---------------- */
  const sl = () => HK().sales;
  T("SALES-01", "sales", "Territory by ZIP (Frisco / DFW / outside / open)", c => { need(c, sl(), "Sales Guru hook missing"); FX.sales.territories.forEach(([z, t]) => c.eq(sl().terrOf(z), t, `ZIP ${z || "(blank)"}`)); },
    () => "terrOf uses FRISCO_Z / DFW_Z lists (claude/territories). Update the list if a ZIP moved territory.");
  T("SALES-02", "sales", "Estimate status and category from Housecall Pro wording", c => { need(c, sl(), "Sales Guru hook missing");
    FX.sales.estStatus.forEach(([s, v]) => c.eq(sl().estStatus(s), v, `status "${s}"`)); FX.sales.categories.forEach(([s, v]) => c.eq(sl().matchCat(s), v, `category "${s}"`)); },
    () => "estStatus / matchCat regexes in sales.js.");
  T("SALES-03", "sales", "CSV import: quoted commas, $ amounts and header mapping", c => { need(c, sl(), "Sales Guru hook missing");
    const rows = sl().parseCSV(FX.sales.csv), e = FX.sales.csvExpect; c.eq(rows.length, e.rows, "row count"); c.eq(rows[0].length, e.cols, "column count"); c.eq(rows[1][1], e.quotedCell, "quoted cell kept whole");
    const m = sl().mapHeaders("estimates", rows[0]); e.map.forEach(k => c.ok(m[k] != null, `header "${k}" recognised`, true, m)); },
    () => "parseCSV / mapHeaders in sales.js.");
  T("SALES-04", "sales", "Sales plan ramp comes from the Budget model", c => { need(c, sl() && window.PCOF_BudgetEngine, "hook missing");
    const E = window.PCOF_BudgetEngine, k = E.MONTHS[3], m = E.compute(E.BASELINE).months.find(x => x.key === k), p = sl().planMonth(k);
    c.ok(!!p, "plan month found"); if (p) { c.eq(p.jobs, m.jobs, "jobs match Budget"); c.eq(p.revenue, m.revenue, "revenue matches Budget"); } },
    () => "Sales planMonth must read PCOF_BudgetEngine.compute(BASELINE) (shared plan).");

  /* ---------------- tests: Budget Guru ---------------- */
  T("BUD-01", "budget", "Budget model: 12 months, revenue = jobs × average sale", c => {
    const E = window.PCOF_BudgetEngine; need(c, E, "Budget engine missing"); const m = E.compute(E.BASELINE);
    c.eq(m.months.length, 12, "12 fiscal months"); c.eq(m.months[0].key, "2026-09", "fiscal year starts Sep 2026");
    m.months.forEach(x => { if (x.jobs != null && x.avg != null && x.revenue != null) c.near(x.revenue, x.jobs * x.avg, Math.max(1, x.revenue * 0.001), `${x.key} revenue`); });
  }, () => "compute() in modules/budget/engine.js changed; compare with the V13 workbook (Year1_Monthly).");
  T("BUD-02", "budget", "Cash on hand uses the bank number, never QuickBooks' book balance", c => {
    const b = HK().budget; need(c, b, "Budget hook missing");
    FX.budget.cashDocs.forEach(x => { const v = b.bankCash(x.doc); c.eq(v ? v.balance : null, x.expectBank, `${x.name}: bank cash`); if (x.expectBook != null) { const k = b.bookCash(x.doc); c.eq(k ? k.balance : null, x.expectBook, `${x.name}: book cash`); } });
  }, () => "bankCash() must ignore cash with source 'quickbooks' (Budget cash fix part 2, Dec 4).");

  /* ---------------- tests: cross-app ---------------- */
  T("X-01", "x", "Sold package from Estimate Guru creates the Ops job with all details", async c => {
    need(c, ops() && PCOF.collection("ops_jobs"), "needs the Paint Guru database"); const sp = FX.soldPayloads[0];
    await ops().withState([], [], async () => { const ok = await ops().applySold(sp.payload); c.ok(ok === true, "applySold succeeded", true, ok); });
    const all = await readAll("ops_jobs"), j = all.find(x => x.id === sp.expect.jobId);
    c.ok(!!j, "job written to ops_jobs", sp.expect.jobId);
    if (j) { c.eq(j.value, sp.expect.value, "value"); c.eq(j.source && j.source.sold && j.source.sold.labor, sp.expect.labor, "sold labor"); c.ok(/ZZTEST gate code/.test(j.scope), "job notes in scope"); c.ok(/^https:/.test(j.photosUrl || ""), "photos link"); c.eq(Number(ops().laborOf(j)), sp.expect.labor, "labor offer defaults to sold labor"); }
    await delDocs("ops_jobs", [sp.expect.jobId]);
  }, () => "applySold() in Ops Guru (Drive inbox importer) must create pg-<estimateId>-<packageId> with source.sold, value, photosUrl and the full scope.", { kind: "e2e" });
  T("X-02", "x", "Sold package for a Housecall Pro job links it instead of duplicating", async c => {
    need(c, ops() && PCOF.collection("ops_jobs"), "needs the Paint Guru database"); const sp = FX.soldPayloads[1], hj = fixtureJob(sp.hcpJob);
    await PCOF.collection("ops_jobs").doc(hj.id).set(hj);
    await ops().withState([hj], [], async () => { const ok = await ops().applySold(sp.payload); c.ok(ok === true, "applySold succeeded", true, ok); });
    const all = await readAll("ops_jobs"), j = all.find(x => x.id === hj.id);
    c.ok(!all.some(x => x.id === sp.expect.noJob), "no duplicate pg- job", "absent", all.some(x => x.id === sp.expect.noJob) ? "present" : "absent");
    if (j) { c.eq(j.source.pgEstimateId, sp.payload.estimateId, "linked to the estimate"); c.eq(j.value, sp.expect.keepsValue, "Housecall Pro value kept"); c.eq(j.offers[0].pay, sp.expect.keepsOffersPay, "existing offer pay kept"); c.eq(j.source.sold.labor, 400, "sold labor copied"); }
    await delDocs("ops_jobs", [hj.id, sp.expect.noJob]);
  }, () => "findJob() must match an unlinked Housecall Pro job by customer name and street (Dr = Drive) and set source.pgEstimateId; nothing typed in Ops may change.", { kind: "e2e" });
  T("X-03", "x", "Drive inbox round trip (Estimate Guru → Drive → Ops Guru)", async c => {
    need(c, ops() && PCOF.collection("ops_jobs"), "needs the Paint Guru database"); const m = await getMcp(); need(c, m, "Google Drive connector not available here");
    const p = Object.assign(clone(FX.soldPayloads[0].payload), { estimateId: "zztestest03", packageId: "zztestpk03", customer: "ZZTEST-SOLD-03 Drive Round Trip" });
    const title = `sold-zztestest03-zztestpk03-${Date.now()}.json`;
    const cr = plOf(await m.callTool("Google Drive", "create_file", { title, parentId: ops().INBOX, contentMimeType: "application/json", disableConversionToGoogleType: true, textContent: JSON.stringify(p) }, { cache: false }));
    c.ok(cr && cr.id, "file written to the inbox"); if (!cr || !cr.id) return;
    const rd = await m.callTool("Google Drive", "read_file_content", { fileId: cr.id }, { cache: false }), pl = plOf(rd);
    let back = null; try { back = JSON.parse((pl && (pl.fileContent || pl.content)) || ""); } catch (e) {}
    c.ok(back && back.customer === p.customer, "file reads back intact", p.customer, back && back.customer);
    if (back) await ops().withState([], [], async () => c.ok(await ops().applySold(back) === true, "imported into Ops"), m);
    const all = await readAll("ops_jobs"); c.ok(all.some(x => x.id === "pg-zztestest03-zztestpk03"), "job created from the Drive file");
    try { await m.callTool("Google Drive", "update_file", { fileId: cr.id, title: "done-" + title }, { cache: false }); } catch (e) {}
    await delDocs("ops_jobs", ["pg-zztestest03-zztestpk03"]);
  }, () => "Check the Drive inbox folder id (OPS_INBOX in Estimate Guru, INBOX in Ops Guru) and Paint Guru's Google Drive permissions (create_file, read_file_content, update_file).", { kind: "e2e", needs: "Google Drive" });
  T("X-04", "x", "Partner paperwork shows up on the Ops job and calendar", async c => {
    need(c, ops(), "Ops Guru hook missing"); const j = fixtureJob(FX.opsJobs.find(x => x.id === "zztest-job-03"));
    await ops().withState([j], partnersFx(), () => c.has(ops().attn(j).map(x => x.t), "Crew paperwork missing", "calendar flag from partner profile"));
  }, () => "attn() looks up the accepted offer's partner (partnerId, then name) in Trusted Industry Partners; check the partner snapshot shape.", { kind: "e2e" });
  T("X-05", "x", "Ops job database round trip (write, read, delete a ZZTEST job)", async c => {
    const col = PCOF.collection("ops_jobs"); need(c, col, "needs the Paint Guru database"); const j = fixtureJob(FX.opsJobs[0]);
    await col.doc(j.id).set(j); const all = await readAll("ops_jobs"), got = all.find(x => x.id === j.id);
    c.ok(!!got, "written"); if (got) c.eq(got.customer, j.customer, "reads back"); await col.doc(j.id).delete();
    const after = await readAll("ops_jobs"); c.ok(!after.some(x => x.id === j.id), "deleted");
  }, () => "The Paint Guru database refused a write or delete; check db rules and that you are the owner.", { kind: "e2e" });

  /* ---------------- tests: Team & access (Dec 16, 2026) ----------------
     The Team page (Lovable app) decides which Gurus each person can open; the database enforces it.
     ACC-01..04 run here as whoever is signed in. ACC-H1..H4 run in Claude's harness. */
  const ACC_GURUS = ["estimate", "ops", "sales", "budget", "cos", "test", "map"];
  const ACC_COLL = { ops: "ops_jobs", sales: "sales_leads", budget: "budget_actuals", cos: "cos_briefs", test: "test_runs", estimate: "estimates" };
  async function accUser() { try { return window.claude && window.claude.use ? await window.claude.use("user") : null; } catch (e) { return null; } }
  async function accGurus(c) {
    const u = await accUser(); need(c, u && typeof u.gurus === "function", "Team access only exists in the Lovable app (paint-guru-pcof.lovable.app)");
    const owner = !!(await u.isOwner()); const g = (await u.gurus()) || [];
    return { owner, gurus: owner ? ACC_GURUS.slice() : g };
  }
  T("ACC-01", "access", "Team Gurus map to the right Hub tabs (and Estimate Guru link)", c => {
    need(c, typeof PCOF.accessFromGurus === "function", "Paint Guru core is older than Dec 16, 2026");
    c.eq(PCOF.accessFromGurus(["ops"]), ["ops"], "Ops only → Ops tab only");
    c.eq(PCOF.accessFromGurus(["estimate", "sales"]), ["estimate", "sales", "paint"], "Estimate also shows the Estimate Guru link");
    c.eq(PCOF.accessFromGurus(null), [], "no Gurus → nothing");
    const st = PCOF.state, keep = { db: st.db, isOwner: st.isOwner, access: st.access };
    try {
      st.db = st.db || {}; st.isOwner = false; st.access = PCOF.accessFromGurus(["ops"]);
      c.ok(PCOF.canSee("ops"), "Ops-only member sees Ops Guru"); c.ok(!PCOF.canSee("budget"), "…but not Budget Guru", false, PCOF.canSee("budget"));
      c.ok(!PCOF.canSee("sales") && !PCOF.canSee("cos") && !PCOF.canSee("test"), "…nor Sales, Chief of Staff or Test Guru");
      st.isOwner = true; c.ok(["ops", "budget", "sales", "cos", "test"].every(m => PCOF.canSee(m)), "admins see every tab");
    } finally { st.db = keep.db; st.isOwner = keep.isOwner; st.access = keep.access; }
  }, () => "PCOF.accessFromGurus() and PCOF.canSee() in Paint Guru core decide the Hub tabs; keep them in step with GURUS in src/lib/access.ts (Lovable repo).");
  T("ACC-02", "access", "Your Hub tabs match your Team page access", async c => {
    const { owner, gurus } = await accGurus(c);
    c.note(owner ? "Signed in as an admin" : `Signed in as a member with: ${gurus.join(", ") || "none"}`);
    for (const m of ["ops", "sales", "budget", "cos", "test"]) c.eq(PCOF.canSee(m), owner || gurus.includes(m), `${m} tab ${owner || gurus.includes(m) ? "shown" : "hidden"}`);
    c.eq(PCOF.canSee("paint"), owner || gurus.includes("estimate"), "Estimate Guru link follows Estimate access");
  }, () => "If a tab shows that shouldn't (or the reverse), check the person's ticks on the Team page, then PCOF.init (user.gurus) in Paint Guru core.", { kind: "e2e" });
  T("ACC-03", "access", "The database lets you read only your Gurus' data", async c => {
    const { owner, gurus } = await accGurus(c);
    for (const [g, coll] of Object.entries(ACC_COLL)) {
      let rows = null, err = null; try { rows = await readAll(coll); } catch (e) { err = e; }
      if (owner || gurus.includes(g)) c.ok(!err && Array.isArray(rows), `${g}: can read ${coll}`, "readable", err ? String(err.message || err) : "ok");
      else c.ok(!!err || (Array.isArray(rows) && rows.length === 0), `${g}: ${coll} hidden from you`, "0 rows", err ? "error" : `${rows.length} rows`);
    }
    let sm = null; try { sm = await readAll("shared_metrics"); } catch (e) {}
    c.ok(Array.isArray(sm), "everyone on the team can read shared_metrics");
  }, () => "Rows from a Guru you don't have means the database rules (can_read_collection / guru_for_collection, Lovable migration 0005) are wrong. Ask Claude: \"run the access harness tests\".", { kind: "e2e" });
  T("ACC-04", "access", "Writes are allowed in your Gurus and refused outside them", async c => {
    const { owner, gurus } = await accGurus(c);
    const id = "zztest-acc-04", ok = [], bad = [];
    for (const [g, coll] of Object.entries(ACC_COLL)) (owner || gurus.includes(g) ? ok : bad).push([g, coll]);
    for (const [g, coll] of ok.filter(([g]) => g === "test")) {
      const col = PCOF.collection(coll); let wrote = false; try { await col.doc(id).set({ zztest: true, at: new Date().toISOString() }); wrote = true; } catch (e) {}
      c.ok(wrote, `${g}: can write ${coll}`); await delDocs(coll, [id]);
    }
    for (const [g, coll] of bad) {
      const col = PCOF.collection(coll); let refused = false;
      try { await col.doc(id).set({ zztest: true }); } catch (e) { refused = true; }
      if (!refused) await delDocs(coll, [id]);
      c.ok(refused, `${g}: writing ${coll} is refused`, "refused", refused ? "refused" : "WRITTEN");
    }
    if (owner) c.note("Admins can write everywhere; the refusal checks run in the harness (ACC-H2) with a ZZTEST member.");
  }, () => "A write that went through outside your Gurus means can_write_collection is too loose (Lovable migration 0005). Ask Claude: \"run the access harness tests\".", { kind: "e2e" });
  [["ACC-H1", "Hub shows only a member's Gurus (Ops-only, Estimate+Sales+Budget, admin)"],
   ["ACC-H2", "Database rules for a ZZTEST member: own Gurus only, shared_metrics read-only, no Process Map, own Team row only"],
   ["ACC-H3", "Top bar and landing page follow access (canOpen / homeFor unit tests)"],
   ["ACC-H4", "Team page guards: can't remove yourself or the last admin"]].forEach(([id, title]) =>
    T(id, "access", title, c => { const r = S.results[id]; c.skip(r && r.harness ? "Last harness result shown" : "Runs in Claude's harness. Ask Claude: \"run the access harness tests\"."); },
      () => "Ask Claude to run the access harness (tests/tools/access/README.md) and fix the failing step.", { kind: "harness" }));

  /* ---------------- tests: live data health (read only) ---------------- */
  T("DATA-01", "data", "Ops jobs are well formed", async c => {
    const all = await readAll("ops_jobs"); need(c, all, "needs the Paint Guru database");
    all.filter(j => !/^(zztest|pg-zztest)/.test(j.id)).forEach(j => {
      c.ok(j.checks && typeof j.checks === "object", `${j.customer || j.id}: checklist present`);
      (j.offers || []).forEach((o, i) => c.ok(["offered", "accepted", "declined"].includes(o.status), `${j.customer || j.id}: offer ${i + 1} status`, "offered/accepted/declined", o.status));
      if (j.start) c.ok(!isNaN(new Date(j.start + "T00:00:00")), `${j.customer || j.id}: start date valid`, "YYYY-MM-DD", j.start);
    });
  }, res => `Fix the record(s) named in the results (${((res.fails || [])[0] || {}).label || ""}); an offer with no status should be set to Offered.`, { kind: "data" });
  T("DATA-02", "data", "No duplicate active jobs for the same customer and street", async c => {
    const all = await readAll("ops_jobs"); need(c, all, "needs the Paint Guru database"); const H = ops();
    const act = all.filter(j => !/^(zztest|pg-zztest)/.test(j.id) && (!H || !["closed", "warr"].includes(H.stageOf(j))));
    const seen = {}; act.forEach(j => { const k = nameKey(j.customer) + "|" + street(j.address); (seen[k] = seen[k] || []).push(j); });
    // Dec 13, 2026: different Housecall Pro job numbers at one address are separate jobs (two packages, add-on work), not duplicates.
    const hj = j => (j.source && j.source.hcpJob != null && j.source.hcpJob !== "") ? String(j.source.hcpJob) : null;
    const dup = v => v.length > 1 && !(v.every(hj) && new Set(v.map(hj)).size === v.length);
    Object.values(seen).filter(dup).forEach(v => c.ok(false, `possible duplicate: ${v.map(j => `${j.customer} (${j.id})`).join(" and ")}`, "one job", v.length + " jobs"));
  }, res => `Merge or delete the duplicate (${((res.fails || [])[0] || {}).label || ""}). Usually the Housecall Pro job (hcp-…) should keep the record: link it to the estimate with "Link estimate" and delete the pg-… copy. If both are real separate jobs (two packages), accept this bug.`, { kind: "data" });
  T("DATA-03", "data", "Estimate-linked jobs waiting on a crew have their sold details", async c => {
    const all = await readAll("ops_jobs"); need(c, all, "needs the Paint Guru database"); const H = ops();
    all.filter(j => !/^(zztest|pg-zztest)/.test(j.id) && j.source && (j.source.estimateId || j.source.pgEstimateId) && !(j.checks && j.checks.crew_acc) && (!H || !["closed", "warr"].includes(H.stageOf(j))))
      // Dec 13, 2026: sold details only feed the crew offer, so jobs whose crew already accepted are skipped.
      .forEach(j => c.ok(j.source.sold && j.source.sold.labor > 0, `${j.customer}: sold details`, "source.sold with labor", j.source.sold ? j.source.sold.labor : "missing"));
  }, () => "Open the estimate in Estimate Guru once (v81+ stamps the sold details) and wait for the inbox or hourly sync; or check the estimate is still marked Sold.", { kind: "data" });
  T("DATA-04", "data", "Scheduled active jobs have a job length", async c => {
    const all = await readAll("ops_jobs"); need(c, all, "needs the Paint Guru database"); const H = ops();
    all.filter(j => !/^(zztest|pg-zztest)/.test(j.id) && j.start && !(Number(j.days) > 0) && !j.end && (!H || !["closed", "warr", "close"].includes(H.stageOf(j))))
      .forEach(j => c.ok(false, `${j.customer}: no job length`, "days or finish date", "missing"));
  }, () => "Set the job length (days) on the job so the calendar shows the right span.", { kind: "data" });
  T("DATA-05", "data", "Active partners have complete paperwork", async c => {
    const all = await readAll("ops_partners"), P = window.PCOF_TIP; need(c, all && P, "needs the Paint Guru database");
    all.filter(p => !/^zztest/.test(p.id) && p.status === "active").forEach(p => c.ok(P.complete(p), `${p.name}: paperwork complete`, "complete", P.missing(p).map(x => x.k || x.label || x).join(", ")));
  }, () => "Request the missing paperwork from the partner (the Asana checklist on their profile), or set them to Onboarding until it arrives.", { kind: "data" });
  T("DATA-06", "data", "No ZZTEST records left behind", async c => {
    for (const col of ["ops_jobs", "ops_partners"]) { const all = await readAll(col); if (!all) continue; const left = all.filter(x => /^(zztest|pg-zztest)/i.test(x.id) || /^ZZTEST/.test(x.customer || x.name || "")); c.eq(left.map(x => x.id), [], `${col} has no test records`); }
  }, () => "Press 'Clean up test data' on this page.", { kind: "data" });

  /* ---------------- Estimate Guru screen tests (run by Claude's browser harness) ---------------- */
  [["HAR-01", "Send interior rooms to a Popcorn package (no duplicates on re-send; ceilings turned off)"], ["HAR-02", "Materials sheen dropdown saves default / listed / Other…"],
   ["HAR-03", "Marking a package Sold writes one inbox file; no file when nothing changed"], ["HAR-04", "Cabinet rooms, combine and undo keep prices identical"],
   ["HAR-05", "Deep link #est-<id> opens the saved estimate"], ["HAR-06", "GC estimate with no company keeps the customer name as title"]].forEach(([id, title]) =>
    T(id, "harness", title, c => { const r = S.results[id]; c.skip(r && r.harness ? "Last harness result shown" : "Runs in Claude's browser harness. Ask Claude: \"run the Estimate Guru harness tests\"."); },
      () => "Ask Claude to run the Estimate Guru harness (tests/harness) and fix the failing step.", { kind: "harness" }));

  /* ---------------- run, results, bugs ---------------- */
  async function runOne(t, runId) {
    const c = ctxNew(), at = new Date().toISOString(); let status = "pass", error = null;
    try { await t.run(c); if (c.fails.length) status = "fail"; }
    catch (e) { if (e && e.skip) { status = "skip"; error = e.message; } else { status = "error"; error = String(e && (e.message || e.code) || e).slice(0, 400); } }
    const res = { id: t.id, area: t.area, title: t.title, kind: t.kind, status, at, runId, checks: c.n, fails: c.fails.slice(0, 25).map(f => ({ label: String(f.label).slice(0, 300), expected: short(f.expected), actual: short(f.actual) })), notes: c.notes.slice(0, 10), error };
    if (t.kind === "harness" && S.results[t.id] && S.results[t.id].harness) return S.results[t.id];
    S.results[t.id] = res;
    const col = PCOF.collection("test_results"); if (col) { try { await col.doc(t.id).set(clone(res)); } catch (e) {} }
    await bugFor(t, res);
    return res;
  }
  const short = v => { const s = typeof v === "string" ? v : JSON.stringify(v); return s == null ? "" : s.length > 300 ? s.slice(0, 300) + "…" : s; };
  async function bugFor(t, res) {
    const col = PCOF.collection("test_bugs"), b = S.bugs[t.id], now = new Date().toISOString();
    if (res.status === "fail" || res.status === "error") {
      const fix = typeof t.fix === "function" ? t.fix(res) : String(t.fix || "");
      const nb = Object.assign({}, b || { firstSeen: now, status: "open" }, { testId: t.id, area: t.area, title: t.title, kind: t.kind, lastSeen: now, fails: res.fails, error: res.error, fix, severity: t.kind === "pricing" ? "review" : t.kind === "data" ? "data" : "bug" });
      if (b && b.status === "fixed") { nb.status = "open"; nb.reopened = now; }
      S.bugs[t.id] = nb; if (col) { try { await col.doc(t.id).set(clone(nb)); } catch (e) {} }
    } else if (res.status === "pass" && b && (b.status === "open" || b.status === "queued")) {
      const nb = Object.assign({}, b, { status: "fixed", fixedAt: now }); S.bugs[t.id] = nb; if (col) { try { await col.doc(t.id).set(clone(nb)); } catch (e) {} }
    }
  }
  async function runSet(list, label) {
    if (S.running) return; S.running = true; const runId = "r" + Date.now().toString(36), counts = { pass: 0, fail: 0, error: 0, skip: 0 };
    for (let i = 0; i < list.length; i++) { S.progress = `Running ${i + 1} of ${list.length}: ${list[i].id}`; renderProgress(); const r = await runOne(list[i], runId); counts[r.status] = (counts[r.status] || 0) + 1; }
    await cleanup(true);
    S.running = false; S.progress = ""; S.lastRun = { runId, at: new Date().toISOString(), label, counts, total: list.length };
    const col = PCOF.collection("test_runs"); if (col) { try { await col.doc(runId).set(clone(S.lastRun)); } catch (e) {} }
    toast(`${label}: ${counts.pass} passed, ${counts.fail + counts.error} failed, ${counts.skip} skipped`, counts.fail + counts.error > 0);
    render();
  }
  async function cleanup(quiet) {
    let n = 0; const ids = {};
    for (const col of ["ops_jobs", "ops_partners"]) { let all = null; try { all = await readAll(col); } catch (e) {} if (!all) continue; ids[col] = all.filter(x => /^(zztest|pg-zztest)/i.test(x.id)).map(x => x.id); n += await delDocs(col, ids[col]); }
    if (!quiet) toast(n ? `Removed ${n} test record${n === 1 ? "" : "s"}` : "No test records to remove");
    return n;
  }
  async function setBug(id, patch, msg) {
    const b = Object.assign({}, S.bugs[id] || {}, patch); S.bugs[id] = b; const col = PCOF.collection("test_bugs");
    if (col) { try { await col.doc(id).set(clone(b)); } catch (e) { toast("Couldn't save the bug change. Try again.", true); return; } }
    if (msg) toast(msg); render();
  }
  async function queueFix(id) {
    const b = S.bugs[id]; if (!b) return; S.busy[id] = "queue"; render();
    let gid = b.asanaGid || null; const m = await getMcp();
    if (m && !gid) { try { const r = await m.callTool(AS.server, "create_tasks", { default_project: AS.project, tasks: [{ name: `Test Guru fix: ${b.testId} ${b.title}`.slice(0, 200), assignee: "me", section_id: AS.section,
      html_notes: `<body><strong>Bug</strong> ${esc(b.testId)} (${esc(AREA[b.area] || b.area)})\n<strong>Proposed fix</strong>: ${esc(b.aiFix || b.fix || "")}\n\nAsk Claude: "Run the queued Test Guru fixes."</body>` }] });
      const f = JSON.stringify(plOf(r) || {}).match(/"gid":"(\d+)"/); gid = f ? f[1] : null; } catch (e) {} }
    delete S.busy[id];
    await setBug(id, { status: "queued", queuedAt: new Date().toISOString(), asanaGid: gid }, gid ? "Queued for Claude, with an Asana task" : "Queued for Claude");
  }
  async function askFix(id) {
    const b = S.bugs[id], t = TESTS.find(x => x.id === id); if (!b || !t) return;
    if (!S.sample) { try { S.sample = window.claude && window.claude.use ? await window.claude.use("sample") : null; } catch (e) { S.sample = null; } }
    if (!S.sample) { toast("Asking Claude isn't available here.", true); return; }
    S.busy[id] = "ask"; render();
    try {
      const prompt = `You maintain the Paint Guru app suite for a painting franchise (Estimate Guru pricing engine, Ops Guru jobs/calendar/crew offers, Sales, Budget). A Test Guru test failed.\n\nTest: ${t.id} — ${t.title}\nArea: ${AREA[t.area]}\nKind: ${t.kind}\nFailed checks (label | expected | actual):\n${(b.fails || []).map(f => `- ${f.label} | ${f.expected} | ${f.actual}`).join("\n")}\n${b.error ? "Error: " + b.error + "\n" : ""}Current suggested fix: ${b.fix}\n\nWrite a short proposed fix for the owner (not a programmer): 2-4 plain sentences saying what is wrong, the most likely cause, and the specific change (which setting, rate or code area). If the failure is a pricing difference against the bid sheet or OW, say whether it looks intended and what accepting it would mean. No headings, no markdown.`;
      const r = await S.sample(prompt, { modelTier: "default" });
      await setBug(id, { aiFix: String(r && r.text || "").trim().slice(0, 1500), aiAt: new Date().toISOString() }, "Claude proposed a fix");
    } catch (e) { toast(e && e.code === "not_granted" ? "Allow Claude for Paint Guru to use this." : "Claude couldn't answer right now.", true); }
    delete S.busy[id]; render();
  }

  /* ---------------- data ---------------- */
  function subscribe() {
    if (S.subscribed || !PCOF.state.ready) return; S.subscribed = true;
    const r = PCOF.collection("test_results"), b = PCOF.collection("test_bugs"), u = PCOF.collection("test_runs");
    if (r) S.unsub.push(r.onSnapshot(s => { s.docs.forEach(d => { const x = clone(d.data()); if (!S.results[d.id] || (x.at || "") >= (S.results[d.id].at || "")) S.results[d.id] = x; }); render(); }, () => {}));
    if (b) S.unsub.push(b.onSnapshot(s => { S.bugs = {}; s.docs.forEach(d => { S.bugs[d.id] = clone(d.data()); }); render(); }, () => {}));
    if (u) S.unsub.push(u.orderBy ? u.orderBy("at", "desc").limit(1).onSnapshot(s => { if (s.docs[0]) S.lastRun = clone(s.docs[0].data()); render(); }, () => {}) : () => {});
  }

  /* ---------------- render ---------------- */
  const pill = st => `<span class="tg-pill tg-${st || "none"}">${({ pass: "Pass", fail: "Fail", error: "Error", skip: "Skipped" })[st] || "Not run"}</span>`;
  function renderProgress() { const p = S.root && S.root.querySelector(".tg-progress"); if (p) p.textContent = S.progress; }
  function bugCard(b) {
    const st = b.status, busy = S.busy[b.testId];
    return `<div class="tg-bug tg-b-${b.severity || "bug"} tg-s-${st}">
      <div class="tg-bug-h"><b>${esc(b.testId)}</b> <span>${esc(b.title)}</span><span class="tg-tag">${esc(AREA[b.area] || b.area)}</span><span class="tg-tag tg-st">${esc({ open: "Open", queued: "Queued for fix", accepted: "Accepted", fixed: "Fixed" }[st] || st)}</span></div>
      ${(b.fails || []).length ? `<ul class="tg-fails">${b.fails.slice(0, 6).map(f => `<li>${esc(f.label)}<small>expected <code>${esc(f.expected)}</code> · got <code>${esc(f.actual)}</code></small></li>`).join("")}${b.fails.length > 6 ? `<li class="tg-more">+${b.fails.length - 6} more</li>` : ""}</ul>` : ""}
      ${b.error ? `<p class="tg-err">Error: ${esc(b.error)}</p>` : ""}
      <div class="tg-fix"><b>Proposed fix</b><p>${esc(b.fix || "")}</p>${b.aiFix ? `<b>Claude's proposal</b><p>${esc(b.aiFix)}</p>` : ""}${b.acceptNote ? `<b>Accepted because</b><p>${esc(b.acceptNote)}</p>` : ""}</div>
      <div class="tg-acts">
        ${st === "open" ? `<button class="btn" type="button" data-act="queue" data-id="${esc(b.testId)}"${busy ? " disabled" : ""}>${busy === "queue" ? "Queuing…" : "Select fix for execution"}</button>` : ""}
        ${st === "open" || st === "queued" ? `<button class="btn btn-quiet" type="button" data-act="ask" data-id="${esc(b.testId)}"${busy ? " disabled" : ""}>${busy === "ask" ? "Asking Claude…" : "Ask Claude for a fix"}</button>
          <span class="tg-accept"><input type="text" data-note="${esc(b.testId)}" placeholder="Why accept? (optional)" aria-label="Reason for accepting ${esc(b.testId)}"><button class="btn btn-quiet" type="button" data-act="accept" data-id="${esc(b.testId)}">Mark accepted</button></span>` : ""}
        ${st === "queued" ? `<button class="btn btn-quiet" type="button" data-act="unqueue" data-id="${esc(b.testId)}">Unqueue</button>` : ""}
        ${st === "accepted" || st === "fixed" ? `<button class="btn btn-quiet" type="button" data-act="reopen" data-id="${esc(b.testId)}">Reopen</button>` : ""}
        <button class="btn btn-quiet" type="button" data-act="run1" data-id="${esc(b.testId)}">Re-run test</button>
        ${b.asanaGid ? `<a class="btn btn-quiet" href="https://app.asana.com/0/0/${esc(b.asanaGid)}/f" target="_blank" rel="noopener">Asana task ↗</a>` : ""}
      </div></div>`;
  }
  function render() {
    if (!S.root) return;
    const bugs = Object.values(S.bugs), open = bugs.filter(b => b.status === "open"), queued = bugs.filter(b => b.status === "queued"), acc = bugs.filter(b => b.status === "accepted"), fixed = bugs.filter(b => b.status === "fixed");
    const res = TESTS.map(t => S.results[t.id]), n = s => res.filter(r => r && r.status === s).length;
    const list = TESTS.filter(t => S.area === "all" || t.area === S.area);
    const kpi = (l, v, sub, hot) => `<div class="kpi${hot ? " hot" : ""}"><div class="kpi-label">${l}</div><div class="kpi-val">${v}</div><div class="kpi-sub">${sub}</div></div>`;
    const sec = (id, title, inner, openDef) => `<details class="tg-sec" data-sec="${id}"${(S.open[id] ?? openDef) ? " open" : ""}><summary>${title}</summary>${inner}</details>`;
    S.root.innerHTML = `
      <header class="mod-head"><div class="mod-title"><span class="chip-code">PCOF-07</span><h1>Test Guru</h1></div>
        <div class="mod-meta"><span class="plan-pill">ZZTEST data set · ${TESTS.length} tests</span></div></header>
      <section class="tg-bar">
        <button class="btn" type="button" data-act="runall"${S.running ? " disabled" : ""}>Run all tests</button>
        <label class="tg-sel">Area <select data-act="area"><option value="all">All areas</option>${AREAS.map(([k, l]) => `<option value="${k}"${S.area === k ? " selected" : ""}>${esc(l)} (${TESTS.filter(t => t.area === k).length})</option>`).join("")}</select></label>
        <button class="btn btn-quiet" type="button" data-act="runarea"${S.running || S.area === "all" ? " disabled" : ""}>Run this area</button>
        <button class="btn btn-quiet" type="button" data-act="cleanup"${S.running ? " disabled" : ""}>Clean up test data</button>
        <span class="tg-progress" aria-live="polite">${esc(S.progress)}</span>
      </section>
      <section class="kpis tg-kpis">
        ${kpi("Passed", n("pass"), `of ${TESTS.length} tests`)}
        ${kpi("Failed", n("fail") + n("error"), "this run or last result", n("fail") + n("error") > 0)}
        ${kpi("Open bugs", open.length, `${queued.length} queued for fix`, open.length > 0)}
        ${kpi("Accepted", acc.length, "known / intended")}
        ${kpi("Last run", S.lastRun ? new Date(S.lastRun.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—", S.lastRun ? esc(S.lastRun.label || "") : "Not run yet")}
      </section>
      ${sec("open", `Open bugs <small>${open.length + queued.length}</small>`, open.length + queued.length ? open.concat(queued).sort((a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1) || a.testId.localeCompare(b.testId)).map(bugCard).join("") : '<p class="tg-none">No open bugs.</p>', true)}
      ${sec("index", `Test index <small>${list.length}</small>`, `<div class="tablewrap"><table class="grid tg-idx"><thead><tr><th>Test</th><th>What it checks</th><th>Area</th><th>Kind</th><th>Result</th><th>Last run</th><th></th></tr></thead><tbody>
        ${list.map(t => { const r = S.results[t.id], b = S.bugs[t.id]; return `<tr class="${S.open["t-" + t.id] ? "on" : ""}"><td><code>${esc(t.id)}</code></td><td>${esc(t.title)}${b && b.status !== "fixed" ? ` <span class="tg-tag tg-st">${esc({ open: "bug open", queued: "fix queued", accepted: "accepted" }[b.status] || "")}</span>` : ""}</td><td>${esc(AREA[t.area])}</td><td>${esc(t.kind)}</td><td>${pill(r && r.status)}</td>
          <td>${r ? esc(new Date(r.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })) : "—"}</td>
          <td class="tg-row-acts"><button class="btn btn-quiet" type="button" data-act="run1" data-id="${esc(t.id)}"${S.running ? " disabled" : ""}>Run</button>${r ? `<button class="btn btn-quiet" type="button" data-act="detail" data-id="${esc(t.id)}">${S.open["t-" + t.id] ? "Hide" : "Details"}</button>` : ""}</td></tr>
          ${S.open["t-" + t.id] && r ? `<tr class="tg-det"><td colspan="7">${r.checks ? `<p>${r.checks} checks.</p>` : ""}${r.error ? `<p class="tg-err">${esc(r.error)}</p>` : ""}${(r.fails || []).length ? `<ul class="tg-fails">${r.fails.map(f => `<li>${esc(f.label)}<small>expected <code>${esc(f.expected)}</code> · got <code>${esc(f.actual)}</code></small></li>`).join("")}</ul>` : r.status === "pass" ? "<p>All checks passed.</p>" : ""}</td></tr>` : ""}`; }).join("")}
        </tbody></table></div>`, true)}
      ${sec("acc", `Accepted bugs <small>${acc.length}</small>`, acc.length ? acc.map(bugCard).join("") : '<p class="tg-none">Nothing accepted yet.</p>', false)}
      ${sec("fixed", `Fixed <small>${fixed.length}</small>`, fixed.length ? fixed.map(bugCard).join("") : '<p class="tg-none">Fixed bugs show here once their test passes again.</p>', false)}
      ${sec("how", "How this works", `<div class="tg-how">
        <p><b>Test data.</b> Everything is fictitious and named <code>ZZTEST-…</code> (ids <code>zztest-…</code>), so you can search for it anywhere. The set lives in GitHub at <code>tests/fixtures/zztest-dataset.json</code> and in the Paint Corps Project docs. Tests that write to the database or Drive use only ZZTEST records and remove them afterwards; <i>Clean up test data</i> removes anything left over.</p>
        <p><b>Pricing.</b> Estimate Guru's pricing engine runs here (the copy from the last publish). <i>EST-REG</i> tests catch any price change; <i>PRC-SHEET</i>, <i>PRC-OWRATE</i> and <i>PRC-OWQUOTE</i> compare against the PCFW bid sheet, OW's rate table and three real OW quotes, within ±${Math.round(FX.references.tolerance.price * 100)}% on price and ±${Math.round(FX.references.tolerance.hours * 100)}% on hours. Differences you want to keep are <i>Mark accepted</i>.</p>
        <p><b>Bugs.</b> A failed test opens a bug with a proposed fix. <i>Select fix for execution</i> queues it for Claude and adds an Asana task; then tell Claude "run the queued Test Guru fixes". <i>Ask Claude for a fix</i> writes a plain-English proposal. A passing re-run closes the bug.</p></div>`, false)}`;
  }
  async function onClick(ev) {
    const sm = ev.target.closest("summary"); if (sm) { const d = sm.parentElement; setTimeout(() => { S.open[d.dataset.sec] = d.open; }, 0); return; }
    const a = ev.target.closest("[data-act]"); if (!a || a.tagName === "SELECT") return; const id = a.dataset.id, act = a.dataset.act;
    if (act === "runall") runSet(TESTS, "All tests");
    if (act === "runarea") runSet(TESTS.filter(t => t.area === S.area), AREA[S.area]);
    if (act === "run1") { const t = TESTS.find(x => x.id === id); if (t) { S.open["t-" + id] = true; runSet([t], t.id); } }
    if (act === "detail") { S.open["t-" + id] = !S.open["t-" + id]; render(); }
    if (act === "cleanup") { await cleanup(false); }
    if (act === "queue") queueFix(id);
    if (act === "ask") askFix(id);
    if (act === "unqueue") setBug(id, { status: "open" }, "Back to open");
    if (act === "reopen") setBug(id, { status: "open", reopened: new Date().toISOString() }, "Reopened");
    if (act === "accept") { const inp = S.root.querySelector(`[data-note="${CSS.escape(id)}"]`), note = inp && inp.value.trim(); await setBug(id, { status: "accepted", acceptedAt: new Date().toISOString(), acceptNote: note || "Accepted in Test Guru as known or intended." }, "Marked accepted"); }
  }
  function onChange(ev) { const el = ev.target; if (el.dataset.act === "area") { S.area = el.value; render(); } }

  PCOF.registerModule({
    id: "test", code: "PCOF-07", name: "Test Guru", tagline: "Run the ZZTEST test set across every Guru, review bugs and fixes",
    tokens: ["test"], home: "test",
    mount(el) { S.root = el; el.classList.add("tg"); el.addEventListener("click", onClick); el.addEventListener("change", onChange); subscribe(); render(); },
    update() { subscribe(); render(); },
    unmount() { S.unsub.forEach(u => { try { u(); } catch (e) {} }); S.unsub = []; S.subscribed = false; S.root = null; }
  });
  window.PCOF_TESTGURU = { TESTS, runOne, runSet, cleanup, S };
})();
