// SPDX-License-Identifier: MIT
import type {Entity,Vec,WorldDef} from '../content/schema'
import type {Part} from '../content/parts'

type Instance={source:string;p:Vec;yaw:number}
type Tier='upper'|'lower'
const key='public/models/arena.glb.gz#instance-locker#'
export function* lockerLinks(def:WorldDef){
  for(const e of def.entities){
    if(!e.slide)continue
    const src=def.index[e.id]?.origin
    if(!src?.startsWith(key))continue
    const [index,tier]=src.slice(key.length).split('/')
    yield {e,index:Number(index),tier:tier as Tier}
  }
}
export function* lockerParts(def:WorldDef):Iterable<Part>{
  for(const {e,index,tier} of lockerLinks(def)){
    const node='instance-locker'
    yield {id:e.id,host:e.id,name:e.name,kind:'slide',render:{
      source:node+'#'+index,asset:'arena',node,instance:index,component:tier}}
  }
}

// Measurements in the local frame of the original iron shell. The doors
// already exist as folded sheets with four vents and a left-side latch.
// Keep their pivots on the opposite outside edge of each sheet.
export function installLockers(entities:Entity[],origins:Record<string,string>,rows:Instance[]){
  if(rows.length!==18||rows.some(o=>o.yaw!==0))throw Error('Check changed locker export')
  for(const side of ['west','east'] as const){
    const host=entities.find(e=>e.id==='arena.'+side+'-lockers')!
    const way=side==='west'?-1:1,label=way<0?'西':'东'
    const bank=rows.filter(r=>Math.abs(r.p[0]-host.p[0])<2.1).sort((a,b)=>way*(a.p[0]-b.p[0]))
    if(bank.length!==9)throw Error('Check locker bank '+side)
    const [x,y,z]=bank[4].p
    if(bank.some((r,i)=>Math.abs(r.p[0]-x-(i-4)*way*.44)>.0001||r.p[1]!==y||r.p[2]!==z))
      throw Error('Check locker spacing '+side)
    const width=.433+8*.44
    const id=host.id
    function put(e:Entity,origin=origins[id]){
      entities.push(e);origins[e.id]=origin
    }
    function slab(tag:string,p:Vec,size:Vec){
      put({id:id+'.'+tag,name:label+'侧储物柜架',p,body:{mode:'fixed',shape:'box',size,friction:.76}})
    }
    // Replace the one 4.1 m solid proxy with an actual 1.88 m storage
    // assembly. The back is lined ahead of the existing rear wall contact.
    host.name=label+'侧储物柜背板'
    host.p=[x,y+.94,z+.191]
    host.body={mode:'fixed',shape:'box',size:[width,1.88,.092]}
    const depth=.362,center=z-.036
    slab('floor',[x,y+.0345,center],[width,.069,depth])
    slab('shelf',[x,y+.96,center],[width,.018,depth])
    slab('top',[x,y+1.8655,center],[width,.029,depth])
    for(let i=0;i<=9;i++){
      const end=i===0||i===9
      const offset=end?Math.sign(i-4.5)*(width/2-.00925):(i-4.5)*.44
      slab('side'+i,[x+offset,y+.94,center],[end?.0185:.044,1.88,depth])
    }
    const gate=id+'.reach'
    put({id:gate,name:label+'侧储物柜',p:[x,y+1.22,z-1.34],zone:{size:[width+1.5,2.54,2.62]}})
    for(const [i,{p:[cx],source}] of bank.entries()){
      const index=Number(source.split('#')[1])
      for(const tier of ['lower','upper'] as const){
        const height=y+(tier==='lower'?.51:1.41)
        const code=side[0]+(i+1)+'.'+tier
        const name=label+(i+1)+(tier==='lower'?'下柜':'上柜')
        const ref=key+index+'/'+tier
        put({id:'arena.locker.'+code,name,p:[cx,height,z-.245],
          body:{mode:'kinematic',shape:'box',size:[.416,.882,.04]},
          slide:{gate,manual:true,pocket:'arena.storage.'+code,seconds:.49,hinge:{pivot:[.208,0,-.02],angle:-Math.PI/2}}},ref)
        put({id:'arena.storage.'+code,name:name+'内',p:[cx,height,z-.04],
          zone:{size:[.396,.882,.37]}},ref)
      }
    }
  }
}
