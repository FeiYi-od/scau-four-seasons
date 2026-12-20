// SPDX-License-Identifier: MIT
// A real joystick or keyboard enters the basin, descends, turns at the bed,
// surfaces, and repeats with no upward input. Capture only after HUD layout.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,cleanShot,wakeControls} from '../chrome.mjs'
const root=process.env.QA_OUT||'local/dive'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const browser=await launch()
try{
  for(const mode of ['desktop','mobile']){
    const mobile=mode==='mobile',dir=root+'/'+mode
    mkdirSync(dir,{recursive:true})
    const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1184,height:720},
      isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
    const touch=mobile?await p.context().newCDPSession(p):null
    const errors=[],log=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))})
    const save=(key,value)=>writeFileSync(dir+'/'+key+'.json',JSON.stringify(value,null,2))
    const cmd=command=>p.evaluate(c=>window.wushan.command(c),command)
    const look=(pitch,yaw=118)=>cmd({type:'look',yaw:yaw*Math.PI/180,pitch})
    const move=async(n,label='')=>{
      const {image,...row}=await p.evaluate(([n,shot])=>{
        const w=window.wushan,f=w.renderSteps(n,shot),a=w.data().state.actor
        return {image:f.image,at:a.p,time:f.tick,depth:a.water?.depth,immersed:a.water?.submerged,
          view:w.actor().camera.view,under:f.metrics.water.submerged,eye:f.camera.eye,
          swimming:a.water?.swimming,vy:a.v[1],kick:a.motion.vertical,bed:a.grounded,head:f.joints.head,
          underwaterFaces:f.metrics.water.bedFaces}
      },[n,!!label])
      if(label)writeFileSync(dir+'/'+label+'.jpg',Buffer.from(image.split(',')[1],'base64'))
      log.push(row);return row
    }
    const press=async(name,on)=>{
      const key={dive:'q',surface:'Space',stick:'w'}[name]
      if(!mobile){
        if(name==='stick')await p.keyboard[on?'down':'up']('Shift')
        return p.keyboard[on?'down':'up'](key)
      }
      if(!on)return touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      await wakeControls(p,true)
      const stick=name==='stick'
      const b=await p.locator(stick?'#stick':'[data-hold="'+name+'"]').boundingBox()
      assert(b,'button '+name)
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
        {x:b.x+b.width/2,y:b.y+b.height*(stick?.115:.5),id:1}]})
    }
    const turn=async()=>{
      if(!mobile)return p.keyboard.press('c')
      await wakeControls(p,true)
      await p.locator('#quick [data-action="camera"]').tap()
    }
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.renderSteps)
    await p.mouse.move(-15,-15)
    await cmd({type:'travel',id:'campus.ningyin'})
    await move(36);await p.evaluate(()=>window.wushan.warm())
    await look(-.085);await move(22)
    await press('stick',true)
    for(let i=0;i<61;i++)await move(10)
    await press('stick',false);await move(89)
    await p.evaluate(()=>window.wushan.warm())
    const rest=await move(6,'surface')
    assert(rest.swimming&&Math.abs(rest.depth-1.27)<.07,JSON.stringify(rest))
    await wakeControls(p,mobile)
    await cleanShot(p,dir+'/controls.png')
    const switchEye=async()=>{await turn();await move(2)}
    for(const view of ['third','first']){
      if(view==='first')await switchEye()
      await press('dive',true)
      for(let i=1;i<=65;i++)await move(3,[8,17,25,36,54].includes(i)?view+'-'+i:'')
      const low=await move(4,view+'-bed')
      assert(low.depth>2.55&&low.under>.44&&low.immersed&&low.kick===-1&&low.view===view,JSON.stringify(low))
      await look(.61)
      for(let i=0;i<11;i++)await move(4)
      await move(0,view+'-up')
      await look(-.57)
      for(let i=0;i<11;i++)await move(4)
      assert((await move(0,view+'-down')).underwaterFaces>0,'bed invisible under the player')
      await look(-.085)
      await press('dive',false)
      if(view==='first')await press('surface',true)
      for(let i=1;i<=58;i++)await move(3,[14,27,43].includes(i)?view+'-rise-'+i:'')
      if(view==='first')await press('surface',false)
      const returned=await move(47,view+'-again')
      assert(!returned.immersed&&returned.swimming&&Math.abs(returned.depth-1.27)<.08&&!returned.under,JSON.stringify(returned))
      console.log(mode,view,low.depth,'eye',low.under,'return',returned.depth)
    }
    const {record,events}=await p.evaluate(()=>({record:window.wushan.record(),events:window.wushan.events(0).events}))
    save('record',record);save('log',log);save('events',events)
    for(const type of ['dive.started','dive.ended'])assert.equal(events.filter(e=>e.type===type).length,2)
    assert(!events.some(e=>['actor.recovered','command.rejected'].includes(e.type)))
    assert(!record.steps.some(s=>s.origin==='debug'))
    assert.deepEqual(errors,[])
    await p.close()
  }
}finally{await browser.close()}
