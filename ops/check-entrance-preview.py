"""Desktop entrance checks against the independent preview fixture, not production auth."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = os.getenv('WAYFORWARD_PREVIEW_URL', 'http://127.0.0.1:18746/')
out = Path(os.getenv('WAYFORWARD_SCREENSHOTS', str(Path(os.getenv('TEMP', '.')) / 'wayforward-skyline')))
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    for width, height, motion in [(1440,900,'no-preference'), (1280,800,'no-preference'), (1024,768,'reduce')]:
        page = browser.new_page(viewport={'width':width,'height':height}, reduced_motion=motion)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url, wait_until='networkidle')
        page.wait_for_timeout(1500)
        expect(page.locator('.auth-landing')).to_be_visible()
        assert page.locator('.skyline-photo').evaluate('(e)=>e.complete && e.naturalWidth > 1000')
        assert page.locator('.skyline-stage').evaluate('(e)=>Math.abs(e.getBoundingClientRect().width-innerWidth)<2')
        page.screenshot(path=str(out/f'start-{width}.jpg'), quality=78)
        page.locator('.landing-primary').focus()
        page.keyboard.press('Enter')
        expect(page.locator('#register-form')).to_be_visible()
        page.wait_for_timeout(800)
        assert page.locator('.auth-card').evaluate('(e)=>e.scrollWidth<=e.clientWidth')
        page.screenshot(path=str(out/f'register-{width}.jpg'), quality=78)
        page.locator('#register-form [name=username]').fill('preview-test')
        page.locator('#register-form [name=email]').fill('preview@example.com')
        page.locator('#register-password').fill('example123')
        page.locator('#confirm-password').fill('different123')
        page.locator('#register-form [type=submit]').click()
        expect(page.locator('#auth-error')).to_have_text('两次输入的密码不一致')
        page.locator('[aria-controls=register-password]').click()
        expect(page.locator('#register-password')).to_have_attribute('type','text')
        page.locator('#confirm-password').fill('example123')
        page.locator('#register-form [type=submit]').click()
        expect(page.locator('#auth-error')).to_have_text('这是独立界面预览。请用预览账号登录。')
        page.keyboard.press('Escape')
        expect(page.locator('.auth-card')).not_to_be_visible()
        page.locator('#auth-gate').evaluate('(e)=>e.scrollTo({top:e.scrollHeight,behavior:"instant"})')
        page.wait_for_timeout(900)
        page.screenshot(path=str(out/f'explore-{width}.jpg'), quality=78)
        page.locator('.skyline-room-cards [data-destination="#studio?work=1"]').click()
        expect(page.locator('#login-form')).to_be_visible()
        page.locator('#login-form [name=account]').fill('demo')
        page.locator('#login-password').fill('demo2026')
        page.locator('#login-form [type=submit]').click()
        expect(page.locator('#auth-gate')).not_to_be_visible()
        expect(page.locator('#content')).to_be_visible()
        assert '#studio?work=1' in page.url
        page.locator('#logout').click()
        expect(page.locator('.auth-landing')).to_be_visible()
        if motion == 'reduce':
            assert page.locator('.auth-scene').get_attribute('data-ambient') == 'paused'
        assert not errors, errors
        print(f'PASS {width}x{height}: {motion}, registration validation, API error, keyboard, destination login, logout')
        page.close()
    browser.close()
