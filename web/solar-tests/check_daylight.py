"""Run after build_online.py --mode static. Optional args: --map, --mobile, --reduced.
Set TEST_BROWSER to override Chromium. Counts changes in WebGL uniforms (not GPU FPS).
"""
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
import os, threading, sys

root=Path(__file__).resolve().parents[1]/'source/web/dist/static'
assert (root/'index.html').is_file(), root
class Assets(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass
    def end_headers(self):
        self.send_header('Content-Security-Policy',(root/'policy.txt').read_text().strip())
        super().end_headers()

# Recover elapsed solar minutes directly from the hour angle sent to the GPU.
# At 23.16 N, cos(latitude) * up - sin(latitude) * north = cos(dec) * cos(hour angle).
track="""(()=>{
  const api=WebGL2RenderingContext.prototype, find=api.getUniformLocation,
        send=api.uniform3fv, names=new WeakMap(), latitude=23.16*Math.PI/180;
  window.trace={sun:[],shadowSun:[],farSun:[]};
  api.getUniformLocation=function(p,key){
    const slot=find.call(this,p,key);
    // Shadow-only passes use the same "shadowSun" uniform for either cascade.
    // The lit pass contains the two independent uniforms we want to measure.
    if(slot && Object.hasOwn(trace,key) && find.call(this,p,'farSun'))names.set(slot,key);
    return slot;
  };
  api.uniform3fv=function(slot,v,...more){
    const key=names.get(slot);
    if(key){
      const angle=720/Math.PI*Math.atan2(-v[0],Math.cos(latitude)*v[2]-Math.sin(latitude)*v[1]);
      const list=trace[key];
      if(!list.length||Math.abs(list.at(-1)[1]-angle)>1e-6)list.push([performance.now(),angle]);
    }
    return send.call(this,slot,v,...more);
  };
})()"""

def rate(name, trace):
    def changes(log): return len(set(round(v,5) for t,v in log))
    samples=trace['sun']
    assert len(samples)>=4, (name, len(samples))
    elapsed=(samples[-1][0]-samples[0][0])/1000
    advance=samples[-1][1]-samples[0][1]
    assert abs(advance-elapsed)<.24 and all(b[1]>=a[1] for a,b in zip(samples,samples[1:])), (name,advance,elapsed)
    print(name,'sun/near/far changes per second',*[round((changes(trace[k])-1)/elapsed,1) for k in trace],
          'minute/s',round(advance/elapsed,3))

def check(p,base):
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.add_init_script(track)
    mapping='--map' in sys.argv
    p.goto(base+('#map' if mapping else '#library'))
    p.locator('#goMap' if mapping and p.locator('#goMap').count() else '#go').click()
    p.wait_for_selector('#landing',state='hidden',timeout=48000)
    p.wait_for_timeout(680)
    def reset(): p.evaluate('()=>Object.values(trace).forEach(arr=>arr.length=0)')
    def sample(ms):
        reset();p.wait_for_timeout(ms)
        return p.evaluate("trace")
    def result(): return p.evaluate("trace.sun")
    def time(): return p.locator('#clockLabel').text_content()
    if '--reduced' in sys.argv:
        assert not sample(970)['sun']
        p.locator('#gear').click()
        p.locator('#lightTime').press('End')
        assert time()=='23:00'
        p.wait_for_timeout(330)
        assert len(result())==1, result()
        print('reduced motion: static and instant updates')
        return
    if mapping:
        assert p.locator('#photos').get_attribute('aria-pressed')=='true'
        rate('overview',sample(1750))
        p.locator('.pin:visible').first.click()
        p.wait_for_timeout(1840)
        rate('landmark',sample(1680))
        p.locator('#ride').click()
        p.wait_for_selector('#rate:visible')
        p.wait_for_timeout(460)
    rate('parked',sample(1750))
    p.keyboard.down('w')
    rate('riding',sample(1680))
    p.keyboard.up('w')
    p.keyboard.down('Space');p.wait_for_timeout(470);p.keyboard.up('Space')
    p.locator('#gear').click()
    p.locator('#flow').click()
    p.wait_for_timeout(200)
    before=result()[-1][1]
    assert not sample(630)['sun']
    p.locator('#flow').click()
    p.wait_for_timeout(520)
    after=result()
    assert before<=after[0][1]<before+.29, (before,after)
    p.locator('#lightTime').press('ArrowRight')
    paused=time()
    p.wait_for_timeout(1210)
    assert time()==paused
    p.locator('#flow').click()
    p.wait_for_timeout(1250)
    assert time()!=paused
    p.locator('#lightTime').press('End')
    assert time()=='23:00'
    p.locator('#flow').click()
    assert time().startswith('07:3')
    p.wait_for_timeout(880)
    p.locator('#flow').click()
    p.wait_for_timeout(180)
    print('pause/resume, arrow key and evening restart OK')
    reset()
    released=p.evaluate("""async()=>{
      const input=document.querySelector('#lightTime');
      for(let i=0;i<18;i++){
        await new Promise(requestAnimationFrame);
        input.value=495+i*20;input.dispatchEvent(new Event('input'));
      }
      input.dispatchEvent(new Event('change'));
      return performance.now();
    }""")
    assert time()=='13:55'
    p.wait_for_timeout(350)
    trail=result()
    assert len(trail)>4 and all(a[1]<b[1] for a,b in zip(trail,trail[1:])),trail
    final=trail[-1][1]
    settle=trail[-1][0]-released
    assert -1<=settle<300,settle
    assert not sample(370)['sun']
    print('drag updates',len(trail),'settled after release in',round(settle),'ms')
    p.locator('#finishPrefs').click()
    reset()
    p.evaluate("document.querySelector('#solar button[data-time=\"480\"]').click()")
    p.wait_for_timeout(870)
    trail=result()
    assert len(trail)>=4 and all(a[1]>b[1] for a,b in zip(trail,trail[1:])),trail
    assert abs(final-trail[-1][1]-355)<1
    print('preset',len(trail),'distinct angles in',round(trail[-1][0]-trail[0][0]),'ms')
    p.locator('#gear').click()
    p.locator('#lightTime').press('End')
    p.locator('#lightTime').press('ArrowLeft')
    p.wait_for_timeout(430)
    assert time()=='22:59'
    p.locator('#flow').click()
    p.wait_for_timeout(1350)
    assert time()=='23:00' and not sample(440)['sun']
    assert p.evaluate("document.querySelector('#world').getContext('webgl2').getError()")==0
    assert not errors, errors
    print('automatic stop at 23:00 OK, no WebGL or page errors')

with ThreadingHTTPServer(('127.0.0.1',0),partial(Assets,directory=str(root))) as server, sync_playwright() as pl:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    browser_path=Path.home()/'Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
    options={'executable_path':os.environ.get('TEST_BROWSER',str(browser_path) if browser_path.exists() else None)}
    mobile='--mobile' in sys.argv
    browser=pl.chromium.launch(**options,headless=True,args=['--enable-webgl','--ignore-gpu-blocklist','--use-angle=metal'])
    page=browser.new_page(viewport=dict(width=390,height=844) if mobile else dict(width=1440,height=900),
        has_touch=mobile,is_mobile=mobile,reduced_motion='reduce' if '--reduced' in sys.argv else 'no-preference')
    check(page,f'http://127.0.0.1:{server.server_port}/')
    browser.close()
    server.shutdown()
