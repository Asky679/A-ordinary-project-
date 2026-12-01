"""Warm-blue orbital motion, stable hover and accessible controls. API cases are fixtures."""
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
BASE=os.getenv('WAYFORWARD_PREVIEW_URL','http://127.0.0.1:18746/').rstrip('/')+'/'
OUT=Path(os.environ['TEMP'])/'wayforward-warm-orbit-verified'
OUT.mkdir(exist_ok=True)
TOKEN="localStorage.setItem('careernav-auth-token','wayforward-local-visual-preview')"
def ready(page):expect(page.locator('.job-signal-deck')).to_have_attribute('data-state','ready',timeout=8000)
def console(page,mode='match'):
    page.locator(f'[data-launch-mode="{mode}"]').click()
    expect(page.locator('.job-search-console')).to_be_visible()
def submit(page):
    page.locator('#job-search-submit').click()
    expect(page.locator('.job-search-console')).not_to_be_visible()
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,channel='msedge')
    for width,height,motion in [(1440,900,'no-preference'),(1280,707,'no-preference'),(1024,768,'reduce')]:
        page=browser.new_page(viewport={'width':width,'height':height},reduced_motion=motion)
        page.set_default_timeout(7000);errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script(TOKEN+";localStorage.setItem('atelier-active-resume:demo','202')")
        def evidence(route):
            data=route.fetch().json()
            for item in data['data']:item['matchedSkills']=['Java']
            route.fulfill(json=data)
        page.route('**/api/jobs/recommend?*',evidence)
        page.goto(BASE+'#jobs?work=1',wait_until='networkidle')
        expect(page.locator('.job-search-console')).not_to_be_visible()
        expect(page.locator('.job-filter-desk')).not_to_be_visible()
        expect(page.locator('.job-signal-deck')).to_have_attribute('data-state','idle')
        assert page.locator('.observatory-intro').count()==0
        assert page.locator('.deck-view').bounding_box()==dict(x=0,y=0,width=width,height=height)
        assert page.locator('.observatory-space img').evaluate("e=>e.complete&&e.naturalWidth>1000&&e.src.includes('blue-gold-stars-v2')")
        assert 'cursor-orbit-arrow' in page.locator('.job-observatory').evaluate('e=>getComputedStyle(e).cursor')
        page.screenshot(path=OUT/f'idle-{width}.jpg',quality=78)
        console(page)
        expect(page.locator('.resume-context')).to_contain_text('应用开发实习')
        city=page.get_by_role('combobox',name='城市',exact=True)
        city.click();expect(page.locator('#holo-city')).to_be_visible()
        page.keyboard.press('ArrowDown');page.keyboard.press('Enter')
        assert page.locator('[name="city"]').input_value()=='长沙'
        city.click();page.keyboard.press('Home');page.keyboard.press('Enter')
        assert page.locator('[name="city"]').input_value()==''
        city.click();page.keyboard.press('Escape')
        expect(page.locator('.job-search-console')).to_be_visible()
        expect(page.locator('#holo-city')).not_to_be_visible()
        page.screenshot(path=OUT/f'console-{width}.jpg',quality=78)
        page.evaluate("""() => {
          const deck=document.querySelector('.job-signal-deck');
          window.orbitPhases=[];window.orbitFrames=[];
          new MutationObserver(()=>orbitPhases.push(deck.dataset.state)).observe(deck,{attributes:true,attributeFilter:['data-state']});
          function sample(){
            const stage=deck.dataset.motionStage;
            if(stage==='flattening'||stage==='accelerating'){
              const world=deck.querySelector('.deck-orbit-world');
              const card=world.querySelector('.job-option');
              const matrix=new DOMMatrixReadOnly(getComputedStyle(world).transform);
              orbitFrames.push({stage,pose:getComputedStyle(card).transform,level:Math.hypot(matrix.m12,matrix.m13,matrix.m23,matrix.m31,matrix.m32,matrix.m43)});
            }
            if(stage!=='settled')requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample);
        }""")
        submit(page)
        if motion=='no-preference':
            page.wait_for_timeout(280)
            visible=page.locator('.job-signal-placeholder').evaluate_all('es=>es.filter(e=>Number(getComputedStyle(e).opacity)>.05).length')
            assert 1<=visible<=7,visible
            assert page.locator('.observatory-top').evaluate('e=>e.inert')
            page.wait_for_timeout(550)
            page.screenshot(path=OUT/f'ring-{width}.jpg',quality=78)
        ready(page)
        if motion=='no-preference':
            frames=page.evaluate('orbitFrames')
            flatten=[frame for frame in frames if frame['stage']=='flattening']
            spin=[frame for frame in frames if frame['stage']=='accelerating']
            assert len(flatten)>2 and len({frame['pose'] for frame in flatten})==1,flatten
            assert len({frame['pose'] for frame in spin})>2 and all(frame['level']<.001 for frame in spin),spin
        expect(page.locator('.job-option')).to_have_count(3)
        matrices=page.locator('.job-option').evaluate_all('es=>es.map(e=>{const m=new DOMMatrixReadOnly(getComputedStyle(e).transform);return {z:m.m43,visible:!e.inert,opacity:Number(getComputedStyle(e).opacity)}})')
        assert max(x['z'] for x in matrices)-min(x['z'] for x in matrices)>10,matrices
        assert all(x['visible'] and x['opacity']==1 for x in matrices),matrices
        # Camera sits inside the cylinder: near cards pass behind the eye;
        # the far side becomes the readable gallery, with inward-facing fronts.
        assert page.locator('.deck-orbit-world').evaluate('e=>new DOMMatrixReadOnly(getComputedStyle(e).transform).m43') == 2400
        assert page.locator('.deck-view').evaluate('e=>getComputedStyle(e).perspective') == '2400px'
        assert all(x['z'] < -2300 for x in matrices),matrices
        boxes=page.locator('.job-option').evaluate_all('es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,width:r.width,height:r.height}}).sort((a,b)=>a.x-b.x)')
        assert min(boxes[i+1]['x']-boxes[i]['x']-boxes[i]['width'] for i in range(len(boxes)-1))>22,boxes
        assert max(b['height'] for b in boxes)/min(b['height'] for b in boxes)<1.025,boxes
        if motion=='no-preference':assert all(phase in page.evaluate('orbitPhases') for phase in ['gathering','receiving','entering','ready']),page.evaluate('orbitPhases')
        page.screenshot(path=OUT/f'ready-{width}.jpg',quality=78)
        job=page.locator('.job-option').nth(1)
        before=job.bounding_box()
        job.hover();page.wait_for_timeout(650 if motion=='no-preference' else 150)
        assert page.locator('.orbit-card-preview,.orbit-hover-shade').count()==0
        after=job.bounding_box()
        assert all(abs(before[k]-after[k])<.1 for k in before),(before,after)
        assert page.locator('.job-option').evaluate_all("es=>es.every(e=>getComputedStyle(e).filter==='none')")
        page.screenshot(path=OUT/f'hover-{width}.jpg',quality=78)
        pending_detail=[]
        detail_url=re.compile(r'/api/jobs/\d+(?:\?.*)?$')
        if width==1440:page.route(detail_url,lambda route:pending_detail.append(route))
        job.click()
        flight=page.locator('.job-card-flight')
        if motion=='no-preference':
            expect(flight).to_be_visible()
            assert page.locator('.job-focus-layout').evaluate('e=>e.inert')
            page.wait_for_function("document.querySelector('.job-card-flight').getBoundingClientRect().width>340")
            page.screenshot(path=OUT/f'card-flight-{width}.jpg',quality=78)
        expect(flight).not_to_be_visible()
        assert not page.locator('.job-focus-layout').evaluate('e=>e.inert')
        if width==1440:
            expect(page.locator('.job-detail-loading')).to_be_visible()
            pending_detail.pop().continue_()
            page.unroute(detail_url)
        expect(page.locator('.job-inspector h3').first).to_have_text('后端研发工程师')
        page.locator('[data-skill-evidence] summary').click()
        expect(page.locator('.resume-proof')).to_contain_text('Java')
        assert 'resume=202' in page.locator('.job-inspector a[href^="#interview"]').get_attribute('href')
        assert page.locator('.job-inspector-heading').evaluate('e=>getComputedStyle(e).backgroundColor')=='rgb(23, 52, 65)'
        assert page.locator('.job-card-dialog').evaluate("e=>getComputedStyle(e,'::backdrop').backdropFilter")=='none'
        page.wait_for_timeout(600 if motion=='no-preference' else 0)
        page.screenshot(path=OUT/f'detail-{width}.jpg',quality=78)
        page.keyboard.press('Escape');expect(page.locator('.job-card-dialog')).not_to_be_visible();expect(job).to_be_focused()
        page.keyboard.press('ArrowRight');expect(page.locator('.job-option').nth(2)).to_be_focused()
        page.keyboard.press('Enter');expect(page.locator('.job-card-dialog')).to_be_visible()
        page.keyboard.press('Escape');expect(page.locator('.job-card-dialog')).not_to_be_visible()
        console(page,'browse')
        expect(page.locator('.resume-context')).not_to_be_visible()
        page.locator('[name="keyword"]').fill('Java');submit(page);ready(page)
        assert 'resumeId=' not in page.url
        page.locator('[data-open-career]').click();expect(page.locator('.career-explore-dialog')).to_be_visible();page.keyboard.press('Escape')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth&&window.scrollY===0')
        assert not errors,errors
        page.locator('.quick-nav summary').click();page.locator('.quick-nav nav').get_by_text('成长记录',exact=True).click();expect(page.locator('.growth-timeline')).to_be_visible()
        page.close();print('PASS',width,motion,'full screen / flatten before spin / inside camera / gentle perspective / card gaps / stable hover / detail / keyboard',flush=True)
    page=browser.new_page(viewport={'width':1440,'height':900});page.add_init_script(TOKEN)
    page.goto(BASE+'#jobs?work=1',wait_until='networkidle')
    pending=[];page.route('**/api/jobs/page?*',lambda r:pending.append(r))
    console(page,'browse');submit(page);page.wait_for_timeout(1450)
    expect(page.locator('.job-signal-deck')).to_have_attribute('data-state','receiving')
    before=page.locator('.job-signal-placeholder').first.get_attribute('style');page.wait_for_timeout(140)
    assert before!=page.locator('.job-signal-placeholder').first.get_attribute('style')
    page.locator('.deck-stop').click();expect(page.locator('.job-signal-deck')).to_have_attribute('data-state','idle')
    try:pending.pop().fulfill(json={'success':True,'data':{'items':[],'total':0}})
    except Exception:pass
    page.wait_for_timeout(200);expect(page.locator('.job-signal-deck')).to_have_attribute('data-state','idle')
    console(page,'browse');submit(page);page.wait_for_timeout(70);pending.pop().fulfill(json={'success':True,'data':{'items':[],'total':0}})
    expect(page.locator('.job-signal-deck')).to_have_attribute('data-state','empty');expect(page.locator('.job-option')).to_have_count(0)
    console(page,'browse');submit(page);page.wait_for_timeout(70);pending.pop().fulfill(status=503,json={'success':False,'message':'测试连接失败'})
    expect(page.locator('.job-signal-deck')).to_have_attribute('data-state','error');expect(page.locator('.deck-empty')).to_contain_text('测试连接失败')
    rows=[dict(id=501+i,title=f'岗位 {i+1}',company=f'测试公司 {i+1}',city='杭州',salary='10–20K',skills=['Java']) for i in range(20)]
    console(page,'browse');submit(page);page.wait_for_timeout(70);pending.pop().fulfill(json={'success':True,'data':{'items':rows,'total':20}});ready(page)
    expect(page.locator('.job-option')).to_have_count(20)
    page.locator('.job-option').first.focus()
    for _ in range(17):page.keyboard.press('ArrowRight')
    page.wait_for_timeout(700);late=page.locator('.job-option').nth(17);expect(late).to_be_focused()
    assert late.evaluate('e=>!e.inert&&Number(getComputedStyle(e).opacity)===1')
    page.screenshot(path=OUT/'many-results.jpg',quality=78)
    page.locator('[data-observatory-motion]').click();console(page,'browse');submit(page);page.wait_for_timeout(70)
    pending.pop().fulfill(json={'success':True,'data':{'items':rows[:2],'total':2}});ready(page);expect(page.locator('.job-option')).to_have_count(2)
    page.close();print('PASS slow request / cancel / stale response / empty / retry / 20-card navigation / motion off',flush=True)
    browser.close()
