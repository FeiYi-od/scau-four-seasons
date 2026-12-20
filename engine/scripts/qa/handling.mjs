// SPDX-License-Identifier: MIT
// Browser regression at three real props. Only normal travel, walk, look
// and grip commands are used. Each capture keeps the exact input recording.
import {launch} from '../chrome.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'

const out=process.env.QA_OUT??'local/runs/handling'
mkdirSync(out,{recursive:true})
const base=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
base.searchParams.set('capture','')
const browser=await launch(),errors=[]
const mobile=process.env.MOBILE==='1'
const viewport=mobile?{width:390,height:844}:{width:920,height:660}
const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,320))})
const subjects=[
  ['sport.entryball','court',null],
  ['freight.crate','north',[144.41,505.34]],
  ['freight.bench','lobby',[149.6,521.3]]
]
function save(name,data){writeFileSync(out+'/'+name+'.json',JSON.stringify(data))}
async function run(id,anchor,target){
  base.hash=anchor
  base.searchParams.set('subject',id)
  await page.goto(base.href)
  await page.waitForFunction(()=>!!window.wushan?.renderSteps)
  await page.mouse.move(-32,-32)
  await page.evaluate(async()=>{document.activeElement?.blur();await window.wushan.warm()})
  const log=[],peaks={}
  let current
  const cmd=command=>page.evaluate(c=>window.wushan.command(c),command)
  async function step(n,label='',angle=1.6){
    const orbit=angle===null?null:{angle,radius:mobile?3.62:2.73,height:.115}
    const {image,...state}=await page.evaluate(([n,id,orbit,label])=>{
      const w=window.wushan,frame=w.renderSteps(n,!!label,orbit)
      const {state,objects}=w.data()
      return {tick:state.tick,p:state.actor.p,yaw:state.actor.yaw,held:state.actor.held,
        prop:objects[id],joints:frame.joints,image:frame.image,errors:frame.metrics.campus?.errors}
    },[n,id,orbit,label])
    assert.deepEqual(state.errors??[],[])
    current=state
    log.push({label,...state})
    if(label)writeFileSync(out+'/'+id+'-'+label+'.jpg',Buffer.from(image.split(',')[1],'base64'))
  }
  const look=async(x,z,pitch)=>{
    const [u,,v]=current.p
    await cmd({type:'look',yaw:Math.atan2(u-x,v-z),pitch})
  }
  await step(18)
  if(target){
    await look(...target,-.15)
    await page.keyboard.down('w')
    for(let i=0;i<110;i++){
      await step(4)
      if(i%4===0)await look(...target,-.15)
      if(Math.hypot(current.p[0]-target[0],current.p[2]-target[1])<.34)break
    }
    await page.keyboard.up('w');await step(16)
    assert(Math.hypot(current.p[0]-target[0],current.p[2]-target[1])<.53,'approach '+id+' '+current.p)
  }
  await look(current.prop.p[0],current.prop.p[2],-.51)
  for(let i=0;i<24;i++)await step(6)
  await step(1,'near')
  await cmd({type:'grab',id})
  const stages=async(name,count,markers,angle=1.6)=>{
    const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
    const fixed=['lift','lower','release','retake','pass'].includes(name)
    const peak=peaks[name]={head:0,hand:0,plant:0}
    for(let i=0;i<count;i++){
      const prev=current.joints
      await step(1,markers.includes(i)?name+'-'+i:'',angle)
      if(name==='release'||name==='pass')assert(!current.held)
      else assert.equal(current.held,id)
      if(!fixed)continue
      for(const joint of ['head','handL','handR','footL','footR']){
        const part=joint==='head'?'head':joint.startsWith('hand')?'hand':'plant'
        peak[part]=Math.max(peak[part],distance(current.joints[joint],prev[joint]))
      }
    }
    if(fixed){
      assert(peak.head<.052&&peak.hand<.083&&peak.plant<.0015,id+' '+name+' '+JSON.stringify(peak))
    }
  }
  await stages('lift',55,[0,3,7,11,16,23,35,54])
  const yaw=current.yaw
  await cmd({type:'look',yaw,pitch:-.078})
  await stages('hold',25,[8,24],2.65)
  await page.keyboard.press('c');await step(3,'hands',null);await page.keyboard.press('c')
  await page.keyboard.down('w')
  await stages('walk',32,[3,14,21,31],1.33)
  await page.keyboard.up('w')
  await stages('stop',32,[9,31])
  await cmd({type:'look',yaw,pitch:-.82})
  await stages('lower',30,[12,29])
  await cmd({type:'drop'})
  await stages('release',45,[0,5,12,18,27,44])
  await cmd({type:'grab',id})
  await stages('retake',43,[9,18,42])
  await cmd({type:'look',yaw,pitch:.12})
  await stages('ready',36,[35])
  await cmd({type:'throw',charge:.5})
  await stages('pass',46,[0,4,10,21,45])
  save(id+'.peaks',peaks)
  const result=await page.evaluate(()=>({record:window.wushan.record(),denials:window.wushan.events(0,{type:'command.rejected'}).events}))
  assert.deepEqual(result.denials,[])
  assert(!result.record.steps.some(x=>x.origin==='debug'))
  save(id+'.recording',result.record);save(id,log)
  console.log('PASS',id,current.tick)
}
try{
  const args=process.argv.slice(2)
  for(const [id,anchor,target] of subjects)if(!args.length||args.some(key=>id.includes(key)))await run(id,anchor,target)
  assert.deepEqual(errors,[])
}finally{if(errors.length)console.error(errors);await browser.close()}
