// SPDX-License-Identifier: MIT
// Same equipment, input and eye positions in the original campus and
// the movement build. Only the witness camera is set for contact review.
import {launch} from './browser.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const out=process.env.OUTPUT??'local/v15/contact'
mkdirSync(out,{recursive:true})
const b=await launch(),rows=[]
const routes={
 camera:'960_-4702_270',toy:'949_-4714_0',two:'943_-4684_180',
 ball:'1429_-5491_0',box:'1444_-5074_0',bench:'1496_-5234_0',
 racket:'1482_-5222_0',supper:'-11420_4420_0',football:'-2812_5854_0'
}
try{
for(const arg of process.argv.slice(2)){
 const movement=arg.endsWith('+'),name=arg.replace('+','')
 const base=!movement&&process.env.ORIGINAL||process.env.BASE
 const p=await b.newPage({viewport:{width:1032,height:864}})
 const issues=[]
 p.on('pageerror',e=>issues.push(String(e)))
 const k=p.keyboard
 await p.goto(base+'?qa&capture'+(movement?'&movement=1':'')+'#here_'+routes[name]+'_0_600')
 await p.waitForFunction(()=>!!window.wushan?.renderSteps,null,{timeout:24000})
 await p.mouse.move(-8,-8)
 const spin=async n=>p.evaluate(n=>{for(let j=0;j<n;j+=4)wushan.renderSteps(Math.min(4,n-j))},n)
 await spin(42)
 await p.evaluate(()=>wushan.warm())
 await p.evaluate(()=>wushan.command({type:'portrait',id:'player',appearance:{look:'ning',style:'tail',attire:'mist',shoulderSlope:-.32,shoulders:.13,posture:.20},replace:true}))
 await spin(52)
 const snap=async(tag,side=1.23,low=false)=>{
   const f=await p.evaluate(({side,low})=>{
     const w=wushan,a=w.data().state.actor,[x,y,z]=a.p,yaw=a.facing?.yaw??a.yaw
     const offset=(r,h,d)=>[x+r*Math.cos(yaw)-d*Math.sin(yaw),y+h,z-r*Math.sin(yaw)-d*Math.cos(yaw)]
     const target=offset(0,low?.755:1.10,.208)
     const eye=offset(side,low?.94:1.239,1.124)
     w.frameFrom({eye,target,fov:50})
     const v=w.renderSteps(0,true)
     const r=window.wushanNext?.activity()
     const g=window.wushanNext?.actors[0].skin.human.rig
     return {image:v.image,holding:a.held,p:a.p,reading:v.device,contact:r?.grip,low:a.stance?.phase,
       live:g&&['head','handL','handR','fingersL','fingersR','tipsL','tipsR'].map(key=>g[key].matrixWorld.elements.slice(12,15)),world:v.joints}
   },{side,low})
   const {image,...state}=f
   writeFileSync(join(out,arg+'-'+tag+'.jpg'),Buffer.from(image.split(',')[1],'base64'))
   rows.push({name:arg,tag,...state})
   return state
 }
 await k.press(['bench','football'].includes(name)?'g':'e')
 await spin(22)
 await snap('pickup',1.84,true)
 await spin(74)
 const f=await snap('grip')
 console.log(arg,f.holding,issues)
 assert(f.holding)
 await snap('other',-1.13)
 if(['toy','two','camera'].includes(name)){
   if(name==='toy'){await k.press('y');await spin(19);await snap('pass');await spin(38)}
   await k.down('q');await spin(68);await snap('aim',-1.35);await k.up('q');await spin(42)
 }else if(name==='racket'){
   await k.press('j');await spin(15);await snap('strike',1.64);await spin(71)
 }else if(['bench','box'].includes(name)){
   await k.press('r');await spin(51);await snap('turned',1.92)
 }
 await k.press('n');await spin(59)
 await snap('squat',1.46,true)
 await p.close()
 assert.deepEqual(issues,[])
 writeFileSync(join(out,'joints.json'),JSON.stringify(rows))
}
}finally{await b.close()}
