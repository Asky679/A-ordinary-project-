"""Desktop document editing, using preview fixtures (not backend persistence)."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv('WAYFORWARD_PREVIEW_URL', 'http://127.0.0.1:18746/').rstrip('/') + '/'
out = Path(os.environ['TEMP']) / 'wayforward-document-desk'
out.mkdir(exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, channel='msedge')
    for width, height, motion in [(1440,900,'no-preference'),(1280,707,'no-preference'),(1024,768,'reduce'),(782,810,'reduce')]:
        page = browser.new_page(viewport={'width':width,'height':height}, reduced_motion=motion)
        page.add_init_script("localStorage.setItem('careernav-auth-token','wayforward-local-visual-preview'); localStorage.setItem('careernav-active-resume','201')")
        page.set_default_timeout(8000)
        errors=[]
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.goto(base+'#studio?work=1&resume=201',wait_until='networkidle')
        expect(page.locator('.computer-monitor')).to_be_visible()
        expect(page.locator('[data-edit]')).to_have_count(6)
        page.wait_for_timeout(500)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        monitor=page.locator('.computer-monitor')
        assert monitor.bounding_box()['height'] > height * .8
        assert page.locator('.bar').is_hidden()
        page.screenshot(path=out/f'writing-{width}.jpg',quality=80)
        canvas=page.locator('.document-canvas')
        bounds=monitor.bounding_box()
        page.mouse.move(width*.65,height*.5)
        page.mouse.wheel(0,700)
        page.wait_for_timeout(250)
        assert canvas.evaluate('e=>e.scrollTop') > 0
        assert page.evaluate('scrollY') == 0
        assert abs(monitor.bounding_box()['y']-bounds['y']) < 1
        page.locator('[data-jump=projects]').press('Enter')
        project=page.locator('[name="projects.0.name"]')
        expect(project).to_be_focused()
        expect(page.locator('[data-edit=profile]')).not_to_have_attribute('hidden','')
        project.fill('窗边文档编辑测试')
        expect(page.locator('.studio-save-status')).to_have_text('有未保存修改')
        page.wait_for_timeout(450)
        page.screenshot(path=out/f'projects-{width}.jpg',quality=80)
        scroll=canvas.evaluate('e=>e.scrollTop')
        page.locator('#studio-open-proof').press('Enter')
        expect(page.locator('#studio-proof-drawer')).to_be_visible()
        expect(page.locator('#resume-paper')).to_contain_text('窗边文档编辑测试')
        page.locator('[data-format=formal]').click()
        expect(page.locator('#resume-paper')).to_have_attribute('data-format','formal')
        page.keyboard.press('Escape')
        expect(page.locator('#studio-open-proof')).to_be_focused()
        assert abs(canvas.evaluate('e=>e.scrollTop')-scroll)<2
        expect(project).to_have_value('窗边文档编辑测试')
        page.locator('[data-jump=school]').click()
        page.locator('.document-more-education summary').click()
        page.locator('[name=college]').fill('计算机学院')
        expect(page.locator('[data-jump=school]')).to_have_attribute('data-filled','true')
        # Mock only writes: the independent server has no persistent PUT endpoint.
        payloads=[]
        def save_result(route):
            data=route.request.post_data_json
            payloads.append(data)
            route.fulfill(json={'success':True,'data':dict(data,id=201)})
        page.route('**/api/resumes/201',lambda route: save_result(route) if route.request.method=='PUT' else route.continue_())
        page.locator('#resume-save').click()
        expect(page.locator('.studio-save-status')).to_have_text('已保存')
        assert payloads[-1]['projects'][0]['name']=='窗边文档编辑测试'
        assert payloads[-1]['college']=='计算机学院'
        assert payloads[-1]['ownerName']=='陈同学'
        page.locator('#resume-archive').click()
        expect(page.locator('#dialog')).to_be_visible()
        page.keyboard.press('Escape')
        page.locator('#import-resume').click()
        expect(page.locator('#dialog')).to_contain_text('导入简历')
        expect(page.locator('#dialog')).to_have_class('document-import-window')
        page.wait_for_timeout(350)
        page.screenshot(path=out/f'import-{width}.jpg',quality=80)
        page.locator('#dialog [type=file]').set_input_files({'name':'preview-resume.txt','mimeType':'text/plain','buffer':b'Preview resume'})
        expect(page.locator('.document-file-picker strong')).to_have_text('preview-resume.txt')
        page.route('**/api/resumes/import',lambda route:route.fulfill(json={'success':True,'data':{'ownerName':'导入同学','targetRole':'后端开发','skills':['Java'],'warnings':[]}}))
        page.locator('.document-import-form > button').click()
        expect(page.locator('#import-result')).to_contain_text('导入同学')
        page.locator('#use-import').click()
        expect(page.locator('[name=ownerName]')).to_have_value('导入同学')
        expect(page.locator('.studio-save-status')).to_have_text('有未保存修改')
        expect(page.locator('#dialog')).to_be_hidden()
        # F11-sized viewport: the screen stays fixed while the document scrolls.
        page.set_viewport_size({'width':1920,'height':1080})
        page.mouse.move(1200,500)
        page.mouse.wheel(0,1200)
        page.wait_for_timeout(200)
        assert page.evaluate('scrollY') == 0
        assert page.locator('.computer-monitor').bounding_box()['height'] > 1080*.8
        page.set_viewport_size({'width':width,'height':height})
        page.locator('.document-room-back').click()
        expect(page.locator('.gold-room')).to_be_visible()
        expect(page.locator('.bar')).to_be_visible()
        page.locator('.gold-room-point:not(.gold-room-shelf)').click()
        expect(page.locator('.computer-monitor')).to_be_visible()
        page.goto(base+'#studio?work=1&new=1',wait_until='networkidle')
        expect(page.locator('#document-completion')).to_have_text('0 / 6 个章节已填写')
        page.locator('#resume-save').click()
        expect(page.locator('[name=ownerName]')).to_be_focused()
        expect(page.locator('[name=ownerName]')).to_have_attribute('aria-invalid','true')
        page.locator('[name=ownerName]').fill('新同学')
        expect(page.locator('#document-title')).to_have_text('新同学的简历')
        expect(page.locator('#document-completion')).to_have_text('1 / 6 个章节已填写')
        assert not errors, errors
        print(f'PASS document desk {width}x{height} {motion}',flush=True)
        page.close()
    browser.close()
