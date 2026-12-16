def check(p,shot):
 assert p.locator('#stick').is_visible()
 assert p.locator('.byfoot button').all_inner_texts()==['刹车','油门']
 assert p.locator('#ring').is_visible() and p.locator('#restart').is_visible()
 cdp=p.context.new_cdp_session(p)
 def event(kind,*touches):
  cdp.send('Input.dispatchTouchEvent',{'type':'touch'+kind,'touchPoints':[dict(x=x,y=y,id=i,radiusX=3,radiusY=3,force=.7) for i,x,y in touches]})
 def center(sel):
  r=p.locator(sel).bounding_box()
  return (round(r['x']+r['width']/2),round(r['y']+r['height']/2))
 def wait(js):
  p.wait_for_function('()=>'+js,timeout=6500)
 def yaw():
  return p.evaluate('window.bearing.at(-1)')
 def rate():
  return int(p.locator('#rate').inner_text())
 def reset():
  p.locator('#restart').tap(timeout=5000)
  wait("document.querySelector('#mileage').textContent==='0 m'&&document.querySelector('#rate').textContent==='0'")
  p.wait_for_timeout(180)
 sx,sy=center('#stick')
 gas=(2,*center('[data-key=w]'));brake=(3,*center('[data-key=brake]'))
 x=p.viewport_size['width']//2;y=p.viewport_size['height']//2
 p.locator('#ring').tap()
 start=yaw()
 event('Start',gas);event('Start',gas,(1,x,y))
 event('Move',gas,(1,x+105,y))
 p.wait_for_timeout(540)
 assert abs(yaw()-start)<.01 and p.evaluate('Math.sin(head-bearing.at(-1))>.38') and rate()>0
 shot('glance')
 event('Move',gas,(1,x-89,y));p.wait_for_timeout(270)
 assert abs(yaw()-start)<.01 and p.evaluate('Math.sin(head-bearing.at(-1))<-.32')
 event('End');p.wait_for_timeout(950)
 assert p.evaluate('Math.abs(Math.sin(head-bearing.at(-1)))<.04')
 reset()
 print('touch gaze ok')
 p.locator('#gear').tap();p.locator('#turnMode').tap();p.locator('#finishPrefs').tap()
 event('Start',(1,x,y))
 p.wait_for_timeout(510)
 assert rate()==0
 event('Move',(1,x+80,y));p.wait_for_timeout(200)
 right=yaw()
 event('Move',(1,x+26,y));p.wait_for_timeout(200)
 left=yaw()
 event('End')
 print('swipe (radians)',start,right,left)
 assert right>start+.18 and start+.035<left<right-.1
 p.wait_for_timeout(180)
 assert abs(yaw()-left)<.01 and rate()==0
 reset()
 event('Start',(1,sx,sy))
 event('Move',(1,sx,sy-40))
 wait("Number(document.querySelector('#rate').textContent)>=3")
 event('End')
 wait("!document.querySelector('#stick').classList.contains('held')")
 reset()
 event('Start',(1,sx,sy));event('Move',(1,sx,sy+40))
 wait("document.querySelector('#rateUnit').textContent==='倒车'")
 event('End')
 reset()
 event('Start',(1,sx,sy));event('Move',(1,sx-40,sy))
 p.wait_for_timeout(390);turned=yaw()
 assert turned<start-.1 and rate()==0
 event('Move',(1,sx+40,sy))
 p.wait_for_timeout(450)
 assert yaw()>turned+.1 and rate()==0
 event('End');reset()
 event('Start',gas)
 wait("Number(document.querySelector('#rate').textContent)>=3")
 event('Start',gas,(1,sx,sy))
 event('Move',gas,(1,sx+40,sy))
 p.wait_for_timeout(450)
 print('two thumbs',yaw(),rate())
 assert yaw()>start+.05 and rate()>0
 shot('turn')
 event('Start',gas,(1,sx+40,sy),brake)
 wait("Number(document.querySelector('#rate').textContent)===0")
 assert p.locator('[data-key=brake].active').count()==1
 event('Cancel')
 p.wait_for_timeout(440)
 assert p.locator('#drivePads .active, #stick.held').count()==0 and rate()==0
 assert p.locator('#nub').evaluate('e=>e.style.transform')==''
 reset()
 event('Start',gas);event('Start',gas,(1,x,y))
 event('Move',gas,(1,x-60,y))
 p.wait_for_timeout(390)
 assert rate()>0 and yaw()<start-.12
 event('End')
 reset()
 p.locator('#gear').tap();p.locator('#lookMode').tap();p.locator('#finishPrefs').tap()
 print('touch inputs ok')
 cdp.detach()
