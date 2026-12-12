import pathlib, mimetypes
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path('/workspace/work/freelance-tax-lab'); BASE="https://local.test/"
def serve(route):
    url=route.request.url; path=url[len(BASE):].split("?")[0].split("#")[0] or "index.html"
    if path.startswith("freelance-tax-lab/"): path=path[len("freelance-tax-lab/"):]
    t=(ROOT/path).resolve()
    if not t.exists(): route.fulfill(status=404, body="nf"); return
    route.fulfill(status=200, body=t.read_bytes(), content_type=mimetypes.guess_type(str(t))[0] or "application/octet-stream")
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={"width":1440,"height":1000}); c.route(BASE+"**",serve); pg=c.new_page()
    pg.goto(BASE); pg.wait_for_timeout(300)
    pg.screenshot(path=str(ROOT/'screenshots/v-top.png'))
    pg.click("#demo-1"); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('#r1').scrollIntoView({block:'start'})"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(ROOT/'screenshots/v-result.png'))
    pg.evaluate("document.querySelector('#r1-detail-wrap').open=true"); pg.wait_for_timeout(300)
    pg.evaluate("document.querySelector('#r1-detail-wrap').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(ROOT/'screenshots/v-detail.png'))
    b.close()
