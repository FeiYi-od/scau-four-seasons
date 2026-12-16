from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import threading,functools,os,sys,time
here=Path(__file__).resolve().parent
out=here/'cover-tests';out.mkdir(exist_ok=True)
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
chrome=Path.home()/'Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.getenv("TEST_BROWSER",str(chrome) if chrome.exists() else '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),headless=True)
 for w,h in [(1440,900),(390,844),(568,320),(320,568)]:
  p=b.new_page(viewport=dict(width=w,height=h),has_touch=True)
  p.goto(web)
  c=p.context.new_cdp_session(p)
  for cmd,dx in [('touchStart',0),('touchMove',-38),('touchMove',-90),('touchEnd',None)]:
   c.send('Input.dispatchTouchEvent',{'type':cmd,'touchPoints':[] if dx is None else [dict(x=int(w*.76)+dx,y=int(h*.29),id=0)]})
  p.wait_for_timeout(350)
  print(w,'swipe',p.evaluate('wushanNet.startId()'))
  p.locator('[data-place=gate]').click()
  p.locator('#goMap' if w in [1440,320] else '#go').click()
  p.mouse.move(0,0);p.evaluate('document.activeElement?.blur()')
  p.wait_for_timeout(2160)
  print('progress', p.locator('#prepare').text_content(),p.evaluate("document.querySelector('#landing').scrollHeight-innerHeight"))
  assert p.evaluate('''()=>{let m=document.querySelector('.progressMark'),bar=document.getElementById('received'),v=m.getBoundingClientRect(),r=bar.getBoundingClientRect();
   return Math.abs(r.x+r.width*bar.position-v.x-v.width*.5)<5&&document.querySelector('#landing').scrollWidth<=innerWidth+1}'''),w
  p.screenshot(path=str(out/f'load-{w}.png'))
  p.close()
 b.close()
server.shutdown()
