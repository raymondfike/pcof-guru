#!/usr/bin/env node
/* Builds tests/fixtures/zztest-dataset.json: the permanent ZZTEST test data set for Test Guru.
 * 100% fictitious. Every name, id and record starts with ZZTEST / zztest so it is easy to find and clean up.
 * Golden prices are computed here with the current Estimate Guru engine (tests/tools/engine.js, from extract-engine.py)
 * and become the regression baseline. Re-run after an intended pricing change:
 *   python3 tests/tools/extract-engine.py && node tests/tools/build-fixtures.js
 */
"use strict";
const fs = require("fs"), path = require("path");
global.window = global;
require("./engine.js");
const E = window.PCEstimator;

const TEXTURED = { walls: "textured", ceilings: "textured", base: "standard", doors: "standard", frames: "standard", crown: "standard", windows: "standard" };
const PREP = { caulking: "light", hard_to_reach: "none", sanding: "none", staircase: "none", wood_repair: "none" };
const room = (name, l, w, h, c, extra) => Object.assign({ name, length: l, width: w, height: h, doors: 1,
  wall_coats: 2, ceiling_coats: 1, base_coats: 1, door_coats: 1, frame_coats: 1, crown_coats: 0, window_coats: 0 }, c || {}, extra || {});
const interior = (rooms, more) => Object.assign({ rooms, surface_types: TEXTURED, prep: PREP, color_consult: false, apply_minimum: true, apply_method: "roll", primer_spot_pct: 100 }, more || {});

/* ---------- Estimate engine cases (pricing regression + invariants + bid sheet / OW reference) ---------- */
const estimates = [
  { id: "ZZTEST-EST-01", title: "ZZTEST-EST-01 Interior three rooms brush and roll", job: "interior",
    inputs: interior([room("ZZTEST Living", 18, 16, 9), room("ZZTEST Kitchen", 14, 12, 9), room("ZZTEST Bedroom A", 13, 12, 8)]) },
  { id: "ZZTEST-EST-02", title: "ZZTEST-EST-02 Same three rooms, spray and back-roll", job: "interior",
    inputs: interior([room("ZZTEST Living", 18, 16, 9), room("ZZTEST Kitchen", 14, 12, 9), room("ZZTEST Bedroom A", 13, 12, 8)], { apply_method: "spray" }) },
  { id: "ZZTEST-EST-03", title: "ZZTEST-EST-03 Primer plus two coats, 50% spot primer", job: "interior",
    inputs: interior([room("ZZTEST Den", 16, 14, 9, {}, { primer: { walls: 1, ceilings: 1 } }), room("ZZTEST Office", 12, 11, 9, {}, { primer: { walls: 1 } })], { primer_spot_pct: 50 }) },
  { id: "ZZTEST-EST-04", title: "ZZTEST-EST-04 One small bath (below minimum, labor floor)", job: "interior",
    inputs: interior([room("ZZTEST Powder Bath", 6, 5, 8, { ceiling_coats: 0 })]) },
  { id: "ZZTEST-EST-05", title: "ZZTEST-EST-05 Trim heavy: crown, windows, 3 doors", job: "interior",
    inputs: interior([room("ZZTEST Primary", 20, 16, 10, { crown_coats: 2, window_coats: 1, doors: 3 }, { windows_framed: 3, windows_unframed: 1 })]) },
  { id: "ZZTEST-EST-06", title: "ZZTEST-EST-06 Interior sundries switched out", job: "interior",
    inputs: interior([room("ZZTEST Living", 18, 16, 9), room("ZZTEST Kitchen", 14, 12, 9)], { exclude_sundries: true }) },
  { id: "ZZTEST-EST-07", title: "ZZTEST-EST-07 Interior with $300 color consult", job: "interior",
    inputs: interior([room("ZZTEST Living", 18, 16, 9), room("ZZTEST Kitchen", 14, 12, 9)], { color_consult: true }) },
  { id: "ZZTEST-EST-08", title: "ZZTEST-EST-08 Exterior siding 4 sides, fascia, trim, wash", job: "exterior",
    inputs: { surfaces: { siding: { qty: [{ length: 40, height: 10 }, { length: 30, height: 10 }, { length: 40, height: 10 }, { length: 30, height: 10 }], coats: 2, surface_type: "moderate" },
      fascia_soffit: { qty: 220, coats: 2, surface_type: "moderate" }, trim: { qty: 150, coats: 2, surface_type: "moderate" } },
      prep: { pressure_wash: "medium" }, color_consult: false, apply_minimum: true } },
  { id: "ZZTEST-EST-09", title: "ZZTEST-EST-09 Exterior doors only (entry + garage, no minimum)", job: "exterior",
    inputs: { surfaces: {}, doors: [{ kind: "entry", width: 3, height: 6.67, qty: 1, material: "fiberglass", finish: "paint", coats: 2, primer_coats: 1, frame: true, sides: 1 },
      { kind: "garage", width: 16, height: 7, qty: 1, material: "steel", finish: "paint", coats: 2, primer_coats: 0, frame: false }], color_consult: false, apply_minimum: true } },
  { id: "ZZTEST-EST-10", title: "ZZTEST-EST-10 Exterior with 150 LF fence", job: "exterior",
    inputs: { surfaces: { siding: { qty: 1200, coats: 2, surface_type: "moderate" } }, fence: { length: 150, height: 6, sides: 2, finish: "semi", coats: 1, style: "privacy", condition: "weathered", wash: true, gates: 1 }, color_consult: false, apply_minimum: true } },
  { id: "ZZTEST-EST-11", title: "ZZTEST-EST-11 Kitchen cabinets 20 medium doors + 10 drawers", job: "cabinets",
    inputs: { doors_medium: 20, drawers_medium: 10, color_consult: false, apply_minimum: true } },
  { id: "ZZTEST-EST-12", title: "ZZTEST-EST-12 Cabinets with box interiors and glass doors", job: "cabinets",
    inputs: { doors_medium: 16, glass_doors: 4, drawers_small: 6, shelves: 8, box_interiors: true, color_consult: false, apply_minimum: true } },
  { id: "ZZTEST-EST-13", title: "ZZTEST-EST-13 Popcorn 1,040 sq ft removal + coating", job: "popcorn",
    inputs: { sqft: 1040, finish_coats: 2, primer: true, finish_texture: "knockdown", asbestos: false, previously_painted: false, cleaning: false, apply_minimum: true } },
  { id: "ZZTEST-EST-14", title: "ZZTEST-EST-14 Popcorn painted + asbestos", job: "popcorn",
    inputs: { sqft: 600, finish_coats: 2, primer: true, finish_texture: "orange_peel", asbestos: true, previously_painted: true, cleaning: false, apply_minimum: true } },
  { id: "ZZTEST-EST-15", title: "ZZTEST-EST-15 Epoxy 1,200 sq ft flake", job: "epoxy",
    inputs: { sqft: 1200, system: "flake", crack_fill: "light", move_out: "light", move_back: true, stem_walls: false, floor_demo: "none", apply_minimum: true } },
  { id: "ZZTEST-EST-16", title: "ZZTEST-EST-16 Epoxy 300 sq ft (below minimum)", job: "epoxy",
    inputs: { sqft: 300, system: "solid", crack_fill: "none", move_out: "none", move_back: false, stem_walls: false, floor_demo: "none", apply_minimum: true } },
  { id: "ZZTEST-EST-17", title: "ZZTEST-EST-17 Lime wash 486 sq ft feature wall", job: "limewash",
    inputs: { areas: 486, base_coats: 2, wash_coats: 2, access: "none", access_weeks: 1, primer: false } },
  { id: "ZZTEST-EST-18", title: "ZZTEST-EST-18 Repairs: wood plank, stucco, partner price", job: "repairs",
    inputs: { wood: { plank: 20, fascia: 12 }, stucco_sqft: 10, window_sills: 2, partner_price: 400, apply_minimum: true } }
];

/* ---------- Real OW quotes on record, rebuilt with fictitious names (measurements only) ---------- */
const owRefs = [
  { id: "ZZTEST-OWREF-01", title: "ZZTEST-OWREF-01 Six rooms, walls + ceilings 2 coats, no trim (OW 2026-11-23)", job: "interior",
    inputs: interior([
      room("ZZTEST Bed One", 13, 12, 8, { ceiling_coats: 2, base_coats: 0, door_coats: 0, frame_coats: 0, doors: 0 }),
      room("ZZTEST Bed Two", 12, 10, 8, { ceiling_coats: 2, base_coats: 0, door_coats: 0, frame_coats: 0, doors: 0 }),
      room("ZZTEST Bed Three", 12, 12, 8, { ceiling_coats: 2, base_coats: 0, door_coats: 0, frame_coats: 0, doors: 0 }),
      room("ZZTEST Bath One", 12, 8, 9, { ceiling_coats: 2, base_coats: 0, door_coats: 0, frame_coats: 0, doors: 0 }),
      room("ZZTEST Bath Two", 6, 5, 8, { ceiling_coats: 2, base_coats: 0, door_coats: 0, frame_coats: 0, doors: 0 }),
      room("ZZTEST Bath Three", 10, 8, 8, { ceiling_coats: 2, base_coats: 0, door_coats: 0, frame_coats: 0, doors: 0 })], { exclude_sundries: true }),
    ow: { hours: 25, prices: { basic: 2781, better: 3497, best: 4300 }, gp: { basic: 0.55, better: 0.60, best: 0.65 } } },
  { id: "ZZTEST-OWREF-02", title: "ZZTEST-OWREF-02 Cabinets, 20 large doors, no consult (OW 2026-11-23)", job: "cabinets",
    inputs: { doors_large: 20, color_consult: false, apply_minimum: true },
    ow: { hours: 45, prices: { basic: 4275, better: 4818, best: 5649 }, gp: { basic: 0.55, better: 0.60, best: 0.65 } } },
  { id: "ZZTEST-OWREF-03", title: "ZZTEST-OWREF-03 Ten rooms, primer + 1 coat, GC primer supplied (OW 2026-11-14)", job: "interior",
    inputs: interior([
      ["ZZTEST Great Room", 34, 24, 9, 6, 1], ["ZZTEST Laundry", 11, 7, 9, 1, 1], ["ZZTEST Bed One", 13, 11, 9, 2, 2], ["ZZTEST Bed Two", 14, 13, 9, 2, 2],
      ["ZZTEST Bath One", 9, 5, 9, 2, 0], ["ZZTEST Hall", 23, 3, 9, 0, 0], ["ZZTEST Primary", 20, 18, 9, 3, 4], ["ZZTEST Primary Bath", 11, 10, 9, 1, 0],
      ["ZZTEST Primary Closet", 8, 5, 9, 0, 0], ["ZZTEST Closets", 9, 9, 9, 3, 0]
    ].map(([n, l, w, h, d, wf]) => room(n, l, w, h, { wall_coats: 1, ceiling_coats: 1, base_coats: 1, door_coats: 0, frame_coats: 1, window_coats: 1, doors: d },
      { windows_framed: wf, primer: { walls: 1, ceilings: 1, base: 1, frames: 1, windows: 1 } })),
      { materials_override: { "c:int_primer": { order: "0" } } }),
    ow: { prices: { basic: 10899, better: 13068, best: 15634 }, gp: { basic: 0.55, better: 0.60, best: 0.65 } } }
];

function summarize(r) {
  if (!r || r.error) return { error: r ? r.error : "no result" };
  const o = { hours: r.labor_hours == null ? null : r.labor_hours };
  if (r.tiers) o.prices = Object.fromEntries(Object.entries(r.tiers).map(([k, t]) => [k, Math.round(t.price * 100) / 100]));
  if (r.price && typeof r.price === "object") o.price = Math.round(r.price.price * 100) / 100;
  return o;
}
[...estimates, ...owRefs].forEach(c => { c.golden = summarize(E.run(c.job, JSON.parse(JSON.stringify(c.inputs)))); });

/* ---------- Ops Guru: jobs (dates are offsets in days from the day the test runs) ---------- */
const ALLPRE = ["col_appt", "col_conf", "sch_len", "sch_dates", "crew_prop", "crew_offer", "crew_acc", "mat_order", "mat_get", "mat_site"];
const ck = ids => Object.fromEntries(ids.map(k => [k, true]));
const opsJobs = [
  { id: "zztest-job-01", customer: "ZZTEST-JOB-01 Needs Crew", startIn: 3, days: 2, checks: ck(["col_appt"]), offers: [],
    expect: { stage: "colors", flags: ["Needs crew", "Order materials", "Colors not confirmed"] } },
  { id: "zztest-job-02", customer: "ZZTEST-JOB-02 Crew Offered", startIn: 6, days: 2, checks: ck(["col_appt", "col_conf", "sch_len", "sch_dates", "crew_prop"]),
    offers: [{ crew: "ZZTEST-TIP-01 Complete Crew", partnerId: "zztest-tip-01", pay: 0, status: "offered" }],
    expect: { flags: ["Crew offered, not accepted yet"], level: "warn" } },
  { id: "zztest-job-03", customer: "ZZTEST-JOB-03 On Site Paperwork Missing", startIn: -1, days: 4, checks: ck(ALLPRE),
    offers: [{ crew: "ZZTEST-TIP-02 Missing COI", partnerId: "zztest-tip-02", pay: 1200, status: "accepted" }],
    expect: { stage: "job", flags: ["Crew paperwork missing"] } },
  { id: "zztest-job-04", customer: "ZZTEST-JOB-04 Past Finish", startIn: -10, days: 2, checks: ck(ALLPRE), expect: { stage: "job", flags: ["Past finish date, still On site"], level: "bad" } },
  { id: "zztest-job-05", customer: "ZZTEST-JOB-05 No Length", startIn: 14, checks: ck(["col_appt", "col_conf"]), expect: { flags: ["No job length (shown as 1 day)"], spanDays: 1 } },
  { id: "zztest-job-06", customer: "ZZTEST-JOB-06 Unscheduled", checks: {}, expect: { unscheduled: true, flags: [] } },
  { id: "zztest-job-07", customer: "ZZTEST-JOB-07 Closeout Payment", startIn: -6, days: 2, finalWalkIn: -3,
    checks: ck(ALLPRE.concat(["job_walk", "job_prep", "job_exec", "job_hw", "cl_final"])), callbacks: [{ dateIn: 2, issue: "ZZTEST touch up", done: false }],
    expect: { stage: "close", flags: ["Collect final payment", "1 open callback"] } },
  { id: "zztest-job-08", customer: "ZZTEST-JOB-08 Warranty", startIn: -60, days: 3, finalWalkIn: -55,
    checks: ck(ALLPRE.concat(["job_walk", "job_prep", "job_exec", "job_hw", "cl_final", "cl_pay", "cl_review", "cl_crew", "cl_qty", "cl_hcp"])), expect: { stage: "warr", flags: [] } },
  { id: "zztest-job-09", customer: "ZZTEST-JOB-09 Sunday Span", startDow: 5, days: 3, checks: ck(["col_appt"]),
    expect: { note: "Starts on a Friday; 3 work days skip Sunday, so it ends Monday", spanDays: 4 } },
  { id: "zztest-job-10", customer: "ZZTEST-JOB-10 Sold Labor", startIn: 20, days: 2, checks: {}, offers: [{ crew: "ZZTEST-TIP-01 Complete Crew", partnerId: "zztest-tip-01", pay: "", status: "offered" }],
    source: { app: "paint-guru", estimateId: "zztestest10", packageId: "zztestpk10", sold: { labor: 777, hours: 25.9, tierLabel: "Better", type: "interior", products: "ZZTEST Duration Home", price: 3333 } },
    expect: { laborOf: 777, offerText: ["$777", "Better", "ZZTEST Duration Home"] } },
  { id: "zztest-job-11", customer: "ZZTEST-JOB-11 Edited Labor", startIn: 20, days: 2, checks: {}, laborOffer: 650, offers: [],
    source: { app: "paint-guru", sold: { labor: 777 } }, expect: { laborOf: 650 } }
];
const partners = [
  { id: "zztest-tip-01", name: "ZZTEST-TIP-01 Complete Crew", status: "active", products: { interior: true, exterior: true },
    docs: { agreement: { st: "on_file" }, w9: { st: "on_file" }, coi: { st: "on_file", expIn: 200 }, background: { st: "on_file" } }, expect: { complete: true, missing: [] } },
  { id: "zztest-tip-02", name: "ZZTEST-TIP-02 Missing COI", status: "active", products: { interior: true },
    docs: { agreement: { st: "on_file" }, w9: { st: "on_file" }, background: { st: "on_file" } }, expect: { complete: false, missing: ["coi"] } },
  { id: "zztest-tip-03", name: "ZZTEST-TIP-03 Expired COI", status: "onboarding", products: { cabinets: true },
    docs: { agreement: { st: "received" }, w9: { st: "requested" }, coi: { st: "on_file", expIn: -5 }, background: { st: "missing" } }, expect: { complete: false, missingIncludes: ["coi", "w9", "background"] } }
];

/* ---------- Cross-app: Estimate Guru sold-package handoff payloads ---------- */
const soldPayloads = [
  { id: "ZZTEST-SOLD-01", note: "New sold package: creates job pg-zztestest01-zztestpk01",
    payload: { v: 1, kind: "sold-package", estimateId: "zztestest01", packageId: "zztestpk01", packageName: "Interior", tier: "better",
      customer: "ZZTEST-SOLD-01 New Job", address: "1 ZZTEST Way, Testville, TX 00001", phone: "(000) 000-0001", value: 4444,
      sold: { price: 4444, listPrice: 4444, tier: "better", tierLabel: "Better", name: "Interior", type: "interior", label: "Interior", labor: 999, hours: 33.3, products: "ZZTEST Duration Home", soldAt: "2026-12-12T00:00:00Z" },
      jobType: "Interior", pkg: "Better", products: "ZZTEST Duration Home", photosUrl: "https://drive.google.com/drive/folders/zztest-folder-01",
      scope: "From Estimate Guru estimate: Interior package, Better tier (sold).\nJob notes: ZZTEST gate code 0000\n\nSCOPE OF WORK\n- ZZTEST Living – walls" },
    expect: { jobId: "pg-zztestest01-zztestpk01", value: 4444, labor: 999 } },
  { id: "ZZTEST-SOLD-02", note: "Sold package for a customer already backfilled from Housecall Pro: links zztest-hcp-02, no new job",
    hcpJob: { id: "zztest-hcp-02", customer: "ZZTEST-SOLD-02 Hcp Link", address: "2 ZZTEST Drive, Testville, TX 00001", startIn: 9, days: 1, value: 1600, checks: {},
      offers: [{ crew: "ZZTEST-TIP-01 Complete Crew", pay: 900, status: "offered" }], scope: "From Housecall Pro job #0: ZZTEST", source: { app: "hcp", hcpJob: 0 } },
    payload: { v: 1, kind: "sold-package", estimateId: "zztestest02", packageId: "zztestpk02", packageName: "Interior", tier: "best",
      customer: "ZZTEST-SOLD-02 Hcp Link", address: "2 ZZTEST Dr, Testville, TX 00001", value: 1500,
      sold: { price: 1500, tier: "best", tierLabel: "Best", type: "interior", labor: 400, hours: 13.3, products: "ZZTEST Emerald" }, scope: "From Estimate Guru estimate: Interior package, Best tier (sold)." },
    expect: { linkedId: "zztest-hcp-02", keepsValue: 1600, keepsOffersPay: 900, noJob: "pg-zztestest02-zztestpk02" } }
];

/* ---------- Sales Guru ---------- */
const sales = {
  territories: [["75034", "frisco"], ["75036", "frisco"], ["76182", "dfw"], ["75039", "dfw"], ["74066", "outside"], ["75999", "open"], ["", "unknown"]],
  estStatus: [["Approved", "won"], ["Signed", "won"], ["Declined", "lost"], ["Expired", "lost"], ["Sent", "open"], ["", "open"]],
  categories: [["Kitchen cabinet refinish", "Cabinets"], ["Popcorn ceiling removal", "Ceilings"], ["Exterior repaint", "Exterior"], ["Fence stain", "Stain & wood"]],
  csv: "Estimate #,Customer,Status,Total,Sent\nZZTEST-1001,\"ZZTEST-LEAD-01, Comma Name\",Approved,\"$4,250.00\",2026-12-01\nZZTEST-1002,ZZTEST-LEAD-02,Declined,1800,2026-12-02\n",
  csvExpect: { rows: 3, cols: 5, quotedCell: "ZZTEST-LEAD-01, Comma Name", map: ["number", "customer", "status", "amount"] }
};

/* ---------- Budget Guru ---------- */
const budget = {
  cashDocs: [
    { name: "bank balance wins", doc: { cash: { balance: 77869.07, asOf: "2026-12-04", source: "manual" }, book: { balance: 95604.31 } }, expectBank: 77869.07, expectBook: 95604.31 },
    { name: "QuickBooks-only cash is not bank cash", doc: { cash: { balance: 95604.31, source: "quickbooks" } }, expectBank: null }
  ]
};

/* ---------- Estimate Guru room transfer (interior -> popcorn) ---------- */
const roomTransfer = { rooms: [["ZZTEST Living", 18, 16], ["ZZTEST Kitchen", 14, 12], ["ZZTEST Bed A", 16, 14]], send: ["ZZTEST Living", "ZZTEST Bed A"], expectSqft: 18 * 16 + 16 * 14 };

const out = {
  name: "ZZTEST permanent test data set",
  convention: "Every record is fictitious. Names start with ZZTEST-<AREA>-<NN>; ids start with zztest- (or ZZTEST- for fixture ids). Phones (000) 000-00NN, addresses '<n> ZZTEST Way, Testville, TX 00001', emails zztestNN@example.com. Search 'ZZTEST' or 'zztest' to find or clean up anything a test created.",
  builtAt: new Date().toISOString(),
  engine: { from: "apps/estimate-guru/index.html", note: "golden values computed with this engine; rebuild after an intended pricing change" },
  references: {
    bidSheet: { source: "PCFW Frisco Master Copy bid sheet (archive/paint-guru-bid-sheet-review.md)", gp: { basic: 0.56, better: 0.59, best: 0.62 },
      interior: { walls: [140, 182], ceilings: [140, 182], base: [75, 97], crown: [75, 97], doors: [40, 75], frames: [30, 150], windows: [30, 150], primerAt: "first" },
      cabinetsHrs: { doors_small: 1.74, doors_medium: 1.99, doors_large: 2.33, drawers_small: 0.69, drawers_medium: 0.95, glass_doors: 2.14, shelves: 1.09 },
      popcorn: { removal: 30, skim: 60 }, exterior: { siding: [130, 450] } },
    ow: { source: "OW tables (claude/ow-interior-rates.md), textured walls/ceilings, standard trim", gp: { basic: 0.55, better: 0.60, best: 0.65 },
      interior: { walls: [140, 365], ceilings: [140, 365], base: [75, 195], crown: [75, 195], doors: [22, 38], frames: [22, 38], windows: [22, 38], primerAt: "second" },
      cabinetsPerHr: { doors_small: [1.48, 1.76], doors_medium: [1.16, 1.48], doors_large: [0.93, 1.2], drawers_small: [2.03, 2.96], drawers_medium: [1.76, 2.03], shelves: [1.48, 1.76], glass_doors: [1.16, 1.48] },
      exterior: { siding: [130, 450] } },
    tolerance: { price: 0.10, hours: 0.15 }
  },
  estimates, owRefs, opsJobs, partners, soldPayloads, sales, budget, roomTransfer
};
const dest = path.resolve(__dirname, "../fixtures/zztest-dataset.json");
fs.writeFileSync(dest, JSON.stringify(out, null, 1));
console.log("wrote", dest);
[...estimates, ...owRefs].forEach(c => console.log(c.id.padEnd(16), JSON.stringify(c.golden)));
