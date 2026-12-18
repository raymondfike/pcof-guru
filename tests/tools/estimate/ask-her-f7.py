"""HAR-08 (Dec 18, 2026): Ask Her gets the F7 sales playbook in the Lovable app.
With a stub window.claude (sample + f7, no real model), checks:
  a) when f7 is available: Ask Her sends f7_lookup, f7_pages and f7_ray_notes, the prompt carries the F7 briefing
     fetched from the server (f7.summary) and "F7 PLAYBOOK: ON" with the Say/Play answer format, and the old
     5-step sales paragraph is gone (F7 text must never be in this public page source);
  b) the f7_lookup tool really calls f7.search and returns its text;
  c) when f7 is not available (e.g. the Claude artifact): no F7 tools and the "not available" line;
  d) the Field Reference points to Ask Her for F7 and holds no F7 content."""
import asyncio, json, sys
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8766/guru-apps/estimate-guru.html"

STUB = r"""
(function(withF7){
  window.__seen = [];
  var sample = async function(turns, opts){
    var names = (opts.tools || []).map(function(t){ return t.name; });
    var f7tool = (opts.tools || []).find(function(t){ return t.name === 'f7_lookup'; });
    var out = f7tool ? await f7tool.execute({ query: 'talk to my spouse' }) : null;
    window.__seen.push({ prompt: turns[0].content, tools: names, f7out: out });
    if (opts.onText) opts.onText({ text: 'ok' });
    return { text: 'ok', truncated: false };
  };
  sample.limits = async function(){ return { images: true, tools: { maxCount: 12 } }; };
  var f7 = { search: async function(q){ window.__f7q = q; return 'PLAYS FOR THIS: Spouse → p.104\n=== F7 p.104 · stub ==='; },
             pages: async function(){ return ''; }, notes: async function(){ return ''; }, contents: async function(){ return ''; },
             summary: async function(){ return 'F7STUB-BRIEFING'; } };
  window.claude = { use: async function(n){
    if (n === 'sample') return sample;
    if (n === 'f7') return withF7 ? f7 : null;
    return null; } };
})(%s);
"""

async def run(p, with_f7):
    b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 1280, "height": 860})
    await pg.add_init_script(STUB % ("true" if with_f7 else "false"))
    await pg.goto(URL); await pg.wait_for_timeout(1500)
    await pg.click("#tab-chat"); await pg.wait_for_timeout(400)
    await pg.fill("#input", "They want to talk to their spouse first"); await pg.wait_for_timeout(100)
    await pg.click("#send-btn"); await pg.wait_for_timeout(1200)
    seen = await pg.evaluate("window.__seen"); q = await pg.evaluate("window.__f7q || null")
    ref = await pg.evaluate("(document.getElementById('ref-process')||{}).innerText || ''")
    await b.close()
    return seen, q, ref

async def main():
    fails = []
    async with async_playwright() as p:
        seen, q, ref = await run(p, True)
        if not seen: fails.append("Ask Her never called sample")
        else:
            s = seen[-1]
            for t in ["f7_lookup", "f7_pages", "f7_ray_notes"]:
                if t not in s["tools"]: fails.append(f"missing tool {t}: {s['tools']}")
            for must in ["F7 PLAYBOOK: ON", "F7STUB-BRIEFING", '"Say:"', '"Play:"', "Paint Corps Frisco sells with the F7 process"]:
                if must not in s["prompt"]: fails.append(f"prompt lacks {must!r}")
            if "PAINT CORPS FRISCO SALES PROCESS" in s["prompt"]: fails.append("old 5-step sales paragraph still in the prompt")
            if not (s["f7out"] or "").startswith("PLAYS FOR THIS") or q != "talk to my spouse": fails.append(f"f7_lookup didn't call f7.search: {q!r} {s['f7out']!r}")
        if "Sales process: F7" not in ref or "Ask Her in the Paint Guru app" not in ref: fails.append("Field Reference lacks the F7 pointer")
        if any(m in ref for m in ["Disarm", "OLD CARTS", "Red Zone", "Fast Resolution"]): fails.append("Field Reference holds F7 content")
        seen2, _, _ = await run(p, False)
        if not seen2: fails.append("(no f7) Ask Her never called sample")
        else:
            s = seen2[-1]
            if any(t.startswith("f7_") for t in s["tools"]): fails.append(f"(no f7) F7 tools offered: {s['tools']}")
            if "F7 PLAYBOOK: not available" not in s["prompt"]: fails.append("(no f7) missing the not-available line")
            if "F7STUB-BRIEFING" in s["prompt"]: fails.append("(no f7) briefing leaked into the prompt")
    print("HAR-08", "PASS" if not fails else "FAIL", *fails, sep="\n  ")
    sys.exit(1 if fails else 0)
asyncio.run(main())
