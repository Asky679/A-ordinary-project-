"""Rendered motion regression: stable hover intent, no bobbing, and an opaque handoff."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE=os.getenv('WAYFORWARD_PREVIEW_URL','http://127.0.0.1:18746/').rstrip('/')+'/'
OUT=Path(os.environ['TEMP'])/'wayforward-bookshelf-motion'
OUT.mkdir(exist_ok=True)

with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,channel='msedge')
    for width,height in [(1440,900),(1280,707)]:
        page=browser.new_page(viewport={'width':width,'height':height})
        page.add_init_script("localStorage.setItem('careernav-auth-token','wayforward-local-visual-preview')")
        page.goto(BASE+'#studio?work=1&library=1',wait_until='networkidle')
        book=page.locator('[data-slot="0"]')
        page.wait_for_timeout(700)
        bounds=book.bounding_box()
        x,y=bounds['x']+bounds['width']/2,bounds['y']+bounds['height']/2
        page.evaluate("""() => {
            window.motionFrames=[];window.revealChanges=[];
            const book=document.querySelector('[data-slot="0"]'),volume=book.querySelector('.book-volume');
            new MutationObserver(()=>revealChanges.push(document.querySelector('.is-revealed')?.dataset.slot??null))
                .observe(document.querySelector('.bookshelf-track'),{subtree:true,attributes:true,attributeFilter:['class']});
            const start=performance.now();
            function frame(){
                const m=new DOMMatrixReadOnly(getComputedStyle(volume).transform);
                motionFrames.push({time:performance.now()-start,angle:Math.atan2(-m.m13,m.m11)*180/Math.PI,y:m.m42});
                if(performance.now()-start<1000)requestAnimationFrame(frame);
            }frame();
        }""")
        page.mouse.move(x,y)
        page.wait_for_timeout(1100)
        frames=page.evaluate('motionFrames')
        angles=[f['angle'] for f in frames]
        assert all(b<=a+.015 for a,b in zip(angles,angles[1:])),angles
        assert all(abs(f['y'])<.001 for f in frames),'Hover must not bob vertically'
        assert max(angles[-8:])-min(angles[-8:])<.001,'Resting pose must stay still'
        assert abs(angles[-1]-5)<.02,angles[-1]
        page.screenshot(path=OUT/f'hover-{width}.jpg',quality=78)

        # Tiny pointer movements and a short excursion must not restart the reveal.
        page.evaluate('revealChanges.length=0')
        for i in range(24):
            page.mouse.move(x+((-1)**i)*3,y+((-1)**(i//2))*2)
        for i in range(10):
            page.mouse.move(bounds['x']+bounds['width']+8+(i%3),y)
        page.mouse.move(20,20)
        page.wait_for_timeout(35)
        page.mouse.move(x,y)
        page.wait_for_timeout(180)
        assert page.evaluate('revealChanges')==[],page.evaluate('revealChanges')
        expect(book).to_have_class('shelf-book is-revealed')

        next_book=page.locator('[data-slot="1"]')
        next_book.hover()
        page.wait_for_timeout(800)
        expect(next_book).to_have_class('shelf-book is-revealed')
        next_book.click()
        dialog=page.locator('.shelf-book-dialog')
        expect(dialog).to_have_attribute('data-phase','open')
        page.screenshot(path=OUT/f'open-{width}.jpg',quality=78)
        page.evaluate("""() => {
            window.returnFrames=[];
            const start=performance.now();
            function frame(){
                const source=document.querySelector('[data-extracted="true"]')||document.querySelector('[data-current="true"]');
                returnFrames.push({phase:document.querySelector('.shelf-book-dialog').dataset.phase,
                    opacity:Number(getComputedStyle(source.querySelector('.book-volume')).opacity)});
                if(performance.now()-start<1450)requestAnimationFrame(frame);
            }frame();
        }""")
        page.locator('.shelf-close').click()
        expect(dialog).to_have_attribute('data-phase','closed')
        page.wait_for_timeout(400)
        handoff=page.evaluate("returnFrames.filter(f=>f.phase==='closed')")
        assert handoff and all(f['opacity']==1 for f in handoff),handoff[:10]
        expect(next_book).to_be_focused()
        assert not page.locator('[data-extracted="true"]').count()
        page.screenshot(path=OUT/f'returned-{width}.jpg',quality=78)
        page.close()
        print('PASS',width,'monotonic reveal / stable pointer / no bob / opaque return',flush=True)
    browser.close()
