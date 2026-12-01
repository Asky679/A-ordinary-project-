"""Book cover families and reversible hinge motion in the local desktop preview."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE=os.getenv('WAYFORWARD_PREVIEW_URL','http://127.0.0.1:18746/').rstrip('/')+'/'
OUT=Path(os.environ['TEMP'])/'wayforward-bindings'
OUT.mkdir(exist_ok=True)

with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,channel='msedge')
    for style in ['slate','forest','umber','moss']:
        page=browser.new_page(viewport={'width':1440,'height':900})
        page.set_default_timeout(7000)
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.add_init_script("localStorage.setItem('careernav-auth-token','wayforward-local-visual-preview');localStorage.setItem('atelier-book-covers:demo',"+json.dumps(json.dumps({'201':style}))+')')
        page.goto(BASE+'#studio?work=1&library=1',wait_until='networkidle')
        book=page.locator('[data-current=true]')
        book.hover()
        page.wait_for_timeout(1000)
        expect(book.locator('.book-volume')).to_have_attribute('data-tone',style)
        page.screenshot(path=OUT/f'cover-{style}.jpg',quality=78)
        source=book.element_handle()
        book.click()
        dialog=page.locator('.shelf-book-dialog')
        page.wait_for_function("document.querySelector('.shelf-book-dialog').dataset.phase==='opening'")
        assert page.locator('.shelf-open-page').evaluate('e=>e.inert')
        page.wait_for_timeout(220)
        angle=page.locator('.shelf-open-cover').evaluate('e=>{const m=new DOMMatrixReadOnly(getComputedStyle(e).transform);return Math.abs(Math.atan2(-m.m13,m.m11)*180/Math.PI)}')
        assert 3<angle<174,angle
        page.screenshot(path=OUT/f'hinge-{style}.jpg',quality=78)
        expect(dialog).to_have_attribute('data-phase','open')
        assert not page.locator('.shelf-open-page').evaluate('e=>e.inert')
        assert page.locator('.shelf-export').evaluate('e=>{const r=e.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===e||e.contains(hit)}')
        expect(page.locator('.shelf-owner-plate')).to_contain_text('陈同学')
        expect(page.locator('.shelf-paper-content')).to_contain_text('校园图书系统')
        assert page.locator('.shelf-open-cover').evaluate('e=>getComputedStyle(e).transform')!='none'
        page.screenshot(path=OUT/f'inside-{style}.jpg',quality=78)
        page.locator('.shelf-close').click()
        expect(dialog).to_have_attribute('data-phase','closed')
        expect(dialog).not_to_be_visible()
        assert source.evaluate('e=>e.isConnected && !e.hasAttribute("data-extracted")')
        # Escape during extraction, then while the cover is turning.
        for early in [True,False]:
            book.click()
            if early:
                page.wait_for_timeout(130)
            else:
                page.wait_for_function("document.querySelector('.shelf-book-dialog').dataset.phase==='opening'")
                page.wait_for_timeout(170)
            page.keyboard.press('Escape')
            expect(dialog).not_to_be_visible()
            expect(book).to_be_focused()
        assert not errors,errors
        page.close()
        print('PASS',style,'cover / hinge / reverse / repeated interruption',flush=True)
    for width,height in [(1024,768),(782,810)]:
        page=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce')
        page.add_init_script("localStorage.setItem('careernav-auth-token','wayforward-local-visual-preview')")
        page.goto(BASE+'#studio?work=1&library=1',wait_until='networkidle')
        page.locator('[data-current=true]').press('Enter')
        expect(page.locator('.shelf-book-dialog')).to_have_attribute('data-phase','open')
        assert not page.locator('.shelf-open-page').evaluate('e=>e.inert')
        for selector in ['.shelf-cover-lining','.shelf-open-page']:
            bounds=page.locator(selector).bounding_box()
            assert bounds['x']>=0 and bounds['x']+bounds['width']<=width+1,bounds
        page.screenshot(path=OUT/f'reduced-{width}.jpg',quality=78)
        page.keyboard.press('Escape')
        expect(page.locator('.shelf-book-dialog')).not_to_be_visible()
        page.close()
        print('PASS',width,'reduced motion / spread bounds',flush=True)
    browser.close()
