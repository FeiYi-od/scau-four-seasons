# SPDX-License-Identifier: MIT
"""Check transfer continuity, vehicle ownership and interruptions on a local static build."""
import os
import platform
import threading
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright
import bridge_qa

ROOT = Path(__file__).resolve().parents[2] / 'source/web/dist/static'
PROBE = """
window.sitInfo=()=>({
 rig, key:cycle?.key, travel:saddle?.t, jumping:!!leap, busy:!!saddle,
 parked:parkedBikes.filter(b=>b.key==='home-blue').length,
 count:document.body.matches('.seatStart,.leavingSeat,.takingSeat'),
 duration:saddle?.duration, last:saddle?.last
});
window.reverseNow=()=>{
 const before=sitInfo();
 boardNear();
 const after=sitInfo();
 return [before,after];
};
"""


def exercise(p):
    def state():
        return p.evaluate('sitInfo()')

    def idle(on):
        p.wait_for_function('()=>!sitInfo().busy', timeout=3500)
        s = state()
        assert not s['count'] and s['parked'] == int(not on), s
        assert s['rig'] == (3 if on else 1), s
        if on:
            assert s['key'] == 'home-blue', s
        else:
            assert p.locator('#board #ride').is_visible()

    def start():
        p.keyboard.press('f')
        s = state()
        assert s['busy'] and 600 <= s['duration'] <= 850, s
        return s['duration']

    def midway():
        p.wait_for_function("()=>sitInfo().travel>.28 && sitInfo().travel<.78", timeout=2300)

    idle(True)
    off = start()
    midway()
    idle(False)
    on = start()
    midway()
    idle(True)
    print(f'F, normal speed: {off:.0f} ms off / {on:.0f} ms on')
    for seated in [True, False]:
        start()
        midway()
        a, b = p.evaluate('reverseNow()')
        assert a['travel'] == b['travel'] and a['rig'] != b['rig'], (a,b)
        idle(seated)
        if seated:
            p.keyboard.press('f')
            idle(False)
    print('Both reversal directions preserved progress and a single vehicle')
    start()
    p.keyboard.down('w')
    assert not state()['busy']
    p.keyboard.up('w')
    idle(True)
    start()
    p.keyboard.press('Space')
    assert state()['jumping'] and not state()['busy']
    p.wait_for_function('()=>!sitInfo().jumping', timeout=3000)
    idle(False)
    start()
    p.emulate_media(reduced_motion='reduce')
    idle(True)
    for on in [False, True]:
        p.keyboard.press('f')
        assert not state()['busy']
        idle(on)
    print('Throttle, jump, live reduced-motion switch and both instant transfers passed')
    assert p.evaluate("document.querySelector('#world').getContext('webgl2').getError()") == 0


def main():
    bridge_qa.HOOK += PROBE
    html = bridge_qa.instrument((ROOT / 'index.html').read_text(encoding='utf-8'))
    args = ['--enable-webgl', '--ignore-gpu-blocklist']
    if platform.system() == 'Darwin':
        args.append('--use-angle=metal')
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(bridge_qa.Quiet, directory=str(ROOT))) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}/'
        try:
            with sync_playwright() as pl:
                browser = pl.chromium.launch(executable_path=os.getenv('TEST_BROWSER'), args=args)
                p = browser.new_page(viewport={'width': 840, 'height': 536}, reduced_motion='no-preference')
                errors = []
                p.on('pageerror', lambda error: errors.append(str(error)))

                def local(route):
                    path = route.request.url.split('#', 1)[0]
                    if path == url:
                        route.fulfill(content_type='text/html; charset=utf-8', body=html)
                    elif path.startswith(url):
                        route.continue_()
                    else:
                        route.abort()
                p.route('**/*', local)
                p.goto(url+'#hall')
                p.locator('#go').click()
                p.wait_for_selector('#rate:visible', timeout=45000)
                exercise(p)
                assert not errors, errors
                browser.close()
        finally:
            server.shutdown()


if __name__ == '__main__':
    main()
