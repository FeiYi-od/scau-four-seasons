// SPDX-License-Identifier: MIT
import {launch,wakeControls} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
const b=await launch()
const out=process.env.QA_OUT||'local/street-ride'
mkdirSync(out,{recursive:true})
const units=['stock','commuter','coach-parked','street-parked'].flatMap(group=>JSON.parse(readFileSync('content/vehicles/'+group+'.json','utf8')).units)
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','');url.searchParams.set('debug','')
const mobile=Boolean(process.env.MOBILE),issues=[]
const p=await b.newPage({viewport:mobile?{width:844,height:390}:{width:1344,height:792},
  isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
p.on('pageerror',e=>{issues.push(e.message);console.error('page',e.message)})
p.on('console',m=>{if(m.type()==='error'||/INVALID_|shader error/i.test(m.text())){issues.push(m.text());console.log(m.text().slice(0,212))}})
const records=[]
const main=units.find(u=>u.key===(process.argv[2]||'113'))
const id=main.id
const yaw=(a,b)=>Math.atan2(a[0]-b[0],a[2]-b[2])
const tick=n=>p.evaluate(n=>{
  const q=wushan.renderSteps(n)
  return {s:wushan.data().state.actor,metrics:q.metrics}
},n)
async function walkTo(at,q){
  await p.evaluate(({at,angle})=>{
    wushan.debug({type:'debug.pose',p:at,yaw:angle,pitch:-.23})
    wushan.renderSteps(15)
  },{at,angle:yaw(at,q)})
}
async function shot(name,inspection=false){
  await p.mouse.move(-14,-14);await p.evaluate(()=>document.activeElement?.blur())
  const info=await p.evaluate(async({id,inspection})=>{
    const w=wushan
    for(let i=0;i<2;i++){await w.warm();w.renderSteps(4)}
    for(let j=0;j<5;j++)w.renderSteps(1)
    const q=w.renderSteps(0)
    const hit=inspection?w.pick(.5,.5):undefined
    const save=w.data()
    return {frame:q.tick,camera:q.camera,metrics:q.metrics,entity:hit?.hits?.[0]?.entity,park:save.objects[id],v:save.state.vehicles[id],a:save.state.actor}
  },{id,inspection})
  assert(!info.metrics.campus?.errors?.length)
  await p.screenshot({path:out+'/'+name+'.png',animations:'disabled'})
  const f=info.metrics.fleet
  console.log(name,'active',f?.active.map(k=>k.split('.').at(-1)).join(' '),'hidden',f?.hidden.length,'alloc',f?.allocated,'rigs',info.metrics.geometries,info.entity??'')
  records.push({name,...info});return info
}
const inspect=async(pose,aim)=>{
  await p.evaluate(({eye,target})=>wushan.frameFrom(eye?{eye,target,fov:43}:null),{eye:pose,target:aim})
}
const action=async name=>{
  await wakeControls(p,mobile)
  await p.locator('#touch-buttons [data-action="'+name+'"]:visible').first().tap()
}
const use=()=>mobile?action('use'):p.keyboard.press('e')
try{
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:60000})
  const start=await shot('01-plaza')
  assert.equal(start.metrics.fleet.total,units.length)
  await walkTo(main.approach,main.p)
  const near=await shot('02-adjacent')
  assert(near.metrics.fleet.active.includes(id))
  const [x,y,z]=main.p
  // In a covered bay a fixed world-space camera can sit behind a masonry wall.
  // Approach from the verified walkway, diagonally clear of the rider's torso.
  const dx=main.approach[0]-x,dz=main.approach[2]-z,d=Math.hypot(dx,dz)
  let eye=[x+1,y+2.1,z+4.1],look=[x,y+.53,z]
  const sites=[[eye,look]]
  for(const [gap,offset] of [[1.34,-1.28],[1.34,1.28],[.86,-.88],[.86,.88]]) {
    const at=[x+dx*gap/d-Math.sin(main.yaw)*offset,y+1.43,z+dz*gap/d-Math.cos(main.yaw)*offset]
    // A ray through the open frame of a bicycle can reach the next vehicle.
    for(const [h,f] of [[.46,0],[.19,-.52],[.53,.46],[.31,.52]])
      sites.push([at,[x-Math.sin(main.yaw)*f,y+h,z-Math.cos(main.yaw)*f]])
  }
  const chosen=await p.evaluate(({sites,id})=>{
    for(const [i,[eye,target]] of sites.entries()){
      wushan.frameFrom({eye,target,fov:43});wushan.renderSteps(0)
      if(wushan.pick(.5,.5)?.hits?.[0]?.entity===id)return i
    }
    return -1
  },{sites,id})
  assert(chosen>=0,'no unobstructed centre ray from the aisle')
  ;[eye,look]=sites[chosen]
  await inspect(eye,look)
  const before=await shot('03-before',true)
  assert.equal(before.entity,id)
  await inspect(null,null);await tick(2)
  await use();const plan=await tick(2)
  assert.equal(plan.s.transition?.host,id)
  await tick(plan.s.transition.duration-2)
  const mounted=await shot('04-onboard')
  assert.equal(mounted.a.riding,id)
  const cdp=await p.context().newCDPSession(p)
  const input=(type,pt)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pt?[{id:1,...pt}]:[]})
  const key=main.exit>0?'w':'s'
  if(mobile){
    const r=await p.locator('#stick').boundingBox()
    const x=r.x+r.width/2,y=r.y+r.height/2
    await input('touchStart',{x,y})
    await input('touchMove',{x,y:y-main.exit*r.height*.38})
  }else await p.keyboard.down(key)
  await tick(106)
  const rolling=await shot('05-moving')
  if(mobile)await input('touchEnd')
  else await p.keyboard.up(key)
  assert(Math.abs(rolling.v.speed)>1)
  await use();await tick(266)
  for(let n=0;n<20&&await p.evaluate(id=>!!wushan.data().state.vehicles[id].coast,id);n++)await tick(30)
  const released=await shot('06-off')
  assert(!released.a.riding&&!released.a.transition)
  assert(released.v.odometer>1.45&&!released.v.coast)
  await walkTo([105,.12,470],[114,.12,473])
  const far=await shot('07-outside')
  assert(far.metrics.fleet.hidden.includes(id)&&!far.metrics.fleet.active.includes(id))
  await walkTo(main.approach,main.p)
  await inspect(eye,look)
  const returned=await shot('08-returned',true)
  assert(returned.metrics.fleet.hidden.includes(id))
  assert.notEqual(returned.entity,id)
  assert.deepEqual(returned.park.p,released.park.p)
  await inspect(null,null)
  for(const key of (process.env.PORTS??'002 100 147 219 113').split(' ')){
    const u=units.find(k=>k.key===key);if(!u)continue
    await walkTo(u.approach,u.p)
    const visit=await shot('site-'+key)
    if(key!==main.key)assert(visit.metrics.fleet.active.includes(u.id))
    assert(visit.metrics.fleet.allocated<=(mobile||visit.metrics.software?8:14))
  }
  assert.deepEqual(issues,[])
}finally{
  writeFileSync(out+'/street-ride.json',JSON.stringify({id,records,issues},null,2))
  await b.close()
}
