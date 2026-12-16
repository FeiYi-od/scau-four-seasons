from pathlib import Path
from playwright.sync_api import sync_playwright
from qa import browser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from collections import Counter
import json, threading, time, sys, os, gzip
here=Path(__file__).resolve().parent
mode=sys.argv[1] if len(sys.argv)>1 else 'static'
root=here/'source/web/dist'/('offline' if mode=='offline' else 'portable' if mode=='file' else 'github' if mode in ('github','backup','live') else 'static')
index=(root/'index.html').read_bytes()
manifest=json.loads((root/'manifest.json').read_text())
policy=(root/'policy.txt').read_text().strip()
local=[]
class Page(BaseHTTPRequestHandler):
 def do_GET(self):
  local.append(self.path)
  f=root/self.path.lstrip('/')
  if self.path=='/': f=root/'index.html'
  if not f.is_file() or not f.resolve().is_relative_to(root):
   self.send_error(404);return
  self.send_response(200)
  self.send_header('Content-Type','text/html; charset=utf-8' if self.path=='/' else 'application/octet-stream')
  self.send_header('Cache-Control','no-cache')
  self.send_header('Content-Security-Policy',policy)
  body=f.read_bytes()
  if self.path=='/':
   self.send_header('Content-Encoding','gzip')
   body=gzip.compress(body,compresslevel=6)
  self.send_header('Content-Length',str(len(body)))
  self.end_headers()
  self.wfile.write(body)
 def log_message(self,*a):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Page)
threading.Thread(target=server.serve_forever,daemon=True).start()
website=f'http://127.0.0.1:{server.server_port}/'
if mode=='live':website='https://kevinyoung-kw.github.io/scau-four-seasons/'+os.environ.get('PAGE_SUFFIX','')
if mode in ['file','offline']:website=(root/'index.html').as_uri()
with sync_playwright() as pl:
 b=browser.launch(pl,timeout=24000,args=['--enable-webgl','--use-angle=metal','--ignore-gpu-blocklist','--enable-unsafe-swiftshader'])
 mobile=mode in ['mobile','mini','landscape','error'] or len(sys.argv)>3 and sys.argv[3]=='touch'
 p=b.new_page(viewport=({'width':320,'height':568} if mode=='mini' else {'width':720,'height':320} if mode=='landscape' else {'width':390,'height':844}) if mobile else {'width':1440,'height':900},has_touch=mobile,is_mobile=mobile,locale='zh-CN')
 errors=[];requests=[];all_requests=[]; logs=[]
 def log(msg):
  if msg.type in ['warning','error']:
   logs.append(msg.text)
   if len(logs)<=10:print('log',msg.text[:240])
 def request(r):
  if r.url.startswith('http'):requests.append(r.url);all_requests.append(r.url)
 p.on('console',log);p.on('pageerror',lambda e:(print('ERR',str(e)[:500]),errors.append(str(e))))
 p.on('request',request)
 if mode=='offline':p.context.set_offline(True)
 if mode=='error':
  p.route('**/data/*',lambda r:r.abort('failed'))
  p.route('https://**/*',lambda r:r.abort('failed'))
 if mode=='backup':p.route('https://raw.githubusercontent.com/**',lambda r:r.abort('failed'))
 def info(label):
  print(mode,label,round(time.monotonic()-t,2),'s',p.locator('#prepare').text_content(),p.locator('#rideCaption').text_content(),Counter(urlsplit(u).hostname for u in requests))
 def shot(name):
  p.mouse.move(0,0)
  p.evaluate('document.activeElement?.blur()')
  p.screenshot(path=str(browser.out_dir()/(mode+'-'+name+'.png')),timeout=30000)
 def start():
  p.locator('#go').click(timeout=12000)
  if mode in ['github','live']:
   p.wait_for_function("()=>document.querySelector('#received').value>1000000",timeout=40000)
   p.wait_for_timeout(380);shot('load')
  p.wait_for_function("""()=>document.querySelector('#landing').hidden||!document.querySelector('#retry').hidden""",timeout=130000)
  info('state')
  if not p.locator('#landing').is_hidden():
   shot('error');raise Exception('failed to load')
  p.wait_for_selector('#rate:visible',timeout=15000)
  p.wait_for_timeout(470)
 p.add_init_script('''(()=>{
   const ctx=CanvasRenderingContext2D.prototype, rotate=ctx.rotate;
   window.bearing=[];
   const gl=WebGL2RenderingContext.prototype, locate=gl.getUniformLocation, send=gl.uniform3fv, names=new WeakMap();
   gl.getUniformLocation=function(prog,name){
     const slot=locate.call(this,prog,name);
     if(slot)names.set(slot,name);
     return slot;
   };
   gl.uniform3fv=function(slot,data,...args){
     if(names.get(slot)==='forward')window.head=Math.atan2(data[0],data[1]);
     if(names.get(slot)==='sun')window.sunVector=[...data];
     return send.call(this,slot,data,...args);
   };
   ctx.rotate=function(a){
    if(this.canvas.id==='rmap'){window.bearing.push(a);window.bearing=window.bearing.slice(-2)}
    return rotate.call(this,a);
   }
 })()''')
 t=time.monotonic()
 p.goto(website+('#'+sys.argv[2] if len(sys.argv)>2 else ''),wait_until='domcontentloaded',timeout=60000)
 p.wait_for_timeout(1650);info('before click')
 preview=p.locator('#campusShot').evaluate('v=>v.currentSrc||v.src')
 assert not [u for u in requests if u!=website and u not in {website+icon for icon in ('favicon.svg','favicon-32.png','favicon.ico','apple-touch-icon.png')} and (u!=preview or not u.endswith('.mp4'))],requests
 assert p.locator('#repository').get_attribute('href')=='https://github.com/KevinYoung-Kw/scau-four-seasons'
 assert p.locator('#repository').is_visible()
 shot('welcome')
 if mode=='error':
  p.locator('#go').click();p.wait_for_selector('#retry:visible',timeout=30000);shot('error')
  assert not errors and p.locator('#retry').is_enabled(),errors
  print('error state ok');b.close();server.shutdown();sys.exit(0)
 t=time.monotonic();start();shot('ride')
 def inspectUI():
  return p.evaluate('''()=>{const gl=document.querySelector('#world').getContext('webgl2');return [preferences.fine,preferences.hands,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.getError()]}''')
 def testLayout():
  bad=p.evaluate('''()=>{let bad=[],nodes=[...document.querySelectorAll('#trail button, #trip, .tools button, #drivePads button, #credits, #seasonSwitch, #stick')].filter(n=>n.getBoundingClientRect().width);for(let [i,n] of nodes.entries()){let a=n.getBoundingClientRect();if(a.x<0||a.right>innerWidth||a.bottom>innerHeight)bad.push([n.id,'clip']);for(let m of nodes.slice(i+1)){let b=m.getBoundingClientRect();if(Math.min(a.right,b.right)-Math.max(a.x,b.x)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>1)bad.push([n.id||n.dataset.key,m.id||m.dataset.key])}}return bad}''')
  print('layout',bad)
  assert not bad
 testLayout()
 before=p.evaluate('[document.getElementById("readout").textContent,window.sunVector]')
 p.wait_for_timeout(1430)
 after=p.evaluate('[document.getElementById("readout").textContent,window.sunVector]')
 print('sun',before[0],after[0])
 assert before[0]!=after[0] and before[1]!=after[1]
 p.locator('#atlas').click()
 assert p.locator('#bikes button').all_inner_texts()==['小蓝','小黄']
 assert all(manifest['files']['yellow'].get('pack','NO_YELLOW') not in u for u in requests)
 p.wait_for_timeout(260);shot('station')
 p.locator('[data-bike=yellow]').click()
 p.wait_for_selector('#panel:not([open])',state='attached',timeout=40000)
 p.wait_for_timeout(420);shot('yellow')
 p.keyboard.down('w');p.wait_for_timeout(700);shot('yellow-moving')
 p.keyboard.down('q');p.wait_for_timeout(540)
 print('left',p.evaluate('[head,bearing.at(-1)]'))
 assert p.evaluate('Math.sin(head-bearing.at(-1))<-.8')
 shot('left');p.keyboard.up('q');p.keyboard.up('w')
 p.keyboard.down('Space');p.wait_for_timeout(610);shot('yellow-brake');p.keyboard.up('Space')
 p.locator('#restart').click()
 p.keyboard.down('e');p.wait_for_timeout(530)
 assert p.evaluate('Math.sin(head-bearing.at(-1))>.8')
 shot('right');p.keyboard.up('e');p.wait_for_timeout(870)
 assert p.evaluate('Math.abs(Math.sin(head-bearing.at(-1)))<.04')
 p.locator('#atlas').click()
 assert p.locator('[data-bike=yellow]').get_attribute('aria-pressed')=='true'
 p.locator('[data-bike=blue]').click()
 p.wait_for_timeout(430)
 assert inspectUI()[-1]==0
 print('vehicle switch ok')
 if mobile:
  from touch_qa import check
  check(p,shot)
 first=inspectUI();print('start',first);assert first[4]==0
 if not mobile and mode!='backup':
  p.keyboard.down('w');p.wait_for_timeout(460);shot('throttle')
  p.keyboard.down('Space');p.keyboard.up('w');p.wait_for_timeout(510);shot('braking')
  p.keyboard.up('Space');p.wait_for_timeout(460);shot('released')
 assert p.locator('#season').is_hidden()
 p.locator('#seasonSwitch').click(timeout=8000)
 assert p.locator('#season').is_visible()
 p.wait_for_timeout(260);shot('seasons')
 p.keyboard.press('Escape')
 assert p.locator('#season').is_hidden()
 for i in (1,2,0,3):
  p.locator('#seasonSwitch').click(timeout=8000)
  p.locator('#season button').nth(i).click(timeout=8000)
  assert p.locator('#season').is_hidden() and p.locator('#seasonSwitch span').inner_text()=='春夏秋冬'[i]
 p.locator('#seasonSwitch').click(timeout=8000)
 p.locator('#gear').click(timeout=8000)
 assert p.locator('#season').is_hidden()
 p.wait_for_selector('#settings[open]',timeout=5000)
 p.wait_for_timeout(240);shot('settings')
 p.locator('#showHands').click(timeout=8000)
 p.locator('#qualityLow' if first[0] else '#qualityHigh').click(timeout=8000)

 p.locator('#lightTime').press('ArrowRight')
 paused=p.locator('#clockLabel').inner_text()
 p.wait_for_timeout(1200)
 assert p.locator('#clockLabel').inner_text()==paused
 p.locator('#flow').click()
 p.wait_for_timeout(1250)
 assert p.locator('#clockLabel').inner_text()!=paused
 p.locator('#lightTime').press('End')
 assert p.locator('#clockLabel').inner_text()=='23:00'
 p.locator('#flow').click()
 assert p.locator('#clockLabel').inner_text().startswith('07:3')
 print('pause/resume ok')
 p.wait_for_timeout(550)
 current=inspectUI();print('changed',current)
 assert current[0]!=first[0] and current[1]!=first[1] and current[4]==0
 p.locator('#finishPrefs').click(timeout=7000)
 p.wait_for_timeout(380);shot('bare')
 p.locator('#gear').click(timeout=7000);p.locator('#showHands').click(timeout=7000)
 p.locator('#qualityHigh' if first[0] else '#qualityLow').click(timeout=7000)
 p.keyboard.press('Escape');p.wait_for_timeout(310)
 assert inspectUI()[:2]==first[:2]
 p.keyboard.press('r')
 if mobile:
  p.locator('#getOff').click(timeout=7000);p.wait_for_timeout(680);shot('walk')
  p.locator('#ride').click(timeout=7000);p.wait_for_timeout(370);assert p.locator('#rate').is_visible()

 if mode in ['static','live','github','offline']:
  p.keyboard.down('w');p.wait_for_function('()=>parseInt(document.getElementById("mileage").textContent)>3',timeout=25000)
  p.keyboard.up('w');print('movement',p.locator('#mileage').text_content(),p.locator('#rate').text_content(),p.locator('#slope').text_content())
  p.keyboard.press('r');p.locator('#seasonSwitch').click();p.locator('#season button').nth(3).click(timeout=10000)
  p.wait_for_function("""()=>document.querySelectorAll('#season button')[3].getAttribute('aria-pressed')==='true'""",timeout=10000)
  p.locator('#gear').click();p.locator('#sound').click();p.wait_for_function("()=>!document.querySelector('#audio').paused",timeout=40000)
  p.locator('#sound').click();p.locator('#finishPrefs').click();info('sound')
  p.locator('#grid').click()
  p.wait_for_selector('#catalog:visible')
  for tile in p.locator('#catalog img').all():
   tile.scroll_into_view_if_needed()
  print('scrolled catalog',p.locator('#catalog img').count(),len(requests))
  p.wait_for_function("()=>[...document.querySelectorAll('#catalog img')].filter(i=>i.naturalWidth>0).length===32",timeout=125000)
  info('thumbs')
  p.locator('#close').click()
  p.wait_for_timeout(350)
  requests.clear(); t=time.monotonic(); p.reload(wait_until='domcontentloaded')
  start();info('warm')
  assert all(u==website or u==website.split('?')[0] or u.endswith('.mp4') for u in requests)
  assert not any('Content Security Policy' in m for m in logs)
 assert all(urlsplit(u).hostname in {'127.0.0.1','kevinyoung-kw.github.io','raw.githubusercontent.com','cdn.jsdelivr.net'} for u in all_requests)
 if mode=='offline':assert not requests
 assert not errors
 if mode in ['static','mobile']:assert not any('127.0.0.1' not in u for u in requests)
 print('ok',mode)
 b.close()
server.shutdown()
