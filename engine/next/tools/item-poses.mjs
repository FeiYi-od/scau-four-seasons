// SPDX-License-Identifier: MIT
// Same equipment, input and eye positions in the original campus and
// the movement build. Only the witness camera is set for contact review.
import {inspect} from './palm-depth.mjs'
import {launch} from './browser.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {Vector3,Triangle,Box3} from 'three'
// Distances from the posed hand mesh to the visible triangles of the
// item. Bone centres alone can look plausible while a hand floats.
// Cap unloaded hands at 100 mm. The second query measures penetration.
function closestHands(hands,objects){
 return hands.map(hand=>{
   const points=[]
   for(let i=0;i<hand.length;i+=3)points.push(new Vector3().fromArray(hand,i))
   const bounds=new Box3().setFromPoints(points).expandByScalar(.1)
   const tri=new Triangle(),closest=new Vector3(),box=new Box3()
   const distances=new Float32Array(points.length).fill(.1)
   for(const {vertices,indices} of objects){
     for(let i=0;i<(indices?.length??vertices.length/3);i+=3){
       tri.a.fromArray(vertices,(indices?indices[i]:i)*3)
       tri.b.fromArray(vertices,(indices?indices[i+1]:i+1)*3)
       tri.c.fromArray(vertices,(indices?indices[i+2]:i+2)*3)
       box.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
       if(!box.intersectsBox(bounds))continue
       for(let k=0;k<points.length;k++){
         const p=points[k]
         if(box.distanceToPoint(p)>distances[k])continue
         tri.closestPointToPoint(p,closest)
         const d=p.distanceTo(closest)
         if(d<distances[k])distances[k]=d
       }
     }
   }
   distances.sort()
   return {points:points.length,minMM:+(distances[0]*1000).toFixed(2),within5mm:distances.filter(n=>n<.005).length}
 })
}
const out=process.env.OUTPUT??'local/v15/contact'
mkdirSync(out,{recursive:true})
const b=await launch(),rows=[]
const routes={
 camera:'960_-4702_270',toy:'949_-4714_0',two:'943_-4684_180',
 ball:'1429_-5491_0',box:'1444_-5074_0',bench:'1496_-5234_0',
 racket:'1482_-5222_0',supper:'-11420_4420_0',football:'-2812_5854_0',
 second:'1583_-5500_0',warmup:'1456_-5416_0',case:'953_-4690_190',
 rack:'957_-4691_260',orange:'937_-4700_50'
}
const requested=process.argv.slice(2)
try{
for(const arg of requested.length?requested:Object.keys(routes).map(k=>k+'+')){
 const movement=arg.endsWith('+'),name=arg.replace('+','')
 assert(routes[name],name)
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
   const f=await p.evaluate(({tag,side,low})=>{
     const w=wushan,a=w.data().state.actor,[x,y,z]=a.p,yaw=a.facing?.yaw??a.yaw
     const offset=(r,h,d)=>[x+r*Math.cos(yaw)-d*Math.sin(yaw),y+h,z-r*Math.sin(yaw)-d*Math.cos(yaw)]
     const target=offset(0,low?.755:1.10,.208)
     const eye=offset(side,low?.94:1.239,1.124)
     w.frameFrom({eye,target,fov:50})
     const v=w.renderSteps(0,true)
     const r=window.wushanNext?.activity()
     const g=window.wushanNext?.actors[0].skin.human.rig
     let sample
     if(g&&r?.grip&&['grip','aim','turned','squat'].includes(tag)){
       const n=window.wushanNext,skin=n.actors[0].skin.human.root.getObjectByName('player-skin')
       const {position,sleeve}=skin.geometry.attributes,probe=g.head.position.clone()
       const centre=probe.clone().fromArray(r.grip)
       // Both hands share the sleeve channel. Split them by bind pose,
       // not by world X after an arm crosses the body or swaps an item.
       const item=[],hands=[[],[]]
       const round=x=>Math.round(x*100000)/100000
       const store=a=>a.push(round(probe.x-centre.x),round(probe.y-centre.y),round(probe.z-centre.z))
       for(let i=0;i<position.count;i++){
         if(position.getY(i)>.885||sleeve.getX(i)<=.9)continue
         skin.getVertexPosition(i,probe)
         probe.applyMatrix4(skin.matrixWorld)
         store(hands[position.getX(i)<0?0:1])
       }
       let selected
       n.scene.traverse(o=>{
         if(!selected&&o.position.distanceToSquared(centre)<1e-9)selected=o
       })
       selected?.traverseVisible(o=>{
         if(!o.isMesh||o.isInstancedMesh||o.material.opacity<.44)return
         const index=o.geometry.index,pos=o.geometry.attributes.position
         const vertices=[],indices=index?Array.from(index.array):null
         for(let i=0;i<pos.count;i++){
           o.getVertexPosition(i,probe);probe.applyMatrix4(o.matrixWorld)
           store(vertices)
         }
         item.push({vertices,indices})
       })
       sample={hands,item,lead:a.device?.side??'right'}
     }
     return {image:v.image,sample,holding:a.held,p:a.p,reading:v.device,contact:r?.grip,low:a.stance?.phase,
       live:g&&['head','handL','handR','fingersL','fingersR','tipsL','tipsR'].map(key=>g[key].matrixWorld.elements.slice(12,15)),world:v.joints}
   },{tag,side,low})
   const {image,sample,...state}=f
   writeFileSync(join(out,arg+'-'+tag+'.jpg'),Buffer.from(image.split(',')[1],'base64'))
   let gaps
   if(movement&&['grip','aim','turned','squat'].includes(tag)){
     assert(sample?.item.length,arg+' '+tag+' missing handheld mesh')
     const depth=inspect(sample.hands,sample.item)
     gaps=closestHands(sample.hands,sample.item).map((gap,i)=>({...gap,depth:depth[i]}))
     const solo=['toy','orange','racket'].includes(name)
     const sides=solo?[sample.lead==='left'?0:1]:[0,1]
     console.log(arg,tag,sample.lead,JSON.stringify(gaps))
     for(const i of sides){
       const hit=gaps[i]
       assert(hit.points&&hit.within5mm>=3,arg+' '+tag+' hand '+i+' lost contact')
       assert(hit.depth.maxMM<8,arg+' '+tag+' hand '+i+' inside shell by '+hit.depth.maxMM+' mm')
     }
   }
   rows.push({name:arg,tag,...state,gaps,lead:sample?.lead})
   return state
 }
 const shelf=['case','rack','orange'].includes(name)
 if(shelf){
   await p.mouse.move(460,300);await p.mouse.down({button:'middle'})
   await p.mouse.move(460,574,{steps:8})
   await p.mouse.up({button:'middle'});await p.mouse.move(-8,-8)
   await spin(34)
 }
 await k.press(['bench','football','case','rack'].includes(name)?'g':'e')
 await spin(22)
 await snap('pickup',1.84,true)
 await spin(74)
 if(shelf){
   await p.mouse.move(460,574);await p.mouse.down({button:'middle'})
   await p.mouse.move(460,300,{steps:8})
   await p.mouse.up({button:'middle'});await p.mouse.move(-8,-8)
   await spin(33)
 }
 const f=await snap('grip')
 console.log(arg,f.holding,issues)
 assert(f.holding)
 await snap('other',-1.13)
 if(['toy','two','camera','orange'].includes(name)){
   if(name==='toy'||name==='orange'){await k.press('y');await spin(19);await snap('pass');await spin(38)}
   await k.down('q');await spin(68);await snap('aim',-1.35);await k.up('q');await spin(42)
 }else if(name==='racket'){
   await k.press('j');await spin(15);await snap('strike',1.64);await spin(71)
 }else if(['bench','box','case','rack'].includes(name)){
   await k.press('r');await spin(51);await snap('turned',1.92)
 }
 await k.press('n');await spin(59)
 await snap('squat',1.46,true)
 await p.close()
 assert.deepEqual(issues,[])
 writeFileSync(join(out,'joints.json'),JSON.stringify(rows))
}
}finally{await b.close()}
