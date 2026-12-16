#!/usr/bin/env python3
"""ACC-H1: the Guru Hub shows only a member's Gurus. Needs Playwright + the e2e mock (tests/tools/e2e/mock.js).
Usage: python3 tests/tools/access/hub-access.py   (prints PASS/FAIL lines and exits 1 on any failure)"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[3]
MOCK = (ROOT / "tests/tools/e2e/mock.js").read_text()
APP = (ROOT / "apps/paint-guru/index.html").as_uri()
CASES = [  # (gurus, admin, expected rail entries, budget page blocked?)
  (["ops"], False, ["Home", "Ops Guru"], True),
  (["estimate", "sales", "budget"], False, ["Home", "Estimate Guru", "Budget Guru", "Sales Guru"], False),
  ([], True, ["Home", "Estimate Guru", "Budget Guru", "Sales Guru", "Chief of Staff", "Ops Guru", "Test Guru", "Process Map"], False),
]
async def case(b, gurus, admin, want, blocked):
  pg = await b.new_page(viewport={"width": 1280, "height": 800}); errs = []
  pg.on("pageerror", lambda e: errs.append(str(e)))
  await pg.add_init_script(MOCK + f"""
  (function(){{ const u0=window.claude.use; window.claude.use=async k=>{{ if(k==='user') return {{id:async()=>'u-x',isOwner:async()=>{str(admin).lower()},canEdit:async()=>true,name:async()=>'X',email:async()=>'x@x.com',gurus:async()=>{gurus}}}; return u0(k); }}; }})();""")
  await pg.goto(APP); await pg.wait_for_timeout(2000)
  nav = [t.replace("↗", "").strip() for t in await pg.evaluate("[...document.querySelectorAll('#rail-gurus a')].map(a=>a.textContent)")]
  await pg.goto(APP + "#budget"); await pg.wait_for_timeout(1200)
  is_blocked = "don't have access" in (await pg.evaluate("document.body.innerText"))
  await pg.close()
  ok = nav == want and is_blocked == blocked and not errs
  print(("PASS" if ok else "FAIL"), f"gurus={gurus} admin={admin}: tabs={nav} budget_blocked={is_blocked} errors={errs[:2]}")
  return ok
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(); res = [await case(b, *c) for c in CASES]; await b.close()
  print(f"SUMMARY {sum(res)} passed / {len(res)}"); sys.exit(0 if all(res) else 1)
asyncio.run(main())
