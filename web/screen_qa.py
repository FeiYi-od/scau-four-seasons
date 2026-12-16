"""Use the real static build, the offline file or a Pages URL, via Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from urllib.parse import urljoin
import threading,functools,os,sys,json
here=Path(__file__).resolve().parent
out=here/'cover-tests';out.mkdir(exist_ok=True)
root=here/'source/web/dist/static'
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
class Local(ThreadingHTTPServer):
 def handle_error(self,request,addr):
  if not isinstance(sys.exc_info()[1],(BrokenPipeError,ConnectionResetError)):super().handle_error(request,addr)
server=Local(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
web=sys.argv[1] if len(sys.argv)>1 else f'http://127.0.0.1:{server.server_port}/'
offline=web=='offline'
if offline:web=(here/'source/web/dist/offline/index.html').as_uri()
chrome=Path.home()/'Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
def capture(p,label):
 p.mouse.move(0,0);p.evaluate('document.activeElement?.blur()');p.wait_for_timeout(120)
 p.screenshot(path=str(out/(label+'.png')))
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.getenv("TEST_BROWSER",str(chrome)) if chrome.exists() or os.getenv("TEST_BROWSER") else None,headless=True,args=['--enable-webgl','--ignore-gpu-blocklist','--use-angle=metal','--enable-unsafe-swiftshader'])
 for width,height in [(1440,900),(390,844)]:
  touch=width<600
  p=b.new_page(viewport={'width':width,'height':height},has_touch=touch,is_mobile=touch)
  if offline:p.context.set_offline(True)
  errors=[];requests=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:requests.append(r.url) if r.url.startswith('http') else None)
  p.set_default_timeout(18000)
  p.goto(web+('#zijing' if touch else ''),timeout=61000)
  def movie(id):
   p.wait_for_function("id=>{const v=document.getElementById(id);return v.currentTime>.12&&v.readyState>=2&&!v.paused}",arg=id)
   print(width,id,p.locator('#'+id).evaluate('v=>[v.dataset.name,v.videoWidth,v.duration,v.error?.message]'))
  movie('campusShot')
  assert not [a for a in requests if a!=web and a!=p.locator('#campusShot').evaluate('v=>v.currentSrc')],requests
  if not touch:
   p.locator('#filmControl').click()
   assert p.locator('#campusShot').evaluate('v=>v.paused')
   capture(p,'cover-movie')
   p.locator('#filmControl').click()
   for q in ['ningyin','gate','lake','hall']:
    p.locator('[data-place='+q+']').click()
    movie('campusShot')
   p.locator('#readJournal').click();movie('makingShot');capture(p,'journal-movie')
   p.keyboard.press('Escape')
   p.wait_for_function("()=>!document.getElementById('campusShot').paused")
   assert not [a for a in requests if a!=web and not a.endswith('.mp4')],requests
   p.locator('#goMap').click()
   p.wait_for_selector('.pin:visible',timeout=100000)
   assert p.locator('#photos').get_attribute('aria-pressed')=='true'
   p.wait_for_timeout(720);print('map',p.locator('.pin:visible').all_text_contents())
   capture(p,'map-desktop')
   p.locator('.pin:visible').first.click()
   p.wait_for_timeout(1840)
   p.locator('#ride').click()
  else:
   assert p.evaluate('wushanNet.startId()')=='zijing'
   p.keyboard.press('m')
   p.wait_for_selector('.pin:visible',timeout=100000)
   p.wait_for_timeout(600);capture(p,'map-phone')
   print('map mobile',p.locator('.pin:visible').all_text_contents())
   p.locator('#ride').tap()
  p.wait_for_selector('#rate:visible',timeout=50000)
  p.wait_for_timeout(560)
  label=p.locator('#rideCaption').text_content()
  if touch:
   assert '紫荆桥西' in label
   capture(p,'bridge-phone')
  print('ride',label,'errors',errors)
  assert not errors
  p.close()
 b.close()
server.shutdown()
