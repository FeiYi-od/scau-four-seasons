// SPDX-License-Identifier: MIT
// One initial pose on the pavement. Every subsequent action goes
// through real keyboard input, including the exits and second boarding.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {launch,cleanShot} from '../chrome.mjs'
const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('debug','')
const out=process.env.QA_OUT??'local/cabin-return'
const read=name=>JSON.parse(readFileSync('content/vehicles/'+name+'.json','utf8'))
const units=[...read('coach-parked').units,...read('street-parked').units]
// Durations are fixed 90 Hz keyboard intervals for these particular
// parking places. They are QA evidence, not steering code or navigation.
// [A/D sign, clear the bay, turn out, return straight, turn in, straighten].
// Reverse travel has a lower top speed and a tighter available lock.
const routes={
  yuehan:[-1,180,150,267,164,117],
  paifang:[-1,180,150,234,173,106],
  // The elevated approach changes wheel load. Keep the full turn clear
  // of the trunk across the lane and use the revised grade on the way in.
  'teaching-wagon':[-1,196,150,259,159,126],
  // Turn while there is still room before the tree at the exit.
  'teaching-fastback':[1,136,136,160,148,49],
  'teaching-hatch':[1,240,150,41,191,21],
  'teaching-sedan':[-1,240,150,64,158,29]
}
async function run(browser,key){
  const item=units.find(r=>r.key===key)
  assert(item&&routes[key],key)
  const {id,asset,p,yaw,exit}=item,info=read(asset)
  const [side,straight,outTurn,lead,backTurn,tail]=routes[key]
  const folder=out+'/'+key
  mkdirSync(folder,{recursive:true})
  const page=await browser.newPage({viewport:{width:1152,height:720},locale:'zh-CN'})
  const kb=page.keyboard,errors=[],records=[]
  let events=[],faults=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|shader error/i.test(m.text()))errors.push(m.text().slice(0,260))})
  const x=-info.box.size[0]/2-1.42,z=asset==='coach'?0:info.entry[0][2]
  const start=[p[0]+x*Math.cos(yaw)+z*Math.sin(yaw),p[1]+.12,p[2]-x*Math.sin(yaw)+z*Math.cos(yaw)]
  const w=exit<0?'s':'w',s=exit<0?'w':'s',steer=side<0?'a':'d'
  async function step(n,label){
    const data=await page.evaluate(({n,id})=>{
      let f
      for(let i=0;i<n;i+=9)f=wushan.renderSteps(Math.min(n-i,9))
      const d=wushan.data()
      return {tick:f.tick,p:d.objects[id].p,vehicle:d.state.vehicles[id],actor:d.state.actor,
        root:f.root,window:wushan.actor().camera.view,fleet:f.metrics.fleet}
    },{n,id})
    if(label){
      records.push({label,...data})
      await cleanShot(page,folder+'/'+label+'.png')
      console.log(key,label,data.tick,data.actor.riding,data.vehicle.odometer.toFixed(2))
      assert.deepEqual(errors,[])
    }
    return data
  }
  async function action(kind,label){
    await kb.press('e')
    const {actor}=await step(3)
    assert.equal(actor.transition?.host,id,key+' '+label+' host')
    assert.equal(actor.transition.kind,kind)
    return step(actor.transition.duration-3+30,label)
  }
  try{
    // Opt into the game's normal hints inside this disposable test profile.
    await page.addInitScript(()=>localStorage.setItem('wushan.controls.guide','on'))
    await page.goto(url.href)
    await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:60000})
    await page.evaluate(({p,yaw})=>wushan.debug({type:'debug.pose',p,yaw,pitch:-.15}),{p:start,yaw:yaw-Math.PI/2})
    await page.mouse.move(-16,-16)
    await step(24)
    for(let i=0;i<2;i++){await page.evaluate(()=>wushan.warm());await step(12)}
    await kb.down('w');await step(33);await kb.up('w')
    const initial=await step(24,'01-side')
    assert(initial.fleet.hidden.includes(id)&&initial.fleet.active.includes(id))
    const label=await page.locator('#interaction strong').textContent({timeout:1800})
    assert.equal(label?.trim(),'驾驶'+item.name)
    assert.equal((await action('mount','02-board')).actor.riding,id)
    await kb.down(w);await step(straight)
    await kb.down(steer);await step(outTurn,'03-turn')
    await kb.up(steer);await kb.up(w);await kb.down('Space')
    const stop=await step(130,'04-road')
    await kb.up('Space')
    assert(Math.abs(stop.vehicle.speed)<.01&&stop.vehicle.odometer>10)
    assert(Math.abs(Math.sin(stop.vehicle.yaw-yaw))>.45,'road turn missing')
    assert(!(await action('dismount','05-off')).actor.riding)
    assert.equal((await action('mount','06-again')).actor.riding,id)
    await kb.down(s);await step(lead);await kb.down(steer)
    await step(backTurn,'07-return')
    await kb.up(steer);await step(tail);await kb.up(s)
    await kb.down('Space')
    const back=await step(145,'08-park')
    await kb.up('Space')
    const error=Math.hypot(back.p[0]-initial.p[0],back.p[2]-initial.p[2])
    const angle=Math.acos(Math.cos(back.vehicle.yaw-yaw))
    assert(Math.abs(back.vehicle.speed)<.01&&error<.45&&angle<.085,JSON.stringify({key,error,angle}))
    assert(!(await action('dismount','09-leave')).actor.riding)
    events=await page.evaluate(()=>wushan.events(0).events)
    const transfers=events.filter(e=>['vehicle.mounted','vehicle.dismounted'].includes(e.type))
    assert.deepEqual(transfers.map(e=>[e.type,e.target]),[
      ['vehicle.mounted',id],['vehicle.dismounted',id],['vehicle.mounted',id],['vehicle.dismounted',id]])
    faults=events.filter(e=>['actor.recovered','command.rejected','vehicle.impact','vehicle.scraped',
      'actor.blocked','transfer.blocked','transfer.cancelled'].includes(e.type))
    assert.deepEqual(errors,[])
    assert.deepEqual(faults,[])
    console.log(key,'PASS',back.vehicle.odometer.toFixed(2),'m',error.toFixed(3),'m from bay')
  }finally{
    if(!events.length)events=await page.evaluate(()=>window.wushan?.events(0).events??[]).catch(()=>[])
    writeFileSync(folder+'/report.json',JSON.stringify({key,id,start,intervals:routes[key],records,errors,faults,events}))
    await page.close()
  }
}
const browser=await launch()
try{
  const keys=process.argv.slice(2)
  for(const key of keys.length?keys:Object.keys(routes))await run(browser,key)
}finally{await browser.close()}
