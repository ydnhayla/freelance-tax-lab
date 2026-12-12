import json, pathlib
from playwright.sync_api import sync_playwright

BASE = "https://ydnhayla.github.io/freelance-tax-lab/"
SHOTS = pathlib.Path("/workspace/work/freelance-tax-lab/screenshots")
out = {"pages": {}, "errors": []}

with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(viewport={"width": 1440, "height": 1000}, locale="ko-KR",
                      accept_downloads=True, permissions=["clipboard-read", "clipboard-write"])
    pg = c.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    reqs = []
    pg.on("request", lambda r: reqs.append(r.url))

    pg.goto(BASE, wait_until="load")
    pg.wait_for_timeout(600)
    pg.click("#demo-1")
    pg.wait_for_timeout(500)
    out["pages"]["home"] = {
        "title": pg.title(),
        "h1": pg.inner_text("h1"),
        "big": pg.inner_text("#r1-big"),
        "refund_in_text": "554,180원" in pg.inner_text("#r1"),
        "external": [u for u in reqs if not u.startswith("https://ydnhayla.github.io/freelance-tax-lab/")],
    }
    pg.screenshot(path=str(SHOTS / "live-01-refund.png"), full_page=False)
    pg.click("#tab-2"); pg.click("#demo-2"); pg.wait_for_timeout(400)
    out["pages"]["sidejob"] = {"big": pg.inner_text("#r2-big")}
    pg.evaluate("document.querySelector('#r2').scrollIntoView({block:'start'})"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / "live-02-sidejob.png"))
    pg.click("#tab-3"); pg.click("#demo-3"); pg.wait_for_timeout(400)
    out["pages"]["health"] = {"big": pg.inner_text("#r3-big")}
    pg.evaluate("document.querySelector('#r3').scrollIntoView({block:'start'})"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(SHOTS / "live-03-health.png"))
    with pg.expect_download() as dl:
        pg.click("#card-3")
    d = dl.value
    path = SHOTS / "live-download-health.png"
    d.save_as(str(path))
    out["pages"]["png"] = {"name": d.suggested_filename, "size": path.stat().st_size}
    out["errors"] = errs
    c.close()

    # 유니버스: 11개 사이트 교차 링크
    tools = ["paycheck-lab", "cancel-guide", "polite-no", "pw-studio", "naming-rule", "dday-keeper",
             "exit-benefit-lab", "year-end-tax-lab", "sub-audit-lab", "loan-jeonse-lab", "freelance-tax-lab"]
    grid = {}
    for t in tools:
        pg2 = b.new_page()
        e2, r2 = [], []
        pg2.on("pageerror", lambda e: e2.append(str(e)))
        pg2.on("request", lambda r: r2.append(r.url))
        pg2.goto(f"https://ydnhayla.github.io/{t}/", wait_until="load")
        pg2.wait_for_timeout(400)
        count = pg2.locator("section.rv-verse .rv-verse__grid li").count()
        now = pg2.locator("section.rv-verse .rv-verse__now").count()
        has11 = pg2.locator("section.rv-verse .rv-verse__grid a[href*='freelance-tax-lab']").count()
        grid[t] = {"items": count, "now": now, "link11": has11,
                   "external": [u for u in r2 if not u.startswith(f"https://ydnhayla.github.io/{t}/")][:5]}
        if t == "paycheck-lab":
            pg2.locator("section.rv-verse").screenshot(path=str(SHOTS / "live-04-verse-paycheck.png"))
        pg2.close()
    out["universe"] = grid
    b.close()

print(json.dumps(out, ensure_ascii=False, indent=2))
