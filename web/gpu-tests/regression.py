#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Regression checks for the built Wushan static site. No build or source edits.

From the project root:
    python3 -u gpu-tests/regression.py
    python3 -u gpu-tests/regression.py --only desktop
    python3 -u gpu-tests/regression.py --only mobile
    python3 -u gpu-tests/regression.py --only performance --frames 120 --landmarks library,gate

Requires Python 3.9+ and Playwright for Python with Chromium. The site is served
only on loopback, and only the HTML response receives a temporary test hook.
All assets are read unchanged. No user profile or nonlocal service is used.
"""
import argparse
import base64
import datetime
import functools
import hashlib
import json
import math
import pathlib
import platform
import statistics
import threading
import traceback
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--root', type=pathlib.Path, default=HERE.parent/'source/web/dist/static')
parser.add_argument('--only', choices=('desktop','mobile','performance','plates','all'), default='all')
parser.add_argument('--frames', type=int, default=72)
parser.add_argument('--landmarks', default='all')
parser.add_argument('--expected-stock', type=int, default=225)
parser.add_argument('--expected-hidden', type=int, default=13)
parser.add_argument('--expected-styles', type=int, default=5)
parser.add_argument('--expected-fast', type=int, default=8)
parser.add_argument('--expected-pedal', type=int, default=1)
parser.add_argument('--chrome', type=pathlib.Path, help='optional Chromium binary')
parser.add_argument('--no-images', action='store_true')
args = parser.parse_args()
root = args.root.resolve()
index = root/'index.html'
if not index.is_file():
    parser.error(f'No {index}. Build the static site first.')
if args.frames < 20:
    parser.error('Use at least 20 frames.')
# Do not alter any project file. Inject inspection helpers only in this test response.
original = index.read_bytes()
marker = 'function runCampus(grade){'
if original.count(marker.encode()) != 1:
    parser.error('Expected one runCampus entry in the built HTML.')
hook = """
window.__wushanQA = () => ({
  stock, parkedBikes, closestBike, beside, mountRide, request, models, cycle, rig, byUnit, speedLimit,
  selected, borrowed, flowState, firstLandmark, landmarks:customize.landmarks, view,
  eyeAt, renderer, season, minutes, aim, rideClear, get frame(){return frame}
});
"""
instrumented = original.decode('utf8').replace(marker,marker+hook)
# A published build may contain an inline script hash. Keep the exact CSP
# rules; update only that script digest for our local instrumented response.
def script_sha(page):
    body=page.split('<script>',1)[1].split('</script>',1)[0].encode()
    return 'sha256-'+base64.b64encode(hashlib.sha256(body).digest()).decode()
if 'Content-Security-Policy' in instrumented:
    digest=script_sha(original.decode('utf8'))
    if digest not in instrumented:
        parser.error('Built script does not match its original declared digest')
    instrumented=instrumented.replace(digest,script_sha(instrumented),1)
out = HERE/('regression-' +datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
out.mkdir()
report = dict(build=str(root), indexSHA256=hashlib.sha256(original).hexdigest(),
              host=platform.platform(), failures=[], pages=[], mobile=[], performance=[])
print('Results',out)
print('Built HTML SHA-256',report['indexSHA256'])

class LocalFiles(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

def note(ok, label, detail=None):
    if not ok:
        row={'check':label,'detail':detail}
        report['failures'].append(row)
        print('FAIL',label,repr(detail)[:320])
    return ok

def capture(page, name):
    if args.no_images or page.is_closed(): return
    if page.locator('#toast.show').count():
        page.wait_for_selector('#toast.show',state='detached',timeout=4500)
        page.wait_for_timeout(250)
    page.mouse.move(-1,-1)
    page.evaluate('document.activeElement?.blur()')
    page.wait_for_timeout(110)
    page.screenshot(path=out/f'{name}.png',timeout=7000)

def launch_page(browser, kind, phone=False):
    w,h=(720,320) if phone else (1440,900)
    p=browser.new_page(viewport={'width':w,'height':h}, has_touch=phone,
                       is_mobile=phone,locale='zh-CN',service_workers='block')
    p.set_default_timeout(7500)
    log={'kind':kind,'errors':[],'warnings':[]}
    report['pages'].append(log)
    def page_error(err):
        if len(log['errors'])<5:
            log['errors'].append(str(err)[:360])
            note(False,kind+' runtime error',str(err)[:360])
    p.on('pageerror',page_error)
    def console(msg):
        if msg.type in ('error','warning') and len(log['warnings'])<12:
            log['warnings'].append(msg.text[:240])
            if msg.type=='error':print(kind,'browser',msg.text[:240])
    p.on('console',console)
    def route(req):
        url=req.request.url
        if url.split('#',1)[0]==origin+'/':
            req.fulfill(status=200,content_type='text/html; charset=utf-8',body=instrumented)
        elif url.startswith(origin+'/'):
            req.continue_()
        else:
            req.abort()
    p.route('**/*',route)
    p.goto(origin+'/#'+('gate' if phone else 'library'))
    if not p.locator('#qualityHigh').is_visible():p.locator('#openOptions').click()
    p.locator('#qualityHigh').click()
    p.locator('#go').click()
    p.wait_for_function("()=>(document.body.classList.contains('riding')&&window.__wushanQA?.().cycle!=null)||!document.querySelector('#retry').hidden",timeout=45000)
    if p.evaluate("!document.querySelector('#retry').hidden"):
        capture(p,'failure-'+kind)
        raise RuntimeError(p.locator('#prepare').text_content()+repr(log))
    p.evaluate("__wushanQA().flowState(false)")
    p.wait_for_timeout(320)
    log['renderer']=p.evaluate("""()=>{
      const gl=document.querySelector('#world').getContext('webgl2');
      const e=gl.getExtension('WEBGL_debug_renderer_info');
      return {gpu:e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'masked',
       timer:!!gl.getExtension('EXT_disjoint_timer_query_webgl2'),
       contextLost:gl.isContextLost(),error:gl.getError()};
    }""")
    note(not log['renderer']['contextLost'] and not log['renderer']['error'],kind+' WebGL startup',log['renderer'])
    print(kind,log['renderer'])
    return p

def stop_page(p,kind):
    state=p.evaluate("""()=>{
      const gl=document.querySelector('#world').getContext('webgl2');
      return {contextLost:gl.isContextLost(),error:gl.getError()}
    }""")
    note(not state['contextLost'] and not state['error'],kind+' WebGL completion',state)
    p.close()

def settle(p):
    p.evaluate('new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true)))))')

def state(p):
    return p.evaluate("""()=>{
      const q=__wushanQA(), b=q.cycle, near=q.closestBike();
      return {mode:q.rig,key:b?.key??null,model:b?.model??null,total:b?.total??0,
       x:b?.x,y:b?.y,near:near?.key??null,selected:q.selected,eye:q.eyeAt(),
       parked:q.parkedBikes.map(a=>[a.key,a.model,a.x,a.y]),borrowed:[...q.borrowed],
       text:document.getElementById('rideText').innerText}
    }""")

def key(p,k):
    p.keyboard.press(k)
    settle(p)

def hold(p,k,ms):
    p.keyboard.down(k)
    try: p.wait_for_timeout(ms)
    finally: p.keyboard.up(k)
    settle(p)

def feature_state(p):
    return p.evaluate("""()=>{
        const q=__wushanQA(),c=q.cycle;
        if(!c)return {};
        const lamp=document.getElementById('lamp'),limit=document.getElementById('limiter');
        return {key:c.key,kmh:Math.round(q.speedLimit(c)*3600)/1000,
          lamp:c.lamp,unlocked:c.unlocked,hasLamp:!lamp.hidden,hasLimit:!limit.hidden,
          visibleLamp:lamp.getAttribute('aria-pressed')==='true',limitLabel:limit.textContent,
          pedal:document.getElementById('pedalName').textContent,
          toast:document.getElementById('toast').textContent}
    }""")

# Fixed scene and camera, excluding UI. Read the same large patch of pavement
# before and after T. Do not mix readbacks into the separate timing suite.
def pavement(p, before):
    return p.evaluate("""before=>{
        const q=__wushanQA(),canvas=document.getElementById('world'),gl=canvas.getContext('webgl2');
        q.renderer.draw(q.view,q.season,false,q.rig,q.minutes,q.cycle);
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
        const W=Math.floor(w*.55),H=Math.floor(h*.43),image=new Uint8Array(W*H*4);
        gl.readPixels(Math.floor((w-W)/2),Math.floor(h*.14),W,H,gl.RGBA,gl.UNSIGNED_BYTE,image);
        if(before){window.__pavement=image;return null}
        const a=window.__pavement;delete window.__pavement;
        let bright=0,dark=0,max=0,delta=0;
        for(let i=0;i<a.length;i+=4){
          const d=image[i+1]-a[i+1];delta+=d;
          if(d>3)bright++;else if(d< -3)dark++;
          max=Math.max(max,d);
        }
        return {pixels:W*H,bright,dark,max,mean:delta/(W*H)};
    }""",before)

def test_unit(p,unit):
    name=unit['key']
    pedal=unit['pedal']
    fast=unit['fast']
    before=feature_state(p)
    note(before['hasLamp']==(not pedal) and before['hasLimit']==fast,'T and L controls '+name,before)
    note(before['kmh']==(20 if pedal else 25),'initial speed limit '+name,before)
    if pedal:note(before['pedal']=='蹬车','pedal control',before)
    else:
        expected='华农 '+unit['plate'] if unit['plate'] else '无牌'
        note(expected in before['toast'],'boarding plate '+name,before['toast'])
        pavement(p,True)
    key(p,'t')
    lit=feature_state(p)
    note(bool(lit['lamp'])==(not pedal) and lit['visibleLamp']==(not pedal),'T light '+name,lit)
    delta=None if pedal else pavement(p,False)
    if delta:note(delta['bright']>100 and delta['max']>4,'lit road pixels '+name,delta)
    key(p,'t')
    key(p,'l')
    shift=feature_state(p)
    top=unit['top'] if fast else 20 if pedal else 25
    note(not shift['lamp'] and not shift['visibleLamp'],'T off '+name,shift)
    note(shift['kmh']==top and bool(shift['unlocked'])==fast,'L shift '+name,shift)
    key(p,'l')
    restored=feature_state(p)
    note(restored['kmh']==before['kmh'] and not restored['unlocked'],'L restore '+name,restored)
    return dict(initial=before,light=lit,pixels=delta,shift=shift,restored=restored)

def desktop(p):
    fleet=p.evaluate("""()=>{
      const q=__wushanQA();
      return {n:q.stock.length,unique:new Set(q.stock.map(b=>b.key)).size,
       parked:q.parkedBikes.map(b=>({key:b.key,model:b.model,pedal:!!q.models.get(b.model)?.pedal,
            fast:!!q.byUnit.get(b.key)?.fast,top:q.models.get(b.model)?.top??null,
            plate:q.byUnit.get(b.key)?.plate??null,position:[b.x,b.y,b.yaw]}))}
    }""")
    report['fleet']=fleet
    electric=[b for b in fleet['parked'] if not b['pedal'] and b['model'] not in ('blue','yellow')]
    pedals=[b for b in fleet['parked'] if b['pedal']]
    note(fleet['n']==fleet['unique']==args.expected_stock,'unique stock count',[fleet['n'],fleet['unique']])
    note(len(electric)==args.expected_hidden,'hidden electric count',len(electric))
    note(len({b['model'] for b in electric})==args.expected_styles,'electric styles',[b['model'] for b in electric])
    fixed=[b for b in electric if not b['fast']]
    plates=[b['plate'] for b in electric if b['plate']]
    note(len(electric)-len(fixed)==args.expected_fast,'shiftable units',len(electric)-len(fixed))
    note(len(fixed)==args.expected_hidden-args.expected_fast,'fixed 25 units',len(fixed))
    note(0<len(plates)<len(electric) and len(set(plates))==len(plates),'mixed unique school plates',plates)
    print('Fixed 25',len(fixed),'shiftable',len(electric)-len(fixed),'plated',len(plates))
    note(len(pedals)==args.expected_pedal,'pedal count',len(pedals))
    note(len({b['key'] for b in fleet['parked']})==len(fleet['parked']),'duplicate parked entity keys')
    print('Stock',fleet['n'],'hidden electric',len(electric),'pedal',len(pedals))

    # User-input path, before any synthetic positioning. Test moving, parking, walking,
    # remounting and summon twice. The parked unit must not move with the pedestrian.
    history=report['input']={}
    def take(label):
        s=history[label]=state(p)
        ids=[v[0] for v in s['parked']]
        note(len(set(ids))==len(ids) and s['key'] not in ids,label+' duplicate entity',ids)
        return s
    hold(p,'w',1370)
    driving=take('driving')
    note(driving['model']=='blue' and driving['total']>.25,'drive at library',driving['total'])
    key(p,'f');parked=take('walk')
    note(parked['mode']==1 and parked['near']==driving['key'],'F leaves the same unit near the rider',parked['near'])
    capture(p,'desktop-after-F')
    key(p,'f');back=take('back')
    note(back['key']==driving['key'] and abs(back['total']-driving['total'])<.75,
         'F remount preserves trip',[back['key'],driving['total'],back['total']])
    key(p,'f');before=take('beforeWalk')
    hold(p,'s',1780);away=take('away')
    note(before['parked']==away['parked'],'stationary vehicle while walking')
    note(math.dist(away['eye'][:2],before['eye'][:2])>1.0 and away['near']!=driving['key'],
         'walk out of reach',[before['eye'],away['eye'],away['near']])
    key(p,'g');recall=take('recall')
    key(p,'g');again=take('recallTwice')
    note(recall['near']==again['near']==driving['key'] and len(recall['parked'])==len(again['parked']),
         'G twice summons one blue',[recall['near'],again['near']])
    previous=next((b for b in away['parked'] if b[0]==driving['key']),None)
    now=next((b for b in again['parked'] if b[0]==driving['key']),None)
    note(previous and now and math.dist(previous[2:],now[2:])>.9,'G relocates the existing entity',[previous,now])
    key(p,'f');end=take('afterRecall')
    note(end['key']==driving['key'],'F after G boards summoned entity',end['key'])
    key(p,'f')
    # Every original rack and every seeded special: use normal stand-point generation
    # and the actual closestBike(), never override its output. No interaction yet.
    survey=p.evaluate("""()=>{
      const q=__wushanQA();
      return [...q.stock,...q.parkedBikes].map(b=>{
        const ok=q.beside(b),near=ok?q.closestBike():null;
        return {target:b.key,model:b.model,stock:!!b.stock,standing:ok,selected:near?.key??null};
      })
    }""")
    report['targeting']=survey
    for is_stock in (True,False):
        rows=[r for r in survey if r['stock']==is_stock]
        bad=[r for r in rows if not r['standing'] or r['target']!=r['selected']]
        label='stock' if is_stock else 'parked'
        print('Saddle targeting',label,len(rows)-len(bad),'/',len(rows))
        note(not bad,label+' saddle targeting',bad)
    # Actual F presses for one blue, one yellow and all hidden units. Test each
    # sensor separately from the full stock alignment survey above.
    samples=[]
    for model in ('blue','yellow'):
        sample=next((r for r in survey if r['stock'] and r['model']==model and r['selected']==r['target']),None)
        if note(bool(sample),'at least one stock '+model): samples.append(sample)
    samples.extend(r for r in survey if not r['stock'] and r['model'] not in ('blue','yellow'))
    report['mountChecks']=[]
    special={b['key']:b for b in fleet['parked']}
    features=report['featureChecks']={}
    captured=set()
    for row in samples:
        wanted=row['target']
        active=p.evaluate("""id=>{
            const q=__wushanQA(),b=[...q.stock,...q.parkedBikes].find(a=>a.key===id);
            if(!b||!q.beside(b))return null;
            q.request();return q.closestBike()?.key
        }""",wanted)
        settle(p)
        if not note(active==wanted,'approach '+wanted,active):continue
        key(p,'f')
        try:p.wait_for_function('()=>__wushanQA().cycle!=null',timeout=3800)
        except Exception:
            note(False,'mount '+wanted,p.locator('#toast').text_content())
            continue
        riding=state(p)
        note(riding['key']==wanted and riding['model']==row['model'],'F picked '+wanted,riding['key'])
        note(all(b[0]!=wanted for b in riding['parked']),'mount removes parked '+wanted)
        if row['stock']:note(wanted in riding['borrowed'],'removed from baked rack '+wanted)
        if wanted in special and riding['key']==wanted:
            features[wanted]=test_unit(p,special[wanted])
        key(p,'f');left=state(p)
        note(left['near']==wanted and sum(b[0]==wanted for b in left['parked'])==1,
             'returned to same unit '+wanted,left['near'])
        report['mountChecks'].append(dict(expected=wanted,actual=riding['key'],nearAfterF=left['near']))
        if row['model'] not in captured or wanted in special and special[wanted]['plate']:
            capture(p,'parked-'+wanted);captured.add(row['model'])
    note(len(features)==args.expected_hidden+args.expected_pedal,'checked T/L across all hidden units',len(features))
    print('T/L controls checked',len(features))
    print('F cycle checks',len(report['mountChecks']),'/',len(samples))

# Test intersection and hit targets in CSS pixels. Sample central control points,
# including four positions just inside the joystick ring.
def controls(p, riding):
    result=p.evaluate("""riding=>{
      const wanted=riding?['#stick','#getOff','#gear','#ring','#restart','[data-key=w]','[data-key=brake]','#seasonSwitch']:
                           ['#stick','#gear','#ride','#seasonSwitch'];
      if(riding)for(const id of ['#lamp','#limiter'])if(!document.querySelector(id).hidden)wanted.push(id);
      const all=[...wanted,'#instruments','#trip','#modes','#atlas','#grid'];
      const rects={},missing=[],blocked=[],overlaps=[];
      for(const s of all){
        const e=document.querySelector(s),r=e?.getBoundingClientRect();
        if(!e||!r.width||!r.height||getComputedStyle(e).visibility==='hidden'){
          if(wanted.includes(s))missing.push(s);
          continue;
        }
        rects[s]=[r.x,r.y,r.right,r.bottom];
        if(!wanted.includes(s))continue;
        const pts=s==='#stick'?[[.5,.5],[.2,.5],[.5,.2],[.8,.5],[.5,.8]]:[[.5,.5]];
        for(const [u,v] of pts){
          const el=document.elementFromPoint(r.x+r.width*u,r.y+r.height*v);
          if(!el||!(e===el||e.contains(el)))blocked.push([s,u,v,el?.id||el?.tagName]);
        }
        if(r.x < -1||r.y < -1||r.right>innerWidth+1||r.bottom>innerHeight+1)blocked.push([s,'offscreen']);
      }
      for(const [i,a] of wanted.entries())for(const b of all.slice(i+1)){
        const A=rects[a],B=rects[b];if(!A||!B)continue;
        if(document.querySelector(a).contains(document.querySelector(b))||
           document.querySelector(b).contains(document.querySelector(a)))continue;
        const x=Math.min(A[2],B[2])-Math.max(A[0],B[0]),y=Math.min(A[3],B[3])-Math.max(A[1],B[1]);
        if(x>2&&y>2)overlaps.push([a,b,Math.round(x),Math.round(y)]);
      }
      return {size:[innerWidth,innerHeight],riding,rects,missing,blocked,overlaps}
    }""",riding)
    report['mobile'].append(result)
    issues={k:v for k,v in result.items() if k in ('missing','blocked','overlaps') and v}
    note(not issues,'mobile '+str(result['size'])+(' riding' if riding else ' on foot'),issues)
    return result

def mobile(p):
    def tap(selector):
        p.locator(selector).tap()
        settle(p)
    def size(w,h):
        p.set_viewport_size({'width':w,'height':h})
        p.wait_for_timeout(300)
    for w,h in [(720,320),(844,390),(390,844),(360,740)]:
        size(w,h)
        controls(p,True)
        tap('#getOff')
        note(state(p)['mode']==1,'touch dismount')
        controls(p,False);capture(p,f'mobile-{w}x{h}-walk')
        tap('#ride')
        note(state(p)['key']=='home-blue','touch board')
    size(720,320)
    tap('#getOff');tap('#gear');capture(p,'mobile-settings')
    tap('#summon')
    note(state(p)['near']=='home-blue','settings summon')
    tap('#ride')
    note(state(p)['key']=='home-blue','touch board after summon')
    for w,h,fast in [(720,320,True),(360,740,False)]:
        size(w,h)
        tap('#getOff')
        unit=p.evaluate("""fast=>{
          const q=__wushanQA(),b=q.parkedBikes.find(a=>{
             const spec=q.byUnit.get(a.key);
             return spec&&spec.fast===fast&&!q.models.get(a.model)?.pedal;
          });
          if(!b||!q.beside(b))return null;
          q.request();return b.key
        }""",fast)
        settle(p)
        if not note(unit and state(p)['near']==unit,'touch special selection',unit):continue
        tap('#ride')
        controls(p,True)
        tap('#lamp')
        note(feature_state(p)['lamp'],'mobile lamp '+unit)
        if fast:
            tap('#limiter')
            note(feature_state(p)['unlocked'],'mobile gear '+unit)
        capture(p,'mobile-'+str(w)+'-'+unit)
    print('Touch layouts',len(report['mobile']),'plus tap, summon and remount')

# Explicit redraws of a fixed camera at still quality. Do not count idle time as
# FPS. WebGL2 timer queries cover each draw. Drain asynchronously and discard
# disjoint samples. Frame intervals and JS submission times remain separate.
MEASURE="""async ([index,N])=>{
  const root=__wushanQA();
  root.flowState(false);root.mountRide(root.firstLandmark+index);
  const wait=()=>new Promise(ok=>requestAnimationFrame(ok));
  for(let i=0;i<10;i++)await wait();
  const q=__wushanQA(),gl=document.querySelector('#world').getContext('webgl2');
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const target=q.landmarks[index];
  const draws=[],pending=[],start=performance.now(),snapshot=[...q.view];
  const render=()=>q.renderer.draw(snapshot,q.season,false,q.rig,q.minutes,q.cycle);
  let disjoint=false;
  function drain(){
    if(!ext)return;
    if(gl.getParameter(ext.GPU_DISJOINT_EXT))disjoint=true;
    while(pending.length&&gl.getQueryParameter(pending[0][0],gl.QUERY_RESULT_AVAILABLE)){
      const [z,r]=pending.shift();
      r.gpu=gl.getQueryParameter(z,gl.QUERY_RESULT)/1e6;
      gl.deleteQuery(z);
    }
  }
  for(let i=0;i<N;i++){
    await wait();drain();
    const z=ext?gl.createQuery():null;
    if(z)gl.beginQuery(ext.TIME_ELAPSED_EXT,z);
    const t=performance.now();render();
    const row={start:t-start,submit:performance.now()-t};
    draws.push(row);
    if(z){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push([z,row])}
  }
  gl.flush();
  for(let i=0;i<45&&pending.length;i++){await wait();drain()}
  for(const [z] of pending)gl.deleteQuery(z);
  return {id:target.id,name:target.name,correct:q.cycle?.which===q.firstLandmark+index,
          resolution:[gl.drawingBufferWidth,gl.drawingBufferHeight],disjoint,draws,
          contextLost:gl.isContextLost(),error:gl.getError()};
}"""

def distribution(items):
    if not items:return None
    return dict(n=len(items),mean=round(statistics.mean(items),3),
                median=round(statistics.median(items),3),p95=round(sorted(items)[math.ceil(.95*len(items))-1],3))

def performance(p):
    landmarks=p.evaluate('__wushanQA().landmarks.map(a=>a.id)')
    names=landmarks if args.landmarks=='all' else args.landmarks.split(',')
    for name in names:
        if not note(name in landmarks,'unknown landmark',name):continue
        raw=p.evaluate(MEASURE,[landmarks.index(name),args.frames])
        (out/(name+'.json')).write_text(json.dumps(raw,ensure_ascii=False,indent=1))
        frames=raw.pop('draws')
        dt=[b['start']-a['start'] for a,b in zip(frames,frames[1:])]
        gpu=[] if raw['disjoint'] else [r['gpu'] for r in frames if 'gpu' in r]
        metrics=dict(intervalMs=distribution(dt),submissionMs=distribution([r['submit'] for r in frames]),
                     gpuMs=distribution(gpu),framesOver50ms=sum(t>50 for t in dt))
        note(raw['correct'] and not raw['contextLost'] and raw['error']==0,'static landmark '+name,raw)
        report['performance'].append({**raw,**metrics})
        print('Fixed camera',name,raw['resolution'],'interval',metrics['intervalMs'],'GPU',metrics['gpuMs'])
        capture(p,'landmark-'+name)

def plates(p):
    # Use the real plate transform at each spawn, not a separate studio asset.
    key(p,'f');key(p,'h')
    units=p.evaluate("""()=>{
        const q=__wushanQA();
        return q.parkedBikes.filter(b=>q.byUnit.has(b.key))
                .map(b=>({key:b.key,model:b.model,plate:q.byUnit.get(b.key).plate}));
    }""")
    report['plates']=units
    note(len(units)==args.expected_hidden+args.expected_pedal,'plate scene population',len(units))
    for b in units:
        name=b['key']
        # Take a full bike view for every hidden unit, inspect all assigned tags,
        # plus one unplated model of each type as a control.
        for close in [False,True]:
            if close and (not b['plate'] and b['key'] not in ('commute','sport')):continue
            pose=p.evaluate("""([id,close])=>{
                const q=__wushanQA(),b=q.parkedBikes.find(b=>b.key===id);
                const {bikeFront:F,bikeUp:U,bikeRight:R,bikeOrigin:O}=b.basis;
                const at=(x,y,z)=>O.map((v,i)=>v+x*R[i]+y*F[i]+(z-1.52763)*U[i]);
                const target=close?at(0,-.716,.432):at(0,-.13,.57);
                let eye;
                if(close)eye=at(.092,-1.252,.478);
                else {
                    for (let sign of [1,-1,.78,-.78,0]){
                        eye=at(1.63*sign,-1.94,1.05);
                        if(q.rideClear(eye[0],eye[1],q.renderer.land))break;
                    }
                }
                const [x,y,z]=target.map((v,i)=>v-eye[i]);
                q.aim(eye,Math.atan2(x,y)*180/Math.PI,-Math.atan2(z,Math.hypot(x,y))*180/Math.PI);
                q.request();
                return {eye,target};
            }""",[name,close])
            settle(p)
            label=('plate-'+(b['plate'] or 'none')+'-' if close else 'bike-')+name
            b[label]=pose
            capture(p,label)
        print('Rear',name,b['plate'] or 'unplated')

def main():
    with sync_playwright() as api:
        options={'headless':True,'args':['--enable-webgl','--ignore-gpu-blocklist']}
        if platform.system()=='Darwin':
            options['args'].append('--use-angle=metal')
            paths=sorted((pathlib.Path.home()/'Library/Caches/ms-playwright').glob(
                'chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
            if paths:options['executable_path']=str(paths[-1])
        if args.chrome:options['executable_path']=str(args.chrome)
        browser=api.chromium.launch(**options)
        report['browser']=browser.version
        try:
            for kind,fn in [('desktop',desktop),('mobile',mobile),('performance',performance),('plates',plates)]:
                if kind=='plates' and args.only!='plates':continue
                if args.only not in ('all',kind): continue
                page=None
                try:
                    page=launch_page(browser,kind,kind=='mobile')
                    fn(page)
                    stop_page(page,kind)
                except Exception:
                    print(traceback.format_exc()[-560:])
                    note(False,kind+' exception',traceback.format_exc())
                    if page and not page.is_closed():
                        try:capture(page,'failure-'+kind)
                        except Exception:pass
                finally:
                    for context in browser.contexts:context.close()
                    (out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
        finally:
            browser.close()

if __name__=='__main__':
    with ThreadingHTTPServer(('127.0.0.1',0),functools.partial(LocalFiles,directory=str(root))) as server:
        origin='http://127.0.0.1:'+str(server.server_port)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:main()
        finally:
            server.shutdown()
            note(original==index.read_bytes(),'build changed while testing')
            (out/'report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
    print('Failures',len(report['failures']),'Report',out/'report.json')
    raise SystemExit(1 if report['failures'] else 0)
