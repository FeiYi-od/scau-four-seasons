# SPDX-License-Identifier: MIT
"""Exercise a built static campus in headless Chromium over loopback only."""
import argparse
import base64
import hashlib
import json
import platform
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
HOOK = """
window.__deck = () => ({
  rideClear, rideSurface, renderer, grade, integrateRide, keys, setBikeView,
  cycle, flowState, parkedBikes, roadSpawns, rig, station, initialRide, mode,
  closestBike, beside, boardNear, selectRig
});
"""


def digest(html):
    body = html.split('<script>', 1)[1].split('</script>', 1)[0].encode()
    return 'sha256-' + base64.b64encode(hashlib.sha256(body).digest()).decode()


def instrument(html):
    # Only edit the loopback response. Keep the original CSP and rehash
    # the single instrumented script, leaving assets and source intact.
    marker = 'function runCampus(grade){'
    if html.count(marker) != 1:
        raise ValueError('Expected one runCampus entry in the static export')
    page = html.replace(marker, marker + HOOK)
    if 'Content-Security-Policy' in html:
        if digest(html) not in html:
            raise ValueError('The built HTML has a mismatched CSP hash')
        page = page.replace(digest(html), digest(page), 1)
    return page


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def run(args, origin):
    original = (args.root / 'index.html').read_text(encoding='utf-8')
    page = instrument(original)

    def route(r):
        path = r.request.url.split('#', 1)[0]
        if path == origin + '/':
            r.fulfill(status=200, content_type='text/html; charset=utf-8', body=page)
        elif path.startswith(origin + '/'):
            r.continue_()
        else:
            r.abort()

    options = dict(headless=True, args=['--enable-webgl', '--ignore-gpu-blocklist'])
    if platform.system() == 'Darwin':
        options['args'].append('--use-angle=metal')
        paths = sorted((Path.home() / 'Library/Caches/ms-playwright').glob(
            'chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
        if paths:
            options['executable_path'] = str(paths[-1])
    if args.chrome:
        options['executable_path'] = str(args.chrome)
    with sync_playwright() as api:
        browser = api.chromium.launch(**options)
        tab = browser.new_page(viewport={'width': 768, 'height': 512})
        errors = []
        tab.on('pageerror', lambda error: errors.append(str(error)))
        tab.route('**/*', route)
        tab.goto(origin + ('/#zijing' if args.zijing else '/#library'))
        tab.locator('#goMap' if args.map else '#go').click(timeout=10000)
        tab.wait_for_function("""()=>typeof window.__deck==='function'
          &&window.__deck().renderer!=null&&window.__deck().mode""", timeout=45000)
        if args.map:
            assert tab.evaluate('()=>!__deck().cycle&&__deck().station===8&&__deck().rig===0')
            tab.keyboard.press('4')
        tab.wait_for_function('()=>!!__deck().cycle', timeout=5000)
        result = tab.evaluate((HERE / 'bridge_qa.js').read_text(encoding='utf-8'))
        result.update(fromMap=args.map, digest=digest(original), browser=browser.version)
        browser.close()
        if errors:
            raise RuntimeError(errors)
    return result


def check(data, baseline, zijing):
    bridge = [r for r in data['rides'] if r['bridge']]
    streets = [r for r in data['rides'] if not r['bridge']]
    assert len(bridge) == (14 if zijing else 13) and len(streets) == 5
    assert all(data['exclusions'].values()), data['exclusions']
    assert all(not r['block'] and r['distance'] >= r['target'] for r in streets)
    if baseline:
        assert all(r['block'] for r in bridge)
        assert all(r['hurdles'] == 14 for r in bridge if r['name'].endswith('0m'))
        assert all(not r['success'] for r in data['approaches'][-2:])
        return
    assert all(not r['block'] and r['distance'] >= r['target'] and not r['hurdles']
               and r['error'] < .001 and r['maxStep'] < .055 for r in bridge)
    bike = data['discovery']
    assert bike['key'] == bike['closest'] == 's01' and bike['beside']
    assert bike['travel'] >= 16 and bike['parked'][0] < 305
    assert all(r['success'] for r in data['approaches'])
    assert len(data['rails']) == 4 and all(.2 < d < 3.3 for d in data['rails'])
    assert data['start']['which'] == data['start']['expected']
    if zijing:
        assert data['start']['label'] == '紫荆桥西'
        route = bridge[-1]
        assert route['spawn'] == [289.5, -487.68, 89.161] and route['stop'][0] > 579
    else:
        assert data['start']['label'] == '图书馆前'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path, help='Static export with index.html and data/')
    parser.add_argument('--output', type=Path, help='Optional JSON report')
    parser.add_argument('--chrome', type=Path, help='Optional Chromium executable path')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--baseline', action='store_true', help='Expect the R46 blocked routes')
    mode.add_argument('--map', action='store_true', help='Enter map mode, then press 4')
    parser.add_argument('--zijing', action='store_true', help='Ride east from the actual #zijing spawn')
    args = parser.parse_args()
    if args.baseline and args.zijing:
        parser.error('The baseline has no #zijing entrance')
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=args.root.resolve()))
    try:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        data = run(args, 'http://127.0.0.1:' + str(server.server_port))
    finally:
        server.shutdown()
        server.server_close()
    if args.output:
        args.output.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    for ride in data['rides'] + data['approaches']:
        passed = ride.get('success', not ride.get('block'))
        print(ride['name'], ride['distance'], 'm', 'passed' if passed else 'blocked')
    print('start', data['start'], 's01', data['discovery'], 'rails', data['rails'])
    check(data, args.baseline, args.zijing)
    print('All expected outcomes matched.')


if __name__ == '__main__':
    main()
