"""Desktop bookshelf interactions; export/delete replies below are fixtures, not live writes."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = os.getenv('WAYFORWARD_PREVIEW_URL','http://127.0.0.1:18746/').rstrip('/')+'/'
OUT = Path(os.environ['TEMP'])/'wayforward-bookshelf'
OUT.mkdir(exist_ok=True)

with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,channel='msedge')
    for width,height,motion in [(1440,900,'no-preference'),(1280,707,'no-preference'),(1024,768,'reduce'),(782,810,'reduce')]:
        page=browser.new_page(viewport={'width':width,'height':height},reduced_motion=motion)
        page.set_default_timeout(7000)
        page.add_init_script("localStorage.setItem('careernav-auth-token','wayforward-local-visual-preview')")
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        fixtures=[dict(id=901+i,ownerName='林同学',targetRole=role,city=city,skills=skills,updatedAt='2026-11-30T15:00',dataKind='REAL',school='示例大学',projects=[dict(name='校园借阅系统',description='负责借阅流程与库存并发保护。')],experiences=[])
                  for i,(role,city,skills) in enumerate([('Java 后端开发','长沙',['Java','MySQL']),('前端交互设计','上海',['Vue','CSS']),('产品设计实习','杭州',['Figma','研究']),('数据分析方向','北京',['Python','SQL'])])]
        page.route('**/api/resumes',lambda route:route.fulfill(json={'success':True,'data':fixtures}))
        page.goto(BASE+'#studio?work=1&library=1',wait_until='networkidle')
        expect(page.locator('.shelf-count')).to_have_text('1 / 4')
        page.wait_for_timeout(750)
        assert page.locator('.bookshelf-scene').evaluate('e=>e.complete && e.naturalWidth>1000')
        assert page.locator('.bar').is_hidden()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.screenshot(path=OUT/f'shelf-{width}.jpg',quality=78)
        expect(page.locator('.bookshelf-row')).to_have_count(1)
        assert page.locator('.book-spine').evaluate_all("es=>es.every(e=>!e.textContent.trim())")
        assert page.locator('.book-back').evaluate_all("es=>es.every(e=>!e.textContent.trim())")
        current=page.locator('[data-current="true"]')
        fully_visible=page.locator('.shelf-book').evaluate_all('es=>es.filter(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1}).length')
        assert 5<=fully_visible<=6,fully_visible
        # Covers turn in place, reverse without resetting, and fit the viewport edges.
        if motion=='no-preference':
            current.hover()
            page.wait_for_timeout(950)
            expect(current).to_have_class('shelf-book is-revealed')
            shifts=page.locator('.shelf-book').evaluate_all("es=>Object.fromEntries(es.filter(e=>['-1','0','1'].includes(e.dataset.slot)).map(e=>[e.dataset.slot,parseFloat(e.style.getPropertyValue('--spread'))]))")
            assert shifts['-1']<0<shifts['1'] and shifts['0']==0,shifts
            face=current.locator('.book-face').bounding_box()
            left=page.locator('[data-slot="-1"] .book-spine').bounding_box()
            right=page.locator('[data-slot="1"] .book-spine').bounding_box()
            assert left['x']+left['width']<face['x'] and right['x']>face['x']+face['width']
            page.screenshot(path=OUT/f'hover-{width}.jpg',quality=78)
            volume=current.locator('.book-volume')
            end=volume.evaluate('e=>getComputedStyle(e).transform')
            page.mouse.move(20,20)
            page.wait_for_timeout(130)
            returning=volume.evaluate('e=>getComputedStyle(e).transform')
            assert returning!=end
            current.hover()
            page.wait_for_timeout(950)
            face=current.locator('.book-face').bounding_box()
            assert face['x']>=0 and face['x']+face['width']<=width
        edge=page.locator('[data-row="0"][data-slot="1"]')
        edge.hover()
        page.wait_for_timeout(950 if motion=='no-preference' else 50)
        if motion=='no-preference':
            face=edge.locator('.book-face').bounding_box()
            assert face['x']>=0 and face['x']+face['width']<=width
        page.mouse.move(20,20)
        current.focus()
        current.press('ArrowLeft')
        expect(page.locator('.shelf-count')).to_have_text('4 / 4')
        expect(current).to_be_focused()
        current.press('ArrowRight')
        expect(page.locator('.shelf-count')).to_have_text('1 / 4')
        # Drag carries the physical book strip, then snaps to a real record.
        page.mouse.move(width*.6,height*.5)
        page.mouse.wheel(0,100)
        expect(page.locator('.shelf-count')).to_have_text('2 / 4')
        current.press('ArrowLeft')
        expect(page.locator('.shelf-count')).to_have_text('1 / 4')
        step=current.evaluate("e=>parseFloat(e.style.getPropertyValue('--book-step'))")
        page.mouse.move(width*.6,height*.5)
        page.mouse.down()
        page.mouse.move(width*.6-step*1.05,height*.5,steps=12)
        page.mouse.up()
        expect(page.locator('.shelf-count')).to_have_text('2 / 4')
        expect(page.locator('.shelf-book-dialog')).not_to_be_visible()
        current.press('Enter')
        expect(page.locator('.shelf-book-dialog')).to_be_visible()
        original_book=current.element_handle()
        expect(current).to_have_attribute('data-extracted','true')
        assert current.locator('.book-volume').evaluate("e=>getComputedStyle(e).opacity")=='0' or motion=='no-preference'
        expect(page.locator('.shelf-paper-content')).to_contain_text('前端交互设计')
        expect(page.locator('.shelf-paper-content')).to_contain_text('库存并发保护')
        expect(page.locator('.shelf-book-dialog')).to_have_attribute('data-phase','open')
        page.screenshot(path=OUT/f'open-{width}.jpg',quality=78)
        page.keyboard.press('Escape')
        expect(page.locator('.shelf-book-dialog')).not_to_be_visible()
        assert original_book.evaluate('e=>e.isConnected')
        expect(current).not_to_have_attribute('data-extracted','true')
        expect(current).to_be_focused()
        expect(page.locator('.shelf-count')).to_have_text('2 / 4')
        # Selecting an off-center book resolves its real ID, not its clone position.
        other=page.locator('[data-row="0"][data-slot="1"]')
        other.click()
        expect(page.locator('.shelf-paper-content')).to_contain_text('产品设计实习')
        export=page.locator('.shelf-export')
        page.route('**/api/resumes/903/pdf',lambda r:r.fulfill(status=500,json={'success':False,'message':'测试导出失败'}))
        export.click()
        expect(page.locator('.shelf-book-status')).to_have_text('测试导出失败')
        expect(export).to_be_enabled()
        page.unroute('**/api/resumes/903/pdf')
        page.route('**/api/resumes/903/pdf',lambda r:r.fulfill(content_type='application/pdf',body=b'%PDF-1.4\n% fixture download\n'))
        with page.expect_download() as download:
            export.click()
        assert '产品设计实习' in download.value.suggested_filename
        # Delete cancellation never sends a DELETE. Failure leaves the book readable.
        requests=[]
        def deletion(route):
            requests.append(route.request.method)
            route.fulfill(status=500,json={'success':False,'message':'测试删除失败'})
        page.route('**/api/resumes/903',deletion)
        page.locator('.shelf-delete').click()
        page.locator('#confirm-dialog button[value="cancel"]').click()
        expect(page.locator('.shelf-delete')).to_be_enabled()
        assert not requests
        page.locator('.shelf-delete').click()
        page.locator('#confirm-dialog button[value="confirm"]').click()
        expect(page.locator('.shelf-book-status')).to_have_text('测试删除失败')
        expect(page.locator('.shelf-book-dialog')).to_be_visible()
        assert requests==['DELETE']
        page.unroute('**/api/resumes/903')
        page.route('**/api/resumes/903',lambda r:r.fulfill(json={'success':True,'data':None}))
        page.locator('.shelf-delete').click()
        page.locator('#confirm-dialog button[value="confirm"]').click()
        expect(page.locator('.shelf-book-dialog')).not_to_be_visible()
        expect(page.locator('.shelf-count')).to_have_text('3 / 3')
        assert page.locator('[data-resume="903"]').count()==0
        search=page.locator('.shelf-search input')
        search.fill('Java')
        expect(page.locator('.shelf-count')).to_have_text('1 / 1')
        expect(page.locator('[data-shelf-step="1"]')).to_be_disabled()
        search.fill('不存在的档案')
        expect(page.locator('.bookshelf-empty')).to_be_visible()
        expect(page.locator('.shelf-book')).to_have_count(0)
        search.fill('')
        current.press('Enter')
        page.locator('.shelf-edit').click()
        expect(page.locator('.computer-monitor')).to_be_visible()
        expect(page.locator('input[name="ownerName"]')).to_have_value('林同学')
        assert page.evaluate("localStorage.getItem('atelier-active-resume:demo')")=='901'
        # Real room shelf hotspot opens the same view and the original computer survives.
        page.goto(BASE+'#studio',wait_until='networkidle')
        expect(page.locator('.bar')).to_be_visible()
        expect(page.locator('.gold-room-shelf')).to_have_attribute('href','#studio?work=1&library=1')
        page.locator('.gold-room-shelf').click()
        expect(page.locator('.bookshelf-room')).to_be_visible()
        assert not errors,errors
        page.close()
        print('PASS',width,height,motion,'wrap/drag/open/close/export/delete/filter/edit/room')
    # Blank covers carry no invented names; assigning a real resume keeps its contents.
    page=browser.new_page()
    page.add_init_script("localStorage.setItem('careernav-auth-token','wayforward-local-visual-preview')")
    page.goto(BASE+'#studio?work=1&library=1',wait_until='networkidle')
    expect(page.locator('.shelf-count')).to_have_text('1 / 2')
    blank=page.locator('[data-slot="2"][data-empty="true"]')
    blank.hover()
    page.wait_for_timeout(900)
    assert blank.locator('.book-face').inner_text()==''
    selected_tone=blank.locator('.book-volume').get_attribute('data-tone')
    blank.click()
    expect(page.locator('.shelf-book-dialog')).to_have_class('shelf-book-dialog is-empty-book')
    expect(page.locator('.shelf-book-actions')).to_be_hidden()
    expect(page.locator('.shelf-paper-content')).to_contain_text('把简历放进这本书')
    page.locator('[data-bind-resume="201"]').click()
    expect(page.locator('.shelf-book-dialog')).not_to_be_visible()
    expect(page.locator('[data-current="true"] .book-volume')).to_have_attribute('data-tone',selected_tone)
    page.reload(wait_until='networkidle')
    expect(page.locator('[data-current="true"] .book-volume')).to_have_attribute('data-tone',selected_tone)
    page.route('**/api/resumes',lambda r:r.fulfill(json={'success':True,'data':[]}))
    page.reload(wait_until='networkidle')
    expect(page.locator('.shelf-count')).to_have_text('0 份简历')
    assert page.locator('.shelf-book').count()>15
    assert page.locator('.shelf-book').evaluate_all("es=>es.every(e=>e.dataset.empty==='true' && !e.querySelector('.book-face').textContent.trim())")
    page.locator('[data-current="true"]').click()
    expect(page.locator('.shelf-add-resume')).to_have_attribute('href','#studio?work=1&new=1&cover=slate')
    # Save a new document from a preset; its chosen cover survives the editor and reload.
    page.locator('.shelf-add-resume').click()
    expect(page.locator('.computer-monitor')).to_be_visible()
    page.locator('[name="ownerName"]').fill('封皮测试同学')
    page.locator('[name="targetRole"]').fill('数据分析')
    created=[]
    def create_resume(route):
        if route.request.method=='POST':
            item={**route.request.post_data_json,'id':905,'dataKind':'REAL','updatedAt':'2026-11-30T19:00'}
            created.append(item)
            route.fulfill(json={'success':True,'data':item})
        else:
            route.fulfill(json={'success':True,'data':created})
    page.unroute('**/api/resumes')
    page.route('**/api/resumes',create_resume)
    page.locator('#resume-save').click()
    expect(page.locator('.studio-save-status')).to_have_text('已保存')
    assert json.loads(page.evaluate("localStorage.getItem('atelier-book-covers:demo')"))['905']=='slate'
    page.goto(BASE+'#studio?work=1&library=1',wait_until='networkidle')
    expect(page.locator('[data-current="true"] .book-volume')).to_have_attribute('data-tone','slate')
    expect(page.locator('[data-current="true"] .book-title')).to_have_text('数据分析')
    page.close()
    browser.close()
    print('PASS real content, blank covers, bind/style persistence and fixture-created resume')
