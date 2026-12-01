"""Desktop photographic city + room navigation. Uses the isolated preview fixture."""
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import os
out=Path(os.getenv('TEMP','.'))/'wayforward-golden-city'
out.mkdir(exist_ok=True)
base='http://127.0.0.1:18746/'
with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge',headless=True)
    for width,height,motion in [(1440,900,'no-preference'),(1280,707,'no-preference'),(1024,768,'reduce')]:
        page=browser.new_page(viewport={'width':width,'height':height},reduced_motion=motion)
        page.add_init_script("localStorage.setItem('careernav-auth-token','wayforward-local-visual-preview')")
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base+'#home',wait_until='networkidle')
        page.wait_for_timeout(700)
        assert page.locator('canvas').count()==0
        assert page.locator('.city-map-art').evaluate('(e)=>e.complete && e.naturalWidth>1500')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight')
        card=page.locator('#city-place-card')
        entry=card.locator('.city-place-enter')
        expect(card).to_be_hidden()
        assert page.locator('.city-landmark[aria-expanded=true]').count()==0
        page.screenshot(path=str(out/f'city-{width}.jpg'),quality=75)
        assert page.locator('.city-map-tools,.city-map-drag,[data-map-action]').count()==0
        before=page.locator('.city-map-plane').get_attribute('style')
        page.mouse.move(width*.55,height*.85);page.mouse.down();page.mouse.move(width*.55+65,height*.85-35,steps=8);page.mouse.up()
        page.mouse.wheel(0,-400);page.keyboard.press('+');page.wait_for_timeout(250)
        assert page.locator('.city-map-plane').get_attribute('style')==before
        observatory=page.locator('.city-landmark[data-destination=jobs]')
        observatory.hover()
        expect(card).to_be_hidden()
        observatory.focus()
        expect(card).to_be_hidden()
        page.keyboard.press('Enter')
        expect(entry).to_be_focused()
        page.keyboard.press('Escape')
        expect(card).to_be_hidden()
        expect(observatory).to_be_focused()
        page.locator('[data-city-select=interview]').click()
        expect(card.locator('h2')).to_have_text('面试咖啡馆')
        observatory.click()
        expect(card.locator('h2')).to_have_text('职业天文馆')
        page.mouse.click(width*.55,height*.82)
        expect(card).to_be_hidden()
        for route in ['studio','interview','growth','project','jobs']:
            page.goto(base+'#home',wait_until='networkidle');page.wait_for_timeout(450)
            marker=page.locator(f'.city-landmark[data-destination={route}]')
            expect(card).to_be_hidden()
            if motion=='reduce':marker.focus();page.keyboard.press('Enter')
            else:marker.click()
            expect(card).to_be_visible()
            expect(marker).to_have_attribute('aria-expanded','true')
            expect(card.locator('h2')).to_have_text(marker.inner_text())
            assert page.url.endswith('#home')
            assert page.locator('.golden-city[data-entering]').count()==0
            anchor=marker.bounding_box()
            rect=card.bounding_box()
            assert rect['x']>=0 and rect['x']+rect['width']<=width+1
            assert rect['y']>=0 and rect['y']+rect['height']<=height+1
            horizontal_gap=max(0,anchor['x']-rect['x']-rect['width'],rect['x']-anchor['x']-anchor['width'])
            vertical_gap=max(0,anchor['y']-rect['y']-rect['height'],rect['y']-anchor['y']-anchor['height'])
            assert 0 < horizontal_gap+vertical_gap < 55,(route,width,anchor,rect)
            if route=='jobs' or width==1440:
                page.wait_for_timeout(220)
                page.screenshot(path=str(out/f'card-{route}-{width}.jpg'),quality=75)
            if motion=='reduce':page.keyboard.press('Enter')
            else:entry.click()
            if motion!='reduce' and width==1440:
                page.wait_for_timeout(1050);page.screenshot(path=str(out/f'enter-{route}.jpg'),quality=70)
            room=page.locator(f'.gold-room[data-room={route}]')
            expect(room).to_be_visible(timeout=8000);page.wait_for_timeout(1000)
            assert page.locator('.gold-room-photo').evaluate('(e)=>e.complete && e.naturalWidth>1500')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight')
            page.screenshot(path=str(out/f'{route}-{width}.jpg'),quality=75)
            if route=='growth':expect(page.locator('[data-growth-count]')).to_have_text('2')
            page.locator('.gold-room-primary').click()
            if route=='jobs':
                expect(page.locator('body')).to_have_attribute('data-harbor-view','work')
            else:
                expect(page.locator('body')).to_have_attribute('data-layer','work')
                expect(page.locator('#work-content')).to_be_visible()
            page.wait_for_timeout(600)
        if motion!='reduce':
            page.goto(base+'#home',wait_until='networkidle');page.wait_for_timeout(400)
            page.locator('.city-landmark[data-destination=studio]').click();entry.click();page.wait_for_timeout(150);page.keyboard.press('Escape')
            expect(page.locator('.gold-room[data-room=studio]')).to_be_visible()
        assert not errors,errors
        print(f'PASS {width}x{height} {motion}: 5 anchored disclosure cards, click/keyboard entry, return, no overflow/errors',flush=True)
        page.close()
    browser.close()
