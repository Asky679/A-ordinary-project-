from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from PIL import Image
import os,json
out=Path(os.environ['TEMP'])/'wayforward-no-wipes';out.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',headless=True)
 for mode in ['no-preference','reduce']:
  page=b.new_page(viewport={'width':1280,'height':707},reduced_motion=mode)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto('http://127.0.0.1:18746/',wait_until='networkidle');page.wait_for_timeout(1400)
  page.evaluate('''()=>{window.wipes=[];new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>{if(n.nodeType===1&&(n.matches('.symmetric-reveal,.harbor-passage')||n.querySelector('.symmetric-reveal,.harbor-passage')))wipes.push(n.className)}))).observe(document.body,{subtree:true,childList:true})}''')
  assert page.locator('.landing-links,[data-landing-top]').count()==0
  page.screenshot(path=str(out/f'{mode}-start.jpg'),quality=72)
  page.locator('.landing-primary').click();page.wait_for_timeout(2900)
  expect(page.locator('#register-form')).to_be_visible()
  def current():return page.locator('[data-auth-slide][aria-pressed=true]').get_attribute('data-auth-slide')
  shots=[];states=[current()]
  for i in range(3):
   path=out/f'{mode}-slide-{i}.jpg';page.screenshot(path=str(path),quality=70);shots.append(path)
   if mode=='no-preference':
    page.wait_for_function('(next)=>document.querySelector(`[data-auth-slide="'+str((i+1)%3)+'"]`).getAttribute("aria-pressed")==="true"',timeout=5200)
    page.wait_for_timeout(850)
   else:page.wait_for_timeout(4300)
   states.append(current())
  if mode=='no-preference':assert states==['0','1','2','0'],states
  else:assert states==['0']*4,states
  assert page.locator('.auth-motion-toggle').count()==0
  page.locator('[data-auth-slide="1"]').click();page.wait_for_timeout(800)
  assert current()=='1'
  page.wait_for_timeout(4400);assert current()=='1'
  page.locator('[data-auth-close]').first.click();expect(page.locator('.auth-card')).not_to_be_visible()
  page.locator('.landing-primary').click();page.locator('[data-auth-tab=login]').click()
  page.locator('[name=account]').fill('demo');page.locator('#login-password').fill('demo2026');page.locator('#login-form [type=submit]').click()
  expect(page.locator('.golden-city')).to_be_visible()
  page.locator('.city-landmark[data-destination=jobs]').click();page.locator('.city-place-enter').click();expect(page.locator('.gold-room[data-room=jobs]')).to_be_visible(timeout=8000)
  page.locator('.gold-room-primary').click();expect(page.locator('body')).to_have_attribute('data-harbor-view','work')
  page.screenshot(path=str(out/f'{mode}-career-sky.jpg'),quality=72)
  page.locator('.map-home').click();expect(page.locator('.golden-city')).to_be_visible()
  assert page.evaluate('wipes')==[]
  assert not errors,errors
  strip=Image.new('RGB',(1200,221))
  for i,path in enumerate(shots):strip.paste(Image.open(path).resize((400,221)),(400*i,0))
  strip.save(out/f'{mode}-rotation.jpg',quality=85)
  (out/f'{mode}-report.json').write_text(json.dumps({'states':states,'wipes':page.evaluate('wipes'),'errors':errors},indent=2),encoding='utf-8')
  print('PASS',mode,'no nav/wipes/pause button; 4s dwell loop, focused dots hold; account, city, jobs and return')
  page.close()
 b.close()
