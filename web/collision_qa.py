import math,os,sys,threading,json
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
here=Path(__file__).resolve().parent
key=sys.argv[1]
base=here/"source/web/dist/static"
dest=here/key;dest.mkdir(exist_ok=True)
doc=(base/'index.html').read_text()
assert 'Sweeping only the eye' in doc
hook="""window.crashQA = {
 where:()=>({rig,eye:eyeAt(),bike:cycle?[cycle.x,cycle.y,cycle.speed,cycle.block]:null,
   incident:incident?[incident.wet,incident.age,incident.landed,incident.z,incident.bank]:null,
   wet:contacts.lake(...eyeAt()),ground:groundAt(...eyeAt()),solid:onSolid(...eyeAt().slice(0,2),renderer.land),
   near:closestBike()?.key,gl:canv.getContext('webgl2').getError()}),
 query:(x,y,yaw,dist)=>{
   let last=-1,out=[];
   for(let k=0;k<dist;k+=.1){
     const a=yaw*rad,u=x+k*Math.sin(a),v=y+k*Math.cos(a),z=groundAt(u,v),
        h=obstacle(u,v,z,.25,0,0),type=h?.kind||(contacts.lake(u,v)!=null?'water':'air');
     if(type!==last){last=type;out.push([+k.toFixed(2),type,+z.toFixed(2),h?.nx,h?.ny])}
   }
   return out
 },
 place:(x,y,yaw,ride,speed=0)=>{
   clearIncident();releaseMotion();leaveRide();stopAuto();cancel();takeOut('home-blue');flowState(false);season=1;
   if(ride){mountRide(-1,['实测',9,[x,y,yaw]]);cycle.speed=speed;cycle.repaint=-100;rideHUD()}
   else{rig=1;showRig();aim([x,y,groundAt(x,y)+1.65],yaw,9);request()}
   return crashQA.where()
 },
};"""
assert doc.count('function drawWorld(lightOnly=false){')==1
doc=doc.replace('function drawWorld(lightOnly=false){',hook+'function drawWorld(lightOnly=false){')
import hashlib,re,base64
script=doc.split('<script>')[-1].split('</script>')[0]
assert hook in script
doc=re.sub(r'sha256-[A-Za-z0-9+/]{43}=',"sha256-"+base64.b64encode(hashlib.sha256(script.encode()).digest()).decode(),doc,count=1)
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  if self.path=='/':
   self.send_response(200);self.send_header('Content-Type','text/html; charset=UTF-8');self.end_headers();self.wfile.write(doc.encode())
  else:super().do_GET()
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(base)))
threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.environ['TEST_BROWSER'],headless=True,args=['--enable-webgl','--use-angle=metal','--ignore-gpu-blocklist'])
 p=b.new_page(viewport={'width':1056,'height':660},locale='zh-CN')
 p.set_default_timeout(12000);err=[]
 p.on('pageerror',lambda e:(print('error',e),err.append(str(e))))
 p.on('console',lambda msg:print('error',msg.text[:260]) if msg.type=='error' else None)
 p.goto('http://127.0.0.1:'+str(srv.server_port)+'/#hall')
 p.locator('#go').click();p.wait_for_selector('#rate:visible',timeout=28000)
 p.mouse.move(-80,-80);p.evaluate('document.activeElement?.blur()')
 p.wait_for_timeout(560)
 def where():
  return p.evaluate('crashQA.where()')
 def shot(name):
  p.mouse.move(-60,-60);p.evaluate("document.activeElement?.blur()")
  p.screenshot(path=dest/(name+'.png'))
 print('initial',where())
 shot("00-enter")
 for pos in [[-460,213,0,25],[-461,213,0,25],[-491,-292,0,85],[-490,-51,-5,55],[-953,-22,90,45],[-683,-163,4,55]]:
  print(pos,p.evaluate('a=>crashQA.query(...a)',pos)[:12])
 if sys.argv[1]=='probe':b.close();srv.shutdown();sys.exit()
 for name,pos,key in [('red-crash',[-681.45,-141,4,True,6.6],'r'),('lib-crash',[-492.7,-19,-5,True,6.6],'r'),('ride-water',[-460,213,0,True,4.8],'r'),('walk-water',[-460,213,0,False,0],'Escape'),('ride-crash',[-491,-229,0,True,6.6],'click')]:
  print(name,'spawn',p.evaluate('a=>crashQA.place(...a)',pos))
  p.wait_for_timeout(260);shot(name+'-0')
  p.keyboard.down('w')
  try:p.wait_for_function('!!crashQA.where().incident',timeout=3600)
  except Exception as ex:
   print('failed',repr(ex),where());shot(name+'-fail');raise
  finally:p.keyboard.up('w')
  print(name,'incident',where());shot(name+'-1')
  p.wait_for_selector('#spill button:visible',timeout=3000)
  print(name,'landed',where());shot(name+'-2');assert where()['incident'][0]==('water' in name)
  p.wait_for_timeout(485);shot(name+'-3')
  if key=='click':p.locator('#spill button').click()
  else:p.keyboard.press(key)
  p.wait_for_timeout(330);print(name,'after',where());shot(name+'-4');assert where()['solid'] and where()['rig']==1 and where()['gl']==0
  if pos[3]:
   p.keyboard.press('f');p.wait_for_timeout(780);print(name,'remount',where());assert where()['rig']==3
 print('errors',err);assert not err
 b.close()
srv.shutdown()
