#!/usr/bin/env python3
"""N잡·프리랜서 종소세 계산소 로컬 QA (Playwright).

정적 파일을 가상 오리진(http://local.test/)으로 서빙해 서버 없이 검사합니다.
"""
import json
import mimetypes
import pathlib

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "screenshots"
SHOTS.mkdir(exist_ok=True)
BASE = "https://local.test/"
report = {"checks": [], "errors": [], "console": [], "requests": []}


def check(name, ok, detail=""):
    report["checks"].append({"name": name, "ok": bool(ok), "detail": str(detail)})
    if not ok:
        report["errors"].append(f"{name}: {detail}")
    print(("  ok   " if ok else "  FAIL ") + name + ((" :: " + str(detail)) if detail and not ok else ""))


def serve(route):
    url = route.request.url
    path = url[len(BASE):].split("?")[0].split("#")[0]
    if path.startswith("freelance-tax-lab/"):
        path = path[len("freelance-tax-lab/"):]
    if path == "":
        path = "index.html"
    target = (ROOT / path).resolve()
    if not str(target).startswith(str(ROOT)) or not target.exists() or target.is_dir():
        route.fulfill(status=404, body="not found", content_type="text/plain")
        return
    ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
    route.fulfill(status=200, body=target.read_bytes(), content_type=ctype,
                  headers={"cache-control": "no-store"})


def set_field(page, sel, value):
    page.fill(sel, "")
    page.type(sel, value)
    page.wait_for_timeout(150)


with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000}, locale="ko-KR",
                              accept_downloads=True, permissions=["clipboard-read", "clipboard-write"])
    ctx.route(BASE + "**", serve)
    page = ctx.new_page()
    page.on("console", lambda m: (report["console"].append({"type": m.type, "text": m.text}),
                                  report["errors"].append("console:" + m.text) if m.type == "error" else None))
    page.on("pageerror", lambda e: report["errors"].append("pageerror:" + str(e)))
    page.on("request", lambda r: report["requests"].append(r.url))
    page.on("requestfailed", lambda r: report["errors"].append("requestfailed:" + r.url))

    print("\n[1] 첫 화면")
    page.goto(BASE, wait_until="load")
    page.wait_for_timeout(300)
    check("제목", "3.3% 환급" in page.title(), page.title())
    check("h1 하나", page.locator("h1").count() == 1, page.locator("h1").count())
    check("탭 3개", page.locator("[role=tab]").count() == 3, page.locator("[role=tab]").count())
    check("첫 탭 선택", page.get_attribute("#tab-1", "aria-selected") == "true")
    check("1번 패널 보임", page.locator("#panel-1").is_visible())
    check("2·3번 패널 숨김", page.locator("#panel-2").is_hidden() and page.locator("#panel-3").is_hidden())
    check("빈 상태 안내", "수입을 넣으면" in page.inner_text("#r1"), page.inner_text("#r1")[:60])
    check("업종 옵션 16개", page.locator("#f-code option").count() == 16, page.locator("#f-code option").count())
    check("기본 업종 940909", page.input_value("#f-code") == "940909", page.input_value("#f-code"))
    labels = page.evaluate("""() => {
      const inputs = [...document.querySelectorAll('input.money, select')];
      return inputs.filter(el => !document.querySelector('label[for="' + el.id + '"]')).map(el => el.id);
    }""")
    check("모든 입력에 라벨", len(labels) == 0, labels)
    check("외부 도메인 요청 0건", all(u.startswith(BASE) for u in report["requests"]),
          [u for u in report["requests"] if not u.startswith(BASE)])
    check("자원 4개 이상 로드", len(report["requests"]) >= 4, len(report["requests"]))
    check("JS 오류 0건", not [e for e in report["errors"] if e.startswith(("pageerror", "console:"))], report["errors"])
    page.screenshot(path=str(SHOTS / "01-empty-desktop.png"), full_page=True)

    print("\n[2] ① 예시로 채우기")
    page.click("#demo-1")
    page.wait_for_timeout(320)
    r1 = page.inner_text("#r1")
    check("환급 태그", "환급" in page.inner_text("#r1-tag"), page.inner_text("#r1-tag"))
    check("환급 554,180원", "554,180원" in page.inner_text("#r1-big"), page.inner_text("#r1-big"))
    check("필요경비 19,230,000원", "19,230,000원" in r1)
    check("사업소득금액 10,770,000원", "10,770,000원" in r1)
    check("과세표준 7,770,000원", "7,770,000원" in r1)
    check("산출세액 466,200원", "466,200원" in r1)
    check("결정세액 435,820원", "435,820원" in r1)
    check("기납부 990,000원", "990,000원" in r1)
    check("막대 2행", page.locator("#r1-chart .bc-row").count() == 2, page.locator("#r1-chart .bc-row").count())
    check("계산 과정 펼침 가능", page.locator("#r1-detail-wrap").is_visible())
    page.click("#r1-detail-wrap > summary")
    page.wait_for_timeout(200)
    rows = page.locator("#r1-detail tbody tr").count()
    check("계산 과정 18행", rows == 18, rows)
    page.screenshot(path=str(SHOTS / "02-refund-result.png"), full_page=True)

    print("\n[3] ① 복사·모드·업종 변경")
    page.click("#copy-1")
    page.wait_for_timeout(300)
    clip = page.evaluate("navigator.clipboard.readText()")
    check("복사 내용", "환급 554,180원" in clip and "컴퓨터프로그래머" in clip, clip[:120])
    page.select_option("#f-mode", "standard")
    page.wait_for_timeout(250)
    check("기준경비율 — 주요경비 표시", page.locator("#wrap-main").is_visible())
    check("기준경비율 경비 14,910,000원", "14,910,000원" in page.inner_text("#r1"), page.inner_text("#r1")[:200])
    page.select_option("#f-code", "940100")
    page.wait_for_timeout(250)
    check("작가 업종 반영", "작가" in page.inner_text("#r1-sub"), page.inner_text("#r1-sub"))
    page.select_option("#f-code", "custom")
    page.wait_for_timeout(200)
    check("직접 입력 — 경비율 칸", page.locator("#wrap-rate").is_visible())
    page.fill("#f-rate", "")
    page.type("#f-rate", "70")
    page.select_option("#f-mode", "simple")
    page.wait_for_timeout(250)
    check("직접 경비율 70% 반영", "21,000,000원" in page.inner_text("#r1"), page.inner_text("#r1")[:200])
    set_field(page, "#f-revenue", "50000000")
    page.wait_for_timeout(250)
    check("수입 변경 반영", "50,000,000원" in page.inner_text("#r1-sub"), page.inner_text("#r1-sub"))
    page.click("#reset-1")
    page.wait_for_timeout(250)
    check("초기화 후 빈 상태", "수입을 넣으면" in page.inner_text("#r1"), page.inner_text("#r1")[:60])

    print("\n[4] ② 부업 합산 예시")
    page.click("#tab-2")
    page.wait_for_timeout(220)
    check("2번 패널 보임", page.locator("#panel-2").is_visible())
    page.click("#demo-2")
    page.wait_for_timeout(320)
    r2 = page.inner_text("#r2")
    check("추가납부 524,700원", "524,700원" in page.inner_text("#r2-big"), page.inner_text("#r2-big"))
    check("부업 소득금액 7,180,000원", "7,180,000원" in r2)
    check("합산 과세표준 38,695,000원", "38,695,000원" in r2)
    check("세금 증가분 1,184,700원", "1,184,700원" in r2)
    check("비교 표 8행", page.locator("#r2-detail tbody tr").count() == 8, page.locator("#r2-detail tbody tr").count())
    check("막대 3행", page.locator("#r2-chart .bc-row").count() == 3, page.locator("#r2-chart .bc-row").count())
    page.screenshot(path=str(SHOTS / "03-sidejob.png"), full_page=True)
    set_field(page, "#f2-salary", "80000000")
    page.wait_for_timeout(300)
    check("급여 변경 반영", "80,000,000원" in page.inner_text("#r2-sub"), page.inner_text("#r2-sub")[:120])
    page.click("#demo-2")
    page.wait_for_timeout(250)

    print("\n[5] ③ 건보료 예시")
    page.click("#tab-3")
    page.wait_for_timeout(220)
    page.click("#demo-3")
    page.wait_for_timeout(320)
    r3 = page.inner_text("#r3")
    check("월 203,370원", "203,370원" in page.inner_text("#r3-big"), page.inner_text("#r3-big"))
    check("건보료 179,750원", "179,750원" in r3)
    check("장기요양 23,620원", "23,620원" in r3)
    check("증가액 122,022원", "122,022원" in r3, r3[:400])
    check("피부양자 기준 초과", "초과" in r3)
    check("구간 표 6행", page.locator("#r3-table tbody tr").count() == 6, page.locator("#r3-table tbody tr").count())
    page.screenshot(path=str(SHOTS / "04-health.png"), full_page=True)
    set_field(page, "#f3-income", "1000000")
    page.wait_for_timeout(280)
    check("저소득 하한 적용", "하한" in page.inner_text("#r3"), page.inner_text("#r3")[:200])
    page.click("#demo-3")
    page.wait_for_timeout(250)

    print("\n[6] PNG 카드 저장")
    for tab, name in (("1", "freelance-tax-refund.png"), ("2", "freelance-tax-sidejob.png"), ("3", "freelance-tax-health.png")):
        page.click("#tab-" + tab)
        page.wait_for_timeout(200)
        page.click("#demo-" + tab)
        page.wait_for_timeout(300)
        with page.expect_download() as dl_info:
            page.click("#card-" + tab)
        dl = dl_info.value
        path = SHOTS / ("download-" + name)
        dl.save_as(str(path))
        check(f"{tab}번 PNG 저장", path.exists() and path.stat().st_size > 20000,
              path.stat().st_size if path.exists() else 0)
        check(f"{tab}번 파일명", dl.suggested_filename == name, dl.suggested_filename)

    print("\n[7] 새로고침 복원·키보드 탭")
    page.reload(wait_until="load")
    page.wait_for_timeout(350)
    check("새로고침 후 3번 탭 유지", page.get_attribute("#tab-3", "aria-selected") == "true")
    check("새로고침 후 결과 복원", "203,370원" in page.inner_text("#r3-big"), page.inner_text("#r3-big"))
    page.focus("#tab-3")
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(200)
    check("키보드 → 첫 탭", page.get_attribute("#tab-1", "aria-selected") == "true")
    check("키보드 이동 후 패널", page.locator("#panel-1").is_visible())

    print("\n[8] 인쇄용 PDF")
    page.emulate_media(media="print")
    page.pdf(path=str(SHOTS / "print.pdf"), format="A4", print_background=True)
    page.emulate_media(media="screen")
    check("인쇄 PDF 생성", (SHOTS / "print.pdf").stat().st_size > 20000)

    print("\n[9] 다크 모드")
    dark = browser.new_context(viewport={"width": 1280, "height": 900}, locale="ko-KR", color_scheme="dark")
    dark.route(BASE + "**", serve)
    dp = dark.new_page()
    dp.goto(BASE)
    dp.click("#demo-1")
    dp.wait_for_timeout(300)
    check("다크: 결과 표시", "환급" in dp.inner_text("#r1-tag"), dp.inner_text("#r1-tag"))
    dp.screenshot(path=str(SHOTS / "05-dark.png"), full_page=True)
    dark.close()

    print("\n[10] 모바일 390px")
    m = browser.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR", is_mobile=True,
                            has_touch=True, device_scale_factor=2, accept_downloads=True,
                            permissions=["clipboard-read", "clipboard-write"])
    m.route(BASE + "**", serve)
    mp = m.new_page()
    m_errs = []
    mp.on("pageerror", lambda e: m_errs.append(str(e)))
    mp.goto(BASE, wait_until="load")
    mp.wait_for_timeout(300)
    sw = mp.evaluate("document.documentElement.scrollWidth")
    check("모바일 가로스크롤 없음", sw <= 391, sw)
    mp.screenshot(path=str(SHOTS / "06-mobile-top.png"))
    mp.click("#demo-1")
    mp.wait_for_timeout(300)
    mp.evaluate("document.querySelector('#r1').scrollIntoView({block:'start'})")
    mp.wait_for_timeout(200)
    mp.screenshot(path=str(SHOTS / "07-mobile-refund.png"))
    sw2 = mp.evaluate("document.documentElement.scrollWidth")
    check("모바일 결과 후 가로스크롤 없음", sw2 <= 391, sw2)
    mp.click("#tab-2")
    mp.wait_for_timeout(200)
    mp.click("#demo-2")
    mp.wait_for_timeout(350)
    check("모바일 2번 가로스크롤 없음", mp.evaluate("document.documentElement.scrollWidth") <= 391,
          mp.evaluate("document.documentElement.scrollWidth"))
    mp.click("#tab-3")
    mp.wait_for_timeout(200)
    mp.click("#demo-3")
    mp.wait_for_timeout(350)
    check("모바일 3번 가로스크롤 없음", mp.evaluate("document.documentElement.scrollWidth") <= 391,
          mp.evaluate("document.documentElement.scrollWidth"))
    mp.evaluate("document.querySelector('#r3').scrollIntoView({block:'start'})")
    mp.wait_for_timeout(200)
    mp.screenshot(path=str(SHOTS / "08-mobile-health.png"))
    check("모바일 JS 오류 0건", not m_errs, m_errs)
    m.close()

    print("\n[11] 보조 페이지")
    for path, needle in (("guide.html", "계산 기준"), ("about.html", "왜 이 계산기를"),
                         ("privacy.html", "개인정보 처리방침")):
        page.goto(BASE + path, wait_until="load")
        page.wait_for_timeout(200)
        check(f"{path} 로드", needle in page.inner_text("main"), page.inner_text("h1")[:40])
        check(f"{path} h1 하나", page.locator("h1").count() == 1)
    page.goto(BASE + "404.html", wait_until="load")
    page.wait_for_timeout(200)
    check("404 페이지", "페이지가 없습니다" in page.inner_text("body"), page.inner_text("h1")[:40])
    page.screenshot(path=str(SHOTS / "09-404.png"))

    print("\n[12] 마무리")
    check("콘솔 오류 0건", not [e for e in report["errors"] if e.startswith(("pageerror", "console:"))], report["errors"][:6])
    check("실패 요청 0건", not [e for e in report["errors"] if e.startswith("requestfailed")])
    ext = [u for u in report["requests"] if not u.startswith(BASE)]
    check("외부 요청 0건(전체)", not ext, ext)

    report["summary"] = {"checks": len(report["checks"]), "failed": len(report["errors"]),
                         "requests": len(report["requests"]), "console": report["console"]}
    (SHOTS / "qa-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    browser.close()

print("")
print(f"checks: {len(report['checks'])} · failed: {len(report['errors'])}")
print("ALL PASS" if not report["errors"] else "FAILURES: " + str(report["errors"][:5]))
raise SystemExit(0 if not report["errors"] else 1)
