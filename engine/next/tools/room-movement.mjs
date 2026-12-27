// SPDX-License-Identifier: MIT
// Two isolated Chrome clients. The actor arrives by postcard, the observer
// moves by ordinary visit and look commands. Only the game controls trigger
// actions. The QA flag exposes read-only measurements of the live rigs here.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch,enterWorld,cleanShot,rejectedDraw} from '../../scripts/chrome.mjs'

const base=process.env.BASE||'http://127.0.0.1:4187/worlds/campus/'
const out=process.env.QA_OUT
if(out)mkdirSync(out,{recursive:true})
const browser=await launch()
const shots={},errors=[]
// Record the source canvases at game speed. UI, pointer and the room
// invite never enter the footage. No track is played into the world.
const film=out&&process.env.FILM==='1'
async function record(p){
  await p.evaluate(()=>{
    const track=wushanNext.renderer.domElement.captureStream(30)
    const recorder=new MediaRecorder(track,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:9600000})
    const parts=[]
    const ready=new Promise((resolve,reject)=>{
      recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
      recorder.onerror=reject
      recorder.onstop=()=>{
        track.getTracks().forEach(t=>t.stop())
        const r=new FileReader()
        r.onload=()=>resolve(String(r.result).split(',')[1])
        r.onerror=reject
        r.readAsDataURL(new Blob(parts,{type:'video/webm'}))
      }
    })
    window.stopView=()=>{recorder.stop();return ready}
    recorder.start()
  })
}
async function finish(p,name){
  const data=await p.evaluate(()=>window.stopView())
  writeFileSync(join(out,name+'.webm'),Buffer.from(data,'base64'))
}
let invite,a,b,peer
const report=async (p,k,now=false)=>{
  if(!out)return
  const path=join(out,k+'.jpg')
  if(now)await p.screenshot({path,quality:94})
  else await cleanShot(p,path)
}
const click=(p,k)=>p.locator('[data-wl="'+k+'"]:visible').first().click({timeout:6000})
async function open(hash,source){
  const p=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN'})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{const fault=rejectedDraw(m.text());if(fault)errors.push(fault)})
  if(source)p.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    if(!invite&&typeof payload==='string'){
      const m=JSON.parse(payload)
      if(m.type==='welcome')invite=m.invite
    }
  }))
  await p.goto(base+'?qa#'+hash)
  await enterWorld(p,false)
  await p.waitForFunction(()=>!!window.wushanNext?.game&&!!window.wushan.room())
  p.setDefaultTimeout(7000)
  return p
}
async function see(k){
  const state=await b.evaluate(id=>{
    const r=wushan.room(),a=r.frame.actors.find(a=>a.id===id)
    const rig=wushanNext.scene.getObjectByName('room:'+id)
    if(!rig?.visible)throw Error('remote actor not visible')
    const joint=name=>rig.getObjectByName(name).getWorldPosition(rig.position.clone()).toArray()
    return {position:rig.position.toArray(),p:a.p,mode:a.mode,look:a.look,hair:a.hair,attire:a.attire,cue:a.cue,
      hip:joint('hip'),head:joint('head'),left:joint('handL'),right:joint('handR'),foot:joint('footL')}
  },peer)
  for(const vector of [state.hip,state.head,state.left,state.right,state.foot])assert.ok(vector.every(Number.isFinite))
  console.log(k,state.cue?.slice(0,5),state.hip.map(n=>+n.toFixed(3)),state.left.map(n=>+n.toFixed(3)))
  shots[k]=state
  return state
}
const watch=(tag,threshold=0)=>b.waitForFunction(({id,tag,threshold})=>{
  const cue=wushan.room().frame.actors.find(a=>a.id===id)?.cue
  return tag==='still'?!cue:tag==='hang'?cue?.[0]==='edge'&&cue[2]===1:
    tag==='phone'?cue?.[0]==='pose'&&cue[2]>600:cue?.[0]===tag&&cue[1]>=threshold
},{id:peer,tag,threshold})
const aim=async (p,at,pitch)=>{
  const yaw=Math.atan2(p[0]-at[0],p[2]-at[2])
  await b.evaluate(({p,yaw,pitch})=>wushan.command({type:'visit',p,yaw,pitch}),{p,yaw,pitch})
  await b.waitForFunction(at=>{
    const p=wushanNext.snapshot().p
    return Math.hypot(at[0]-p.x,at[2]-p.z)<.15
  },p)
  await b.waitForTimeout(400)
  if(await b.evaluate(()=>!wushanNext.snapshot().first))await b.keyboard.press('c')
  await b.evaluate(({yaw,pitch})=>wushan.command({type:'look',yaw,pitch}),{yaw,pitch})
  await b.waitForFunction(id=>wushanNext.scene.getObjectByName('room:'+id)?.visible,peer)
  await b.waitForTimeout(850)
}
try{
  a=await open('here_1016_-4630_0_0_600',true)
  await a.keyboard.press('F2')
  await click(a,'create')
  await a.waitForFunction(()=>wushan.room().frame?.actors.length===1)
  peer=await a.evaluate(()=>wushan.room().id)
  assert.ok(invite)
  await click(a,'back')
  b=await open('room='+invite,false)
  await click(b,'join')
  await b.waitForFunction(()=>wushan.room().frame?.actors.length===2)
  await click(b,'back')
  for(const p of [a,b]){
    await p.waitForFunction(()=>!wushan.room().visible)
    await p.mouse.move(-8,-8)
    await p.evaluate(()=>document.activeElement?.blur())
  }
  const foot=await a.evaluate(()=>wushanNext.snapshot().p)
  console.log('arrival',foot)
  const position=[foot.x,foot.y,foot.z]
  await aim([foot.x+3.24,foot.y+.08,foot.z+1.19],position,-.186)
  if(film)await Promise.all([a,b].map(record))
  const start=await see('standing')
  await report(b,'standing')
  await a.keyboard.press('n')
  await watch('pose',920)
  await b.waitForTimeout(315)
  const low=await see('crouching')
  assert.ok(start.hip[1]-low.hip[1]>.18)
  await report(b,'crouching')
  await a.keyboard.press('n')
  await watch('still')
  await a.keyboard.press('p')
  await watch('phone')
  await b.waitForTimeout(515)
  await see('reading')
  await report(b,'reading')
  await a.keyboard.press('p')
  await watch('still')
  await a.waitForFunction(()=>!wushan.overlay())
  await a.keyboard.press('Space')
  await a.waitForFunction(()=>wushanNext.game().p.climb?.phase==='hang')
  await watch('hang')
  await b.waitForTimeout(480)
  const hang=await see('hanging')
  assert.ok(hang.left[1]>hang.head[1]&&hang.right[1]>hang.head[1])
  await report(b,'hanging')
  await report(a,'hanging-local')
  const held=await see('held')
  assert.ok(Math.hypot(...held.left.map((x,i)=>x-hang.left[i]))<.04)
  // The spectator looks up to keep the summit in frame. The player
  // remains in full control of their own camera throughout the climb.
  await b.evaluate(yaw=>new Promise(resolve=>{
    let start
    const step=t=>{
      start??=t
      const f=Math.min(1,(t-start)/460)
      wushan.command({type:'look',yaw,pitch:-.186+.425*f*f*(3-2*f)})
      if(f<1)requestAnimationFrame(step)
      else resolve()
    }
    requestAnimationFrame(step)
  }),Math.atan2(3.24,1.19))
  await a.keyboard.press('Space')
  await a.waitForFunction(()=>wushanNext.game().p.vault>.46)
  await b.waitForTimeout(210)
  await report(b,'mantle',true)
  await a.waitForFunction(()=>{const p=wushanNext.game().p;return p.grounded&&!p.climb})
  await watch('still')
  await b.waitForTimeout(320)
  const top=await see('summit')
  assert.ok(top.position[1]>start.position[1]+1)
  await report(b,'summit')
  if(film){
    await b.waitForTimeout(650)
    await Promise.all([finish(a,'player'),finish(b,'observer')])
  }
  // Stand clear of the crest to exercise two independent take-off legs.
  await a.evaluate(()=>wushan.command({type:'visit',p:[97,.18,467],yaw:-Math.PI,pitch:-.1}))
  await a.waitForFunction(()=>Math.abs(wushanNext.snapshot().p.x-97)<.1&&wushanNext.game().p.grounded)
  await aim([100.2,.18,467.2],[97,0,467],-.115)
  const feet=[]
  for(let i=0;i<2;i++){
    await a.keyboard.press('Space')
    await b.waitForFunction(id=>{
      const cue=wushan.room().frame.actors.find(a=>a.id===id)?.cue
      return cue?.[0]==='air'&&!(cue[1]&1)&&cue[3]>450
    },peer)
    await b.waitForTimeout(260)
    const air=await see('jump'+i)
    assert.equal(air.cue?.[0],'air')
    assert.ok(air.position[1]>.38)
    feet.push(air.cue[1]&4)
    await report(b,'jump'+i,true)
    await watch('still')
    await a.waitForTimeout(380)
  }
  assert.notEqual(feet[0],feet[1])
  await see('landed')
  assert.deepEqual(errors,[])
  console.log('PASS')
} catch(e){
  for(const [p,label] of [[a,'local'],[b,'peer']])if(p){
    await report(p,'failed-'+label).catch(()=>{})
    console.log(label,await p.evaluate(()=>{const r=wushan.room(),s=wushanNext.game();return {p:s.p.point(),state:r.state,
      phase:s.p.climb?.phase,trace:wushan.events(0).events.filter(e=>e.type==='command.rejected').slice(-2).map(e=>e.data),rows:r.frame?.actors.map(v=>[v.id,v.mode,v.p,v.cue?.slice(0,4)])}}).catch(()=>null))
  }
  console.log(errors.slice(0,3))
  throw e
} finally{
  if(out)writeFileSync(join(out,'contacts.json'),JSON.stringify({shots,errors},null,2))
  await browser.close()
}
