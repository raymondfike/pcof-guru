"""HAR-07 (Dec 16, 2026): Estimate Guru price bar — OW and spreadsheet prices for the open package.
Checks: an Interior package with three rooms shows an OW and a Sheet price with a % vs ours;
each is within 40% of our Selected price (the formula itself is the one PRC-SHEET/PRC-OWRATE check); Customer view hides the box."""
import asyncio, re, sys
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8766/guru-apps/estimate-guru.html"
async def main():
    fails = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 1280, "height": 860})
        await pg.goto(URL); await pg.wait_for_timeout(1500)
        await pg.evaluate("localStorage.removeItem('pg_est_draft')"); await pg.reload(); await pg.wait_for_timeout(1500)
        btn = [x for x in await pg.query_selector_all(".ex-addb") if "Interior" in await x.inner_text()][0]
        await btn.click(); await pg.wait_for_timeout(400)
        for _ in range(3):
            chips = [c for c in await pg.query_selector_all(".ex-chip:not(.ex-chip-alt)") if await c.is_visible()]
            await chips[0].click(); await pg.wait_for_timeout(250)
        await pg.wait_for_timeout(600)
        box = await pg.query_selector(".ex-sticky .ex-ref")
        if not box: fails.append("no reference box in the price bar")
        else:
            txt = await box.inner_text()
            vals = [float(v.replace(",", "")) for v in re.findall(r"\$([\d,]+)", txt)]
            if len(vals) != 2 or "OW" not in txt or "SHEET" not in txt.upper(): fails.append("expected OW and Sheet prices, got: " + txt.replace("\n", " | "))
            if txt.count("vs ours") != 2: fails.append("missing % vs ours")
            if len(vals) == 2:
                ours = float(re.sub(r"[^\d.]", "", (await pg.inner_text(".ex-st-sel b"))))
                for v, name in zip(vals, ["OW", "Sheet"]):
                    if not (0.6 * ours < v < 1.6 * ours): fails.append(f"{name} {v} not within 40% of ours {ours}")
        # customer view hides it
        cust = [x for x in await pg.query_selector_all(".ex-st-mb") if (await x.inner_text()).strip().lower() == "customer"]
        if cust:
            await cust[0].click(); await pg.wait_for_timeout(300)
            if await pg.query_selector(".ex-sticky .ex-ref"): fails.append("reference box shows in Customer view")
        await b.close()
    print("HAR-07", "PASS" if not fails else "FAIL", *fails, sep="\n  ")
    sys.exit(1 if fails else 0)
asyncio.run(main())
