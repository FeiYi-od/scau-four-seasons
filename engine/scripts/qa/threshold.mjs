// SPDX-License-Identifier: MIT
// Round-trip through the physical north entrance with ordinary keyboard
// or touch input. Start link sets the initial point; no command injection.
import assert from 'node:assert/strict'
import {controls} from './controls.mjs'
import {writeFileSync} from 'node:fs'

async function tour(mobile){
  const id=mobile?'fleet.yellow':'fleet.blue'
  const q=await controls('threshold',{place:'arena.point.north',vehicles:[id],mobile})
  const {p,step,hold,up,shot,action}=q
  const button=async code=>{
    const item=p.locator('#modal [data-action="'+code+'"]:visible').first()
    if(mobile)await item.tap()
    else await item.click()
    await step(72)
  }
  const cdp=mobile?await p.context().newCDPSession(p):null
  const log=[]
  const mark=async label=>{
    const {t,p:at,riding,objects}=q.row
    const {speed,odometer,yaw}=objects[id]
    log.push({label,t,at,riding,speed,odometer,yaw})
    await shot(label)
  }
  const pass=async (test,limit)=>{
    for(let i=0;i<limit;i+=9){
      if(test(q.row))return
      await step(9)
    }
    throw Error('Passage timed out '+JSON.stringify(q.row))
  }
  // The summoned bike can face a column to either side of the opening.
  // Look down the centre of the doorway. Use WASD or move the held
  // thumb along the outer arc of the on-screen stick.
  const drive=async(dir,until,limit)=>{
    const key=dir>0?'w':'s'
    const stick=mobile?await p.locator('#stick').boundingBox():null
    let last='',started=false,ok=false,previous=3
    const send=async(x,type)=>{
      const {x:left,y:top,width:w,height:h}=stick
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:
        [{id:1,x:left+w*(.5+x*.34),y:top+h*(.5-dir*Math.sqrt(1-x*x)*.34)}]})
    }
    if(!mobile)await hold(key)
    for(let t=0;t<limit;t+=3){
      const {p:at,objects}=q.row
      if(dir*(until-at[2])<=0){ok=true;break}
      const {yaw,speed}=objects[id]
      const reach=Math.max(3.7,Math.abs(speed)*.57)
      const delta=Math.atan2(dir*(at[0]-146.5),-reach)-yaw
      const offset=-dir*Math.atan2(Math.sin(delta),Math.cos(delta))
      if(!mobile){
        const side=Math.abs(offset)<.041?'':offset>0?'d':'a'
        if(side!==last){
          if(last)await up(last)
          if(side)await hold(side)
          last=side
        }
      }else{
        const steer=Math.max(-.89,Math.min(.89,3.86*offset))
        if(Math.abs(previous-steer)>.008){
          await send(steer,started?'touchMove':'touchStart')
          started=true;previous=steer
        }
      }
      await step(3)
    }
    if(mobile)await send(0,'touchEnd')
    else{
      if(last)await up(last)
      await up(key)
    }
    assert.ok(ok,'doorway '+JSON.stringify(q.row))
  }
  try{
    await mark('01-arrival')
    await action('p','phone','#quick')
    await step(90)
    await button('garage')
    await button('unit:'+id)
    await button('summon:'+id)
    await mark('02-called')
    await action('e','use')
    await pass(r=>r.riding===id&&!r.change,408)
    await step(45)
    await mark('03-ride')
    await q.start()
    await drive(1,518,780)
    await mark('04-lobby')
    await drive(1,533.5,425)
    await hold('Space')
    await step(117)
    await up('Space')
    await mark('05-court')
    assert.ok(q.row.p[2]>534)
    assert.equal(q.row.objects[id].speed,0)
    assert.equal(q.row.riding,id)
    await action('c','camera','#quick')
    await step(36)
    await mark('06-first')
    await action('c','camera','#quick')
    await step(36)
    // Roll back through exactly the same physical opening. Release the
    // accelerator and step off while both vehicle and rider are moving.
    await drive(-1,517,1850)
    await mark('07-return')
    await drive(-1,496.5,1500)
    await mark('08-outside')
    assert.ok(q.row.objects[id].speed < -1)
    const distance=q.row.objects[id].odometer
    await action('e','use')
    await step(18)
    assert.ok(!q.row.riding||q.row.change)
    await pass(r=>!r.riding&&!r.change,300)
    await step(30)
    await mark('09-coast')
    assert.ok(q.row.p[2]<497&&q.row.objects[id].p[2]<497)
    assert.ok(q.row.objects[id].odometer>80)
    assert.ok(q.row.objects[id].odometer>distance)
    const events=await q.finish()
    assert.equal(events.filter(e=>e.type==='vehicle.impact'||e.type==='actor.blocked').length,0)
    writeFileSync(q.dir+'/pass.json',JSON.stringify({mobile,id,log},null,2))
  }catch(e){await q.fail(e)}finally{await q.browser.close()}
}
for(const mobile of [false,true])await tour(mobile)
