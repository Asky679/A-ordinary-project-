"""Check the desktop carousel and capture its real rendered transition."""
import json, os, time
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright, expect

out=Path(os.environ['TEMP'])/'wayforward-auth-carousel';out.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge',headless=True)
    for mode in ['no-preference','reduce']:
        folder=out/mode;folder.mkdir(exist_ok=True)
        page=browser.new_page(viewport={'width':1280,'height':707},reduced_motion=mode)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto('http://127.0.0.1:18746/',wait_until='networkidle')
        page.locator('.landing-primary').click();page.wait_for_timeout(2800)
        assert page.locator('.auth-motion-toggle').count()==0
        copy=page.locator('.auth-slide-copy')
        original=copy.bounding_box()
        shots=[];frames=[]
        for at in [0,.09,.2,.35,.55,.8,1.05]:
            if at==0:
                start=time.monotonic()
                page.locator('[data-auth-slide="1"]').click()
            delay=at-(time.monotonic()-start)
            if delay>0:page.wait_for_timeout(delay*1000)
            state=copy.evaluate('e=>({text:e.innerText,opacity:[...e.children].map(c=>+getComputedStyle(c).opacity),x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})')
            state['elapsed']=round(time.monotonic()-start,3)
            path=folder/f'frame-{len(frames)}.jpg';page.screenshot(path=str(path),quality=65)
            shots.append(path);frames.append(state)
        assert '你的每段经历' in frames[-1]['text']
        assert frames[-1]['opacity']==[1,1]
        assert all(abs(f['x']-original['x'])<1 and abs(f['y']-original['y'])<1 for f in frames)
        # Focused pagination holds the chosen text; returning to the form resumes it.
        page.wait_for_timeout(4400)
        assert page.locator('[data-auth-slide="1"]').get_attribute('aria-pressed')=='true'
        page.locator('#register-form [name=username]').focus()
        page.wait_for_timeout(3500)
        assert page.locator('[data-auth-slide="1"]').get_attribute('aria-pressed')=='true'
        if mode=='no-preference':
            page.wait_for_function('document.querySelector("[data-auth-slide=\\"2\\"]").getAttribute("aria-pressed")==="true"',timeout=1500)
            page.wait_for_timeout(850)
            assert '把每一次练习' in copy.inner_text()
        else:
            page.wait_for_timeout(1500)
            assert page.locator('[data-auth-slide="1"]').get_attribute('aria-pressed')=='true'
        # Interrupt two transitions: final copy, indicator, and visibility must agree.
        page.locator('[data-auth-slide="0"]').click()
        page.wait_for_timeout(60)
        page.locator('[data-auth-slide="2"]').click()
        page.wait_for_timeout(850)
        assert '把每一次练习' in copy.inner_text()
        assert copy.evaluate('e=>[...e.children].every(c=>+getComputedStyle(c).opacity===1)')
        page.locator('[data-auth-close]').first.click()
        page.locator('.landing-primary').click();page.wait_for_timeout(2800)
        assert copy.evaluate('e=>[...e.children].every(c=>+getComputedStyle(c).opacity===1)')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        strip=Image.new('RGB',(1280,398))
        for i,path in enumerate(shots):
            thumb=Image.open(path).resize((320,177));strip.paste(thumb,((i%4)*320,(i//4)*199))
        strip.save(folder/'filmstrip.jpg',quality=82)
        (folder/'report.json').write_text(json.dumps({'viewport':'1280x707','mode':mode,'frames':frames,'errors':errors,'checks':['pause control absent','copy bounds stable','4s dwell','focused dots hold','rapid selection','reopen visible','no overflow']},ensure_ascii=False,indent=2),encoding='utf-8')
        print('PASS',mode,folder)
        page.close()
    browser.close()
