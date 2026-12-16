from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from collections import Counter
from hashlib import sha256
from statistics import median,mean
import argparse,os,time,threading,json,math

here=Path(__file__).resolve().parent
args=argparse.ArgumentParser()
args.add_argument('tag')
args.add_argument('--modes',nargs='+',default=['desktop','touch'],choices=['desktop','touch','desktop-low','touch-high'])
args.add_argument('--root',type=Path,default=Path(os.environ.get('WROOT',Path(os.environ.get('S',here))/'dist/static')))
args.add_argument('--seconds',type=float,default=3.5)
args.add_argument('--lake',default='ningyin')
args.add_argument('--width',type=int,default=1280)
args.add_argument('--height',type=int,default=800)
a=args.parse_args()
assert a.tag.isidentifier() and 2<=a.seconds<=10
dest=here/a.tag;dest.mkdir()
root=a.root.resolve()
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*x):pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',(root/'policy.txt').read_text().strip());super().end_headers()
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}/'
def quant(arr,p):return round(sorted(arr)[max(0,math.ceil(len(arr)*p)-1)],2) if arr else None
def stats(d):
 r=d['records']; f=[v for v in r if v['world']]
 dt=[y['t']-x['t'] for x,y in zip(r,r[1:])]
 span=d['stamp'][1]-d['stamp'][0]
 dim=Counter(f"{v['w']}x{v['h']}" for v in r)
 order=sorted({k for v in f for k in v['groups']})
 rates={k:sum(k in v['groups'] for v in f) for k in order}
 counts={k:round(mean(v['groups'].get(k,0) for v in f)) for k in order}
 return dict(duration=round(span,1),frames=len(r),world=len(f),fps=round(1000*len(r)/span,2),worldfps=round(1000*len(f)/span,2),
             p05=quant(dt,.05),p50=quant(dt,.5),p95=quant(dt,.95),p99=quant(dt,.99),max=quant(dt,1),
             intervalMAD=round(mean(abs(v-mean(dt)) for v in dt),2) if dt else None,over50=sum(v>50 for v in dt),over100=sum(v>100 for v in dt),
             first_ms=round(r[0]['t']-d['stamp'][0],2) if r else None,
             long_tasks=len(d['tasks']),resolution=dim,dimension_changes=sum((u['w'],u['h'])!=(v['w'],v['h']) for u,v in zip(r,r[1:])),
             lightEvents=len(d['events']),target=d['sun'],speed=d['speed'],distance=d['distance'],
             drawsAcrossPasses=quant([v['draws'] for v in f],.50),submittedTris=quant([v['tri'] for v in f],.50),
             passFrames=rates,avgSubmittedTriangles=counts,prepasses=dict(Counter(v['pre'] for v in f)),
             submissionP95=quant([v['submit'] for v in f],.95),ready=d['contextOK'])
def digest():return sha256((root/'index.html').read_bytes()).hexdigest()
s={'html':digest(),'modes':{}}
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.environ['TEST_BROWSER'],headless=True,args=['--enable-webgl','--use-angle=metal','--ignore-gpu-blocklist'])
 s['chromium']=b.version
 for mode in a.modes:
  touch=mode.startswith('touch')
  high=mode=='desktop' or mode=='touch-high'
  vp=dict(width=844,height=390) if touch else dict(width=a.width,height=a.height)
  p=b.new_page(viewport=vp,has_touch=touch,is_mobile=touch,device_scale_factor=2 if touch else 1,locale='zh-CN')
  p.set_default_timeout(9000)
  p.add_init_script(path=here/'bench.js')
  p.add_init_script("if(location.protocol==='http:')localStorage.setItem('wushan-display-v1',JSON.stringify({fine:"+str(high).lower()+"}));")
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('console',lambda msg:errors.append(msg.text[:250]) if msg.type=='error' else None)
  results=s['modes'][mode]=dict(viewport=vp,errors=errors)
  def start():p.evaluate('window.__measure.reset()')
  def finish(name):
   d=p.evaluate('window.__measure.stop()')
   (dest/(mode+'-'+name+'.json')).write_text(json.dumps(d,ensure_ascii=False))
   out=results[name]=stats(d)
   print(mode,name,out['fps'],out['worldfps'],'p50/p95/max',out['p50'],out['p95'],out['max'],'>50',out['over50'],'res',out['resolution'],'tri',out['submittedTris'],'calls',out['drawsAcrossPasses'],'passes',out['passFrames'],'event',out['lightEvents'],d['sun'],d['speed'],d['distance'],flush=True)
   (dest/'summary.json').write_text(json.dumps(s,indent=1,ensure_ascii=False))
   assert d['contextOK'] and not errors,errors
   if name!='lakePause':assert out['world']>0,'no full frames'
   if name in ('scrub','start','lakeStart'):assert len(d['records'])>=2,name
   return d
  def site(name):
   p.goto('about:blank');p.goto(base+'#'+name)
   t=time.monotonic()
   p.locator('#go').click()
   p.wait_for_selector('#rate:visible',timeout=50000)
   results[name+'StartS']=round(time.monotonic()-t,3)
   p.wait_for_timeout(1300)
   j=p.evaluate('''()=>{
     const g=document.getElementById('world').getContext('webgl2'),e=g.getExtension('WEBGL_debug_renderer_info');
     return [document.querySelector('#rideCaption').innerText,e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'unknown',window.devicePixelRatio,
     JSON.parse(localStorage.getItem('wushan-display-v1')).fine,matchMedia('(pointer:coarse)').matches]
   }''')
   results[name+'Device']=j
   print('loaded',name,j,flush=True)
   assert j[3]==high and j[4]==touch
  def preset(value,play=False):
   p.locator('#rideSun').click();p.locator('#solar [data-time="'+str(value)+'"]').click()
   p.wait_for_timeout(830)
   if play:p.locator('#sunFlow').click()
   p.keyboard.press('Escape');p.evaluate('document.activeElement?.blur()')
  def ride(name):
   start();p.keyboard.down('w')
   p.wait_for_timeout(1000*a.seconds)
   d=finish(name);p.keyboard.up('w')
   assert int(d['speed'])>0 and d['records']
  site('hall')
  p.locator('#rideSun').click()
  p.locator('#solar [data-time="480"]').click()
  p.wait_for_timeout(950)
  rect=p.locator('#hour').bounding_box();y=rect['y']+rect['height']*.5
  x0=rect['x']+13;dx=rect['width']-26
  p.mouse.move(x0,y);p.mouse.down()
  start();t=time.monotonic()
  while True:
   progress=min((time.monotonic()-t)/a.seconds,1)
   p.mouse.move(x0+dx*progress,y)
   if progress==1:break
   time.sleep(.003)
  p.mouse.up()
  d=finish('scrub');assert len(d['events'])>10 and max(v for t,v in d['events'])>950
  p.keyboard.press('Escape')
  preset(940,True);p.wait_for_timeout(550);ride('start')
  site(a.lake)
  preset(940,True);p.wait_for_timeout(500)
  start();p.wait_for_timeout(1000*a.seconds);finish('lakeSun')
  preset(940,False);p.wait_for_timeout(300)
  start();p.wait_for_timeout(1000*min(2.2,a.seconds));finish('lakePause')
  ride('lakeStart')
  p.close()
 b.close()
server.shutdown()
assert digest()==s['html'],'HTML changed during benchmark'
