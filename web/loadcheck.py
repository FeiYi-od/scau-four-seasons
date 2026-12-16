from pathlib import Path
from playwright.sync_api import sync_playwright
from qa import browser
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import threading,functools,os,sys,time
here=Path(__file__).resolve().parent
out=browser.out_dir('cover-tests')
root=here/'source/web/dist/static'
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path.endswith('.bin'):time.sleep(.6)
  try:super().do_GET()
  except (BrokenPipeError,ConnectionResetError):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
web=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pl:
 b=browser.launch(pl)
 for w,h in [(1440,900),(390,844),(568,320),(320,568)]:
  p=b.new_page(viewport=dict(width=w,height=h),has_touch=True)
  errors=[]
  p.on('pageerror',lambda error:errors.append(str(error)))
  p.goto(web)
  c=p.context.new_cdp_session(p)
  before=p.evaluate('wushanNet.startId()')
  for cmd,dx in [('touchStart',0),('touchMove',-38),('touchMove',-90),('touchEnd',None)]:
   c.send('Input.dispatchTouchEvent',{'type':cmd,'touchPoints':[] if dx is None else [dict(x=int(w*.76)+dx,y=int(h*.29),id=0)]})
  p.wait_for_timeout(350)
  after=p.evaluate('wushanNet.startId()')
  assert after!=before,(w,'swipe did not change the starting place',before)
  print(w,'swipe',after)
  p.locator('[data-place=gate]').click()
  p.locator('#goMap' if w in [1440,320] else '#go').click()
  p.mouse.move(0,0);p.evaluate('document.activeElement?.blur()')
  p.wait_for_timeout(2160)
  # .progressMark animates left for .18s; compare only after the byte counter
  # has been stable for one 250ms sample (CPU contention can delay loading).
  prev=None
  for _ in range(30):
   p.wait_for_timeout(250)
   cur=p.evaluate("()=>[document.querySelector('#received').value,document.querySelector('#received').max,document.querySelector('#prepare').textContent]")
   if cur==prev: break
   prev=cur
  print('progress', p.locator('#prepare').text_content(),p.evaluate("document.querySelector('#landing').scrollHeight-innerHeight"))
  assert not errors and 0 < cur[0] <= cur[1],(w,cur,errors)
  assert p.evaluate('''()=>{let m=document.querySelector('.progressMark'),bar=document.getElementById('received'),v=m.getBoundingClientRect(),r=bar.getBoundingClientRect();
   return Math.abs(r.x+r.width*bar.position-v.x-v.width*.5)<5&&document.querySelector('#landing').scrollWidth<=innerWidth+1}'''),w
  p.screenshot(path=str(out/f'load-{w}.png'))
  p.close()
 b.close()
server.shutdown()
