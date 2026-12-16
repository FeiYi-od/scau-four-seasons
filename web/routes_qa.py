"""Click the four cover choices, then open the bookmarked starting points. Validate season + spawn after WebGL boot."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import threading,functools,os,sys
here=Path(__file__).resolve().parent
out=here/'cover-tests';out.mkdir(exist_ok=True)
root=here/'source/web/dist/static'
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
web=f'http://127.0.0.1:{server.server_port}/'
chrome=Path.home()/'Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
def run(p,id,label,season,deep=False):
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 def shot(k):
  p.mouse.move(0,0);p.evaluate('document.activeElement?.blur()')
  p.screenshot(path=str(out/(k+'-'+id+'.png')))
 p.goto(web+('#'+id if deep else ''),timeout=35000)
 if not deep:
  p.locator('[data-place="'+id+'"]').click()
 assert p.evaluate('wushanNet.startId()')==id
 if id=='gate':
  p.keyboard.press('w')
 else:
  p.locator('#go').click()
 p.wait_for_selector('#rate:visible',timeout=30000)
 p.wait_for_timeout(250)
 r=p.locator('#rideCaption').text_content()
 s=p.locator('#seasonSwitch span').text_content()
 vehicle=p.locator('#rideName').get_attribute('title')
 print(id,r,s,vehicle,errors)
 shot('ride')
 assert label in r and s==season and '小蓝' in vehicle and not errors
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.getenv("TEST_BROWSER",str(chrome) if chrome.exists() else '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),headless=True,args=['--enable-webgl','--ignore-gpu-blocklist','--use-angle=metal'])
 for i,(id,name,season) in enumerate([('gate','华农牌坊','秋'),('hall','行政楼','春'),('ningyin','宁荫湖','夏'),('lake','惠泽亭','冬'),('library','图书馆','春'),('arena','体育馆','夏'),('zijing','紫荆桥西','春'),('engineering','工程学院侧阶','夏'),('library-north','图书馆后座','春'),('faculty','教师发展中心','秋')]):
  phone=i%2==1
  p=b.new_page(viewport=dict(width=390,height=844) if phone else dict(width=1440,height=900),has_touch=phone)
  run(p,id,name,season,i>=4)
  p.close()
 b.close()
server.shutdown()
