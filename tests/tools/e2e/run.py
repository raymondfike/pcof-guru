import asyncio, json, re
from playwright.async_api import async_playwright
MOCK=open('/tmp/e2e/mock.js').read()
EG='file:///home/claude/pcof-guru/apps/estimate-guru/index.html'
PG='file:///home/claude/pcof-guru/apps/paint-guru/index.html'
R=[]
def ok(name, cond, detail=''): R.append((name, bool(cond), detail)); print(('PASS ' if cond else 'FAIL ')+name+('  — '+str(detail) if detail else ''))
async def page(b, url, seed=None, vw=1280, vh=900):
  pg=await b.new_page(viewport={'width':vw,'height':vh}); errs=[]
  pg.on('pageerror', lambda e: errs.append(str(e)))
  await pg.add_init_script('window.__seed='+json.dumps(seed or {})+';'+MOCK)
  await pg.goto(url); await pg.wait_for_timeout(2000); return pg, errs
async def click_text(pg, sel, text):
  return await pg.evaluate("([s,t])=>{const b=[...document.querySelectorAll(s)].find(x=>x.offsetParent!==null&&x.textContent.replace(/\\s+/g,' ').trim().endsWith(t)); if(b){b.click();return true} return false}", [sel,text])
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    pg,errs=await page(b, EG)
    # 1 customer
    await pg.fill('input[placeholder="Homeowner name"]','ZZTEST-E2E Customer')
    await pg.fill('input[placeholder="Street, city, ZIP"]','1 ZZTEST Way, Testville, TX 00001')
    phone = await pg.query_selector('#estimate input[type="tel"]')
    if phone: await phone.fill('(000) 000-0001')
    # 2 interior package + rooms
    ok('Add Interior package', await click_text(pg,'button','Interior')); await pg.wait_for_timeout(500)
    for r in ['Living Room','Bedroom','Kitchen']:
      ok(f'Add room: {r}', await click_text(pg,'button','+ '+r)); await pg.wait_for_timeout(250)
    await pg.wait_for_timeout(800)
    prices=await pg.evaluate("document.querySelector('.ex-pkg-prices')?.textContent||''")
    nums=[float(x.replace(',','')) for x in re.findall(r'\$([\d,]+)',prices)]
    ok('Three tier prices show', len(nums)>=3 and all(n>0 for n in nums), prices.strip())
    ok('Prices rise Basic ≤ Better ≤ Best', len(nums)>=3 and nums[0]<=nums[1]<=nums[2], nums[:3])
    sticky=await pg.evaluate("document.querySelector('.ex-sticky')?.innerText.replace(/\\s+/g,' ')||''")
    ok('Floating total bar shows', '$' in sticky, sticky[:90])
    # 3 save
    await pg.wait_for_timeout(3000)
    st=await pg.evaluate('window.__store'); ests=[k for k in st if k.startswith('estimates/')]
    ok('Estimate saved to the database', len(ests)==1, ests)
    est=st[ests[0]] if ests else {}
    ok('Saved customer and rooms', est.get('customer',{}).get('name')=='ZZTEST-E2E Customer' and len(est.get('packages',[{}])[0].get('rooms',[]))==3)
    # 4 mark sold: status button cycles draft->proposed->sold
    for i in range(2):
      await pg.evaluate("document.querySelector('.ex-pkg .ex-status').click()"); await pg.wait_for_timeout(300)
    lab=await pg.evaluate("document.querySelector('.ex-pkg .ex-status').textContent")
    ok('Package marked Sold', lab.strip()=='Sold', lab)
    await pg.wait_for_timeout(6000)
    st=await pg.evaluate('window.__store'); est=st[ests[0]]; pk=est['packages'][0]
    sold=pk.get('sold') or {}
    ok('Sold details stamped (price, labor, hours, tier)', sold.get('price',0)>0 and sold.get('labor',0)>0 and sold.get('hours',0)>0 and sold.get('tier'), {k:sold.get(k) for k in ['price','labor','hours','tierLabel','products']})
    calls=await pg.evaluate('window.__calls')
    inbox=[c for c in calls if c['tool']=='create_file' and c['args'].get('parentId')=='1dfeaRiknz1gONcsR1ZLNRtOw0Eppr0N8']
    ok('Sold job sent to the Ops inbox (Drive)', len(inbox)==1, [c['args'].get('title') for c in inbox])
    evs=[k for k in st if k.startswith('events/sold-')]
    ok('Sold job event written for Ops', len(evs)==1 and st[evs[0]].get('processed') is False, evs)
    if inbox:
      pl=json.loads(inbox[0]['args'].get('textContent','{}'))
      ok('Inbox payload has customer, address, value, labor', pl.get('customer')=='ZZTEST-E2E Customer' and pl.get('address') and pl.get('value',0)>0 and pl.get('sold',{}).get('labor',0)>0, {k:pl.get(k) for k in ['customer','value','pkg','jobType']})
    ok('No page errors in Estimate Guru', not errs, errs[:3])
    # 5 reopen from Saved in a fresh session
    pg2,errs2=await page(b, EG, seed=st)
    await pg2.evaluate("[...document.querySelectorAll('button.ex-btn')].find(b=>b.textContent==='Saved').click()"); await pg2.wait_for_timeout(600)
    opened=await pg2.evaluate("(()=>{const r=[...document.querySelectorAll('.ex-saved-open')].find(x=>x.textContent.includes('ZZTEST-E2E'));if(r){r.click();return true}return false})()")
    await pg2.wait_for_timeout(1200)
    ok('Saved estimate reopens from Saved', opened)
    prices2=await pg2.evaluate("document.querySelector('.ex-pkg-prices')?.textContent||''")
    ok('Reopened estimate shows the same prices', prices2.strip()==prices.strip(), prices2.strip())
    calls2=await pg2.evaluate('window.__calls'); inbox2=[c for c in calls2 if c['tool']=='create_file' and c['args'].get('parentId')=='1dfeaRiknz1gONcsR1ZLNRtOw0Eppr0N8']
    await pg2.wait_for_timeout(4000); calls2=await pg2.evaluate('window.__calls'); inbox2=[c for c in calls2 if c['tool']=='create_file' and c['args'].get('parentId')=='1dfeaRiknz1gONcsR1ZLNRtOw0Eppr0N8']
    ok('Reopening does not send the job to Ops twice', len(inbox2)==0, len(inbox2))
    ok('No page errors on reopen', not errs2, errs2[:3])
    # phone width check
    pg3,errs3=await page(b, EG, seed=st, vw=390, vh=844)
    ow=await pg3.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1")
    ok('Phone width: no sideways scrolling', ow)
    # 6 Ops picks it up
    st2=await pg2.evaluate('window.__store')
    pgo,erro=await page(b, PG+'#ops', seed=st2)
    await pgo.wait_for_timeout(4000)
    so=await pgo.evaluate('window.__store')
    jobs=[k for k in so if k.startswith('ops_jobs/')]
    ok('Ops Guru created the job from the sold estimate', len(jobs)==1, jobs)
    if jobs:
      j=so[jobs[0]]
      ok('Ops job has customer, value and sold labor', j.get('customer')=='ZZTEST-E2E Customer' and (j.get('value') or 0)>0 and ((j.get('source') or {}).get('sold') or {}).get('labor',0)>0, {'value':j.get('value'),'labor':((j.get('source') or {}).get('sold') or {}).get('labor')})
    ev=so.get(evs[0]) if evs else None
    ok('Sold event marked processed', ev and ev.get('processed') is True)
    board=await pgo.evaluate("document.querySelector('.ops .board')?.innerText||''")
    ok('Job shows on the Ops board', 'ZZTEST-E2E' in board)
    ok('No page errors in Ops Guru', not erro, erro[:3])
    await b.close()
  print('\nSUMMARY', sum(1 for r in R if r[1]), 'passed /', len(R))
asyncio.run(main())
