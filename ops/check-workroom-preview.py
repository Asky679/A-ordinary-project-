"""Exercise the connected desktop workflow against the independent local fixture."""
import os
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

base = os.getenv("WAYFORWARD_PREVIEW_URL", "http://127.0.0.1:18746/").rstrip("/") + "/"
out = Path(os.environ["TEMP"]) / "wayforward-workrooms"
out.mkdir(exist_ok=True)
source_set = {
    "repoUrl": "https://github.com/demo/library", "sha": "preview", "analyzedFiles": 5,
    "questions": [{"id": "q1", "dimension": "实现机制", "question": "库存更新怎样避免超借？",
                   "evidence": {"path": "src/BorrowService.java", "symbol": "borrow", "startLine": 32,
                                "endLine": 34, "snippet": "int changed = stock.tryBorrow(bookId);"}}],
}
workflow = {
    "summary": "先练习项目的事务边界。",
    "steps": [{"title": "读取简历", "durationMs": 42, "detail": "已读取项目经历"}],
    "interview": {"id": 301},
    "learningPath": {"summary": "回顾数据库事务。", "modules": []},
}


def capture(page, name, width):
    page.wait_for_timeout(380)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), page.url
    target = '.deck-heading h2' if page.locator('.job-observatory').count() else '.computer-monitor' if page.locator('.computer-monitor').count() else '#bookshelf-title' if page.locator('.bookshelf-room').count() else '.interview-seat-stage' if page.locator('.interview-seat-stage').count() else '.work-masthead h1'
    if page.locator('.interview-layout[data-interview-view=setup]').count():
        target = '.interview-setup > summary'
    if page.locator('.growth-greenhouse').count():
        target = '.growth-hero h1'
    expect(page.locator(target)).to_be_visible()
    page.screenshot(path=out / f"{name}-{width}.jpg", quality=76)


with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, channel="msedge")
    for width, height, motion in [(1440, 900, "no-preference"), (1280, 707, "no-preference"), (1024, 768, "reduce")]:
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion=motion)
        page.add_init_script("localStorage.setItem('careernav-auth-token','wayforward-local-visual-preview')")
        page.set_default_timeout(9000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/api/project-questions", lambda route: route.fulfill(json={"success": True, "data": source_set}))
        page.route("**/api/agent/run", lambda route: route.fulfill(json={"success": True, "data": workflow}))
        attempts = {"learning": 0, "interview": 0}
        def learning_result(route):
            attempts["learning"] += 1
            if attempts["learning"] == 1:
                route.fulfill(status=503, json={"success": False, "message": "预览重试检查"})
            else:
                route.fulfill(json={"success": True, "data": workflow["learningPath"]})
        page.route("**/api/learning-paths", learning_result)
        page.on("request", lambda req: attempts.update(interview=attempts["interview"] + 1) if req.url.endswith("/api/interviews") and req.method == "POST" else None)
        def with_evidence(route):
            response = route.fetch()
            payload = response.json()
            for match in payload["data"]:
                match["matchedSkills"] = ["Java"]
            route.fulfill(json=payload)
        page.route("**/api/jobs/recommend?*", with_evidence)
        page.goto(base + "#studio?work=1", wait_until="networkidle")
        archive = page.locator(".archive-track")
        expect(archive).to_be_visible()
        cards = archive.locator(".archive-card")
        expect(cards).to_have_count(2)
        cards.first.focus()
        page.keyboard.press("ArrowRight")
        expect(cards.nth(1)).to_have_attribute("aria-pressed", "true")
        box = archive.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + 100, y, steps=8)
        page.mouse.up()
        expect(cards.first).to_have_attribute("aria-pressed", "true")
        cards.first.focus()
        page.keyboard.press("ArrowRight")
        expect(cards.nth(1)).to_have_attribute("aria-pressed", "true")
        if motion == "reduce":
            assert cards.first.evaluate("e => getComputedStyle(e).transitionDuration") == "0s"
        capture(page, "archive", width)
        page.locator("[data-archive-use]").click()
        expect(page.locator("#resume-archive")).to_have_text("应用开发实习")
        page.reload(wait_until="networkidle")
        expect(page.locator("#resume-archive")).to_have_text("应用开发实习")
        page.goto(base + "#studio?work=1&resume=202")
        page.locator("#resume-archive").click()
        page.locator("[data-archive-step='-1']").click()
        page.locator("[data-archive-use]").click()
        page.reload(wait_until="networkidle")
        expect(page.locator("#resume-archive")).to_have_text("Java 后端开发")
        page.locator(".studio-menu summary").click()
        page.locator("#resume-tools").get_by_text("简历仓库",exact=True).press("Enter")
        expect(page.locator('.shelf-book[data-current="true"]')).to_have_attribute(
            "aria-label", "取下简历：陈同学，Java 后端开发")
        page.locator(".shelf-search input").fill("应用开发")
        expect(page.locator(".shelf-count")).to_have_text('1 / 1')
        assert page.locator('.shelf-book').evaluate_all("es=>es.every(e=>e.dataset.resume==='202')")
        page.locator(".shelf-search input").fill('')
        capture(page, "library", width)
        page.locator('.shelf-book[data-current="true"]').click()
        page.locator('.shelf-edit').click()
        expect(page.locator("#resume-archive")).to_have_text("Java 后端开发")
        page.locator("[data-jump=projects]").click()
        expect(page.locator("[data-edit=profile]")).not_to_have_attribute("hidden", "")
        capture(page, "studio", width)
        page.locator('[name="projects.0.name"]').fill("图书借阅练习")
        expect(page.locator("#resume-paper")).to_contain_text("图书借阅练习")
        page.locator("#resume-archive").click()
        expect(page.locator("#confirm-dialog")).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.locator('[name="projects.0.name"]')).to_have_value("图书借阅练习")

        page.locator(".quick-nav summary").click()
        page.locator(".quick-nav nav").get_by_text("岗位目录").click()
        page.locator('[data-launch-mode="match"]').click()
        expect(page.locator("#job-search .resume-context")).to_contain_text("Java 后端开发")
        page.locator("#job-search-submit").click()
        expect(page.locator(".job-signal-deck")).to_have_attribute("data-state","ready")
        page.locator(".job-option").nth(1).click()
        expect(page.locator(".job-inspector h3").first).to_have_text("后端研发工程师")
        expect(page.locator(".job-option").nth(1)).to_have_attribute("aria-pressed", "true")
        page.locator("[data-skill-evidence] summary").click()
        expect(page.locator(".resume-proof")).to_contain_text("Java")
        capture(page, "jobs", width)
        exercise = page.locator(".job-inspector").get_by_role("link", name="用这个岗位练习")
        assert parse_qs(urlsplit(exercise.get_attribute("href")).fragment.split("?")[1])["resume"] == ["201"]
        exercise.click()
        expect(page.locator("#interview-start .resume-context")).to_contain_text("Java 后端开发")
        expect(page.locator("#interview-start select[name=jobId]")).to_have_value("102")
        capture(page, "interview-prep", width)
        page.locator("[data-prep-next]").click()
        expect(page.locator("[data-prep-page='1']")).to_be_visible()
        page.locator("[data-prep-back]").click()
        expect(page.locator("#interview-start select[name=jobId]")).to_have_value("102")
        page.locator("[data-prep-next]").click()
        page.locator("[data-prep-next]").click()
        expect(page.locator("[data-prep-page='2']")).to_be_visible()
        with page.expect_request(lambda req: req.url.endswith("/api/interviews") and req.method == "POST") as started:
            page.locator("#interview-start button[type=submit]").click()
        assert started.value.post_data_json["resumeId"] == 201
        assert started.value.post_data_json["jobId"] == 102
        expect(page.locator(".interview-seat-stage")).to_be_visible()
        expect(page.get_by_role("log", name="本场问答").locator('[data-speaker="interviewer"]').last).to_be_visible()
        expect(page.locator("#cafe-answer")).to_be_focused()
        capture(page, "interview-active", width)

        page.goto(base + "#growth?work=1&report=401")
        expect(page.locator("#growth-report .report-next")).to_have_attribute("href", "#studio?work=1&resume=201")
        expect(page.locator(".growth-timeline button[aria-pressed=true]")).to_contain_text("11-28")
        capture(page, "growth", width)
        page.locator(".growth-timeline button").first.click()
        expect(page.locator("#growth-report h2")).to_contain_text("后端研发工程师")
        ruler = page.locator(".growth-ruler input")
        previous_title = page.locator("#growth-report h2").inner_text()
        ruler.evaluate("e => {e.value=0;e.dispatchEvent(new Event('input',{bubbles:true}));}")
        expect(page.locator("#growth-report h2")).to_have_text(previous_title)
        ruler.evaluate("e => e.dispatchEvent(new Event('change',{bubbles:true}))")
        expect(page.locator(".growth-timeline button[aria-pressed=true]")).to_have_count(1)

        page.goto(base + "#project?work=1")
        page.locator("[name=repoUrl]").fill(source_set["repoUrl"])
        page.locator("#project-form button[type=submit]").click()
        expect(page.locator(".source-board")).to_be_visible()
        page.locator(".project-question > summary").click()
        page.locator(".follow-up textarea").fill("在事务内做条件更新。")
        page.get_by_role("button", name="定位源码").click()
        expect(page.locator(".source-inspector select")).to_be_focused()
        expect(page.locator(".source-inspector pre")).to_contain_text("tryBorrow")
        expect(page.locator(".follow-up textarea")).to_have_value("在事务内做条件更新。")
        capture(page, "project", width)

        page.goto(base + "#workflow?work=1")
        expect(page.locator(".workflow-form .resume-context")).to_contain_text("Java 后端开发")
        page.locator(".workflow-form button[type=submit]").click()
        expect(page.locator(".workflow-journal")).to_have_attribute("data-phase", "error")
        expect(page.locator(".run-deliverable")).to_have_count(4)
        calls_before_retry = attempts["interview"]
        page.get_by_role("button", name="重试当前步骤").click()
        expect(page.locator(".workflow-journal")).to_have_attribute("data-phase", "ready")
        assert attempts["interview"] == calls_before_retry
        expect(page.locator(".run-deliverable")).to_have_count(5)
        expect(page.get_by_role("link", name="继续这场面试")).to_be_visible()
        expect(page.locator("[data-run-result='4']")).to_contain_text("回顾数据库事务")
        capture(page, "workflow", width)
        assert not errors, errors
        print(f"PASS {width}x{height} {motion}", flush=True)
        page.close()

    page = browser.new_page(viewport={"width": 782, "height": 810}, reduced_motion="reduce")
    page.add_init_script("localStorage.setItem('careernav-auth-token','wayforward-local-visual-preview')")
    page.goto(base + "#studio?work=1&resume=201", wait_until="networkidle")
    page.locator("[data-jump=projects]").press("Enter")
    project = page.locator('[name="projects.0.name"]')
    project.fill("窄桌面校样")
    opener = page.locator("#studio-open-proof")
    drawer = page.locator("#studio-proof-drawer")
    expect(page.locator("#studio-preview")).to_be_hidden()
    opener.press("Enter")
    expect(drawer).to_be_visible()
    expect(drawer.locator("#resume-paper")).to_contain_text("窄桌面校样")
    expect(drawer.locator("[data-editing]").first).to_be_visible()
    expect(page.locator("#studio-close-proof")).to_be_focused()
    capture(page, "studio-drawer", 782)
    page.keyboard.press("Escape")
    expect(drawer).to_be_hidden()
    expect(opener).to_be_focused()
    expect(project).to_have_value("窄桌面校样")
    capture(page, "studio", 782)
    opener.click()
    page.set_viewport_size({"width": 1024, "height": 810})
    expect(drawer).to_be_visible()
    expect(drawer.locator("#studio-preview")).to_be_visible()
    expect(page.locator("#resume-paper")).to_contain_text("窄桌面校样")
    page.keyboard.press("Escape")
    expect(opener).to_be_focused()
    print("PASS 782x810 compact proof and resize", flush=True)
    browser.close()
