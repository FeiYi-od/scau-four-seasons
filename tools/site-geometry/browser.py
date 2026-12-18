# SPDX-License-Identifier: MIT
"""Exercise map, vehicle transfer and doors in Chromium. See README.md."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit
import argparse
import json
import os
import shlex

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
WEB = HERE.parents[1] / 'web/source/web'
STOPS = [('xiyuan', 22), ('huashan', 24), ('jiaosan', 21), ('arena-north', 19)]
PLACES = {p['id']: p for p in json.loads((WEB/'customize.json').read_text())['landmarks']}


class Server(ThreadingHTTPServer):
    request_queue_size = 128


class LocalFiles(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def local_site():
    folder = WEB/'dist/static'
    if not (folder/'index.html').is_file():
        raise FileNotFoundError('Run python3 web/source/web/build_online.py --mode static')
    with Server(('127.0.0.1', 0), partial(LocalFiles, directory=folder)) as srv:
        server_thread = Thread(target=srv.serve_forever, daemon=True)
        server_thread.start()
        try:
            yield 'http://127.0.0.1:%s/' % srv.server_port
        finally:
            srv.shutdown()
            server_thread.join()


def instrument(route):
    res = route.fetch()
    html = res.body().decode()
    marker = 'setTimeout(()=>bootCampus()'
    assert html.count(marker) == 1
    js = (HERE/'journey.js').read_text()
    route.fulfill(response=res, body=html.replace(marker, js+'\n'+marker))


def assert_location(page, key, riding):
    state = 'riding' if riding else 'onFoot'
    expect(page.locator('body.'+state+' #title')).to_have_text(PLACES[key]['name'])
    assert urlsplit(page.url).fragment == key, page.url
    assert not page.locator('dialog[open]').count(), key


def inspect(browser, url, args):
    trace = args.trace
    assert not trace or (not args.url and urlsplit(url).hostname == '127.0.0.1')
    width, height = args.size
    phone = width < height
    ctx = browser.new_context(viewport={'width': width, 'height': height},
        reduced_motion='reduce', is_mobile=phone, has_touch=phone, locale='zh-CN',
        bypass_csp=trace)
    page = ctx.new_page()
    page.set_default_timeout(65000)
    errors, assets, requested = [], set(), set()
    info = {} if args.url else json.loads((WEB/'dist/static/manifest.json').read_text())['files']
    page.on('request', lambda req: requested.add(req.url.split('/')[-1]))
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda response: assets.add(response.url.split('/')[-1]) if response.ok else None)
    if trace:
        page.route(url, instrument)
    if args.block:
        assert not args.url
        page.route(url+info['site.xy']['pack'], lambda route: route.abort())
    result = {}
    def click(selector):
        page.locator(selector).click(timeout=11000)

    def capture(name):
        if not args.out:
            return
        args.out.mkdir(exist_ok=True, parents=True)
        page.mouse.move(-12, -12)
        page.evaluate('document.activeElement?.blur()')
        page.wait_for_timeout(850)
        page.screenshot(path=args.out/(name+'.jpg'), type='jpeg', quality=94, animations='disabled')

    def inspect_door():
        assert page.evaluate("window.__arena.active && !window.__arena.open")
        click('#arenaGuide')
        assert page.locator('#arenaGuide').get_attribute('aria-expanded') == 'true'
        assert page.locator('#arenaDestinations [data-room]').count() == 13
        assert page.locator('#arenaDestinations [data-exit]').count() == 1
        capture('arena-guide')
        page.keyboard.press('Escape')
        assert not page.locator('#arenaDestinations').is_visible()
        # arena-link mounts its button on a separate 95 ms tick.
        expect(page.locator('#arenaSports')).to_be_visible()
        box = page.locator('#arenaDock').bounding_box()
        assert box and box['height'] < 65 and box['x'] >= 0 and box['x']+box['width'] <= width, box

    def verify_stream():
        if not info or args.start != 'hall':
            return
        expected = {Path(info[n]['pack']).name for n in ('site.xy','site.signs','site.facade')}
        for _ in range(50):
            if expected <= requested:
                break
            page.wait_for_timeout(100)
        assert expected <= requested, expected-requested
        for n in ('site.hs','site.js'):
            assert Path(info[n]['pack']).name not in requested, n
        result['xiyuanRequested'] = sorted(k for k,v in info.items()
            if k.startswith('site.') and Path(v['pack']).name in requested)

    def arrive(key, riding):
        click('#grid')
        click('#newTour [data-landmark="'+key+'"]')
        assert_location(page, key, riding)
        if trace:
            return page.evaluate('campusJourney.state()')

    page.goto(url+'#'+args.start, wait_until='domcontentloaded', timeout=90000)
    assert not page.get_by_text('步行探楼', exact=True).count()
    if PLACES.get(args.start, {}).get('site'):
        assert PLACES[args.start]['name'] in page.locator('#go').get_attribute('aria-label')
    click('#goMap' if args.map else '#go')
    # Production and offline editions forbid dynamic string evaluation.
    # Observe the same DOM transition without changing either page's policy.
    page.wait_for_selector('body.mapping #landing[hidden]', state='attached')
    assert page.locator('#newTour [data-landmark]').count() == 4
    if args.map:
        page.wait_for_selector('.pin:visible')
        page.wait_for_timeout(400)
        pins = page.locator('.pin:visible').all_inner_texts()
        result['pins'] = pins
        capture('map')
        xy = page.locator('#pins [data-landmark="xiyuan"]')
        if xy.is_visible():
            xy.click()
            assert_location(page, 'xiyuan', False)
        else:
            assert width < 375 or height < 640, pins
            arrive('xiyuan', False)
        verify_stream()
        capture('xiyuan-door')
        click('#grid')
        capture('catalog')
        click('#close')
        for key, _ in STOPS:
            arrive(key, False)
            capture(key+'-walk')
        if trace:
            page.evaluate('campusJourney.forward(19)')
            capture('lobby')
            inspect_door()
            page.evaluate('campusJourney.forward(-19)')
            assert not page.evaluate('window.__arena.active')
    else:
        page.wait_for_selector('body.riding')
        capture('start')
        if trace:
            page.keyboard.down('w')
            page.wait_for_timeout(950)
            page.keyboard.up('w')
            page.keyboard.press('Space')
            page.keyboard.press('t')
            click('#grid')
            old = page.evaluate('campusJourney.state()')
            click('#close')
            assert old['bike']['total'] > 0, old
        for key, _ in STOPS:
            now = arrive(key, True)
            if trace:
                assert now['rig'] == 3 and now['bike']['trail'] == 1, now
                assert all(old[k] == now[k] for k in ['season', 'minutes'])
                for k in ('key', 'model', 'lamp', 'total'):
                    assert old['bike'][k] == now['bike'][k], (old, now)
                assert max(abs(v-w) for v,w in zip(now['bike']['position'],
                    PLACES[key]['position'])) < .03, now
            if key == 'xiyuan':
                verify_stream()
            capture(key+'-bike')
        result['ride'] = [key for key, _ in STOPS]
        if trace:
            # A teleport plus an immediate dismount never exercises the approach.
            # Hold the real accelerator across the graded edge and stop at the sill.
            start = arrive('xiyuan', True)['bike']
            page.keyboard.down('w')
            try:
                page.wait_for_selector('body.riding #ridePanel.blocked #haltNote', timeout=25000)
                expect(page.locator('#haltNote')).to_contain_text('下车')
                end = page.evaluate('campusJourney.state().bike')
                distance = end['total'] - start['total']
                assert 20 < distance < 21 and end['key'] == start['key'], (start, end)
                capture('xiyuan-arrival')
            finally:
                page.keyboard.up('w')
            if phone:
                page.locator('#getOff').tap()
            else:
                page.keyboard.press('f')
            page.wait_for_selector('body.onFoot')
            off = page.evaluate('campusJourney.state()')
            assert abs(off['yaw'] - start['position'][2]) < .05, off
            into = page.evaluate('campusJourney.forward(3)')
            assert into['feet'][0] < off['feet'][0] - 2.7 and abs(into['feet'][2]-8.32)<.05, into
            result['xiyuanRide'] = {'metres': round(distance, 2), 'off': off['feet'], 'in': into['feet']}
            result['entrances'] = {}
            for key, dist in STOPS:
                if not page.locator('body.riding').count():
                    click('#grid')
                    click('#newTour button:first-child')
                    selector = '#rides [data-ride]'
                    page.locator(selector).filter(has_text=PLACES[key]['name']).first.click()
                    page.wait_for_selector('body.riding')
                arrive(key, True)
                page.keyboard.press('f')
                page.wait_for_selector('body.onFoot')
                off = page.evaluate('campusJourney.state()')
                assert abs(off['yaw'] - PLACES[key]['position'][2]) < .05, off
                capture(key+'-off')
                inside = page.evaluate('n=>campusJourney.forward(n)', dist)
                start, end = off['feet'], inside['feet']
                travel = ((end[0]-start[0])**2+(end[1]-start[1])**2)**.5
                assert abs(travel-dist)<.1, (key, start, end, travel)
                assert inside['inside'] == (key == 'arena-north'), inside
                page.evaluate('campusJourney.interrupt()')
                if key == 'arena-north':
                    inspect_door()
                capture(key+'-enter')
                back = page.evaluate('n=>campusJourney.forward(-n)', dist)
                assert not back['inside'] and back['yaw'] == off['yaw']
                assert max(abs(v-w) for v,w in zip(back['feet'],start)) < .13, back
                result['entrances'][key] = [start,end,back['feet']]
            page.evaluate('campusJourney.forward(19)')
            assert page.evaluate('campusJourney.state().inside')
            assert not arrive('xiyuan', False)['inside']
            result['routes'] = {}
            for file in sorted((HERE/'layouts').glob('*.json')):
                layout = json.loads(file.read_text())
                rows = page.evaluate('spec=>campusJourney.routes(spec)',
                    {k: layout[k] for k in ('id','routes')})
                result['routes'][layout['id']] = dict(runs=len(rows),
                    steps=sum(r['n'] for r in rows), maxStep=max(r['max'] for r in rows))
            assert len(result['routes']) == 4
        else:
            if phone:
                click('#getOff')
            else:
                page.keyboard.press('f')
            page.wait_for_selector('body.onFoot')
            for key, _ in STOPS:
                arrive(key, False)
                capture(key+'-walk')
    assert not errors, errors
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if not args.url:
        got = [k for k,v in info.items() if k.startswith('site.') and v['pack'].split('/')[-1] in assets]
        assert 'site.base' in got and 'site.nav' in got
        if args.block:
            assert 'site.xy' not in got
        result['local_assets'] = got
    if args.out:
        (args.out/'result.json').write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n')
    print(json.dumps(result, ensure_ascii=False))
    ctx.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', help='Test a deployed URL or absolute file URL without instrumentation')
    parser.add_argument('--start', default='hall')
    parser.add_argument('--map', action='store_true')
    parser.add_argument('--trace', action='store_true', help='Exercise physical routes in the local static build')
    parser.add_argument('--block', action='store_true', help='Simulate a missing optional Xiyuan mesh on localhost')
    parser.add_argument('--size', type=int, nargs=2, default=[1344,830])
    parser.add_argument('--out', type=Path)
    args=parser.parse_args()
    if args.url and (args.trace or args.block):
        parser.error('--trace and --block are for the local static build only')
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('TEST_BROWSER'),
            args=shlex.split(os.environ.get('WS_BROWSER_ARGS','')))
        try:
            if args.url:
                inspect(browser, args.url, args)
            else:
                with local_site() as url:
                    inspect(browser, url, args)
        finally:
            browser.close()


if __name__=='__main__':
    main()
