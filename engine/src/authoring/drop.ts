// SPDX-License-Identifier: MIT
import {z} from 'zod'
import {PackSchema,type Entity,type WorldDef} from '../content/schema'
import {response} from '../content/materials'
import {Physics,ready} from '../kernel/physics'
import {HZ,DT,type Pose} from '../kernel/protocol'
import {yawQ} from '../kernel/math'

// Isolate a single positive-mass primitive. No scripts, rules, assets,
// attachments, or other components from a supplied pack are activated.
export const dropRequest=z.strictObject({
  entity:PackSchema.shape.entities.element,
  height:z.number().min(.05).max(3).optional(),
  floor:z.enum(['stone','wood','rubber']).optional()
})
export function specimen(raw:unknown){
  const {entity:e,height=.6,floor='stone'}=dropRequest.parse(raw)
  const b=e.body,v=e.view
  if(!v||!b||b.mode!=='dynamic'||!b.mass||b.mass>100||b.rotation||v.footing||v.asset||
    (b.shape==='ball'?v.kind!=='sphere':b.shape!=='box'||!['box','crate'].includes(v.kind)))
    throw Error('需要有质量的球或箱子，且外观与碰撞体一致')
  const size=b.shape==='ball'?[2*b.radius,2*b.radius,2*b.radius]:b.size
  if(size.some(d=>d<.02||d>3))throw Error('试落物体的各边应在 2 厘米到 3 米之间')
  const item:Entity={id:'bench.item',name:e.name,p:[0,height+size[1]/2,0],yaw:e.yaw,view:v,body:b}
  return {id:e.id,item,size,material:response(b),height,floor}
}

// Compare the first rise after contact. A box uses the actual oriented
// support radius, not a bounding sphere, even when it starts spinning.
function clearance(size:number[],pose:Pose,sphere:boolean){
  const [x,y,z,w]=pose.q
  const normal=sphere?[0,1,0]:[2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x)]
  return Math.max(0,pose.p[1]-.5*size.reduce((s,d,i)=>s+d*Math.abs(normal[i]),0))
}

export async function dropTest(raw:unknown){
  const {id,item,size,material,height,floor}=specimen(raw)
  await ready()
  const def:WorldDef={schema:1,version:'local',id:'bench',title:'物件试落',packs:[],spawn:'bench.start',
    refs:{},models:{},index:{},paths:[],rules:[],actions:[],entities:[
      {id:'bench.floor',name:'试验台',p:[0,-.15,0],
        body:{shape:'box',mode:'fixed',size:[12,.3,12],surface:floor}},item]}
  const sim=new Physics(def,[4,0,4])
  try{
    // Restore the release position after Rapier populates its broad phase.
    sim.warp(item.id,item.p,yawQ(item.yaw??0))
    const frames:Pose[]=[sim.pose(item.id)]
    const impacts:number[]=[]
    let rise=0,apex=0
    for(let tick=1;tick<=HZ*3;tick++){
      sim.step((a,b)=>{
        if((a===item.id||b===item.id)&&impacts[impacts.length-1]!==tick)impacts.push(tick)
      })
      const pose=sim.pose(item.id)
      frames.push(pose)
      if(impacts.length===1&&pose.v[1]>=0){
        const h=clearance(size,pose,item.body!.shape==='ball')
        if(h>rise){rise=h;apex=tick}
      }
    }
    if(!impacts.length)throw Error('未检测到与试验台的接触')
    // Ignore small solver corrections for an item at rest on the floor.
    if(rise<.002){rise=0;apex=impacts[0]}
    return {schema:1,id,height,floor,material,hz:HZ,contact:impacts[0]*DT,apex,rise,impacts,frames}
  }finally{sim.dispose()}
}
