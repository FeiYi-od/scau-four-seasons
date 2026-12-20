// SPDX-License-Identifier: MIT
// GLB EXT_mesh_gpu_instancing. The compiler reads existing seats and benches
// once. Runtime draws the original geometry and queries the shared SeatIndex.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import type {Entity,Vec,WorldDef} from '../content/schema'
import type {Part as ScenePart} from '../content/parts'
import {RADIUS} from '../kernel/protocol'
import {delta,forward,vadd} from '../kernel/math'

type Slot=NonNullable<Entity['seat']>['slots'][number]
type Part={source:string;p:Vec;yaw:number}
type Omission={source:string;reason:string}
export function arenaInstances(){
  const glb=gunzipSync(readFileSync('public/models/arena.glb.gz'))
  const length=glb.readUInt32LE(12)
  const gltf=JSON.parse(glb.toString('utf8',20,20+length))
  function attribute(i:number,dimensions:number){
    const a=gltf.accessors[i],v=gltf.bufferViews[a.bufferView]
    if(a.componentType!==5126||a.type!=='VEC'+dimensions)throw Error('Seat attribute format changed')
    return Array.from({length:a.count},(_,n)=>Array.from({length:dimensions},(_,k)=>
      glb.readFloatLE(28+length+(v.byteOffset??0)+(a.byteOffset??0)+n*(v.byteStride??4*dimensions)+k*4)))
  }
  const chairs:Part[]=[],benches:Part[]=[],lockers:Part[]=[]
  for(const node of gltf.nodes){
    const bench=node.name==='instance-bench.1800'
    const locker=node.name==='instance-locker'
    if(!bench&&!locker&&!node.name?.startsWith('instance-seat.'))continue
    const {TRANSLATION,ROTATION,SCALE}=node.extensions.EXT_mesh_gpu_instancing.attributes
    const offsets=attribute(TRANSLATION,3),orient=attribute(ROTATION,4)
    if(SCALE!==undefined||node.rotation||node.translation||orient.length!==offsets.length)
      throw Error('Check changed seat frame '+node.name)
    for(const [i,p] of offsets.entries()){
      const [x,y,z,w]=orient[i]
      if(Math.abs(x)+Math.abs(z)>.001)throw Error('Unexpected seat tilt')
      // The GLB shell backrest is on local -Z. The actor faces local +Z.
      const theta=2*Math.atan2(y,w)+Math.PI
      const yaw=Math.atan2(Math.sin(theta),Math.cos(theta))
      ;(bench?benches:locker?lockers:chairs).push({source:node.name+'#'+i,p:p as Vec,yaw:Math.abs(yaw)<.0001?0:yaw})
    }
  }
  return {chairs,benches,lockers}
}
function box(host:Entity){
  if(host.body?.shape!=='box'||host.body.mode!=='fixed'||host.yaw)throw Error('Missing stand '+host.id)
  return host.body.size
}
function slots(e:Entity){return (e.seat??={slots:[]}).slots}
function fixed(n:number){return Math.round(n*1000)/1000}

/** The two original sideline boxes cover the scorers' desks and the much
 * lower team benches together. Keep the desk blocks on the GLB desk faces
 * and give each of the six bench instances its own matching support. */
function installBenches(entities:Entity[],benches:Part[],origins:Record<string,string>){
  for(const [side,from,to] of [['west',138.567,144.793],['east',148.967,161.433]] as const){
    const desk=entities.find(e=>e.id==='arena.main-bench-'+side)!
    const size=box(desk)
    desk.p=[(from+to)/2,desk.p[1],537.904]
    desk.body={mode:'fixed',shape:'box',size:[to-from,size[1],.719],friction:.72}
    desk.name='记录台'
  }
  for(const {source,p:[x,y,z],yaw} of benches){
    let host=entities.find(e=>e.id.startsWith('arena.foyer-seat-')&&Math.hypot(e.p[0]-x,e.p[2]-z)<.015)
    if(!host){
      if(Math.abs(z-537.88)>.01||Math.abs(y-.08)>.01||Math.abs(Math.abs(yaw)-Math.PI)>.001)
        throw Error('Unknown bench '+source)
      const height=fixed(y+.467-.1)
      host={id:'arena.sideline.x'+Math.round(x*1000),name:'场边替补席',p:[fixed(x),.1+height/2,fixed(z)],
        body:{mode:'fixed',shape:'box',size:[1.8,height,.463],friction:.72}}
      entities.push(host)
      origins[host.id]='public/models/arena.glb.gz#'+source
    }else host.name='门厅座椅'
    const top=fixed(y+.467),height=fixed(top-.1)
    host.seat={slots:[-.42,.42].map((dx,i)=>({
      id:'place'+(i+1),at:delta([fixed(x+dx),top,fixed(z+.01)],host!.p),yaw,
      height,depth:.463,source
    }))}
  }
  for(const e of entities)if(e.id.startsWith('grounds.bench-')){
    e.name='树下长椅'
    e.seat={slots:[-.55,0,.55].map((x,i)=>({
      id:'place'+(i+1),at:[x,.0255,-.038],height:.4505,depth:.52,source:e.id
    }))}
  }
}

/** Only an exposed first tier has a cross aisle on the court floor.
 * Assign by the existing support, GLB transform and front clearance.
 * Do not invent standable platforms in the upper, still solid bowl. */
export function arenaSeats(entities:Entity[],origins:Record<string,string>={},rows=arenaInstances()){
  const {chairs,benches}=rows
  installBenches(entities,benches,origins)
  const stands=entities.filter(e=>e.id.startsWith('arena.main-stands-'))
  const low=chairs.filter(c=>c.p[1]<.3),omitted:Omission[]=[]
  const blocks=entities.filter(e=>e.id.startsWith('arena.')&&e.body?.shape==='box'&&
    e.p[1]+e.body.size[1]/2>.14&&e.p[1]-e.body.size[1]/2<1.9&&!e.yaw)
  for(const e of stands){
    const key=e.id.split('-').at(-1)!
    const names:Record<string,string>={south:'南',west:'西',northwest:'西北',northeast:'东北'}
    e.name=names[key]+'看台 · 第一排'
    if(!key.startsWith('north'))continue
    // GLB stands: first deck ends at Z 536.960, its nosing at 536.974.
    // The legacy proxy filled another 56 cm of the actual cross aisle.
    const [w,h,d]=box(e),from=e.p[2]-d/2,to=536.974
    if(to<=from||to>=from+d)throw Error('Check changed north stand')
    e.p=[e.p[0],e.p[1],(from+to)/2]
    e.body={mode:'fixed',shape:'box',size:[w,h,to-from],friction:.72}
  }
  function covers(e:Entity,p:Vec,r=0){
    const [x,,z]=box(e)
    return Math.abs(e.p[0]-p[0])<=x/2+r&&Math.abs(e.p[2]-p[2])<=z/2+r
  }
  for(const {p,yaw,source} of low){
    const dir=forward(yaw),west=dir[0]>.99
    const host=stands.find(e=>covers(e,p)&&(west?e.id.endsWith('-west'):
      dir[2]<-.99?e.id.endsWith('-south'):dir[2]>.99&&e.id.includes('-north')))
    if(!host){omitted.push({source,reason:'outside-bank'});continue}
    const dock=vadd(p,dir,.045)
    const obstacle=blocks.find(e=>e!==host&&[0,.45,.91,1.22].some(t=>covers(e,vadd(dock,dir,t),RADIUS+.02)))
    if(obstacle){omitted.push({source,reason:obstacle.id});continue}
    const id='row1-'+(west?'z':'x')+Math.round(1000*p[west?2:0])
    slots(host).push({id,at:delta(vadd(dock,[0,.438,0]),host.p),yaw,height:.438,depth:.374,source})
  }
  const count=stands.reduce((n,e)=>{
    e.seat?.slots.sort((a,b)=>a.id.localeCompare(b.id))
    return n+(e.seat?.slots.length??0)
  },0)
  if(!count||count+omitted.length!==low.length||benches.length!==12)throw Error('Missing verified arena seats')
  return {instances:chairs.length,accessible:count,firstTier:low.length,benches:benches.length,omitted}
}


/** Run only on an explicit source audit. Do not create a Rapier body for
 * every visual chair. Exact addresses are independent of GLB colour batches. */
export function* arenaParts(def:WorldDef,audit:ReturnType<typeof arenaSeats>):Iterable<ScenePart>{
  const omitted=new Map(audit.omitted.map(o=>[o.source,o.reason]))
  const linked=new Map<string,{host:string;slots:string[]}>()
  for(const e of def.entities){
    if(def.index[e.id].pack!=='arena')continue
    for(const s of e.seat?.slots??[]){
      const key=s.source
      if(!key?.startsWith('instance-'))continue
      const link=linked.get(key)??{host:e.id,slots:[]}
      if(link.host!==e.id)throw Error('Multiple hosts for '+key)
      link.slots.push(e.id+'.'+s.id);linked.set(key,link)
    }
  }
  const {chairs,benches}=arenaInstances()
  for(const row of [chairs,benches])for(const {source,p} of row){
    const [node,i]=source.split('#'),bench=row===benches
    const link=linked.get(source),block=omitted.get(source)
    const reason=block?(block==='outside-bank'?'stand.overlap':'stand.aisle-blocked'):
      !bench&&p[1]>=.3?'stand.no-deck':undefined
    const xyz=p.map(n=>Math.round(n*1000)).join('-')
    yield {id:'arena.'+(bench?'bench':'chair')+'.p'+xyz,name:link?
      def.entities.find(e=>e.id===link.host)!.name:'看台座椅',kind:'seat',p,...link,reason,
      obstacle:block?.startsWith('arena.')?block:undefined,render:{source,asset:'arena',node,instance:Number(i)}}
  }
}
