/* Paint Corps Frisco estimator — logic mined from the PCFW bid sheet, with Ray's fixes (Oct 2026).
   Pure functions, no DOM. All rates live in EST_CONFIG. */
var EST_CONFIG = {
  version: '2026-10-21',
  subRate: 30,            // $/hr industry partner (sub) pay
  taxRate: 0.09,          // material tax
  materialMarkup: 1.15,   // markup on taxed material
  feeFactor: 1.03,        // applied after the GP division (every tab)
  colorConsult: 300,      // added when color consult = yes (exterior, interior, cabinets)
  // Ray, 2026-11-25: on jobs priced below the project minimum, sub labor is never less than $300 (8 hrs or less) or $500 (over 8 hrs)
  subLaborFloor: { hours: 8, upTo: 300, over: 500 },
  quartRatio: 0.575,      // quart price ÷ gallon price when the SW list has no quart price (9.10.26 list: Emerald Urethane Sat 36.74/64.44, Duration Home 24.30/41.95)
  gp: {
    // Ray, 2026-11-23: global tier margins 55 / 60 / 63
    exterior: { basic: 0.55, better: 0.60, best: 0.63, min: 1000 },
    interior: { basic: 0.55, better: 0.60, best: 0.63, min: 1500 },
    cabinets: { basic: 0.55, better: 0.60, best: 0.63, min: 2800 },
    epoxy:    { basic: 0.50, better: 0.50, best: 0.50, min: 2000 },
    popcornRemoval: 0.55, popcornMin: 500,
    repairs: 0.50, repairsMin: 900,
    limewash: 0.56, limewashMin: 1500,
    fence: 0.56   // fence section inside Exterior: one price, added the same to Basic/Better/Best
  },
  // store price per unit (before 9% tax and 15% markup). price = 1-gal price; price5 = per-gallon price in 5-gal pails.
  // Gallon orders split like the order list: 6 gal = one 5-gal pail at price5 + one gallon at price.
  // SW prices from the Paint Corps National Price List (9.10.26).
  products: {
    ext_basic:   { name: 'Latitude (Satin)', price: 55.51, price5: 52.04 },
    ext_better:  { name: 'Duration (Satin)', price: 45.41, price5: 45.41 },
    ext_best:    { name: 'Emerald Rain Refresh (Satin)', price: 58.26, price5: 58.26 },
    loxon_cond:  { name: 'LOXON Conditioner', price: 26.62, price5: 24.30 },
    heavyshield: { name: 'H&C HeavyShield (Gloss)', price: 55.29 },
    superdeck:   { name: 'SuperDeck Solid Color Stain (WB)', price: 38.98, price5: 38.98 },
    sd_transparent: { name: 'SuperDeck Oil Transparent Stain', price: 40.85, price5: 40.85 },
    sd_semi:     { name: 'SuperDeck Oil Semi-Transparent Stain', price: 40.85, price5: 38.54 },
    gel_stain:   { name: 'MinWax Gel Stain', price: 19.59 },
    helmsman:    { name: 'Helmsman Urethane (Satin)', price: 48.29 },
    cab_clear:   { name: 'SW Wood Classics Waterborne Polyurethane (Satin)', price: 64.99 },   // Dec 2026 draft price — confirm on the PC price list
    dtm:         { name: 'Pro Industrial DTM Acrylic', price: 51.88, price5: 51.88 },
    door_basic:  { name: 'Pro Industrial Multi-Surface Acrylic', price: 45.14, price5: 45.14 },   // SW list 9.10.26
    door_better: { name: 'Pro Industrial WB Alkyd Urethane (exterior doors)', price: 53.24, price5: 53.24 },   // SW list 9.10.26
    ase:         { name: 'All Surface Enamel', price: 67.89 },
    emerald_ure: { name: 'Emerald Urethane Trim Enamel (Semi)', price: 64.44, price5: 64.44 },
    kool_seal:   { name: 'Kool Seal (roof)', price: 40.59 },
    ext_primer:  { name: 'A-100 Exterior Latex Primer', price: 36.87, price5: 34.56 },
    int_basic:   { name: 'Cashmere (Eggshell)', price: 39.30, price5: 35.84 },
    int_better:  { name: 'Duration Home (Matte)', price: 41.95, price5: 41.95 },
    int_best:    { name: 'Emerald Interior (Matte)', price: 48.23, price5: 48.23 },
    int_trim:    { name: 'Emerald Urethane Trim Enamel (Semi)', price: 64.44, price5: 64.44 },
    promar_ceil: { name: 'ProMar Ceiling (Flat)', price: 26.62, price5: 24.30 },
    int_primer:  { name: 'ProMar 200 Zero VOC Primer', price: 24.07, price5: 21.76 },
    cab_basic:   { name: 'Emerald Urethane Trim Enamel (Satin)', price: 63.44, price5: 63.44 },
    cab_better:  { name: 'Pro Industrial WB Alkyd Urethane', price: 53.24, price5: 53.24 },
    cab_best:    { name: 'Gallery Cabinet Series (20 Gloss)', price: 94.49 },
    // Ray, Dec 11 2026: Extreme Bond replaces STIX as the cabinet primer in every option. Draft price = SW online sale price
    // ($90.49 list, $63.34 at 30% off) - confirm on the Paint Corps price list.
    extreme_bond: { name: 'SW Extreme Bond Primer', price: 63.34 },
    // Sealant by tier, mirroring the Housecall Pro packages (Ray, Dec 4 2026): Basic 950A, Better PowerHouse, Best SherMax.
    // Per 10.1 oz tube. SherMax is a draft at the top of SW's online list range ($5.69-13.49) - confirm on the PC price list.
    seal_basic:  { name: 'SW 950A Siliconized Acrylic Caulk (10.1 oz)', price: 5.49 },
    seal_better: { name: 'SW PowerHouse Siliconized Sealant (10.1 oz)', price: 11.99 },
    seal_best:   { name: 'SW SherMax Urethanized Elastomeric Sealant (10.1 oz)', price: 13.49 },
    pva_5g:      { name: 'PVA Drywall Primer (5 gal)', price: 90.95 },
    compound_5g: { name: 'All Purpose Joint Compound (5 gal)', price: 21.23 },
    limewash:    { name: 'Meoded Lime Wash (gal, retail — confirm contractor price)', price: 93.00 },
    limewash_base: { name: 'Meoded Lime Wash Base Coat (gal, retail — confirm)', price: 84.00 }
  },
  // Sundries: consumables we supply (subs bring their own tools & equipment). Store price per unit, billed like paint
  // (× (1 + tax) × markup). Estimate Guru draft prices & usage rates — refine in Controls.
  sundries: {
    items: {
      masking_tape:   { name: 'Masking tape 1.88″ × 60 yd', unit: 'roll', price: 7.98 },
      masking_paper:  { name: 'Masking paper 12″ × 180 ft', unit: 'roll', price: 12.98 },
      plastic:        { name: 'Plastic sheeting 9 × 400 ft (0.31 mil)', unit: 'roll', price: 24.98 },
      caulk:          { name: 'SW 950A siliconized acrylic caulk (10.1 oz)', unit: 'tube', price: 5.49 },
      sealant:        { name: 'Exterior sealant — SW PowerHouse (10.1 oz)', unit: 'tube', price: 11.99 },
      spackle:        { name: 'Lightweight spackle (qt)', unit: 'qt', price: 11.98 },
      wood_filler:    { name: 'Wood filler (qt)', unit: 'qt', price: 14.98 },
      sandpaper:      { name: 'Sanding sponges / sandpaper (pack)', unit: 'pack', price: 9.98 },
      rags:           { name: 'Rags & tack cloths', unit: 'box', price: 14.98 },
      joint_compound: { name: 'All purpose joint compound (4.5 gal pail)', unit: 'pail', price: 21.23 },
      drywall_tape:   { name: 'Paper drywall tape (500 ft)', unit: 'roll', price: 5.98 },
      mesh_patch:     { name: 'Drywall repair patch (6–12″)', unit: 'each', price: 7.98 },
      corner_bead:    { name: 'Corner bead (8 ft)', unit: 'each', price: 4.98 },
      drywall_sheet:  { name: 'Drywall ½″ 4 × 8 sheet', unit: 'sheet', price: 15.98 },
      screws:         { name: 'Drywall screws (1 lb)', unit: 'box', price: 8.98 },
      texture:        { name: 'Spray texture mix (40 lb bag)', unit: 'bag', price: 22.98 }
    },
    // usage: units of each item per driver. Drivers: per_job, per_room, per_1000_sqft (painted area), per_100_lf_trim,
    // per_door, per_window, per_100_lf (fence length), per_10_pieces (cabinets)
    rules: {
      interior: { masking_tape: { per_room: 1 }, masking_paper: { per_room: 0.5 }, plastic: { per_room: 0.25 }, sealant_tier: { per_100_lf_trim: 2, per_door: 0.25, per_window: 0.15 },
                  spackle: { per_room: 0.15 }, sandpaper: { per_room: 0.5 }, rags: { per_job: 1 } },
      exterior: { masking_tape: { per_1000_sqft: 2, per_window: 0.1 }, masking_paper: { per_1000_sqft: 1, per_window: 0.1 }, plastic: { per_1000_sqft: 0.5 },
                  sealant_tier: { per_1000_sqft: 4, per_window: 0.5, per_door: 0.5 }, sandpaper: { per_job: 1 }, rags: { per_job: 1 } },
      fence:    { plastic: { per_100_lf: 0.25 }, masking_tape: { per_100_lf: 0.5 }, rags: { per_job: 1 } },
      doors:    { masking_tape: { per_door: 0.25 } },   // doors-only jobs (house jobs already buy sundries); garage door counts as 2 doors
      cabinets: { masking_tape: { per_10_pieces: 1, per_job: 2 }, masking_paper: { per_job: 2 }, plastic: { per_job: 1 }, wood_filler: { per_job: 0.5 },
                  caulk: { per_job: 2 }, sandpaper: { per_10_pieces: 1 }, rags: { per_job: 1 } },
      popcorn:  { plastic: { per_1000_sqft: 1.5 }, masking_tape: { per_1000_sqft: 3 }, sandpaper: { per_1000_sqft: 1 }, rags: { per_job: 1 } }
    },
    status: 'Estimate Guru draft prices and usage rates — confirm with your store'
  },
  exterior: {
    tiers: { basic: 'ext_basic', better: 'ext_better', best: 'ext_best' },
    // p1/p2 = sq ft per hour (1st/2nd coat), s1/s2 = sq ft per gallon (1st/2nd coat)
    surfaces: {
      siding:     { label: 'Siding', unit: 'sq ft (length × height)', p1: 130, p2: 450, s1: 215, s2: 390, mult: 'absorb', def: 'moderate' },
      fascia_soffit: { label: 'Fascia/Soffit', unit: 'sq ft (length × soffit width)', p1: 65, p2: 220, s1: 260, s2: 455, mult: 'soffit', def: 'smooth' },
      trim:       { label: 'Hand-painted trim', unit: 'linear ft', p1: 25, p2: 60, s1: 358, s2: 455, mult: 'absorb', def: 'moderate' },
      windows:    { label: 'Trimmed windows', unit: 'count (×4 ft each)', factor: 4, p1: 40, p2: 75, s1: 215, s2: 325, mult: 'absorb', def: 'moderate' },
      doors:      { label: 'Sprayed doors', unit: 'count (×20 sq ft each)', factor: 20, p1: 30, p2: 150, s1: 59, s2: 59, mult: 'door', def: 'regular', products: { basic: 'ext_basic', better: 'ase', best: 'emerald_ure' } },
      shutters:   { label: 'Shutters', unit: 'count (×7 sq ft each)', factor: 7, p1: 80, p2: 100, s1: 350, s2: 350, mult: 'absorb', def: 'moderate' },
      floor:      { label: 'Floor surface (porch/deck)', unit: 'sq ft (width × length)', p1: 125, p2: 250, s1: 260, s2: 358, mult: 'floor', def: 'wood_decking', product: 'floor' },
      ceiling:    { label: 'Exterior ceiling (porch/patio)', unit: 'sq ft (width × length)', p1: 165, p2: 200, s1: 455, s2: 455, mult: 'ceiling', def: 'moderate', product: 'ceiling' },
      columns:    { label: 'Columns', unit: 'sq ft (height × width)', p1: 90, p2: 120, s1: 358, s2: 455, mult: 'absorb', def: 'nonporous' },
      railings:   { label: 'Railings', unit: 'sq ft (height × length; both sides counted automatically)', factor: 2, p1: 75, p2: 125, s1: 350, s2: 400, mult: 'rail', def: 'nonporous', products: { basic: 'dtm', better: 'dtm', best: 'dtm' } },
      corbels:    { label: 'Hand-painted corbels', unit: 'count', p1: 5, p2: 10, s1: 275, s2: 350, mult: 'absorb', def: 'moderate' },
      extra_siding: { label: 'Extra siding', unit: 'sq ft (length × height)', p1: 100, p2: 450, s1: 215, s2: 390, mult: 'absorb', def: 'moderate' },
      pergola:    { label: 'Awning / pergola', unit: 'sq ft (length × width of the top)', factor: 2, p1: 90, p2: 120, s1: 358, s2: 455, mult: 'absorb', def: 'moderate' },  // Estimate Guru draft: PG column rates, top area × 2 for beams/rafters (not in OW or the quote sheet)
      roof:       { label: 'Roof coating', unit: 'sq ft (length × width)', p1: 90, p2: 150, s1: 175, s2: 225, mult: 'roof', def: 'tile', products: { basic: 'kool_seal', better: 'kool_seal', best: 'kool_seal' } }
    },
    masonrySealer: { p1: 100, p2: 300, s1: 1200, s2: 1200, mult: 'sealer', def: 'moderate', product: 'loxon_cond' },
    // Exterior doors & garage doors (Ray, 2026-11-25): measured W × H, priced at the exterior tier GP, never toward the project minimum.
    // p = sq ft per hour (1st / later coats), s = sq ft per gallon. Sources noted per line.
    doorItems: {
      entry:  { label: 'Exterior door', p1: 30, p2: 150, s1: 250, s2: 250, products: { basic: 'door_basic', better: 'door_better', best: 'emerald_ure' } },  // PG sprayed-door speeds (= OW regular door); products v54: all on the SW 9.10.26 list, cheapest → best ($45.14 / $53.24 / $64.44); spread 250 (Ray, v53 — PG/OW 59 overbought paint)
      garage: { label: 'Garage door', p1: 30, p2: 150, s1: 300, s2: 300, products: 'tiers' },  // PG door speeds; spread 300 (Ray, v53; neither tool has garage doors — draft)
      stain:  { p1: 21, p2: 108, s1: 232, s2: 232, stain: 'gel_stain', clear: 'helmsman' },    // OW stained door; PG gel stain + Helmsman system: 1 stain coat + N clear coats
      frame:  { p1: 25, p2: 60, s1: 358, s2: 455 },   // PG hand-painted trim, per linear ft; frame = 2 × height + width
      material: { wood: 1, fiberglass: 0.8, steel: 0.8, aluminum: 0.8, composite: 0.8 }   // labor × (PG surface multipliers: moderate 1, non-porous 0.8)
    },
    primer: { spread: 300, product: 'ext_primer' },
    fence: { // Estimate Guru draft rates (not on the PCFW sheet) — refine in Controls
      // finishes: speeds sq ft/hr (p1 1st coat, p2 later coats), coverage sq ft/gal (s1, s2), default coats
      transparent: { product: 'sd_transparent', coats: 1, p1: 450, p2: 600, s1: 150, s2: 250 },  // spray only, no back-brush
      semi:        { product: 'sd_semi', coats: 1, p1: 450, p2: 600, s1: 175, s2: 275 },         // spray only, no back-brush
      solid:       { product: 'superdeck', coats: 2, p1: 200, p2: 300, s1: 150, s2: 250 },      // spray + back-brush
      paint:       { product: 'ext_basic', coats: 2, p1: 180, p2: 280, s1: 250, s2: 350 },
      style: { privacy: 1, picket: 0.9, board_on_board: 1.15, shadowbox: 1.15 },   // area multiplier (edges and overlaps)
      condition: { new_smooth: 1, weathered: 1.25, rough_or_failing: 1.5 },        // labor and material multiplier
      washRate: 500,        // sq ft per hour to pressure wash
      gateHrs: 0.75,        // per gate (hinges, latches, both faces)
      fixedHrs: 2,          // landscaping protection, masking, setup and cleanup
      status: 'Estimate Guru draft rates — not field-timed'
    },   // per-surface primer coats: speed = that surface's 1st-coat speed (Estimate Guru addition)
    multipliers: {
      absorb:  { nonporous: 0.8, moderate: 1, high: 1.5 },
      soffit:  { smooth: 1, rough: 1.4, extremely_rough: 1.6, soffit_only: 2 },
      door:    { regular: 1, stained: 4, restore: 12 },
      floor:   { concrete: 1, wood_decking: 0.8 },
      ceiling: { nonporous: 0.8, moderate: 1, high: 1.5 },
      rail:    { nonporous: 0.8, painted_wood: 1, unpainted_wood: 1.5 },
      roof:    { metal: 2, tile: 2, tpo: 2 },
      sealer:  { nonporous: 0.8, moderate: 1 }
    },
    prep: { // fixed hours
      pressure_wash:   { none: 0, small: 2, medium: 4, large: 6, xl: 8 },
      surface_cleaning:{ none: 0, small: 2, medium: 4, large: 6, extensive: 16 },
      crack_fill:      { none: 0, light: 2, moderate: 4, heavy: 6, severe: 8 },
      scraping:        { none: 0, light: 2, moderate: 4, heavy: 12, severe: 20 },
      stucco_repair:   { none: 0, small: 2, large: 'partner' },
      wood_rot:        { none: 0, small: 4, large: 'partner' },
      drywall_repair:  { none: 0, small: 2, large: 'partner' },
      hard_to_reach:   { none: 0, light: 2, moderate: 4, heavy: 6, extreme: 'manager' }
    }
  },
  interior: {
    tiers: { basic: 'int_basic', better: 'int_better', best: 'int_best' },
    rates: {
      walls:   { p1: 140, p2: 182, s1: 396, s2: 485 },
      ceilings:{ p1: 140, p2: 182, s1: 350, s2: 400 },
      base:    { p1: 50, p2: 65, s1: 525, s2: 525 },
      doors:   { p1: 40, p2: 75, s1: 525, s2: 525 },
      frames:  { p1: 30, p2: 150, s1: 525, s2: 525 },
      windows: { p1: 30, p2: 150, s1: 525, s2: 525 },   // Estimate Guru draft: same speeds as door frames
      crown:   { p1: 50, p2: 65, s1: 525, s2: 525 },
      railings:{ p1: 24, p2: 48, s1: 525, s2: 525 },
      wainscoting: { p1: 65, p2: 120, s1: 450, s2: 550 },
      wallpaper_removal: 25,     // sq ft/hr to strip
      wallpaper_coat: { p: 200, s: 350 } // per paint coat after removal
    },
    trimFactor: 0.67,   // baseboard & crown LF = room perimeter × 0.67
    // room primer coats: own speeds (sq ft/hr, same units as rates above), from Ray's OW tool (Nov 2026) — a primer coat goes on
    // about 2.6× faster than a finish 1st coat on walls/ceilings/base/crown and ~1.7× on doors/frames/windows. Spread 350 = ProMar 200 primer TDS.
    primer: { wallRate: 365, ceilingRate: 365, spread: 350, product: 'int_primer',
              rates: { base: 130, crown: 130, doors: 69, frames: 52, windows: 52, wainscoting: 126, railings: 44 } },
    // spray + back-roll walls & ceilings (Estimate Guru draft from industry guidance, Nov 2026): airless spray with a back-roll runs ~1.6× a
    // brush-and-roll crew, uses ~30% more paint (spray loss; rolling transfers 90%+, airless 50–80%), and needs 2–3 h of masking/setup
    // per job plus masking per room. Applies to walls and ceilings (paint + primer); trim stays brushed.
    spray: { speed: 1.6, extraPaint: 0.30, setupHrs: 3, maskHrsPerRoom: 0.5, sundriesPerRoom: { plastic: 0.5, masking_paper: 1, masking_tape: 1 } },
    doorSqft: 40, frameSqft: 18,
    windowFramedSqft: 18, windowUnframedSqft: 8,
    // 2nd-coat speed for walls & ceilings by room type (Ray, Nov 2026; OW uses 365 everywhere): open rooms roll fast once the
    // cut line exists; tight rooms (baths, closets, halls, kitchens…) are mostly cut-in. Auto: floor area under tightUnderSqft,
    // or a tight-sounding room name, counts as tight; each room can be set Open / Tight by hand.
    secondCoat: { open: 365, tight: 275, tightUnderSqft: 100 },   // Estimate Guru draft: framed = casing + stool + apron; unframed = drywall returns + sill
    multipliers: {
      walls:   { smooth: 0.9, textured: 1, rough: 1.1 },
      ceilings:{ smooth: 1.1, textured: 1, ceilings_only: 1.5 },
      trim:    { standard: 1, stained: 2 },
      railings:{ nonporous: 1, painted_wood: 0.9, unpainted_wood: 1.3 },
      wainscoting: { standard: 1, multi_color: 1.3, stained: 2 },
      wallpaper: { standard: 0.8, texture: 1 }
    },
    prep: {
      staircase:     { none: 0, small: 1, medium: 2, large: 3, xl: 4 },
      caulking:      { none: 0, light: 0.5, moderate: 1, heavy: 2, severe: 4 },
      sanding:       { none: 0, small: 1, moderate: 2, heavy: 4, extensive: 'additional' },
      wood_repair:   { none: 0, small: 1, large: 'partner' },
      hard_to_reach: { none: 0, light: 1, moderate: 2, heavy: 4, extreme: 'manager' }
    },
    drywallRepair: { nail_pops: 0.1, hole_2_12: 3, hole_12_24: 5, crack_2_12: 5, corner_bead_1_8ft: 5, water_damage_2_12: 4 },
    drywallReplace: { partial_sheet: 6, full_sheet: 8, ceiling_sheet: 10 },
    drywallTexture: { smooth_level4: 0.0416, knockdown: 0.0416, orange_peel: 0.0333, skip_trowel: 0.05 }, // hrs per sq ft
    // Estimate Guru additions (drafts): materials per repair / sheet (sundry units each), spot primer, texture material
    drywallMaterials: {
      nail_pops:         { joint_compound: 0.005, screws: 0.02 },
      hole_2_12:         { joint_compound: 0.03, mesh_patch: 1 },
      hole_12_24:        { joint_compound: 0.06, drywall_sheet: 0.25, drywall_tape: 0.02, screws: 0.05 },
      crack_2_12:        { joint_compound: 0.04, drywall_tape: 0.03 },
      corner_bead_1_8ft: { joint_compound: 0.06, corner_bead: 1 },
      water_damage_2_12: { joint_compound: 0.05, drywall_sheet: 0.25, drywall_tape: 0.02, screws: 0.05 },
      partial_sheet:     { joint_compound: 0.1, drywall_sheet: 0.5, drywall_tape: 0.05, screws: 0.1 },
      full_sheet:        { joint_compound: 0.15, drywall_sheet: 1, drywall_tape: 0.1, screws: 0.15 },
      ceiling_sheet:     { joint_compound: 0.15, drywall_sheet: 1, drywall_tape: 0.1, screws: 0.2 }
    },
    drywallSpotPrimer: { sqft: { nail_pops: 1, hole_2_12: 4, hole_12_24: 9, crack_2_12: 4, corner_bead_1_8ft: 8, water_damage_2_12: 6, partial_sheet: 20, full_sheet: 32, ceiling_sheet: 32 },
                         spotRate: 60, minHrs: 0.5 },   // sq ft primed per repair/sheet; spot-priming speed incl. moving between patches
    drywallTextureMaterial: { smooth_level4: { joint_compound: 250 }, knockdown: { texture: 350 }, orange_peel: { texture: 450 }, skip_trowel: { joint_compound: 200 } }, // sq ft per unit
    // Estimate Guru models (drafts, not from PCFW)
    plantationShutters: { hrsPerPanel: null, galPerPanel: null, product: 'int_trim', note: 'PLACEHOLDER — pricing not set yet' },
    skim: { scuffRate: 300, primeRate: 400, primeSpread: 400,
            smooth: { coats: 2, applyRate: 125, sands: [250, 200], compoundPerSf: 0.12 },
            textured: { coats: 3, applyRate: 100, sands: [150, 150], compoundPerSf: 0.18 },
            fixedHrs: 2, status: 'draft model (Estimate Guru), rates not field-timed' }
  },
  limewash: { // Meoded system — model built with Estimate Guru (Oct 2026); refine in Controls
    baseCoats: 2, washCoats: 2,
    baseSpread: 200, washSpread: 200,   // sq ft per gallon, per coat
    waste: 1.10,
    baseRate: 150, washRate: 60,        // sq ft per hour, per coat (base rolled, lime wash box-brushed)
    fixedHrs: 9,                        // setup, sample patch, cleanup, extra trips for dry time
    cushionPct: 0.30,                   // rework & crew inefficiency on top of application + fixed hours
    primerRate: 400, primerSpread: 350,  // optional multi-purpose primer before the base coat (glossy / patched walls)
    sundries: 150,                      // tint, brushes, plastic, tape
    access: {
      scaffold: { rentalPerWeek: 350, delivery: 200, floorProtection: 100, setupHrs: 8, laborPct: 0 },
      lift:     { rentalPerWeek: 600, delivery: 200, floorProtection: 100, setupHrs: 2, laborPct: 0.25 }
    },
    status: 'Estimate Guru model (from the 486 sq ft feature-wall quote) — not field-timed yet'
  },
  cabinets: {
    tiers: { basic: 'cab_basic', better: 'cab_better', best: 'cab_best' },
    primer: 'extreme_bond',
    // Ray, 2026-11-23: hours per piece from the PCFW quote sheet (≈ OW: 20 large doors = 46.6 h vs OW 45 h);
    // paint from OW's spreads: sqftCoat = painted area per coat (both sides), coats of primer / finish, spread sq ft/gal.
    coats: { primer: 2, finish: 2 },
    spread: { primer: 225, finish: 250 },
    pieces: {
      doors_small:    { hrs: 1.74, sqftCoat: 6.25 },
      doors_medium:   { hrs: 1.99, sqftCoat: 7.25 },
      doors_large:    { hrs: 2.33, sqftCoat: 8.75 },
      drawers_small:  { hrs: 0.69, sqftCoat: 7.25 },
      drawers_medium: { hrs: 0.95, sqftCoat: 8.75 },
      glass_doors:    { hrs: 2.14, sqftCoat: 7.25 },
      shelves:        { hrs: 1.09, sqftCoat: 7.25 }
    },
    // spray the inside of the cabinet boxes (switch on the package): OW adds 15% labor and 5% materials
    boxInteriors: { laborPct: 0.15, materialPct: 0.05 },
    // Dec 2026: stained cabinet groups — gel stain + clear coats over the same sq ft per piece. Spreads and labor are
    // starting points (labor same as paint) for Ray to tune in Controls.
    stain: { stainCoats: 1, clearCoats: 2, spreadStain: 300, spreadClear: 350, laborMult: 1, stain: 'gel_stain', clear: 'cab_clear' },
    fillHoleHrs: 0.15, hardwareHrs: 0.12
  },
  popcorn: {
    // Ray, 2026-11-25: the repaint after removal is priced exactly like a normal interior ceiling —
    // interior ceiling speeds, coverage, ProMar Ceiling, interior GP; no volume / asbestos / painted factors on it. PVA primer stays (fresh mud).
    removalRate: 30, skimRate: 60, finishCoats: 2,
    skimSpread: 200, primeSpread: 500, // sq ft per gallon (skim compound, PVA primer)
    asbestosMult: 1.5, paintedMult: 1.5,
    volume: [[1000, 1], [Infinity, 0.85]],   // removal only (Ray, 2026-11-25: over 1,500 sf was 0.65)
    cleaningCost: 180
  },
  epoxy: {
    partnerRates: { flake: [[1000, 4.50], [Infinity, 3.80]], solid: [[1000, 4.50], [Infinity, 3.80]] },
    crack_fill: { none: 0, light: 2, moderate: 4, heavy: 6, severe: 10 },
    move_out:   { none: 0, light: 2, moderate: 4, heavy: 6, severe: 'custom' },
    stemWallPct: 0.10,       // of partner floor cost — see note
    demo: { none: 0, light_grind: 250 /* sq ft per hr, draft */, heavy_removal: 'partner' }
  },
  repairs: {
    stucco: [[200, 8.55], [Infinity, 6.48]],
    wood:   { plank: 8.78, panel: 7.04, fascia: 4.75, soffit: 4.05, trim: 4.75 },
    hardie: { plank: 7.95, panel: 6.37, fascia: 4.30, soffit: 3.67, trim: 4.30 },
    windowSill: 350, chimneyCap: 900, above10Pct: 0.20
  }
};

(function(root){
  var C = EST_CONFIG;
  // default supplier per product / sundry: Sherwin-Williams when SW carries it, Home Depot otherwise (editable in Controls)
  (function(){
    var HDP = ['gel_stain', 'kool_seal', 'limewash', 'limewash_base', 'compound_5g'];
    var HDS = ['joint_compound', 'drywall_tape', 'mesh_patch', 'corner_bead', 'drywall_sheet', 'screws', 'texture'];
    Object.keys(C.products).forEach(function(k){ if (C.products[k].supplier == null) C.products[k].supplier = HDP.indexOf(k) >= 0 ? 'Home Depot' : 'Sherwin-Williams'; });
    Object.keys(C.sundries.items).forEach(function(k){ if (C.sundries.items[k].supplier == null) C.sundries.items[k].supplier = HDS.indexOf(k) >= 0 ? 'Home Depot' : 'Sherwin-Williams'; });
  })();
  var TIERS = ['basic', 'better', 'best'];

  function xround(x, d){ var m = Math.pow(10, d || 0); return Math.sign(x) * Math.round(Math.abs(x) * m + 1e-9) / m; }
  function sheetGal(x){ return x > 0 ? xround(x + 0.49, 0) : 0; } // sheet's ROUND(x+0.49)
  function ceil(x){ return x > 0 ? Math.ceil(x - 1e-9) : 0; }
  function num(v){ var n = Number(v); return isFinite(n) && n > 0 ? n : 0; }
  function matPrice(key){ var p = C.products[key]; return p.price * (1 + C.taxRate) * C.materialMarkup; }
  // store cost of `gal` gallons of a product: whole 5-gal pails at price5, the rest at the 1-gal price
  // sub labor floor for small jobs: extra $ needed to bring labor up to the floor (0 when not needed)
  function laborFloorExtra(laborCost){
    var F = C.subLaborFloor; if (!F || !(laborCost > 0)) return 0;
    var hrs = laborCost / C.subRate, floor = hrs <= num(F.hours) ? num(F.upTo) : num(F.over);
    return Math.max(0, floor - laborCost);
  }
  function packCost(key, gal){
    var p = C.products[key]; if (!p) return 0; gal = num(gal);
    var p5 = Number(p.price5);
    var whole = Math.floor(gal + 1e-9), qts = Math.round((gal - whole) * 4); // a fractional order = quarts
    var qtCost = qts ? qts * (Number(p.priceQt) > 0 ? Number(p.priceQt) : p.price * (C.quartRatio || 0.575)) : 0;
    if (!(p5 > 0) || whole < 5) return whole * p.price + qtCost;
    var fives = Math.floor(whole / 5);
    return fives * 5 * p5 + (whole - fives * 5) * p.price + qtCost;
  }
  function packBilled(key, gal){ return packCost(key, gal) * (1 + C.taxRate) * C.materialMarkup; }
  function money(x){ return Math.round(x * 100) / 100; }
  // extra labor: additional_hours plus labor_items [{desc, hours} or {desc, amount}] — a $ amount converts to hours at the sub rate
  function extraHrs(inp){ var hh = num(inp.additional_hours); (inp.labor_items || []).forEach(function(x){ if (x) hh += num(x.hours) + num(x.amount) / C.subRate; }); return Math.round(hh * 100) / 100; }

  // area: number | {sqft} | {length,height|width} | [ {...}, ... ]
  function area(v){
    if (v == null) return 0;
    if (typeof v === 'number' || typeof v === 'string') return num(v);
    if (Array.isArray(v)) return v.reduce(function(s, a){ return s + area(a); }, 0);
    if (typeof v === 'object') {
      if (v.sqft != null) return num(v.sqft);
      if (v.count != null) return num(v.count);
      var dims = [v.length, v.l, v.height, v.h, v.width, v.w].map(num).filter(function(x){ return x > 0; });
      return dims.length >= 2 ? dims[0] * dims[1] : 0;
    }
    return 0;
  }
  function pick(table, key, def, warnings, label){
    if (key == null || key === '') key = def;
    key = String(key).toLowerCase().replace(/[\s-]+/g, '_');
    if (!(key in table)) { warnings.push(label + ': unknown option "' + key + '", used "' + def + '"'); key = def; }
    return { key: key, val: table[key] };
  }
  function coatsOf(v, def){ var n = v == null ? def : Math.round(Number(v)); return n === 0 ? 0 : (n >= 2 ? 2 : 1); }

  function priceTiers(labor, matByTier, gpTable, opts){
    opts = opts || {};
    var out = {};
    // small job = any option prices below the project minimum before the minimum applies → sub labor floor on every option (same labor in each)
    var fl0 = opts.flat || null, ao0 = opts.addOn || null;
    var smallJob = TIERS.some(function(t){
      var oc = labor + matByTier[t], ac = ao0 ? ao0.labor + ao0.mat[t] : 0;
      return (oc > 0 ? oc / (1 - gpTable[t]) * C.feeFactor : 0) + (fl0 ? fl0.price : 0) + (ac > 0 ? ac / (1 - gpTable[t]) * C.feeFactor : 0) < gpTable.min;
    });
    var floorAll = smallJob ? laborFloorExtra(labor + (ao0 ? ao0.labor : 0) + (fl0 ? fl0.labor : 0)) : 0;
    TIERS.forEach(function(t){
      var flat = opts.flat || null, ao = opts.addOn || null;
      var aoCost = ao ? ao.labor + ao.mat[t] : 0, aoPrice = aoCost > 0 ? aoCost / (1 - gpTable[t]) * C.feeFactor : 0; // add-on: tier GP, never toward the minimum
      var cost = labor + matByTier[t] + (flat ? flat.cost : 0) + aoCost;
      var ownCost = labor + matByTier[t];
      var raw = (ownCost > 0 ? ownCost / (1 - gpTable[t]) * C.feeFactor : 0) + (flat ? flat.price : 0);
      // small job (below the project minimum before the minimum is applied): sub labor floor
      var floorX = floorAll;
      {
        if (floorX) {
          if (ownCost > 0 || !(aoCost > 0)) { ownCost += floorX; raw = ownCost / (1 - gpTable[t]) * C.feeFactor + (flat ? flat.price : 0); }
          else { aoCost += floorX; aoPrice = aoCost / (1 - gpTable[t]) * C.feeFactor; }
          cost += floorX;
        }
      }
      var minHit = !opts.noMin && raw < gpTable.min && !(raw === 0 && aoCost > 0);
      var base = (minHit ? gpTable.min : raw) + aoPrice;
      var consult = opts.consult ? C.colorConsult : 0;
      var partner = num(opts.partner);
      var price = base + consult + partner;
      out[t] = { price: money(price), cost: money(cost), labor: money(labor + (flat ? flat.labor : 0) + (ao ? ao.labor : 0) + floorX), labor_floor: money(floorX), materials: money(matByTier[t] + (flat ? flat.materials : 0) + (ao ? ao.mat[t] : 0)), flat_price: flat ? money(flat.price) : 0, addon_price: ao ? money(aoPrice) : 0, addon_cost: ao ? money(aoCost) : 0,
        gp_target: gpTable[t], min_applied: minHit, color_consult: consult, partner_passthrough: partner,
        actual_gp: price > 0 ? Math.round((1 - (cost + partner) / price) * 1000) / 10 : 0 };
    });
    return out;
  }

  // ---------- MATERIALS LEDGER ----------
  // Every material that goes into a price is a line here: actual qty (what the job uses) and order qty (what we buy).
  // prod = product key or {basic,better,best}; price = store price per unit when not a product; raw = no tax/markup (allowances).
  function Ledger(){ this.lines = []; this.idx = {}; }
  Ledger.prototype.add = function(key, o){
    var l = this.idx[key];
    if (!l) { l = this.idx[key] = { key: key, cat: o.cat || 'coatings', item: o.item, unit: o.unit || 'gal', actual: 0, order: 0, prod: o.prod, price: o.price, raw: !!o.raw, group: o.group || 'main', roundUp: !!o.roundUp, sup: o.sup || (o.prod ? (C.products[typeof o.prod === 'object' ? o.prod.best : o.prod] || {}).supplier : null) }; this.lines.push(l); }
    l.actual += o.actual || 0; l.order += o.order || 0;
    return l;
  };
  Ledger.prototype.coat = function(prod, actual, order, group, item, color){ // coating by product key or tier map; color = separate cans (Dec 2026)
    if (!order && !actual) return;
    var tiered = typeof prod === 'object', same = tiered && prod.basic === prod.better && prod.better === prod.best;
    if (same) { prod = prod.best; tiered = false; item = null; }
    color = String(color || '').trim();
    var key = 'c:' + (tiered ? 'tier:' + prod.basic + '/' + prod.better + '/' + prod.best : prod) + (group && group !== 'main' ? ':' + group : '') + (color ? '|col:' + color.toLowerCase() : '');
    var nm = item || (tiered ? null : C.products[prod].name);
    if (color) nm = (nm || 'Tier paint') + ' — ' + color;
    var l = this.add(key, { cat: 'coatings', item: nm, prod: prod, actual: actual, order: order, group: group });
    if (color) l.color = color;
  };
  Ledger.prototype.sundry = function(k, qty, group){
    if (k === 'sealant_tier') { if (!(qty > 0)) return; var tp = { basic: 'seal_basic', better: 'seal_better', best: 'seal_best' };
      this.add('s:sealant_tier' + (group && group !== 'main' ? ':' + group : ''), { cat: 'sundries', item: 'Sealant (by tier)', unit: 'tube', prod: tp, actual: qty, roundUp: true, group: group, sk: k, sup: 'Sherwin-Williams' }); return; }
    var S = C.sundries.items[k]; if (!S || !(qty > 0)) return;
    this.add('s:' + k + (group && group !== 'main' ? ':' + group : ''), { cat: 'sundries', item: S.name, unit: S.unit, price: S.price, actual: qty, roundUp: true, group: group, sk: k, sup: S.supplier });
  };
  Ledger.prototype.rules = function(job, drivers, group){
    var R = (C.sundries.rules || {})[job] || {}, self = this;
    Object.keys(R).forEach(function(k){
      var q = 0; Object.keys(R[k]).forEach(function(d){ var rate = num(R[k][d]), dv = d === 'per_job' ? 1 : num(drivers[d.replace(/^per_/, '')]);
        if (rate && dv) q += rate * (/1000/.test(d) ? dv / 1000 : /100_/.test(d) ? dv / 100 : /10_/.test(d) ? dv / 10 : dv); });
      self.sundry(k, q, group);
    });
  };
  function quartPrice(k){ var p = C.products[k]; if (!p) return 0; return Number(p.priceQt) > 0 ? Number(p.priceQt) : p.price * (C.quartRatio || 0.575); }
  function storeUnit(l, t){
    if (l.prod) { var k = typeof l.prod === 'object' ? l.prod[t] : l.prod; return C.products[k] ? (l.unit === 'qt' ? quartPrice(k) : C.products[k].price) : 0; }
    return num(l.price);
  }
  function packText(order, unit){
    if (unit !== 'gal') return '';
    var whole = Math.floor(order + 1e-9), qts = Math.round((order - whole) * 4);
    if (whole < 5 && !qts) return '';
    var fives = whole >= 5 ? Math.floor(whole / 5) : 0, ones = whole - fives * 5, parts = [];
    if (fives) parts.push(fives + ' × 5 gal'); if (ones) parts.push(ones + ' × 1 gal'); if (qts) parts.push(qts + ' × 1 qt');
    return parts.join(' + ');
  }
  // apply rep edits, then cost every line. Returns cost(tier, group) and output lines.
  function finishLedger(L, inp){
    var ov = (inp && inp.materials_override) || {};
    (inp && inp.materials_extra || []).forEach(function(x, i){
      var q = Number(x && x.qty), pr = Number(x && x.price);
      if (!x || !(q > 0)) return;
      L.add('x:' + i, { cat: x.cat === 'coatings' ? 'coatings' : 'sundries', item: String(x.item || 'Custom item').slice(0, 80), unit: String(x.unit || 'each').slice(0, 12), price: isFinite(pr) && pr > 0 ? pr : 0, actual: q, order: q, group: 'main' }).custom = true;
    });
    L.lines.forEach(function(l){
      if (l.roundUp) l.order = ceil(xround(l.actual, 4));
      l.calcOrder = l.order;
      var o = ov[l.key];
      if (o) {
        if (o.order !== '' && o.order != null && isFinite(Number(o.order)) && Number(o.order) >= 0) { l.order = Number(o.order); l.edited = true; }
        if (o.price !== '' && o.price != null && isFinite(Number(o.price)) && Number(o.price) >= 0) { l.priceOv = Number(o.price); l.edited = true; }
      }
    });
    function unitCost(l, t){ var s = l.priceOv != null ? l.priceOv : storeUnit(l, t); return l.raw ? s : s * (1 + C.taxRate) * C.materialMarkup; }
    // store total for a line: gallon products buy 5-gal pails at the 5-gal price and the remainder by the gallon
    function storeTotal(l, t){
      if (l.priceOv == null && l.prod && l.unit === 'gal') { var k = typeof l.prod === 'object' ? l.prod[t] : l.prod; return packCost(k, l.order); }
      return l.order * (l.priceOv != null ? l.priceOv : storeUnit(l, t));
    }
    function lineCost(l, t){ var s = storeTotal(l, t); return l.raw ? s : s * (1 + C.taxRate) * C.materialMarkup; }
    function avgUnit(l, t){ return l.order > 0 ? storeTotal(l, t) / l.order : (l.priceOv != null ? l.priceOv : storeUnit(l, t)); }
    var noSun = !!(inp && inp.exclude_sundries); // rep switched sundries (tape, plastic, sandpaper, caulk, mud…) out of the price
    function cost(t, group){ return L.lines.reduce(function(a, l){ return a + ((group ? l.group === group : true) && !(noSun && l.cat === 'sundries') ? lineCost(l, t) : 0); }, 0); }
    var out = L.lines.map(function(l){
      var tiered = !!(l.prod && typeof l.prod === 'object') && l.priceOv == null;
      var o = { key: l.key, cat: l.cat, item: l.item, unit: l.unit, actual: xround(l.actual, 2), order: l.order, calc_order: l.calcOrder, group: l.group, edited: !!l.edited, custom: !!l.custom, tiered: tiered, supplier: l.sup || 'Home Depot' };
      if (l.color) o.color = l.color;
      if (tiered) {
        o.item = l.item || 'Tier paint'; o.products = {}; o.unit_price = {}; o.cost = {};
        TIERS.forEach(function(t){ o.products[t] = C.products[l.prod[t]].name; o.unit_price[t] = money(avgUnit(l, t)); o.cost[t] = money(lineCost(l, t)); });
      } else { o.unit_price = money(avgUnit(l, 'best')); o.cost = money(lineCost(l, 'best')); }
      if (l.raw) o.allowance = true;
      if (noSun && l.cat === 'sundries') o.not_priced = true;
      var pk = packText(l.order, l.unit); if (pk) o.order_text = pk;
      return o;
    });
    return { cost: cost, lines: out };
  }
  function matSummary(F){
    var s = {}; TIERS.forEach(function(t){ s[t] = { coatings: 0, sundries: 0 }; });
    F.lines.forEach(function(l){ TIERS.forEach(function(t){ s[t][l.cat] += typeof l.cost === 'object' ? l.cost[t] : l.cost; }); });
    TIERS.forEach(function(t){ s[t].coatings = money(s[t].coatings); s[t].sundries = money(s[t].sundries); });
    return s;
  }

  // ---------- EXTERIOR ----------
  function exterior(inp){
    inp = inp || {}; var W = [], lines = [], gallons = {}, hrs = 0;
    var E = C.exterior, mat = { basic: 0, better: 0, best: 0 }, LG = new Ledger(), drv = { '1000_sqft': 0, window: 0, door: 0 };
    var surf = inp.surfaces || {};
    function addGal(name, g){ if (g) gallons[name] = (gallons[name] || 0) + g; }
    Object.keys(surf).forEach(function(kk){
      var k = String(kk).split('@')[0], s = E.surfaces[k];
      if (!s) { W.push('Unknown exterior surface "' + k + '" ignored'); return; }
      var v = surf[kk]; var spec = (v && typeof v === 'object' && !Array.isArray(v)) ? v : { qty: v };
      var scol = String(spec.color || '').trim();
      var q = area(spec.qty != null ? spec.qty : (spec.areas != null ? spec.areas : spec)) * (s.factor || 1);
      if (!q) return;
      var coats = coatsOf(spec.coats, 1);
      if (!coats) return;
      var m = pick(E.multipliers[s.mult], spec.surface_type, s.def, W, s.label);
      var h = coats === 1 ? xround(q / s.p1 * m.val, 1) : xround((q / s.p1 + q / s.p2) * m.val, 1);
      var g1 = sheetGal(q / s.s1), g2 = coats > 1 ? sheetGal(q / s.s2) : 0, g = g1 + g2;
      var line = { item: s.label, qty: Math.round(q * 10) / 10, coats: coats, surface_type: m.key, hours: h, gallons: g };
      if (scol) line.color = scol;
      var rawG = q / s.s1 + (coats > 1 ? q / s.s2 : 0);
      if (k === 'windows') drv.window += q / s.factor; else if (k === 'doors') drv.door += q / s.factor;
      else if (!/^count|linear/.test(s.unit)) drv['1000_sqft'] += q;
      hrs += h;
      var pc = Math.max(0, Math.min(2, Math.round(Number(spec.primer_coats) || 0)));
      if (pc) {
        var EP = E.primer, ph = xround(q / s.p1 * m.val * pc, 1), pgal = ceil(q / EP.spread * pc);
        hrs += ph; LG.coat(EP.product, q / EP.spread * pc, pgal);
        addGal(C.products[EP.product].name, pgal);
        line.primer_coats = pc; line.primer_hours = ph; line.primer_gallons = pgal;
      }
      // exterior wood stains (deck floor, porch ceiling, awning/pergola): transparent / semi-transparent / solid — never assumed
      var STN = { transparent: 'sd_transparent', semi: 'sd_semi', solid: 'superdeck' };
      var sfin = spec.finish === 'stain' ? 'semi' : (k === 'floor' && !spec.finish && spec.product === 'superdeck' ? 'solid' : spec.finish);
      if ((k === 'floor' || k === 'ceiling' || k === 'pergola') && STN[sfin]) {
        var FS = E.fence[sfin === 'semi' ? 'semi' : sfin], sp = STN[sfin];   // stain coverage = the fence stain rates for that opacity
        var srG = q / FS.s1 + (coats > 1 ? q / FS.s2 : 0), sg = sheetGal(q / FS.s1) + (coats > 1 ? sheetGal(q / FS.s2) : 0);
        LG.coat(sp, srG, sg, null, null, scol); line.gallons = sg; line.finish = sfin;
        line.product = C.products[sp].name; addGal(C.products[sp].name, sg);
      } else if (s.product === 'floor') {
        var fp = (spec.product === 'superdeck') ? 'superdeck' : 'heavyshield';
        LG.coat(fp, rawG, g, null, null, scol);
        line.product = C.products[fp].name; addGal(C.products[fp].name, g);
      } else if (s.product === 'ceiling' && spec.finish === 'gel_stain') {
        LG.coat('gel_stain', rawG, g, null, null, scol); LG.coat('helmsman', rawG, g);
        line.product = 'Gel stain + Helmsman urethane (per gallon)'; addGal('Gel stain', g); addGal('Helmsman Urethane', g);
      } else {
        var prods = s.products || E.tiers;
        LG.coat(prods, rawG, g, 'main', prods === E.tiers ? 'Exterior paint (tier)' : s.label + ' finish (tier)', scol);
        line.product = prods === E.tiers ? 'tier paint' : C.products[prods.best].name + (prods.basic !== prods.best ? ' (by tier)' : '');
        if (prods === E.tiers || prods.basic !== prods.best) addGal('Tier paint (' + C.products[prods.basic].name.split(' (')[0] + '/' + C.products[prods.better].name.split(' (')[0] + '/' + C.products[prods.best].name.split(' (')[0] + ')', g);
        else addGal(C.products[prods.best].name, g);
      }
      lines.push(line);
    });
    // masonry sealer over siding (fix: labor uses siding area)
    if (inp.masonry_sealer && (inp.masonry_sealer === true || inp.masonry_sealer.apply !== false)) {
      var ms = E.masonrySealer, sq = 0;
      Object.keys(surf).forEach(function(kk){ if (String(kk).split('@')[0] !== 'siding') return; var sv = surf[kk]; var ss = (typeof sv === 'object' && !Array.isArray(sv)) ? sv : { qty: sv }; sq += area(ss.qty != null ? ss.qty : (ss.areas != null ? ss.areas : ss)); });
      var mspec = typeof inp.masonry_sealer === 'object' ? inp.masonry_sealer : {};
      if (mspec.sqft) sq = num(mspec.sqft);
      if (!sq) W.push('Masonry sealer selected but no siding area given');
      else {
        var mc = coatsOf(mspec.coats, 1), mm = pick(E.multipliers.sealer, mspec.surface_type, ms.def, W, 'Masonry sealer');
        var mh = mc === 1 ? xround(sq / ms.p1 * mm.val, 1) : xround((sq / ms.p1 + sq / ms.p2) * mm.val, 1);
        var mg = sheetGal(sq / ms.s1) + (mc > 1 ? sheetGal(sq / ms.s2) : 0);
        hrs += mh; LG.coat(ms.product, sq / ms.s1 + (mc > 1 ? sq / ms.s2 : 0), mg);
        addGal(C.products[ms.product].name, mg);
        lines.push({ item: 'Masonry sealer (Loxon Conditioner)', qty: sq, coats: mc, surface_type: mm.key, hours: mh, gallons: mg });
      }
    }
    var pg = num(inp.primer_gallons);
    if (pg) { LG.coat('ext_primer', pg, pg); addGal('Standard Primer', pg); lines.push({ item: 'Primer', gallons: pg }); }
    var prep = inp.prep || {};
    var houseWork = lines.some(function(l){ return l.qty; });
    var doorsIn = Array.isArray(inp.doors) && inp.doors.some(function(d){ return d && num(d.width) && num(d.height); });
    if (!houseWork && Object.keys(prep).some(function(k){ return prep[k] && prep[k] !== 'none'; }) && (inp.fence || doorsIn)) { W.push('House prep options ignored — no house surfaces on this exterior (' + (inp.fence && doorsIn ? 'fence and doors' : inp.fence ? 'fence' : 'doors') + ' only).'); prep = {}; }
    Object.keys(E.prep).forEach(function(k){
      if (prep[k] == null) return;
      var r = pick(E.prep[k], prep[k], 'none', W, 'Prep ' + k);
      if (r.val === 'partner') { W.push(k + ' is large: take photos, get a partner (sub) price and enter it as partner_price'); return; }
      if (r.val === 'manager') { W.push('Hard-to-reach is extreme: get pricing from the Sales Manager'); return; }
      if (r.val) { hrs += r.val; lines.push({ item: 'Prep: ' + k.replace(/_/g, ' ') + ' (' + r.key + ')', hours: r.val }); }
    });
    var add = extraHrs(inp); if (add) { hrs += add; lines.push({ item: 'Additional labor', hours: add }); }
    hrs = xround(hrs, 1);
    var labor = hrs * C.subRate;
    if (houseWork) LG.rules('exterior', drv);
    // fence (single price, same in every tier)
    var flat = null, fenceOut = null, fz = inp.fence;
    if (fz && num(fz.length) && num(fz.height)) {
      var F = E.fence, fin = fz.finish === 'stain' ? 'solid' : (F[fz.finish] && F[fz.finish].product ? fz.finish : 'transparent'), R2 = F[fin];
      var sides = Number(fz.sides) === 2 ? 2 : 1, fc = coatsOf(fz.coats, R2.coats || 1) || 1;
      var st = pick(F.style, fz.style, 'privacy', W, 'Fence style'), cd = pick(F.condition, fz.condition, 'weathered', W, 'Fence condition');
      var fa = num(fz.length) * num(fz.height) * sides * st.val;
      var fh = (fa / R2.p1 + (fc > 1 ? (fc - 1) * fa / R2.p2 : 0)) * cd.val;
      var washOn = fz.wash === true;
      if (washOn) fh += fa / F.washRate;
      var gates = num(fz.gates); fh += gates * F.gateHrs + F.fixedHrs;
      fh = xround(fh, 1);
      var fg = ceil((fa / R2.s1 + (fc > 1 ? (fc - 1) * fa / R2.s2 : 0)) * cd.val);
      LG.coat(R2.product, (fa / R2.s1 + (fc > 1 ? (fc - 1) * fa / R2.s2 : 0)) * cd.val, fg, 'fence', C.products[R2.product].name + ' — fence');
      LG.rules('fence', { '100_lf': num(fz.length) }, 'fence');
      fenceOut = { length: num(fz.length), height: num(fz.height), sides: sides, style: st.key, condition: cd.key, finish: fin, product: C.products[R2.product].name.replace(/ \(retail est\. — confirm\)/, ''),
        coats: fc, gates: gates, wash: washOn, sqft: Math.round(fa), hours: fh, gallons: fg, gp_target: C.gp.fence };
      addGal(C.products[R2.product].name + ' (fence)', fg);
      lines.push({ item: 'Fence (' + ({ transparent: 'transparent stain', semi: 'semi-transparent stain', solid: 'solid stain', paint: 'paint' }[fin]) + ')', qty: Math.round(fa), coats: fc, hours: fh, gallons: fg, product: C.products[R2.product].name, fence: true });
      W.push('Fence uses Estimate Guru draft rates (not field-timed) and one price in every option.');
    }
    // exterior doors & garage doors (own group: priced at tier GP, outside the project minimum)
    var doorsOut = null, DI = E.doorItems;
    if (DI && Array.isArray(inp.doors) && inp.doors.length) {
      var dHrs = 0, dEq = 0, dItems = [], acc = {}, kindN = {};
      // tag = own line (own color) for each door and each frame; primer and clear coat are shared lines
      function dAcc(prod, gal, tag, name){ var k = (tag || '') + '|' + (typeof prod === 'object' ? JSON.stringify(prod) : prod); acc[k] = acc[k] || { prod: prod, gal: 0, tag: tag || '', name: name }; acc[k].gal += gal; }
      inp.doors.forEach(function(d, i){
        if (!d) return;
        var kind = d.kind === 'garage' ? 'garage' : 'entry', R = DI[kind];
        var w = num(d.width), ht = num(d.height), qn = Math.max(1, Math.round(num(d.qty) || 1)), sides = kind === 'entry' && Number(d.sides) === 2 ? 2 : 1;
        if (!w || !ht) return;
        var nK = (kindN[kind] = (kindN[kind] || 0) + 1), dName = R.label + ' ' + nK + (qn > 1 ? ' (×' + qn + ')' : ''), dTag = kind + nK;
        var dCol = String(d.color || '').trim();   // doors (and their frames) with the same color share cans (Dec 2026)
        var mt = pick(DI.material, d.material, 'wood', W, R.label + ' material');
        var stain = d.finish === 'stain', coats = coatsOf(d.coats, 2) || 2, pc = stain ? 0 : Math.max(0, Math.min(2, Math.round(num(d.primer_coats))));
        var A = w * ht * sides * qn, Rr = stain ? DI.stain : R;
        var hh = (A / Rr.p1 + (stain ? coats : coats - 1) * A / Rr.p2) * mt.val;
        var gMain = stain ? 0 : A / R.s1 + (coats - 1) * A / R.s2;
        if (stain) { dAcc(DI.stain.stain, A / DI.stain.s1, dTag, dName + ' — stain'); dAcc(DI.stain.clear, coats * A / DI.stain.s2); }
        else if (dCol) dAcc(R.products === 'tiers' ? E.tiers : R.products, gMain, 'col:' + dCol.toLowerCase(), 'Door paint — ' + dCol);
        else dAcc(R.products === 'tiers' ? E.tiers : R.products, gMain, dTag, dName + ' — door paint');
        if (pc) { hh += pc * A / R.p1 * mt.val; dAcc(E.primer.product, pc * A / E.primer.spread); }
        var lf = 0, fh = 0;
        if (d.frame) {
          var FR = DI.frame; lf = (2 * ht + w) * qn;
          fh = lf / FR.p1 + (stain ? coats : coats - 1) * lf / FR.p2 + (pc ? pc * lf / FR.p1 : 0);
          if (stain) { dAcc(DI.stain.stain, lf / FR.s1, dTag + 'f', dName + ' — frame stain'); dAcc(DI.stain.clear, coats * lf / FR.s2); }
          else { var fCol = String(d.frame_color || dCol || '').trim();
            if (fCol) dAcc(R.products === 'tiers' ? E.tiers : R.products, lf / FR.s1 + (coats - 1) * lf / FR.s2, 'col:' + fCol.toLowerCase(), 'Door paint — ' + fCol);
            else dAcc(R.products === 'tiers' ? E.tiers : R.products, lf / FR.s1 + (coats - 1) * lf / FR.s2, dTag + 'f', dName + ' — frame paint');
            if (pc) dAcc(E.primer.product, pc * lf / E.primer.spread); }
        }
        var tot = xround(hh + fh, 1); dHrs += hh + fh; dEq += qn * (kind === 'garage' ? 2 : 1);
        var it = { kind: kind, label: R.label, qty: qn, width: w, height: ht, sides: sides, material: mt.key, finish: stain ? 'stain' : 'paint', coats: coats, primer_coats: pc, frame: !!d.frame, frame_lf: Math.round(lf), sqft: Math.round(A), hours: tot };
        dItems.push(it);
        lines.push({ item: R.label + (qn > 1 ? 's' : ''), qty: Math.round(A), coats: coats, hours: tot, door: true, door_index: dItems.length - 1 });
      });
      if (dItems.length) {
        Object.keys(acc).forEach(function(k){ var a = acc[k], prod = a.prod, tiered = typeof prod === 'object';
          var nm = a.name || (tiered ? 'Door paint' : C.products[prod].name + ' — doors');
          var gx = xround(a.gal, 3), wh = Math.floor(gx), rem = gx - wh, ord = rem <= 0 ? wh : rem <= 0.25 ? wh + 0.25 : wh + 1; // one quart beats a gallon; 2+ quarts cost more than a gallon
          if (!(ord > 0)) return;
          var key = 'c:door:' + k.replace(/[^A-Za-z0-9_|:\/-]/g, '');
          if (ord < 1) LG.add(key, { cat: 'coatings', item: nm, unit: 'qt', prod: prod, actual: a.gal * 4, order: Math.round(ord * 4), group: 'doors' });  // under a quart: one quart can
          else LG.add(key, { cat: 'coatings', item: nm, unit: 'gal', prod: prod, actual: a.gal, order: ord, group: 'doors' }); });
        if (!houseWork) LG.rules('doors', { door: dEq }, 'doors');   // house job already buys tape, paper and sandpaper
        dHrs = xround(dHrs, 1);
        doorsOut = { items: dItems, hours: dHrs, labor: dHrs * C.subRate };
      }
    }
    var FL = finishLedger(LG, inp);
    TIERS.forEach(function(t){ mat[t] = FL.cost(t, 'main'); });
    var addOn = null;
    if (doorsOut) {
      addOn = { labor: doorsOut.labor, mat: {} };
      doorsOut.price = {}; doorsOut.materials = {};
      TIERS.forEach(function(t){ var m = FL.cost(t, 'doors'); addOn.mat[t] = m; doorsOut.materials[t] = money(m); doorsOut.price[t] = money((doorsOut.labor + m) / (1 - C.gp.exterior[t]) * C.feeFactor); });
    }
    if (fenceOut) {
      var fl = fenceOut.hours * C.subRate, fm = FL.cost('best', 'fence'), fcst = fl + fm, fprice = fcst / (1 - C.gp.fence) * C.feeFactor;
      flat = { price: fprice, cost: fcst, labor: fl, materials: fm };
      fenceOut.per_lf = money(fprice / fenceOut.length); fenceOut.cost = money(fcst); fenceOut.price = money(fprice); fenceOut.materials = money(fm);
    }
    if (doorsOut) W.push('Doors are not counted toward the project minimum.' + (doorsOut.items.some(function(x){ return x.kind === 'garage'; }) ? ' Garage door rates are Estimate Guru drafts (not in OW or the quote sheet).' : ''));
    return { job: 'exterior', materials_list: FL.lines, materials_summary: matSummary(FL), labor_hours: xround(hrs + (fenceOut ? fenceOut.hours : 0) + (doorsOut ? doorsOut.hours : 0), 1), gallons: gallons, lines: lines, warnings: W, fence: fenceOut, doors: doorsOut,
      tiers: priceTiers(labor, mat, C.gp.exterior, { consult: inp.color_consult === true, partner: inp.partner_price, flat: flat, addOn: addOn, noMin: inp.apply_minimum === false }),
      tier_products: { basic: C.products.ext_basic.name, better: C.products.ext_better.name, best: C.products.ext_best.name } };
  }

  // ---------- INTERIOR ----------
  // room cut-in class for the 2nd-coat speed: 'open' or 'tight' (manual choice wins; otherwise by name, then floor area)
  var TIGHT_NAMES = /bath|powder|closet|hall|laundry|utility|mud ?room|stair|pantry|foyer|entry|kitchen|toilet|vanity|nook/i;
  function cutClass(name, floorSqft, manual){
    if (manual === 'open' || manual === 'tight') return manual;
    if (TIGHT_NAMES.test(String(name || ''))) return 'tight';
    var lim = num((C.interior.secondCoat || {}).tightUnderSqft);
    return floorSqft > 0 && floorSqft < lim ? 'tight' : 'open';
  }
  function interior(inp){
    inp = inp || {}; var W = [], lines = [], I = C.interior, R = I.rates;
    var on = Object.assign({ walls: true, ceilings: true, base: true, doors: true, frames: true, crown: true, windows: true }, inp.paint || {});
    var rooms = inp.rooms || [];
    var hrsS = { walls: 0, ceilings: 0, base: 0, doors: 0, frames: 0, crown: 0, windows: 0 };
    var galS = { walls: 0, ceilings: 0, base: 0, doors: 0, frames: 0, crown: 0, windows: 0 };
    var qtyS = { walls: 0, ceilings: 0, base: 0, doors: 0, frames: 0, crown: 0, windows: 0 };
    var winCt = { framed: 0, unframed: 0 };
    // colors (Dec 2026): each room picks a walls / ceilings / trim color; every color is its own cans
    var colDef = inp.color_default || {}, galC = { walls: {}, ceilings: {}, trim: {} };
    function colGrp(s){ return s === 'walls' ? 'walls' : s === 'ceilings' ? 'ceilings' : 'trim'; }
    function colOf(rm, grp){ return String((rm.colors && rm.colors[grp]) || colDef[grp] || '').trim(); }
    function addC(grp, col, g){ galC[grp][col] = (galC[grp][col] || 0) + g; }
    function labor1(q, r, coats){ return coats === 1 ? xround(q / r.p1, 1) : coats === 2 ? xround(q / r.p1 + q / r.p2, 1) : 0; }
    function gal1(q, r, coats){ return coats === 1 ? xround(q / r.s1, 1) : coats === 2 ? xround(q / r.s1, 1) + xround(q / r.s2, 1) : 0; }
    var primerQ = { walls: 0, ceilings: 0, base: 0, doors: 0, frames: 0, crown: 0, windows: 0 }, primerExtraHrs = 0, primerExtraSf = 0;
    var SPR = inp.apply_method === 'spray' ? I.spray : null; // spray + back-roll walls & ceilings
    function rateOf(s, cls){
      var r = R[s];
      if ((s === 'walls' || s === 'ceilings') && cls && I.secondCoat) r = { p1: r.p1, p2: num(I.secondCoat[cls]) || r.p2, s1: r.s1, s2: r.s2 };
      if (!SPR || (s !== 'walls' && s !== 'ceilings')) return r;
      var e = 1 + num(SPR.extraPaint), v = num(SPR.speed) || 1; return { p1: r.p1 * v, p2: r.p2 * v, s1: r.s1 / e, s2: r.s2 / e };
    }
    rooms.forEach(function(rm, i){
      var L = num(rm.length), Wd = num(rm.width), H = num(rm.height), D = num(rm.doors);
      var oneW = num(rm.one_wall_length);   // Dec 2026: "one wall" room (accent / feature wall): walls and trim run that one wall only
      var perim = oneW > 0 ? oneW : (L + Wd) * 2;
      var WF = num(rm.windows_framed), WU = num(rm.windows_unframed);
      var q = { walls: perim * H, ceilings: L * Wd, base: perim * I.trimFactor, doors: D * I.doorSqft, frames: D * I.frameSqft, crown: perim * I.trimFactor,
                windows: WF * num(I.windowFramedSqft) + WU * num(I.windowUnframedSqft) };
      var ck = { walls: 'wall_coats', ceilings: 'ceiling_coats', base: 'base_coats', doors: 'door_coats', frames: 'frame_coats', crown: 'crown_coats', windows: 'window_coats' };
      var rl = { room: rm.name || ('Room ' + (i + 1)) };
      if (oneW > 0) rl.one_wall = oneW;
      var cls = cutClass(rm.name, L * Wd, rm.cut_in); rl.cut_in = cls;
      Object.keys(q).forEach(function(s){
        if (!on[s]) return;
        var coats = coatsOf(rm[ck[s]], 1);
        if (!coats || !q[s]) return;
        var h = labor1(q[s], rateOf(s, cls), coats), g = gal1(q[s], rateOf(s, cls), coats);
        hrsS[s] += h; galS[s] += g; qtyS[s] += q[s];
        rl[s] = { qty: Math.round(q[s] * 10) / 10, coats: coats, hours: h };
        var cg = colGrp(s), cn = colOf(rm, cg); addC(cg, cn, g); if (cn) rl[s].color = cn;
        if (s === 'windows') { winCt.framed += WF; winCt.unframed += WU; rl.windows.framed = WF; rl.windows.unframed = WU; }
      });
      var prm = Object.assign({}, rm.primer || {});
      if (rm.wall_primer_coats != null && prm.walls == null) prm.walls = rm.wall_primer_coats;
      if (rm.ceiling_primer_coats != null && prm.ceilings == null) prm.ceilings = rm.ceiling_primer_coats;
      Object.keys(primerQ).forEach(function(sk){
        var pcs = Math.max(0, Math.min(2, Math.round(Number(prm[sk]) || 0)));
        if (!pcs || !on[sk] || !q[sk]) return;
        primerQ[sk] += q[sk] * pcs; rl[sk + '_primer'] = pcs;
      });
      lines.push(rl);
    });
    var types = inp.surface_types || {};
    var mW = pick(I.multipliers.walls, types.walls, 'textured', W, 'Wall type');
    var mC = pick(I.multipliers.ceilings, types.ceilings, 'textured', W, 'Ceiling type');
    var mT = { base: pick(I.multipliers.trim, types.base, 'standard', W, 'Baseboard type'),
               doors: pick(I.multipliers.trim, types.doors, 'standard', W, 'Door type'),
               frames: pick(I.multipliers.trim, types.frames, 'standard', W, 'Frame type'),
               crown: pick(I.multipliers.trim, types.crown, 'standard', W, 'Crown type'),
               windows: pick(I.multipliers.trim, types.windows, 'standard', W, 'Window type') };
    var hrs = hrsS.walls * mW.val + hrsS.ceilings * mC.val + hrsS.base * mT.base.val + hrsS.doors * mT.doors.val + hrsS.frames * mT.frames.val + hrsS.crown * mT.crown.val + hrsS.windows * mT.windows.val;
    var IP = I.primer, PR = IP.rates || {};
    // spot prime: only this share of the wall & ceiling area gets the primer coat (100 = full coat)
    var spot = inp.primer_spot_pct == null || inp.primer_spot_pct === '' ? 1 : Math.max(0, Math.min(100, num(inp.primer_spot_pct))) / 100;
    primerQ.walls *= spot; primerQ.ceilings *= spot;
    var spV = SPR ? (num(SPR.speed) || 1) : 1, spE = SPR ? 1 + num(SPR.extraPaint) : 1;
    var primerHrs = primerQ.walls / (IP.wallRate * spV) * mW.val + primerQ.ceilings / (IP.ceilingRate * spV) * mC.val;
    ['base', 'doors', 'frames', 'crown', 'windows'].forEach(function(sk){ if (primerQ[sk]) primerHrs += primerQ[sk] / (num(PR[sk]) || R[sk].p1) * mT[sk].val; });
    var primerSfTotal = Object.keys(primerQ).reduce(function(a, k){ return a + primerQ[k]; }, 0);
    var primerSprayExtraSf = (primerQ.walls + primerQ.ceilings) * (spE - 1); // overspray: extra primer gallons only
    hrs += primerHrs;
    var summary = [];
    ['walls', 'ceilings', 'base', 'doors', 'frames', 'crown', 'windows'].forEach(function(s){
      if (qtyS[s]) summary.push(Object.assign({ item: s, qty: Math.round(qtyS[s]), hours: xround(hrsS[s] * (s === 'walls' ? mW.val : s === 'ceilings' ? mC.val : mT[s].val), 1), gallons_raw: xround(galS[s], 1) }, s === 'windows' ? { framed: winCt.framed, unframed: winCt.unframed } : {}));
    });
    // gallons, rounded up to whole cans (fix)
    function sumCeil(o){ return Object.keys(o).reduce(function(a, k){ return a + ceil(o[k]); }, 0); }   // each color rounds up to its own cans
    var wallGal = sumCeil(galC.walls), ceilGal = sumCeil(galC.ceilings), trimGal = sumCeil(galC.trim);
    var mat = { basic: 0, better: 0, best: 0 }, gallons = {}, LG = new Ledger(), trimRaw = galS.base + galS.doors + galS.frames + galS.crown + galS.windows, roomTrimRaw = trimRaw;
    Object.keys(galC.walls).forEach(function(c){ if (galC.walls[c]) LG.coat(I.tiers, galC.walls[c], ceil(galC.walls[c]), 'main', 'Wall paint (tier)', c); });
    Object.keys(galC.ceilings).forEach(function(c){ if (galC.ceilings[c]) LG.coat('promar_ceil', galC.ceilings[c], ceil(galC.ceilings[c]), null, null, c); });
    if (wallGal) gallons['Wall paint (tier)'] = wallGal;
    if (ceilGal) gallons['ProMar Ceiling'] = ceilGal;
    var extraTrimGal = 0;
    // railings
    var rail = inp.railings;
    if (rail) {
      var rq = area(rail.areas != null ? rail.areas : rail) * 2, rc = coatsOf(rail.coats, 2);
      if (rq && rc) {
        var rm2 = pick(I.multipliers.railings, rail.surface_type, 'painted_wood', W, 'Railings');
        var rh = (rc === 1 ? xround(rq / R.railings.p1, 1) : xround(rq / R.railings.p1 + rq / R.railings.p2, 1)) * rm2.val;
        var rg = ceil(xround(rq / R.railings.s1, 1) + (rc > 1 ? xround(rq / R.railings.s2, 1) : 0));
        hrs += rh; extraTrimGal += rg; trimRaw += rq / R.railings.s1 + (rc > 1 ? rq / R.railings.s2 : 0);
        var rpc = Math.max(0, Math.min(2, Math.round(Number(rail.primer_coats) || 0)));
        if (rpc) { primerExtraHrs += rq / (num(PR.railings) || R.railings.p1) * rm2.val * rpc; primerExtraSf += rq * rpc; }
        summary.push({ item: 'railings', qty: rq, coats: rc, primer_coats: rpc, hours: xround(rh, 1), gallons: rg });
      }
    }
    var wain = inp.wainscoting;
    if (wain) {
      var wq = area(wain.areas != null ? wain.areas : wain), wc = coatsOf(wain.coats, 1);
      if (wq && wc) {
        var wm = pick(I.multipliers.wainscoting, wain.surface_type, 'standard', W, 'Wainscoting');
        var wh = (wc === 1 ? xround(wq / R.wainscoting.p1, 1) : xround(wq / R.wainscoting.p1 + wq / R.wainscoting.p2, 1)) * wm.val;
        var wg = ceil(xround(wq / R.wainscoting.s1, 1) + (wc > 1 ? xround(wq / R.wainscoting.s2, 1) : 0));
        hrs += wh; extraTrimGal += wg; trimRaw += wq / R.wainscoting.s1 + (wc > 1 ? wq / R.wainscoting.s2 : 0);
        var wpc = Math.max(0, Math.min(2, Math.round(Number(wain.primer_coats) || 0)));
        if (wpc) { primerExtraHrs += wq / (num(PR.wainscoting) || R.wainscoting.p1) * wm.val * wpc; primerExtraSf += wq * wpc; }
        summary.push({ item: 'wainscoting', qty: wq, coats: wc, primer_coats: wpc, hours: xround(wh, 1), gallons: wg });
      }
    }
    if (trimGal + extraTrimGal) {
      // railings and wainscoting go in the default trim color's cans
      var tDef = String(colDef.trim || '').trim(), tKeys = Object.keys(galC.trim); if (tKeys.indexOf(tDef) < 0) tKeys.push(tDef);
      tKeys.forEach(function(c){ var a = (galC.trim[c] || 0) + (c === tDef ? trimRaw - roomTrimRaw : 0), o = ceil(galC.trim[c] || 0) + (c === tDef ? extraTrimGal : 0); if (o || a) LG.coat('int_trim', a, o, null, null, c); });
      gallons['Emerald Urethane (trim/rails/wainscot)'] = trimGal + extraTrimGal;
    }
    // wallpaper removal (fix): strip labor + labor for each coat
    var wp = inp.wallpaper_removal;
    if (wp) {
      var pq = area(wp.areas != null ? wp.areas : wp), pc = wp.coats == null ? 1 : Math.max(0, Math.min(2, Math.round(Number(wp.coats))));
      if (pq) {
        var pm = pick(I.multipliers.wallpaper, wp.surface_type, 'texture', W, 'Wallpaper removal');
        var strip = xround(pq / R.wallpaper_removal * pm.val, 1);
        var coatH = xround(pq / R.wallpaper_coat.p * pc, 1);
        var pg2 = ceil(pq / R.wallpaper_coat.s * pc);
        hrs += strip + coatH;
        if (pg2) { LG.coat(I.tiers, pq / R.wallpaper_coat.s * pc, pg2, 'main', 'Wall paint (tier)', colDef.walls); gallons['Wall paint (tier)'] = (gallons['Wall paint (tier)'] || 0) + pg2; }
        var ppc = Math.max(0, Math.min(2, Math.round(Number(wp.primer_coats) || 0)));
        if (ppc) { primerExtraHrs += pq / IP.wallRate * ppc; primerExtraSf += pq * ppc; }
        summary.push({ item: 'wallpaper removal', qty: pq, strip_hours: strip, coats: pc, primer_coats: ppc, coat_hours: coatH, gallons: pg2 });
        W.push('Wallpaper walls: their paint coats are priced in the wallpaper line — do not also include those walls in a room\'s wall coats.');
      }
    }
    // primer coats (rooms + railings/wainscoting/wallpaper) — one Standard Primer line
    if (primerSfTotal + primerExtraSf) {
      hrs += primerExtraHrs;
      var allPrimerHrs = xround(primerHrs + primerExtraHrs, 1), primerGal = ceil(xround((primerSfTotal + primerExtraSf + primerSprayExtraSf) / IP.spread, 1));
      LG.coat(IP.product, (primerSfTotal + primerExtraSf + primerSprayExtraSf) / IP.spread, primerGal);
      gallons[C.products[IP.product].name + ' (primer coats)'] = primerGal;
      var primedOn = Object.keys(primerQ).filter(function(k){ return primerQ[k]; });
      if (primerExtraSf) primedOn.push('specialty');
      summary.push({ item: 'primer', qty: Math.round(primerSfTotal + primerExtraSf), surfaces: primedOn, hours: allPrimerHrs, gallons: primerGal, spot_pct: spot < 1 ? Math.round(spot * 100) : null });
    }
    // plantation shutters (placeholder)
    var ps = inp.plantation_shutters;
    if (ps) {
      var pn = num(typeof ps === 'object' ? ps.count : ps), P = I.plantationShutters;
      if (pn) {
        if (P.hrsPerPanel == null || P.galPerPanel == null) {
          W.push('Plantation shutters (' + pn + '): pricing is a PLACEHOLDER — no rate set yet, so they are NOT in this price.');
          summary.push({ item: 'plantation shutters', count: pn, status: 'placeholder — not priced' });
        } else {
          var sh = pn * P.hrsPerPanel, sg = ceil(pn * P.galPerPanel);
          hrs += sh; LG.coat(P.product, pn * P.galPerPanel, sg);
          summary.push({ item: 'plantation shutters', count: pn, hours: sh, gallons: sg });
        }
      }
    }
    // limewash (shared Meoded model, no access equipment here — use the limewash job type for that)
    var lw = inp.limewash;
    if (lw) {
      var lq = area(lw.areas != null ? lw.areas : lw);
      if (lq) {
        var core = limewashCore(lq, {}, LG);
        hrs += core.hours;
        gallons['Meoded Lime Wash Base Coat'] = core.baseGal; gallons['Meoded Lime Wash'] = core.washGal;
        summary.push({ item: 'limewash (Meoded)', qty: lq, hours: core.hours, base_gal: core.baseGal, wash_gal: core.washGal, materials: money(core.materials), status: C.limewash.status });
        W.push('Lime wash uses the Estimate Guru model (not field-timed; retail product prices). For scaffold/lift access use the Lime wash package.');
      }
    }
    // skim / sanding (Estimate Guru draft model)
    var sk = inp.skim_sanding;
    if (sk) {
      var skr = skimCore(sk, LG);
      if (skr.used) {
        hrs += skr.hours;
        summary.push({ item: 'skim / sanding', hours: skr.hours, materials: money(skr.materials), status: C.interior.skim.status });
        W.push('Skim/sanding uses the Estimate Guru draft model (not field-timed).');
      }
    }
    var pr = num(inp.primer_gallons);
    if (pr) { LG.coat('int_primer', pr, pr); gallons['Standard Primer'] = pr; } // fix: Standard Primer
    // prep / repairs
    var prep = inp.prep || {};
    Object.keys(I.prep).forEach(function(k){
      if (prep[k] == null) return;
      var r = pick(I.prep[k], prep[k], 'none', W, 'Prep ' + k);
      if (r.val === 'partner') { W.push('Wood repair is large: get a handyman partner price and enter it as partner_price'); return; }
      if (r.val === 'manager') { W.push('Hard-to-reach is extreme: get pricing from the Sales Manager'); return; }
      if (r.val === 'additional') { W.push('Sanding is extensive: add hours with additional_hours'); return; }
      if (r.val) { hrs += r.val; summary.push({ item: 'prep: ' + k.replace(/_/g, ' ') + ' (' + r.key + ')', hours: r.val }); }
    });
    var spotSf = 0, DM = I.drywallMaterials || {}, SP = I.drywallSpotPrimer || { sqft: {} };
    function dryMat(key, n){ var m = DM[key] || {}; Object.keys(m).forEach(function(k){ LG.sundry(k, num(m[k]) * n); }); spotSf += num(SP.sqft[key]) * n; }
    (inp.drywall_repairs || []).forEach(function(d){
      var r = pick(I.drywallRepair, d.type, 'nail_pops', W, 'Drywall repair'), n = num(d.count);
      if (n) { hrs += r.val * n; dryMat(r.key, n); summary.push({ item: 'drywall repair: ' + r.key, count: n, hours: xround(r.val * n, 1) }); }
    });
    (inp.drywall_replace || []).forEach(function(d){
      var r = pick(I.drywallReplace, d.type, 'partial_sheet', W, 'Drywall replace'), n = num(d.count);
      if (n) { hrs += r.val * n; dryMat(r.key, n); summary.push({ item: 'drywall replace: ' + r.key, count: n, hours: r.val * n }); }
    });
    var dtx = [].concat(inp.drywall_texture || []);
    dtx.forEach(function(x){
      var dt = pick(I.drywallTexture, x.type, 'knockdown', W, 'Drywall texture'), dq = num(x.sqft);
      if (!dq) return;
      hrs += dt.val * dq;
      var tm = (I.drywallTextureMaterial || {})[dt.key] || {};
      Object.keys(tm).forEach(function(k){ if (num(tm[k])) LG.sundry(k, dq / num(tm[k])); });
      summary.push({ item: 'drywall texture: ' + dt.key, qty: dq, hours: xround(dt.val * dq, 1) });
    });
    if (spotSf && inp.drywall_spot_primer !== false) {
      var sph = Math.max(num(SP.minHrs), spotSf / (num(SP.spotRate) || 60));
      hrs += sph; LG.coat(I.primer.product, spotSf / I.primer.spread, ceil(spotSf / I.primer.spread), 'main', C.products[I.primer.product].name + ' — drywall spot prime');
      summary.push({ item: 'drywall spot prime', qty: Math.round(spotSf), hours: xround(sph, 1) });
    }
    var nRooms = rooms.filter(function(rm){ return num(rm.length) && num(rm.width); }).length;
    if (SPR && (qtyS.walls || qtyS.ceilings || primerQ.walls || primerQ.ceilings)) {
      var spH = num(SPR.setupHrs) + num(SPR.maskHrsPerRoom) * nRooms;
      hrs += spH; summary.push({ item: 'spray setup & masking', hours: xround(spH, 1), rooms: nRooms });
      var SPS = SPR.sundriesPerRoom || {}; Object.keys(SPS).forEach(function(k){ if (num(SPS[k]) && nRooms) LG.sundry(k, num(SPS[k]) * nRooms); });
    }
    var add = extraHrs(inp); if (add) { hrs += add; summary.push({ item: 'additional labor', hours: add }); }
    hrs = xround(hrs, 1);
    if (nRooms) LG.rules('interior', { room: nRooms, '1000_sqft': qtyS.walls + qtyS.ceilings, '100_lf_trim': qtyS.base + qtyS.crown, door: rooms.reduce(function(a, rm){ return a + num(rm.doors); }, 0), window: winCt.framed + winCt.unframed });
    var FL = finishLedger(LG, inp);
    TIERS.forEach(function(t){ mat[t] = FL.cost(t); });
    return { job: 'interior', labor_hours: hrs, gallons: gallons, surface_types: { walls: mW.key, ceilings: mC.key }, materials_list: FL.lines, materials_summary: matSummary(FL),
      summary: summary, rooms: lines, warnings: W, apply_method: SPR ? 'spray' : 'roll',
      tiers: priceTiers(hrs * C.subRate, mat, C.gp.interior, { consult: inp.color_consult === true, partner: inp.partner_price, noMin: inp.apply_minimum === false }),
      tier_products: { basic: C.products.int_basic.name, better: C.products.int_better.name, best: C.products.int_best.name } };
  }

  function skimCore(sk, LG){
    var S = C.interior.skim, skH = 0, skM = 0, used = false;
    var scuff = num(sk.scuff_sqft), prime = num(sk.prime_sqft), sm = num(sk.skim_smooth_sqft), tx = num(sk.skim_textured_sqft);
    if (scuff) { skH += scuff / S.scuffRate; used = true; }
    if (prime) { skH += prime / S.primeRate; skM += packBilled('int_primer', ceil(prime / S.primeSpread)); if (LG) LG.coat('int_primer', prime / S.primeSpread, ceil(prime / S.primeSpread)); used = true; }
    [[sm, S.smooth, 'smooth'], [tx, S.textured, 'textured']].forEach(function(p){
      var a = p[0], m = p[1]; if (!a) return; used = true;
      skH += a / S.primeRate + a * m.coats / m.applyRate + m.sands.reduce(function(s, r){ return s + a / r; }, 0);
      skM += packBilled('int_primer', ceil(a / S.primeSpread)) + a * m.compoundPerSf;
      if (LG) { LG.coat('int_primer', a / S.primeSpread, ceil(a / S.primeSpread)); LG.add('a:skim_' + p[2], { cat: 'sundries', item: 'Skim compound & sanding (' + p[2] + ' skim allowance, ' + Math.round(a) + ' sq ft)', unit: 'lot', price: a * m.compoundPerSf, actual: 1, order: 1, raw: true }); }
    });
    return { used: used, hours: used ? xround(skH + S.fixedHrs, 1) : 0, materials: used ? skM : 0 };
  }
  function limewashCore(sf, o, LG){
    var L = C.limewash;
    var bc = o.base_coats == null ? L.baseCoats : Math.max(0, Math.round(Number(o.base_coats))),
        wc = o.wash_coats == null ? L.washCoats : Math.max(1, Math.round(Number(o.wash_coats)));
    var baseGal = ceil(sf * bc / L.baseSpread * L.waste), washGal = ceil(sf * wc / L.washSpread * L.waste);
    var prc = o.primer ? 1 : 0;
    var appHrs = sf * bc / L.baseRate + sf * wc / L.washRate + sf * prc / L.primerRate;
    var primerGal = prc ? ceil(sf / L.primerSpread) : 0;
    var acc = o.access && L.access[o.access] ? L.access[o.access] : null;
    var heightHrs = acc ? appHrs * acc.laborPct : 0;
    var base = appHrs + heightHrs + L.fixedHrs;
    var cushion = base * L.cushionPct;
    var setup = acc ? acc.setupHrs : 0;
    var hours = xround(base + cushion + setup, 1);
    var materials = baseGal * matPrice('limewash_base') + washGal * matPrice('limewash') + packBilled('int_primer', primerGal) + L.sundries;
    if (LG) {
      if (primerGal) LG.coat('int_primer', sf / L.primerSpread, primerGal);
      if (baseGal) LG.coat('limewash_base', sf * bc / L.baseSpread * L.waste, baseGal);
      LG.coat('limewash', sf * wc / L.washSpread * L.waste, washGal);
      if (L.sundries) LG.add('a:limewash_sundries', { cat: 'sundries', item: 'Lime wash sundries allowance (tint, plastic, tape)', unit: 'lot', price: L.sundries, actual: 1, order: 1, raw: true });
    }
    var weeks = acc ? Math.max(1, Math.round(Number(o.access_weeks) || 1)) : 0;
    var accessCost = acc ? acc.rentalPerWeek * weeks + acc.delivery + acc.floorProtection : 0;
    return { primerGal: primerGal, baseCoats: bc, washCoats: wc, baseGal: baseGal, washGal: washGal, appHrs: xround(appHrs, 1), heightHrs: xround(heightHrs, 1),
      fixedHrs: L.fixedHrs, cushionHrs: xround(cushion, 1), setupHrs: setup, hours: hours, materials: materials, accessCost: accessCost, weeks: weeks };
  }

  // ---------- LIME WASH (job) ----------
  function limewash(inp){
    inp = inp || {}; var W = [], lines = [];
    var sf = area(inp.areas != null ? inp.areas : (inp.walls != null ? inp.walls : inp.sqft));
    if (!sf) return { job: 'limewash', error: 'No wall area given' };
    var access = inp.access === 'scaffold' || inp.access === 'lift' ? inp.access : 'none';
    var LG = new Ledger();
    var core = limewashCore(sf, { base_coats: inp.base_coats, wash_coats: inp.wash_coats, access: access, access_weeks: inp.access_weeks, primer: !!inp.primer }, LG);
    lines.push({ item: (core.primerGal ? 'Multi-purpose primer + ' : '') + 'Meoded Base Coat (' + core.baseCoats + ' coats) + Lime Wash (' + core.washCoats + ' coats)', qty: sf, hours: core.appHrs });
    if (core.heightHrs) lines.push({ item: 'working at height (+' + Math.round(C.limewash.access[access].laborPct * 100) + '% application labor)', hours: core.heightHrs });
    lines.push({ item: 'setup, sample patch, cleanup & return trips', hours: core.fixedHrs });
    lines.push({ item: 'rework & inefficiency cushion (' + Math.round(C.limewash.cushionPct * 100) + '%)', hours: core.cushionHrs });
    var hrs = core.hours, mat = 0;
    if (access !== 'none') {
      lines.push({ item: (access === 'lift' ? 'scissor lift' : 'rolling scaffold') + ' setup & teardown', hours: core.setupHrs });
      lines.push({ item: (access === 'lift' ? 'scissor lift' : 'scaffold') + ' rental ' + core.weeks + ' wk + delivery + floor protection', cost: money(core.accessCost) });
      mat += core.accessCost;
    }
    var skimKind = inp.skim === 'smooth' || inp.skim === 'textured' ? inp.skim : null;
    if (skimKind) {
      var ssf = num(inp.skim_sqft) || sf, skr = skimCore(skimKind === 'smooth' ? { skim_smooth_sqft: ssf } : { skim_textured_sqft: ssf }, LG);
      hrs += skr.hours;
      lines.push({ item: skimKind + ' skim coat prep', qty: ssf, hours: skr.hours, cost: money(skr.materials) });
      if (access !== 'none') W.push('Skim adds dry days — the equipment rental may need an extra week (set access weeks).');
    }
    var add = extraHrs(inp); if (add) { hrs += add; lines.push({ item: 'additional labor', hours: add }); }
    hrs = xround(hrs, 1);
    var FL = finishLedger(LG, inp); mat += FL.cost('best');
    var labor = hrs * C.subRate, cost = labor + mat;
    var g = C.gp.limewash, raw = cost / (1 - g) * C.feeFactor;
    var lwFloor = raw < C.gp.limewashMin ? laborFloorExtra(labor) : 0;
    if (lwFloor) { labor += lwFloor; cost += lwFloor; raw = cost / (1 - g) * C.feeFactor; }
    var minHit = inp.apply_minimum !== false && raw < C.gp.limewashMin, partner = num(inp.partner_price);
    var consult = inp.color_consult ? C.colorConsult : 0;
    var price = (minHit ? C.gp.limewashMin : raw) + consult + partner;
    W.push('Lime wash uses the Estimate Guru model (not field-timed; retail Meoded prices — confirm contractor pricing).');
    if (inp.pre1978) W.push('Pre-1978 home: EPA RRP lead-safe practices before any sanding — priced separately.');
    return { job: 'limewash', sqft: sf, access: access, labor_hours: hrs, lines: lines, warnings: W, materials_list: FL.lines, materials_summary: matSummary(FL), other_costs: access !== 'none' ? [{ item: (access === 'lift' ? 'Scissor lift' : 'Scaffold') + ' rental, delivery & floor protection', cost: money(core.accessCost) }] : [],
      gallons: { 'Standard Primer (int)': core.primerGal, 'Meoded Lime Wash Base Coat': core.baseGal, 'Meoded Lime Wash': core.washGal },
      price: { price: money(price), cost: money(cost), labor: money(labor), materials: money(mat), gp_target: g, min_applied: minHit,
               color_consult: consult, partner_passthrough: partner, actual_gp: Math.round((1 - (cost + partner) / price) * 1000) / 10,
               per_sqft: Math.round(price / sf * 100) / 100 },
      note: 'One price (single product system).' };
  }

  // ---------- CABINETS ----------
  function cabinets(inp){
    inp = inp || {}; var K = C.cabinets, W = [], hrs = 0, gPr = 0, gFin = 0, lines = [];
    var cP = num((K.coats || {}).primer), cF = num((K.coats || {}).finish), sP = num((K.spread || {}).primer) || 225, sF = num((K.spread || {}).finish) || 250;
    // Dec 2026: color groups. The main counts are group 1; inp.groups adds more, each its own color and paint or stain.
    // Paint: Extreme Bond primer + tier finish. Stain: gel stain + clear coats (K.stain), same product in every option.
    var KS = K.stain || { stainCoats: 1, clearCoats: 2, spreadStain: 300, spreadClear: 350, laborMult: 1, stain: 'gel_stain', clear: 'cab_clear' };
    var groups = [{ name: inp.group_name || '', color: inp.color || '', finish: inp.finish === 'stain' ? 'stain' : 'paint', counts: inp }].concat((inp.groups || []).map(function(g){ return { name: g.name || '', color: g.color || '', finish: g.finish === 'stain' ? 'stain' : 'paint', counts: g.counts || g }; }));
    var fin = {}, stn = {}, clr = 0, BX = K.boxInteriors || {}, boxOn = !!inp.box_interiors, boxH = 0, pieces = 0;
    groups.forEach(function(G, gi){
      var gh = 0, gp0 = 0, gf0 = 0, gs0 = 0, gc0 = 0, col = String(G.color || '').trim(), stain = G.finish === 'stain';
      Object.keys(K.pieces).forEach(function(k){
        var n = num(G.counts[k]); if (!n) return;
        var pc = K.pieces[k], ph = num(pc.hrs) * (stain ? num(KS.laborMult) || 1 : 1), a = n * num(pc.sqftCoat);
        var gp = stain ? 0 : a * cP / sP, gf = stain ? 0 : a * cF / sF, gs = stain ? a * num(KS.stainCoats) / num(KS.spreadStain) : 0, gc = stain ? a * num(KS.clearCoats) / num(KS.spreadClear) : 0;
        gh += n * ph; gp0 += gp; gf0 += gf; gs0 += gs; gc0 += gc; pieces += n;
        var ln = { item: k.replace(/_/g, ' '), count: n, hours: xround(n * ph, 2), finish: G.finish };
        if (stain) { ln.stain_gal = xround(gs, 2); ln.clear_gal = xround(gc, 2); } else { ln.primer_gal = xround(gp, 2); ln.finish_gal = xround(gf, 2); }
        if (col) ln.color = col; if (G.name) ln.group = G.name;
        lines.push(ln);
      });
      if (boxOn && gh) { var bm = num(BX.materialPct), bl = gh * num(BX.laborPct); boxH += bl; gh += bl; gp0 *= 1 + bm; gf0 *= 1 + bm; gs0 *= 1 + bm; gc0 *= 1 + bm; }
      hrs += gh; gPr += gp0; gFin += gf0; clr += gc0;
      if (gf0) fin[col] = (fin[col] || 0) + gf0;
      if (gs0) stn[col] = (stn[col] || 0) + gs0;
    });
    var box = boxOn && hrs > 0;
    if (box) lines.push({ item: 'spray inside of cabinet boxes', hours: xround(boxH, 2), labor_pct: num(BX.laborPct), material_pct: num(BX.materialPct) });
    var fh = num(inp.fill_handle_holes), nh = num(inp.new_hardware), add = extraHrs(inp);
    if (fh) { hrs += fh * K.fillHoleHrs; lines.push({ item: 'fill handle holes', count: fh, hours: xround(fh * K.fillHoleHrs, 2) }); }
    if (nh) { hrs += nh * K.hardwareHrs; lines.push({ item: 'drill & install new hardware', count: nh, hours: xround(nh * K.hardwareHrs, 2) }); }
    if (add) { hrs += add; lines.push({ item: 'additional labor', hours: add }); }
    hrs = xround(hrs, 2);
    var gp1 = ceil(xround(gPr, 3)), gf1 = 0, mat = {}, LG = new Ledger(), qt = function(g){ var gx = xround(g, 3), wh = Math.floor(gx), rem = gx - wh; return rem <= 0 ? wh : rem <= 0.25 ? wh + 0.25 : wh + 1; };   // one quart beats a gallon; 2+ quarts cost more than a gallon
    if (gp1) LG.coat(K.primer, gPr, gp1);
    Object.keys(fin).forEach(function(c){ var o = ceil(xround(fin[c], 3)); gf1 += o; LG.coat(K.tiers, fin[c], o, 'main', 'Cabinet finish (tier)', c); });
    var gs1 = 0; Object.keys(stn).forEach(function(c){ var o = qt(stn[c]); gs1 += o; LG.coat(KS.stain, stn[c], o, null, null, c); });
    var gc1 = clr ? qt(clr) : 0; if (gc1) LG.coat(KS.clear, clr, gc1);
    if (pieces) LG.rules('cabinets', { '10_pieces': pieces });
    var FL = finishLedger(LG, inp);
    TIERS.forEach(function(t){ mat[t] = FL.cost(t); });
    return { job: 'cabinets', labor_hours: hrs, materials_list: FL.lines, materials_summary: matSummary(FL), gallons: { 'Extreme Bond primer': gp1, 'Finish (tier)': gf1, 'Gel stain': gs1, 'Clear coat': gc1 }, lines: lines, groups: groups.map(function(G){ return { name: G.name, color: G.color, finish: G.finish }; }), box_interiors: box, warnings: W,
      tiers: priceTiers(hrs * C.subRate, mat, C.gp.cabinets, { consult: inp.color_consult === true, partner: inp.partner_price, noMin: inp.apply_minimum === false }),
      tier_products: { basic: C.products.cab_basic.name, better: C.products.cab_better.name, best: C.products.cab_best.name } };
  }

  // ---------- POPCORN ----------
  function popcorn(inp){
    inp = inp || {}; var P = C.popcorn, W = [];
    var sf = 0, rooms = [];
    if (inp.rooms) inp.rooms.forEach(function(r, i){ var a = num(r.length) * num(r.width) || num(r.sqft); sf += a; rooms.push({ room: r.name || ('Room ' + (i + 1)), sqft: a }); });
    if (inp.sqft) sf += num(inp.sqft);
    if (!sf) return { job: 'popcorn', error: 'No ceiling area given' };
    var mult = (inp.asbestos ? P.asbestosMult : 1) * (inp.previously_painted ? P.paintedMult : 1);
    var vol = P.volume.filter(function(v){ return sf <= v[0]; })[0][1];
    if (inp.asbestos) W.push('Asbestos flagged: sheet applies ×1.5 labor. Ray is confirming with PCFW what they do — in Texas, asbestos normally needs a licensed abatement contractor.');
    var remHrs = sf / P.removalRate + sf / P.skimRate;
    var fc = inp.finish_coats == null ? P.finishCoats : Math.max(1, Math.min(3, Math.round(Number(inp.finish_coats)) || P.finishCoats));
    var primeCoats = inp.primer === false ? 0 : 1;
    var IR = C.interior.rates.ceilings, IP = C.interior.primer, c2 = num((C.interior.secondCoat || {}).open) || IR.p2;
    var coatHrs = sf / IP.ceilingRate * primeCoats + sf / IR.p1 + (fc - 1) * sf / c2;   // same as a normal interior ceiling
    var addH = extraHrs(inp);
    var remLabor = remHrs * C.subRate * mult * vol + addH * C.subRate, coatLabor = coatHrs * C.subRate;
    var compoundBuckets = ceil(sf / P.skimSpread / 5), pvaBuckets = primeCoats ? ceil(sf / P.primeSpread / 5) : 0;
    var finRaw = sf / IR.s1 + (fc - 1) * sf / IR.s2, finGal = ceil(xround(finRaw, 3));
    var LG = new Ledger();
    LG.add('s:joint_compound:removal', { cat: 'sundries', item: 'Joint compound — skim after removal (' + C.products.compound_5g.name + ')', unit: 'pail', prod: 'compound_5g', actual: sf / P.skimSpread / 5, order: compoundBuckets, group: 'removal' });
    LG.rules('popcorn', { '1000_sqft': sf }, 'removal');
    if (pvaBuckets) LG.add('c:pva_5g:coating', { cat: 'coatings', item: C.products.pva_5g.name, unit: 'pail', prod: 'pva_5g', actual: sf / P.primeSpread / 5, order: pvaBuckets, group: 'coating' });
    LG.coat('promar_ceil', finRaw, finGal, 'coating');
    var FL = finishLedger(LG, inp);
    var remMat = FL.cost('best', 'removal') + (inp.cleaning ? P.cleaningCost : 0);
    var remCost = remLabor + remMat;
    var remPrice = remCost / (1 - C.gp.popcornRemoval) * C.feeFactor;
    var tiers = {};
    TIERS.forEach(function(t){
      var coatMat = FL.cost(t, 'coating');
      var coatCost = coatLabor + coatMat;
      var coatPrice = coatCost / (1 - C.gp.interior[t]) * C.feeFactor;
      var raw = remPrice + coatPrice, pcFloor = raw < C.gp.popcornMin ? laborFloorExtra(remLabor + coatLabor) : 0;
      if (pcFloor) { coatCost += pcFloor; coatPrice = coatCost / (1 - C.gp.interior[t]) * C.feeFactor; raw = remPrice + coatPrice; }
      var minHit = inp.apply_minimum !== false && raw < C.gp.popcornMin;
      var partner = num(inp.partner_price);
      var price = (minHit ? C.gp.popcornMin : raw) + partner;
      tiers[t] = { price: money(price), removal_price: money(remPrice), coating_price: money(coatPrice),
        cost: money(remCost + coatCost), labor: money(remLabor + coatLabor + pcFloor), labor_floor: money(pcFloor), materials: money(remMat + coatMat),
        gp_target_removal: C.gp.popcornRemoval, gp_target_coating: C.gp.interior[t], min_applied: minHit,
        partner_passthrough: partner, actual_gp: Math.round((1 - (remCost + coatCost + partner) / price) * 1000) / 10 };
    });
    return { job: 'popcorn', sqft: sf, rooms: rooms, materials_list: FL.lines, materials_summary: matSummary(FL), other_costs: inp.cleaning ? [{ item: 'Complimentary cleaning', cost: P.cleaningCost }] : [], labor_hours: xround(remHrs * mult * vol + coatHrs + addH, 1), additional_hours: addH,
      removal_hours: xround(remHrs * mult * vol + addH, 1), coating_hours: xround(coatHrs, 1),
      labor_factors: { asbestos: !!inp.asbestos, previously_painted: !!inp.previously_painted, volume_factor: vol },
      materials: { joint_compound_5gal: compoundBuckets, pva_primer_5gal: pvaBuckets, finish_gallons: finGal },
      finish_texture: inp.finish_texture || 'knockdown', finish_coats: fc, primer_coat: !!primeCoats, warnings: W, tiers: tiers,
      tier_products: { basic: C.products.promar_ceil.name, better: C.products.promar_ceil.name, best: C.products.promar_ceil.name } };
  }

  // ---------- EPOXY ----------
  function epoxy(inp){
    inp = inp || {}; var X = C.epoxy, W = [];
    var sf = area(inp.areas != null ? inp.areas : (inp.sqft != null ? inp.sqft : 0));
    if (!sf) return { job: 'epoxy', error: 'No floor area given' };
    var sys = inp.system === 'solid' ? 'solid' : 'flake';
    var rate = X.partnerRates[sys].filter(function(r){ return sf < r[0]; })[0][1];
    var partnerFloor = sf * rate, cost = partnerFloor, lines = [{ item: (sys === 'solid' ? 'Solid color epoxy' : 'Full flake polyaspartic') + ' (partner)', sqft: sf, rate: rate, cost: money(partnerFloor) }];
    var hrs = 0;
    var cf = pick(X.crack_fill, inp.crack_fill, 'none', W, 'Crack fill'); if (cf.val) { hrs += cf.val; lines.push({ item: 'crack fill (' + cf.key + ')', hours: cf.val }); }
    var mo = pick(X.move_out, inp.move_out, 'none', W, 'Moving items out');
    if (mo.val === 'custom') W.push('Severe move-out needs junk removal: custom quote');
    else if (mo.val) { hrs += mo.val; lines.push({ item: 'move items out (' + mo.key + ')', hours: mo.val }); if (inp.move_back) { hrs += mo.val; lines.push({ item: 'move items back in', hours: mo.val }); } }
    if (inp.stem_walls) { var sw = partnerFloor * X.stemWallPct; cost += sw; lines.push({ item: '8" stem walls (' + (X.stemWallPct * 100) + '% of floor cost)', cost: money(sw) }); }
    var dm = pick(X.demo, inp.floor_demo, 'none', W, 'Floor demo');
    if (dm.val === 'partner') W.push('Heavy floor removal (tile, glue, failed coating): get a partner price and enter it as partner_price');
    else if (dm.val) { var dh = xround(sf / dm.val, 1); hrs += dh; lines.push({ item: 'floor demo: light grind (draft rate ' + dm.val + ' sq ft/hr)', hours: dh }); }
    var add = extraHrs(inp); if (add) { hrs += add; lines.push({ item: 'additional labor', hours: add }); }
    cost += hrs * C.subRate;
    var g = C.gp.epoxy, raw = cost / (1 - g.best) * C.feeFactor, minHit = inp.apply_minimum !== false && raw < g.min, partner = num(inp.partner_price);
    var price = (minHit ? g.min : raw) + partner;
    return { job: 'epoxy', sqft: sf, system: sys, labor_hours: hrs, lines: lines, warnings: W,
      price: { price: money(price), cost: money(cost), labor: money(hrs * C.subRate), materials: money(cost - hrs * C.subRate), gp_target: g.best, min_applied: minHit, partner_passthrough: partner,
               actual_gp: Math.round((1 - (cost + partner) / price) * 1000) / 10 },
      note: 'One price (single product system; tiers were identical in the sheet).' };
  }

  // ---------- REPAIRS ----------
  function repairs(inp){
    inp = inp || {}; var R = C.repairs, W = [], lines = [], cost = 0, highBase = 0;
    var st = area(inp.stucco_sqft != null ? inp.stucco_sqft : inp.stucco);
    if (st) { var sr = R.stucco.filter(function(r){ return st < r[0]; })[0][1]; cost += st * sr; highBase += st * sr; lines.push({ item: 'stucco tear-off & replace', qty: st, rate: sr, cost: money(st * sr) }); }
    ['wood', 'hardie'].forEach(function(mat){
      var m = inp[mat] || {};
      Object.keys(R[mat]).forEach(function(k){
        var q = (k === 'plank' || k === 'panel') ? area(m[k]) : num(Array.isArray(m[k]) ? m[k].reduce(function(s, x){ return s + num(x); }, 0) : m[k]);
        if (!q) return;
        var c = q * R[mat][k]; cost += c; if (k === 'plank' || k === 'panel') highBase += c;
        lines.push({ item: mat + ' ' + k, qty: q, rate: R[mat][k], cost: money(c) });
      });
    });
    var ws = num(inp.window_sills), cc = num(inp.chimney_caps);
    if (ws) { cost += ws * R.windowSill; lines.push({ item: 'stucco window sill', count: ws, cost: ws * R.windowSill }); }
    if (cc) { cost += cc * R.chimneyCap; lines.push({ item: 'chimney cap', count: cc, cost: cc * R.chimneyCap }); }
    if (inp.above_10ft) { var hb = highBase * R.above10Pct; cost += hb; lines.push({ item: 'above 10 ft (+20% of stucco & siding)', cost: money(hb) }); }
    var add = extraHrs(inp); if (add) { cost += add * C.subRate; lines.push({ item: 'additional labor', hours: add, cost: add * C.subRate }); }
    if (!cost) return { job: 'repairs', error: 'No repair quantities given' };
    var raw = cost / (1 - C.gp.repairs) * C.feeFactor, minHit = inp.apply_minimum !== false && raw < C.gp.repairsMin, partner = num(inp.partner_price);
    var price = (minHit ? C.gp.repairsMin : raw) + partner;
    return { job: 'repairs', lines: lines, warnings: W,
      price: { price: money(price), cost: money(cost), labor: money(add * C.subRate), materials: money(cost - add * C.subRate), gp_target: C.gp.repairs, min_applied: minHit, partner_passthrough: partner,
               actual_gp: Math.round((1 - (cost + partner) / price) * 1000) / 10 },
      note: 'One price (partner-priced work; no paint tiers).' };
  }

  var JOBS = { exterior: exterior, interior: interior, cabinets: cabinets, popcorn: popcorn, epoxy: epoxy, repairs: repairs, limewash: limewash };

  function opts(t){ return Object.keys(t).join(' | '); }
  function fields(job){
    var E = C.exterior, I = C.interior;
    var common = 'materials_override ({<line key>: {order, price}} — rep edits to the materials list), materials_extra ([{cat: coatings|sundries, item, unit, qty, price}]), apply_minimum (true default; false skips the project minimum), color_consult (false default; true adds $' + C.colorConsult + '), partner_price ($ from a sub, added with no markup), exclude_sundries (true leaves every sundries line out of the price — still listed), additional_hours, labor_items ([{desc, hours} or {desc, amount ($)}] — extra labor lines; $ converts to hours at the sub rate)';
    var g = {
      exterior: {
        shape: '{ surfaces: { <surface>: { qty, coats (1|2, default 1), surface_type } }, masonry_sealer: true|{coats,surface_type}, primer_gallons, prep: {...}, fence: {...}, doors: [...], ' + common + ' }',
        qty_format: 'a number (already computed), or {length, height} / {length, width}, or a list of those (one per side: front/right/back/left/extra). Counts for windows/doors/shutters/corbels.',
        surfaces: Object.keys(E.surfaces).map(function(k){ var s = E.surfaces[k]; return k + ' — ' + s.label + ': ' + s.unit + '; surface_type ' + opts(E.multipliers[s.mult]) + ' (default ' + s.def + ')' + (k === 'floor' ? '; finish heavyshield (default) | transparent | semi | solid' : '') + (k === 'ceiling' ? '; finish paint|transparent|semi|solid|gel_stain' : '') + (k === 'pergola' ? '; finish paint|transparent|semi|solid' : ''); }),
        masonry_sealer: 'Loxon Conditioner over the siding area; surface_type ' + opts(E.multipliers.sealer),
        doors: '[ { kind entry|garage, width (ft), height (ft), qty (default 1), material ' + opts(E.doorItems.material) + ' (default wood), finish paint|stain (stain = gel stain + clear coats), coats 1|2 (default 2), primer_coats 0-2 (paint only), frame true|false (frame/jamb trim = 2 × height + width LF), sides 1|2 (entry doors only, default 1) } ] — priced at the exterior tier GP and never counted toward the project minimum',
        fence: '{ length (LF), height (ft), sides 1|2 (default 1), finish transparent|semi|solid|paint (default transparent), coats 1|2 (default per finish), wash true|false (default false), style ' + opts(E.fence.style) + ', condition ' + opts(E.fence.condition) + ', wash true|false, gates } — one price added equally to every tier, at its own ' + Math.round(C.gp.fence * 100) + '% GP',
        prep: Object.keys(E.prep).map(function(k){ return k + ': ' + opts(E.prep[k]); }),
        prep_sizes: 'pressure_wash small <1,500 sf home, medium 1,501–3,500, large 3,500–5,000, xl 5,000–6,000 or outbuildings; surface_cleaning small ≤300 sf, medium 301–600 (driveway), large 601–1,000, extensive 1,000–2,000; crack_fill light 1–10 cracks, moderate 11–25, heavy 26–50, severe 51+; scraping light spots, moderate multiple areas, heavy widespread, severe full failure; stucco/wood_rot/drywall small = smaller than a softball, large = partner price; hard_to_reach light 30\' peaks/roof walking, moderate walk-boards, heavy lift'
      },
      interior: {
        shape: '{ rooms: [ {name, length, width, height, doors, windows_framed, windows_unframed, wall_coats, ceiling_coats, base_coats, door_coats, frame_coats, crown_coats, window_coats, primer: {walls, ceilings, base, doors, frames, crown, windows: primer coats 0-2}} ], paint: {walls,ceilings,base,doors,frames,crown,windows: true|false}, surface_types: {walls, ceilings, base, doors, frames, crown, windows}, railings: {areas:[{height,length}], coats, primer_coats, surface_type}, wainscoting: {areas, coats, primer_coats, surface_type}, wallpaper_removal: {areas, coats (0-2), primer_coats, surface_type}, plantation_shutters: {count}, limewash: {sqft or areas}, skim_sanding: {scuff_sqft, prime_sqft, skim_smooth_sqft, skim_textured_sqft}, primer_gallons, prep: {...}, drywall_repairs: [{type,count}], drywall_replace: [{type,count}], drywall_texture: {type, sqft} or a list of them, drywall_spot_primer: true|false (default true: spot-prime repairs/sheets), ' + common + ' }',
        coats: '0, 1 or 2 per surface per room (default 1). Set paint.<surface>=false to skip a surface everywhere. Optional per room cut_in: open|tight sets the walls & ceilings 2nd-coat speed (default: auto by room name and floor area).',
        measures: 'Wall sq ft = (length+width)×2×height, no door/window deduction. Baseboard & crown = perimeter × ' + I.trimFactor + '. Each door = ' + I.doorSqft + ' sq ft, each frame = ' + I.frameSqft + ' sq ft. Each framed window (casing, stool, apron) = ' + I.windowFramedSqft + ' sq ft, each unframed window (drywall returns + sill) = ' + I.windowUnframedSqft + ' sq ft, both in trim paint. Closets can be one combined "room".',
        surface_types: 'walls ' + opts(I.multipliers.walls) + ' (default textured); ceilings ' + opts(I.multipliers.ceilings) + ' (default textured); base/doors/frames/crown ' + opts(I.multipliers.trim) + '; railings ' + opts(I.multipliers.railings) + '; wainscoting ' + opts(I.multipliers.wainscoting) + '; wallpaper ' + opts(I.multipliers.wallpaper) + ' (standard = skim smooth, texture = re-texture)',
        prep: Object.keys(I.prep).map(function(k){ return k + ': ' + opts(I.prep[k]); }),
        prep_sizes: 'staircase small ≤6 steps, medium 7–19, large 20–29, xl 30+; caulking light 1–10 cracks … severe 51+; sanding small ≤1 room, moderate 2–4, heavy 5–10',
        drywall: 'Each repair/sheet adds its materials (compound, tape, patch, sheet, screws) and spot primer (Standard Primer, labor at the spot-prime speed); texture adds texture mix or compound. repairs ' + opts(I.drywallRepair) + '; replace ' + opts(I.drywallReplace) + '; texture ' + opts(I.drywallTexture),
        drafts: 'limewash and skim_sanding are Estimate Guru draft models; plantation_shutters is a placeholder (not priced yet)'
      },
      cabinets: { shape: '{ ' + Object.keys(C.cabinets.pieces).join(', ') + ', fill_handle_holes, new_hardware (counts), box_interiors (true = spray inside of boxes), ' + common + ' }' },
      popcorn: { shape: '{ rooms: [ {name, length, width} ] or sqft, finish_coats: 1|2|3 (default 2), primer: true|false (PVA coat, default true), asbestos: bool, previously_painted: bool, cleaning: bool (+$' + C.popcorn.cleaningCost + '), finish_texture: lvl4_smooth|knockdown|orange_peel, partner_price, additional_hours, labor_items (extra labor is priced with the removal, at the removal GP) }',
        how: 'Removal (one price, ' + C.gp.popcornRemoval * 100 + '% GP) + tiered coating (PVA primer + 2 finish coats: ' + C.products.promar_ceil.name + ' / ' + C.products.int_better.name + ' / ' + C.products.int_best.name + '). Volume labor factor: ≤1,000 sf ×1, ≤1,500 ×0.85, above ×0.65.' },
      epoxy: { shape: '{ sqft or areas: [{width,length}], system: flake|solid, crack_fill: ' + opts(C.epoxy.crack_fill) + ', move_out: ' + opts(C.epoxy.move_out) + ', move_back: bool, stem_walls: bool, floor_demo: ' + opts(C.epoxy.demo) + ', partner_price, additional_hours }',
        sizes: 'crack_fill light 1–5 cracks, moderate 6–10, heavy 11–25, severe 26+; move_out light a few small items, moderate several (workbench, bikes), heavy full garage; floor_demo light_grind = old sealer/paint, heavy_removal = tile/glue/failed coating (partner price)' },
      limewash: { shape: '{ sqft or areas: [{length, height}] (wall area), primer: bool (multi-purpose primer first), base_coats (default ' + C.limewash.baseCoats + '), wash_coats (default ' + C.limewash.washCoats + '), access: none|scaffold|lift, access_weeks (default 1), skim: none|smooth|textured, skim_sqft (default = wall area), pre1978: bool, ' + common + ' }',
        how: 'Meoded Base Coat + Lime Wash. Hours = application + height % (lift) + fixed hrs, plus ' + Math.round(C.limewash.cushionPct * 100) + '% cushion, plus equipment setup. Equipment rental, delivery and floor protection are costs marked up at the lime wash GP. Interior lime wash on a regular interior job can also go in the interior inputs (no equipment).' },
      repairs: { shape: '{ stucco_sqft, wood: {plank: sqft|{length,height}, panel, fascia: LF, soffit: LF, trim: LF}, hardie: {same}, window_sills: count, chimney_caps: count, above_10ft: bool, additional_hours, partner_price }' }
    };
    return g[job] || { error: 'job_type must be one of ' + Object.keys(JOBS).join(', ') };
  }

  function run(job, inputs){
    var f = JOBS[job];
    if (!f) return { error: 'job_type must be one of ' + Object.keys(JOBS).join(', ') };
    try { return f(inputs || {}); } catch (e) { return { error: 'Estimator error: ' + (e && e.message) }; }
  }

  root.PCEstimator = { run: run, fields: fields, config: C, cutClass: cutClass, _internal: { matPrice: matPrice, sheetGal: sheetGal } };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.PCEstimator;
