// SPDX-License-Identifier: MIT
// Real player input from the default spawn. Only the inspection cameras
// use frameFrom. The summon, doors, steering and braking are all live.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {Quaternion,Vector3} from 'three'
import {launch,wakeControls} from '../chrome.mjs'

const touch=process.env.MOBILE==='1'
const reference=process.env.REFERENCE==='1'
const names=process.argv.slice(2)
const keys=names.length?names:reference?['fastback','wagon']:['so7','cove']
const out=process.env.QA_OUT||'local/series'+(touch?'-touch':'')
const browser=await launch()
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
mkdirSync(out,{recursive:true})
async function run(asset){
  const read=k=>JSON.parse(readFileSync('content/vehicles/'+k+'.json','utf8'))
  const spec=read(asset)
  const id=reference?read('street-parked').units.find(u=>u.asset===asset).id:'fleet.'+asset
  const viewport=touch?{width:844,height:390}:{width:1440,height:864}
  const p=await browser.newPage({viewport,isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1,locale:'zh-CN'})
  const errors=[],records={},prefix=out+'/'+asset
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('console',e=>{if(e.type()==='error'||/shader error|INVALID_/i.test(e.text()))errors.push(e.text().slice(0,900))})
  const advance=(ticks=0,cmd)=>p.evaluate(({ticks,cmd,id})=>{
    const w=window.wushan
    if(cmd)w.command(cmd)
    let frame
    for(let i=0;i<Math.max(ticks,1);i+=9)frame=w.renderSteps(Math.min(9,ticks-i))
    const {objects,state:{actor,vehicles,hour,tick,weather}}=w.data()
    return {riding:actor.riding,p:actor.p,motion:actor.motion,transition:actor.transition,v:vehicles[id],
      body:objects[id],joints:frame.joints,hour,tick,wet:weather.wet,rain:weather.rain,view:w.actor().camera.view}
  },{ticks,cmd,id})
  async function photo(label,eye,target,fov=42){
    const s=await advance()
    const q=new Quaternion(...s.body.q),o=new Vector3(...s.body.p)
    const point=local=>new Vector3(...local).addScaledVector(new Vector3(0,1,0),-spec.box.size[1]*.5-.02)
      .applyQuaternion(q).add(o).toArray()
    const frame=eye?{eye:point(eye),target:point(target),fov}:null
    const {image,...report}=await p.evaluate(async frame=>{
      const w=window.wushan
      w.frameFrom(frame);w.renderSteps(0)
      await w.warm()
      const {image,metrics,camera}=w.renderSteps(0,true)
      const {rows}=w.profile()
      const parts=rows.filter(r=>/^(caliperFL|wheelFL|headlamp|doorL|glassDoorL|brake|CoachDisplay|steering|cockpit)$/.test(r.node))
      w.frameFrom(null)
      return {image,metrics,camera,parts}
    },frame)
    assert.deepEqual(errors,[])
    assert.deepEqual(report.metrics.campus?.errors??[],[])
    records[label]={s,...report}
    writeFileSync(prefix+'-'+label+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    console.log(label,s.tick,s.v.speed.toFixed(2),s.v.steer.toFixed(3),s.joints.crown?.map(x=>x.toFixed(3)))
  }
  const key=p.keyboard
  async function enter(code,action){
    if(!touch)return key.press(code)
    await wakeControls(p,true)
    await p.locator('[data-action="'+action+'"]:visible').first().tap({timeout:9000})
  }
  try{
    p.setDefaultTimeout(100000)
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.profile)
    await p.mouse.move(-15,-15);await p.evaluate(()=>document.activeElement?.blur())
    const parked=await advance(36,{type:'time',hour:8})
    if(!reference){
      const bay=read('parking').cars.find(c=>c.asset===asset)
      assert(bay,'Missing reference bay for '+asset)
      const [x,,z]=parked.body.p
      assert(Math.hypot(x-bay.p[0],z-bay.p[2])<.03&&Math.cos(parked.v.yaw-bay.yaw)>.9999,
        'Mismatch between reference parking and served map. Check WUSHAN_URL and rebuild the matching world.')
    }
    if(!touch&&!reference)await photo('bay',[-4.35,1.67,-5.02],[0,.81,-.115],34)
    const called=await advance(24,{type:'summon',id})
    console.log('summon',id,called.p,called.body.p)
    assert(new Vector3(...called.p).distanceTo(new Vector3(...called.body.p))<4)
    if(!touch){
      await photo('front',[-4.35,1.67,-5.02],[0,.81,-.115],34)
      await photo('rear',[4.73,1.84,5.3],[0,.81,.04],31)
      await photo('side',[-6.3,.94,0],[0,.76,0],31)
      await photo('face',[-1.568,.83,-3.11],[-.61,.596,-2.22],38)
    }
    await enter('e','use')
    const t=(await advance(4)).transition
    assert.equal(t?.host,id)
    await advance(Math.floor(t.duration*.31))
    if(!touch)await photo('door',[t.side*3.47,1.19,1.3],[0,.74,-.34],42)
    const mount=await advance(t.duration)
    assert.equal(mount.riding,id)
    await enter('c','camera')
    const first=await advance(28)
    assert.equal(first.view,'first')
    await photo('forward')
    await advance(13,{type:'look',yaw:first.v.yaw,pitch:-.41})
    await photo('cabin')
    await advance(21,{type:'look',yaw:first.v.yaw,pitch:-.184})
    const cdp=touch?await p.context().newCDPSession(p):null
    const send=(type,at)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:at?[{id:1,...at}]:[]})
    if(cdp){
      await wakeControls(p,true)
      const r=await p.locator('#stick').boundingBox()
      assert(r)
      const x=r.x+r.width/2,y=r.y+r.height/2
      await send('touchStart',{x,y})
      await send('touchMove',{x:x-r.width*.215,y:y-r.height*.337})
      await p.waitForFunction(()=>{
        const knob=document.querySelector('#stick.pressed')?.firstElementChild
        if(!knob)return false
        const m=new DOMMatrixReadOnly(knob.style.transform)
        return m.m41<-6&&m.m42<-12
      },null,{timeout:5000})
    }else{
      await key.down('a')
      const stopped=await advance(96)
      assert(stopped.v.steer>.5&&Math.abs(stopped.v.speed)<.02)
      await photo('lock',[-2.09,.49,-2.733],[-.62,spec.wheelRadius,spec.frontHub[2]],36)
      await key.down('w')
    }
    const live=await advance(86)
    assert(live.v.steer>.17&&live.v.speed>1)
    if(!reference)assert(live.v.engine.rpm>0&&live.v.engine.gear===1)
    await photo('steer')
    if(cdp)await send('touchEnd')
    else{await key.up('a');await key.up('w')}
    await advance(24,{type:'time',hour:20.8})
    await photo('night')
    if(!touch){
      await photo('lit',[-4.35,1.67,-5.02],[0,.81,-.115],34)
      await photo('beam',[-1.439,.767,-3.143],[-.623,.59,-2.19],34)
    }
    if(cdp){
      await wakeControls(p,true)
      const r=await p.locator('[data-hold=brake]').boundingBox()
      assert(r)
      await send('touchStart',{x:r.x+r.width/2,y:r.y+r.height/2})
    }else await key.down('Space')
    const brake=await advance(4)
    assert(brake.motion.brake)
    if(!touch)await photo('stop',[4.73,1.84,5.3],[0,.81,.04],31)
    await advance(84)
    if(cdp)await send('touchEnd')
    else await key.up('Space')
    const wet=await advance(290,{type:'weather',mode:'rain',seconds:1})
    assert(wet.rain>.5&&wet.wet>.05&&Math.abs(wet.v.speed)<.02)
    if(!reference)assert.equal(wet.v.engine.rpm,0)
    await photo('rain')
    await enter('c','camera')
    await advance(17,{type:'time',hour:11})
    if(!touch)await photo('wet',[4.19,1.43,-4.32],[0,.79,-.14],35)
    await enter('e','use')
    const done=await advance(196)
    assert(!done.transition&&!done.riding)
    assert.deepEqual(errors,[])
    console.log('PASS',asset,touch?'mobile':'desktop',Object.keys(records).length,done.v.odometer.toFixed(3))
  }finally{
    writeFileSync(prefix+'.json',JSON.stringify({records,errors},null,2)+'\n')
    await p.close()
  }
}
try{for(const asset of keys)await run(asset)}finally{await browser.close()}
