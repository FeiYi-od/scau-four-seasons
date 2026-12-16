from pathlib import Path
src=Path('ui_qa.py').read_text().split(' testLayout()\n')[0]
# Diagnostic hook exists only in this test response, not in the build.
hook="""window.rideChecks={
 scene(){return {active:cycle?.key,model:cycle?.model,park:parkedBikes.map(b=>[b.key,b.x,b.y,b.yaw]),cap:cycle?speedLimit(cycle)*3.6:0,speed:cycle?.speed*3.6,near:closestBike()?.key,stock:stock.length,b:borrowed.size}},
 visit(id){
   if(cycle)selectRig(1);
   const v=parkedBikes.concat(stock).find(b=>b.key===id);
   let found=false;
   for(const r of [2.32,1.7,1,.7])for(let n=0;n<24&&!found;n++){
     const a=v.yaw*rad+Math.PI/2+n*Math.PI/12;
     const x=v.x+r*Math.sin(a),y=v.y+r*Math.cos(a);
     if(!rideClear(x,y,renderer.land))continue;
     aim([x,y,rideSurface(x,y,renderer.land)+1.65],a/rad-180,Math.atan2(1.15,r)/rad);
     found=closestBike()?.key===id;
   }
   request();return this.scene()
 },
 run(){
   const c={...cycle,trail:[...cycle.trail]};
   // Choose an actual, unobstructed road segment at the same campus.
   for(const [label,st,[x,y,yaw]] of rideStops){
     if(!Array.from({length:132},(_,i)=>i*.5).every(r=>{const a=x+Math.sin(yaw*rad)*r,b=y+Math.cos(yaw*rad)*r;return rideClear(a,b,renderer.land)&&clearOfParked(a,b,.7)}))continue;
     c.x=x;c.y=y;c.yaw=yaw;break;
   }
   keys.add('w');for(let j=0;j<780;j++)integrateRide(c,1/120);keys.clear();setBikeView(cycle,1);
   return [c.speed*3.6,c.total]
 }
};
"""
src=src.replace('with sync_playwright() as pl:',"""import base64,hashlib,re
page=index.decode()
script=re.findall(r'<script>(.*?)</script>',page,re.S)[-1]
patched=script.replace('function seedFleet(){',hook+'function seedFleet(){')
hashed=base64.b64encode(hashlib.sha256(patched.encode()).digest()).decode()
old=base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
page=page.replace(script,patched).replace(old,hashed)
index=page.encode();policy=policy.replace(old,hashed)
with sync_playwright() as pl:""").replace('body=f.read_bytes()', "body=index if self.path=='/' else f.read_bytes()")
src+="""
 testLayout()
 def get():
  return p.evaluate('rideChecks.scene()')
 def press(k,t=350):
  p.keyboard.press(k);p.wait_for_timeout(t)
 print('seed',get())
 assert len(get()['park'])==14
 assert get()['stock']==225
 config=json.loads((here/'source/web/src/finds.json').read_text())
 bykey={v['key']:v for v in config['units']}
 top={v['id']:v.get('top',20) for v in config['types']}
 for target in [*bykey,'stock001','stock024','stock123']:
  res=p.evaluate('id=>rideChecks.visit(id)',target)
  print('target',target,res.get('near'))
  p.wait_for_timeout(380);shot(target+'-park')
  assert res.get('near')==target
  press('f',650)
  p.wait_for_selector('#rate:visible',timeout=7000)
  assert get().get('active')==target
  shot(target+'-ride')
  print('ride',get()['active'],get()['cap'])
  unit=bykey.get(target,{})
  expected=top.get(unit.get('model'),23.94)
  electric=bool(unit) and expected!=20
  assert p.locator('#lamp').is_visible()==electric
  if electric:
   press('t',200)
   assert p.locator('#lamp').get_attribute('aria-pressed')=='true'
   p.locator('#lamp').click()
   assert p.locator('#lamp').get_attribute('aria-pressed')=='false'
  assert p.locator('#limiter').is_visible()==bool(unit.get('fast'))
  if unit.get('fast'):
   testLayout()
   assert get()['cap']==25
   press('l')
   assert abs(get()['cap']-expected)<.001
   test=p.evaluate('rideChecks.run()')
   print('speed',test)
   assert abs(test[0]-expected)<.01, (target,expected,test)
   p.locator('#limiter').click()
   assert get()['cap']==25
  else:
   press('l')
   assert abs(get()['cap']-(25 if electric else expected))<.001
  p.keyboard.down('w');p.wait_for_timeout(750);p.keyboard.up('w')
  press('f')
  assert len([x for x in get()['park'] if x[0]==target])==1
  pos=[x for x in get()['park'] if x[0]==target][0]
  press('g')
  assert pos==[x for x in get()['park'] if x[0]==target][0]
  assert get()['near']=='home-blue', get()
  assert inspectUI()[-1]==0 and not errors
 print('success',get()['b'])
 b.close()
server.shutdown()
"""
exec(compile(src,'fleet-tests','exec'),{'hook':hook,'__file__':__file__})
