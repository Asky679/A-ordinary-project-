from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import os
out=Path(os.environ['TEMP'])/'wayforward-direct-jobs';out.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',headless=True)
 for width,height,mode in [(1440,900,'no-preference'),(1280,707,'no-preference'),(1024,768,'reduce')]:
  page=b.new_page(viewport={'width':width,'height':height},reduced_motion=mode)
  page.add_init_script("localStorage.setItem('careernav-auth-token','wayforward-local-visual-preview')")
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto('http://127.0.0.1:18746/#jobs?lobby=1',wait_until='networkidle')
  expect(page.locator('.gold-room-primary')).to_have_text('打开岗位目录 ↗')
  page.locator('.gold-room-primary').click()
  expect(page.locator('.job-signal-deck')).to_have_attribute('data-state','idle')
  expect(page.locator('#job-search')).not_to_be_visible()
  page.locator('[data-launch-mode=match]').click()
  expect(page.locator('#job-search .resume-context')).to_contain_text('Java')
  page.locator('#job-search-submit').click()
  expect(page.locator('.job-signal-deck')).to_have_attribute('data-state','ready')
  page.screenshot(path=str(out/f'jobs-{width}.jpg'),quality=78)
  page.locator('.back-link').click();expect(page.locator('.gold-room[data-room=jobs]')).to_be_visible()
  for route in ['jobs','jobs?atlas=1','jobs?skill=java','jobs?sky=1','jobs?planet=101&star=java']:
   page.goto('http://127.0.0.1:18746/#'+route,wait_until='networkidle')
   if 'planet=' in route:expect(page.locator('.job-posting')).to_be_visible()
   else:expect(page.locator('[data-launch-mode=match]')).to_be_visible()
   assert page.locator('.reference-sky,.skill-room,.atlas-link').count()==0
  assert not errors,errors
  print('PASS',width,'lobby / full-screen entry / legacy routes / return / no JS errors',flush=True)
  page.close()
 b.close()
