"""Exercise the static site from a real subpath."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
import threading
root=Path(__file__).resolve().parents[1]
out=root/'browser-checks';out.mkdir(exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=root))
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        page=browser.new_page(viewport={'width':1350,'height':950})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/assets/tool-metrics.js',lambda r:r.fulfill(body='',content_type='text/javascript'))
        page.set_default_timeout(7500)
        page.goto(f'http://127.0.0.1:{server.server_port}/dist/#year=2023-24')
        page.wait_for_selector('#app')
        page.screenshot(path=str(out/'desktop.png'))
        assert '3,923.8' in page.locator('#readout').inner_text()
        page.locator('#search').fill('roseway')
        page.locator('#ranking .bar').first.click()
        assert page.locator('#siteName').inner_text()=='Roseway Hospital'
        page.select_option('#metric','temporary')
        for region in ['ns','bc','sk']:
            page.click('#'+region)
            for width in [940,720,390,320]:
                page.set_viewport_size({'width':width,'height':865})
                assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth'),(region,width)
            page.set_viewport_size({'width':390,'height':865})
            page.screenshot(path=str(out/(region+'.png')))
            if region=='bc':
                page.select_option('#year','2026-12')
                with page.expect_download() as dl:page.click('#save')
                assert 'Nicola Valley' in dl.value.path().read_text()
        assert not errors,errors
        browser.close()
finally:
    server.shutdown()
