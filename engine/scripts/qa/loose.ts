// SPDX-License-Identifier: MIT
// In-memory test rigs only. Real compiler, commands, contact pages and solver.
// The optional visual check binds the same player and vehicle mesh as the game.
import {compile} from '../../src/content/compiler'
import type {Entity,Pack,Vec,WorldDef} from '../../src/content/schema'
import {registerSurface,SurfaceData} from '../../src/content/surface'
import {norm} from '../../src/kernel/math'
import {World} from '../../src/kernel/world'
import type {Pose} from '../../src/kernel/protocol'

export function box(id:string,p:Vec,size:Vec,mass?:number):Entity{
  return {id,name:id,p,body:{shape:'box',mode:mass?'dynamic':'fixed',size,mass},
    view:mass?{kind:'crate'}:{kind:'box',color:'#9aa49a'}}
}
export function ball(id:string,p:Vec,radius=.122):Entity{
  return {id,name:id,p,body:{shape:'ball',mode:'dynamic',mass:.56,radius,surface:'rubber'},view:{kind:'ball'}}
}
export function stool(p:Vec):Entity{
  const seat=box('stool',p,[.73,.49,.43],5.4)
  seat.seat={slots:[{id:'front',at:[0,.245,0],height:.49,depth:.34}]}
  seat.view={kind:'bench'}
  return seat
}
export function lab(entities:Entity[],spawn:Vec=[1,.015,.15],floor=true,visual=false):WorldDef{
  const data:Pack={schema:1,id:'rig',map:'rig',title:'刚体试验台',spawn:'start',entities:[
    {id:'start',name:'出发点',p:spawn,anchor:{target:[spawn[0],1.62,spawn[2]-8],travel:true}},
    ...(floor?[box('floor',[0,-.1,0],[120,.2,200])]:[]),...entities]}
  if(visual)data.models={bike:'models/blue.glb.gz'}
  return compile([{file:'rig.json',data}],'rig')
}
export type Load='ball'|'crate'|'heavy'|'chair'|'rod'|'stool'
export type Barrier='wall'|'pair'|'clear'|'ramp'
export function course(kind:Load,speed=8,barrier:Barrier='clear',visual=false){
  const z=speed>10?-60:-10
  const bike:Entity={id:'bike',name:'试验车',p:[0,.62,0],
    body:{mode:'kinematic',shape:'box',size:[.65,1.2,1.6]},
    ride:{frontHub:[0,.2,-.5],rearHub:[0,.2,.5],steeringPivot:[0,.46,-.35],steeringAxis:[0,1,0],
      offset:[0,.62,0],seat:[0,.72,.21],grip:[.22,1,-.18],foot:[.08,.23,-.08],
      wheelRadius:.2,wheelbase:1,maxSpeed:speed,summon:true,parking:[]}}
  if(visual){
    // The stand-in hull remains identical to the headless rig. Register
    // the contact targets of the optional blue.glb instead of a generic pose.
    bike.view={kind:'vehicle',asset:'bike',offset:[0,-.62,0]}
    Object.assign(bike.ride!,{seat:[0,.775824,.28],grip:[.236,1.018,-.277],foot:[.075,.291,-.065],
      steeringAxis:[0,.94676665,.32192066]})
  }
  let item:Entity
  if(kind==='ball')item=ball('load',[0,.135,z])
  else if(kind==='rod'){
    item=box('load',[0,.052,z],[2,.1,.1],2)
    item.view={kind:'box',color:'#cb553c'}
  }else if(kind==='chair'){
    item=box('load',[0,.52,z],[.46,1.03,.49],4)
    item.seat={slots:[{id:'front',at:[0,-.045,0],height:.47,depth:.38}]}
    item.view={kind:'box',color:'#b86a37'}
  }else if(kind==='stool')item={...stool([0,.25,z]),id:'load'}
  else item=box('load',[0,.32,z],[.6,.64,.7],kind==='heavy'?525:8)
  const fixtures:Entity[]=[]
  if(barrier==='wall'||barrier==='pair'){
    const pair=barrier==='pair'
    if(pair)fixtures.push(box('second',[0,.32,z-.735],[.6,.64,.7],8))
    const wall=box('wall',[0,2,z-(pair?1.24:.5)],[8,4,.05])
    wall.view={kind:'box',color:'#57706d'}
    fixtures.push(wall)
  }else if(barrier==='ramp'){
    const ramp=box('ramp',[0,.349,z-2.7],[2,.1,1.8])
    ramp.body!.rotation=[.46,0,0]
    ramp.view={kind:'box',color:'#2c675f'}
    fixtures.push(ramp)
  }
  return lab([bike,item,...fixtures],undefined,true,visual)
}

export function enter(w:World){
  w.advance(24)
  w.run({type:'ride',id:'bike'})
  w.advance(206)
  if(!w.actor.riding)throw Error('failed to board rig')
  w.run({type:'move',forward:1,right:0})
}
export const tilt=({q:[x,,z]}:Pose)=>Math.acos(Math.max(-1,1-2*(x*x+z*z)))

export function drive(w:World,ticks:number){
  const p=w.physics,load=w.defs.get('load')!,wall=w.defs.get('wall')
  const out={speed:0,spin:0,rise:0,tilt:0,depth:0,wall:0,floor:0,travel:0,rig:0,strikes:0,recovered:0,contact:0}
  const hull=p.object('bike').collider(0)
  const items=p.dynamic.map(id=>w.defs.get(id)!)
  for(let i=0;i<ticks;i++){
    const events=w.step(),state=p.pose('load')
    for(const e of events){
      if(e.type==='body.impact'&&e.target==='bike')out.strikes++
      if(e.type==='item.recovered')out.recovered++
    }
    for(const item of items){
      const a=p.extent(item),[x,y,z]=p.p(item.id)
      out.floor=Math.max(out.floor,a[1]-y)
      if(wall)out.wall=Math.max(out.wall,wall.p[2]+.025-z+a[2])
      const hit=hull.contactCollider(p.object(item.id).collider(0),.001)
      if(hit){
        if(!out.contact)out.contact=i+1
        out.depth=Math.max(out.depth,-hit.distance)
      }
    }
    out.speed=Math.max(out.speed,norm(state.v))
    out.spin=Math.max(out.spin,norm(state.spin))
    out.rise=Math.max(out.rise,state.p[1]-load.p[1])
    out.tilt=Math.max(out.tilt,tilt(state))
    out.travel=Math.max(out.travel,load.p[2]-state.p[2])
  }
  out.rig=-p.p('bike')[2]
  return out
}

/** Eight metre tiles intentionally exercise residency much sooner than a
 * large production chunk. Heights, omissions, water and tree arrays are zero. */
export function tiles(radius:number){
  const item=ball('load',[-254,.15,3],radius)
  Object.assign(item.body!,{friction:.15,restitution:.02})
  const def=lab([item,{
    id:'far',name:'远端',p:[-356,.012,-16],anchor:{target:[-356,1.6,-20],travel:true}
  }],[280,.018,-15],false)
  const h=new TextEncoder().encode(JSON.stringify({schema:1,x:-512,z:-128,width:1024,height:256,
    tile:8,step:2,trees:0,pages:[]}))
  const n=513*129,b=new Uint8Array(4+h.length+2*n+Math.ceil(n/8)+512*128/8)
  new DataView(b.buffer).setUint32(0,h.length,true)
  b.set(h,4)
  registerSurface(def,new SurfaceData(b))
  return def
}
