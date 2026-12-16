from pathlib import Path
from playwright.sync_api import sync_playwright
import os,sys,time
here=Path(__file__).resolve().parent
dest=here/'cover-tests'
dest.mkdir(exist_ok=True)
live=sys.argv[1] if len(sys.argv)>1 else ''
path=here/'source/web/dist/github/index.html'
chrome=Path.home()/'Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.getenv("TEST_BROWSER",str(chrome) if chrome.exists() else '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),headless=True)
 p=b.new_page(reduced_motion='reduce',device_scale_factor=1,has_touch=True)
 errs=[];req=[]
 p.on('pageerror',lambda e:(print('ERR',str(e)[:200]),errs.append(str(e))))
 p.on('request',lambda r:req.append(r.url[:140]) if r.url.startswith('http') else None)
 p.goto(live or path.as_uri(),wait_until='load',timeout=60000)
 p.set_default_timeout(5000)
 p.wait_for_selector('#scenery .printed')
 p.evaluate('()=>Promise.all([...document.querySelectorAll("#landing img[src]")].map(i=>i.decode()))')
 def shot(label):
  p.mouse.move(0,0);p.evaluate('document.activeElement?.blur()');p.wait_for_timeout(80)
  p.screenshot(path=str(dest/(label+'.png')))
 issues=[]
 for w,h in [(1440,900),(1280,720),(1024,768),(984,660),(849,600),(768,1024),(430,932),(390,844),(375,667),(320,568),(932,430),(844,390),(720,320),(568,320),(1366,768),(1920,1080),(820,1180),(600,800),(750,800)]:
  p.set_viewport_size(dict(width=w,height=h))
  layout=p.evaluate("""()=>{let rect=s=>document.querySelector(s).getBoundingClientRect(),l=document.getElementById('landing');let overlap=Array.from(document.querySelectorAll('#landing a,#landing button')).filter(el=>{if(!el.getClientRects().length)return false;const b=el.getBoundingClientRect(),top=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return !el.contains(top)||b.x<0||b.right>innerWidth});return [l.scrollWidth-innerWidth,l.scrollHeight-innerHeight,overlap.map(x=>x.id||x.innerText),Math.round(Math.abs((rect('#go').top+rect('#go').bottom-rect('#goMap').top-rect('#goMap').bottom)/2)),Math.round(rect('.album').height)]}""")
  print(w,h,layout)
  if layout[0] or layout[1]>1 or layout[2] or layout[3]>2:issues.append((w,h))
  shot(str(w))
  if w in (390,1440):
   p.locator('#viewAlbum').click()
   shot(str(w)+'-album')
   p.keyboard.press('ArrowRight')
   assert '宁荫湖' in p.locator('#printTitle').inner_text()
   p.locator('#printPrev').click()
   assert '行政楼' in p.locator('#printTitle').inner_text()
   p.locator('#closePhoto').click()
   p.locator('#readJournal').click()
   shot(str(w)+'-notes')
   p.keyboard.press("Escape")
   for i,id in enumerate(['hall','ningyin','gate','lake']):
    p.locator('[data-place="'+id+'"]').click()
    assert p.evaluate('wushanNet.startId()')==id
    shot(str(w)+'-'+id)
   p.locator('[data-place=gate]').click()
   p.locator('[data-place=gate]').press('ArrowRight')
   assert p.evaluate('wushanNet.startId()')=='lake'
   p.locator('[data-place=hall]').click()
   p.locator('#openOptions').click()
   shot(str(w)+'-opts')
   p.locator('#openOptions').click()
 # Resize to 640x360 CSS px (1280x720 at 200% zoom), mirror writing
 # direction and exercise both captions with longer German placeholders.
 p.set_viewport_size(dict(width=640,height=360))
 shot('zoom200')
 for w,h in [(1440,900),(390,844),(320,568)]:
  p.set_viewport_size(dict(width=w,height=h))
  p.evaluate("document.documentElement.dir='rtl'")
  shot(str(w)+'-rtl')
  p.evaluate("document.documentElement.dir='ltr'")
  p.evaluate("""()=>{
    for(let [id,title,note] of [['go','Rundfahrt','Vom Hauptgebäude losfahren'],['goMap','Campusplan','Gebäude auf der Karte auswählen']]){
      const s=document.querySelector('#'+id+' span');
      s.firstChild.nodeValue=title;s.lastChild.textContent=note
    }
  }""")
  shot(str(w)+'-long')
  for d in ['ltr','rtl']:
   p.evaluate('d=>document.documentElement.dir=d',d)
   assert p.evaluate("""()=>['goMap','go'].every(id=>{
     const b=document.getElementById(id),r=b.getBoundingClientRect();
     return r.x>=0 && r.right<=innerWidth+1 && r.y>=0 && r.bottom<=innerHeight+1 &&
      b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)) &&
      b.scrollWidth<=b.clientWidth+1
   })"""),(w,d)
  p.evaluate("""()=>{
    const a=document.querySelector('#goMap span'),b=document.querySelector('#go span');
    a.firstChild.nodeValue='全景地图';a.lastChild.textContent='鸟瞰全校，点选地标';
    b.firstChild.nodeValue='骑行漫游';b.lastChild.textContent='从行政楼出发';
  }""")
 assert not errs,errs
 assert not [u for u in req if not (u==live or u.endswith(('.mp4','.webp')))],req
 print('layout flags',issues)
 assert not issues
 b.close()
