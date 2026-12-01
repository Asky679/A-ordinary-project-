import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv("WAYFORWARD_PREVIEW_URL", "http://127.0.0.1:18746").rstrip("/") + "/"
out = Path(os.getenv("WAYFORWARD_SCREENSHOTS", str(Path.home() / "wayforward-screenshots")))
out.mkdir(parents=True, exist_ok=True)
project = dict(repoUrl="https://github.com/demo/library", sha="local-preview", analyzedFiles=5, questions=[
    dict(id="q1",dimension="实现机制",question="库存更新怎样避免超借？",evidence=dict(path="src/BorrowService.java",symbol="borrow",startLine=32,endLine=34,snippet="int changed = stock.tryBorrow(bookId);")),
    dict(id="q2",dimension="故障与边界",question="写入失败时怎样处理回滚？",evidence=dict(path="src/BorrowService.java",symbol="borrow",startLine=49,endLine=51,snippet="records.save(borrow);")),
])
workflow = dict(summary="先练习项目中的事务边界。",steps=[
    dict(title="读取简历",durationMs=42,detail="已读取项目经历"),
    dict(title="匹配岗位",durationMs=84,detail="已返回候选岗位"),
],interview=dict(id=301))

def viewport_ok(page):
    assert page.evaluate("() => document.documentElement.scrollWidth <= innerWidth + 1"), page.url

def screenshot(page, name):
    page.locator("#harbor-passage").wait_for(state="hidden")
    page.wait_for_timeout(570)
    page.screenshot(path=str(out / f"interior-{name}.jpg"),type="jpeg",quality=84)

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, channel="msedge")
    for width,reduced in [(1440,"no-preference"),(1024,"no-preference"),(390,"no-preference"),(390,"reduce"),(320,"reduce")]:
        page = browser.new_page(viewport={"width":width,"height":940},reduced_motion=reduced)
        page.add_init_script("localStorage.setItem('careernav-auth-token','wayforward-local-visual-preview')")
        page.set_default_timeout(8000)
        errors = []
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.route("**/api/project-questions", lambda route:route.fulfill(json=dict(success=True,data=project)))
        page.route("**/api/agent/run", lambda route:route.fulfill(json=dict(success=True,data=workflow)))
        page.goto(base+"#jobs?work=1",wait_until="networkidle")
        expect(page.locator(".job-feature")).to_contain_text("Java 后端开发实习生")
        assert page.evaluate("() => gsap.version") == "3.13.0"
        score = page.locator("wayforward-match-score")
        page.wait_for_function("() => !!customElements.get('wayforward-match-score')")
        if reduced == "reduce":
            expect(score).to_have_text("91")
            expect(score.locator("svg")).to_have_count(0)
        else:
            expect(score.locator("svg filter")).to_have_count(2)
            expect(score.locator(":scope > span > span:not([aria-hidden])")).to_have_text("91")
            page.locator("#motion").click()
            expect(score).to_have_text("91")
            expect(score.locator("svg")).to_have_count(0)
            page.locator("#motion").click()
            expect(score.locator("svg filter")).to_have_count(2)
        assert page.evaluate("""async () => {
          const image = new Image();
          image.src = '/atelier/visuals/job-swell.webp';
          await image.decode();
          return image.naturalWidth > 500;
        }""")
        viewport_ok(page)
        if width > 760:
            screenshot(page,"jobs")
            page.locator(".job-option").nth(1).click()
            expect(page.locator(".job-inspector h3").first).to_have_text("后端研发工程师")
            expect(page.locator(".job-inspector-scan")).to_be_attached()
            assert page.locator(".job-inspector-scan").evaluate("(el) => gsap.isTweening(el)")
        else:
            page.locator(".job-feature").click()
            expect(page.locator("#dialog .job-evidence")).to_be_visible()
            page.keyboard.press("Escape")
            screenshot(page,f"jobs-{width}-{reduced}")
        page.goto(base+"#studio?work=1&resume=201",wait_until="networkidle")
        field=page.locator("#resume-form").get_by_label("姓名",exact=True)
        field.fill("陈同学")
        if width < 760:
            expect(page.locator("#studio-preview")).to_be_hidden()
            page.locator('[data-studio-pane="preview"]').click()
        expect(page.locator("#resume-paper")).to_contain_text("陈同学")
        assert page.locator("#resume-paper h2").evaluate("(el) => getComputedStyle(el).color") == "rgb(48, 39, 30)"
        viewport_ok(page)
        screenshot(page,f"studio-{width}-{reduced}")
        page.goto(base+"#interview?work=1&session=301",wait_until="networkidle")
        spotlight = page.locator("wayforward-interview-light > svg")
        expect(spotlight.locator("ellipse")).to_have_attribute("fill","#86c9ff")
        assert spotlight.evaluate("(el) => el.viewBox.baseVal.width") == 3787
        assert spotlight.locator("ellipse").evaluate("(el) => el.transform.baseVal.numberOfItems") == 1
        assert spotlight.evaluate("(el) => getComputedStyle(el).animationName") == (
            "none" if reduced == "reduce" else "spotlight"
        )
        expect(page.locator(".interview-layout").locator(":scope > :first-child")).to_have_attribute("id","interview-chat")
        expect(page.locator(".interview-feedback")).not_to_have_attribute("open", "")
        assert page.locator(".interview-feedback summary").evaluate("(el) => getComputedStyle(el).color") == "rgb(212, 231, 255)"
        screenshot(page,f"interview-{width}-{reduced}")
        page.locator("#answer-form textarea").fill("在事务内通过条件更新防止库存超借。")
        submit = page.locator("#answer-form button")
        page.keyboard.press("Tab")
        expect(submit).to_be_focused()
        assert submit.evaluate("(el) => getComputedStyle(el).outlineStyle") == "solid"
        page.keyboard.press("Enter")
        expect(page.locator(".interview-progress")).to_have_attribute("value","4")
        expect(page.locator(".interview-beat-fill")).to_have_attribute("data-progress","0.5")
        if reduced == "reduce":
            assert not page.locator(".interview-beat-fill").evaluate("(el) => gsap.isTweening(el)")
        expect(page.locator(".interview-current")).to_contain_text("更新条件不满足")
        viewport_ok(page)
        page.goto(base+"#growth?work=1&report=401",wait_until="networkidle")
        expect(page.locator(".growth-timeline .row[aria-pressed=true]")).to_contain_text("11-28")
        viewport_ok(page)
        if width == 1440:
            screenshot(page,"growth")
        page.locator(".growth-timeline .row").first.click()
        expect(page.locator("#growth-report")).to_contain_text("后端研发工程师")
        page.goto(base+"#studio?work=1&library=1",wait_until="networkidle")
        expect(page.locator(".library-file").first).to_be_visible()
        page.get_by_role("searchbox").fill("没有这份简历")
        expect(page.locator(".library-file")).to_have_count(0)
        viewport_ok(page)
        page.goto(base+"#project?work=1",wait_until="networkidle")
        page.locator("[name=repoUrl]").fill(project["repoUrl"])
        page.locator("#project-form button[type=submit]").click()
        expect(page.locator(".source-board")).to_be_visible()
        question = page.locator(".project-question").last
        question.locator("summary").first.click()
        question.get_by_role("button",name="定位源码").click()
        expect(page.locator(".source-inspector select")).to_be_focused()
        expect(page.locator(".source-inspector select")).to_have_value("1")
        expect(page.locator(".source-inspector pre")).to_contain_text("records.save")
        viewport_ok(page)
        if width == 1440:
            screenshot(page,"project")
        page.goto(base+"#workflow?work=1",wait_until="networkidle")
        page.locator(".workflow-form button[type=submit]").click()
        expect(page.locator(".workflow-journal")).to_have_attribute("data-phase","ready")
        expect(page.locator(".workflow-stages")).to_contain_text("已返回候选岗位")
        viewport_ok(page)
        page.goto(base+"#jobs?atlas=1",wait_until="networkidle")
        page.locator(".atlas-card[data-atlas-skill=java]").click()
        page.get_by_role("button",name="收进图鉴").click()
        expect(page.locator(".skill-collect")).to_have_attribute("aria-pressed","true")
        viewport_ok(page)
        assert not errors,errors
        print(f"{width}px {reduced}: CountUp, Spotlight, GSAP, proof contrast, answer, source jump, workflow, atlas passed",flush=True)
        page.close()

