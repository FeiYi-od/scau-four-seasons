// SPDX-License-Identifier: MIT
import {z} from 'zod'
import type {Entity,Vec} from '../content/schema'

const coordinate=z.number().min(-99000).max(99000)
const point=z.tuple([coordinate,coordinate,coordinate])
const crossing=z.strictObject({
  segment:z.number().int().nonnegative(), distance:z.number().positive(),
  width:z.number().min(1).max(16).default(3.5),
  ramp:z.number().min(.25).max(8).default(1.5),
})

/** Distances from knots and offsets use the horizontal projection, in metres.
 * Heights are the absolute upper surface of the carriageway. */
export const RoadSchema=z.strictObject({
  id:z.string().max(64).regex(/^[a-z][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)*$/)
    .refine(s=>!s.split('.').some(k=>['constructor','prototype','__proto__'].includes(k))),
  name:z.string().trim().min(1).max(48).default('道路'),
  points:z.array(point).min(2).max(384),
  closed:z.boolean().default(false),
  width:z.number().min(1).max(64),
  sidewalk:z.number().min(0).max(15).default(0),
  curb:z.strictObject({width:z.number().min(.05).max(1),height:z.number().min(0).max(.4)}).optional(),
  base:coordinate.optional(),
  crossings:z.array(crossing).max(256).default([]),
  markings:z.boolean().default(true),
})

export type RoadSpec=z.input<typeof RoadSchema>
export type RoadFinish='road'|'curb'|'walk'|'skirt'|'edge'|'center'|'zebra'
export type RoadSurface={kind:RoadFinish; points:[Vec,Vec,Vec,Vec]; segment:number}
export interface CompiledRoad {
  id:string
  entities:Entity[]
  surfaces:RoadSurface[]
  centerline:Vec[]
  length:number
  closed:boolean
}

const MAX_GRADE=.25
const EPS=1e-7
type Direction={x:number;z:number}
type Join={a:number;b:number}
type Run={
  from:Vec;to:Vec;dir:Direction;span:number;turn:Join;
  rise:number;start:number;end:number;crossings:z.output<typeof crossing>[]
}

function requireShape(valid:boolean,why:string):asserts valid{
  if(!valid)throw new RangeError(why)
}

function turn(previous:Direction,next:Direction,index:number){
  const dot=previous.x*next.x+previous.z*next.z
  requireShape(dot>=-EPS,'Turn at point '+index+' exceeds 90 degrees. Insert an intermediate bend.')
  // Signed tangent of the half-angle. A lateral line at u meets its
  // neighbour at station -u*t on the incoming leg and +u*t on the next.
  return (previous.z*next.x-previous.x*next.z)/(1+dot)
}

function prepare(spec:z.output<typeof RoadSchema>,extent:number):Run[]{
  const {points,closed}=spec
  const count=points.length-(closed?0:1)
  requireShape(!closed||count>=3,'A closed road needs at least three distinct points.')
  const runs:Run[]=[]
  for(let i=0;i<count;i++){
    const from=points[i],to=points[(i+1)%points.length]
    const x=to[0]-from[0],z=to[2]-from[2],span=Math.hypot(x,z)
    requireShape(span>=.1&&span<=450,'Segment '+i+' is too short or long. Use 0.1–450 m legs without a repeated closing point.')
    runs.push({from,to,dir:{x:x/span,z:z/span},span,turn:{a:0,b:0},rise:to[1]-from[1],start:0,end:span,crossings:[]})
  }
  for(let i=closed?0:1;i<count;i++){
    const next=runs[i],prev=runs[(i+count-1)%count]
    next.turn.a=prev.turn.b=turn(prev.dir,next.dir,i)
  }
  for(const c of spec.crossings){
    requireShape(c.segment<count,'Unknown crossing segment '+c.segment)
    runs[c.segment].crossings.push(c)
  }
  for(const [i,r] of runs.entries()){
    const head=Math.abs(r.turn.a)*extent,tail=Math.abs(r.turn.b)*extent
    const up=r.rise>0
    // The upper end of the tilted box continues slightly below the landing.
    // Keep that support under a level part of the same road, even at open ends.
    const pad=.08+Math.abs(r.rise)*MAX_GRADE
    r.start=head+(Math.abs(r.rise)>EPS&&(!up||head>EPS)?pad:0)
    r.end=r.span-tail-(Math.abs(r.rise)>EPS&&(up||tail>EPS)?pad:0)
    requireShape(r.end-r.start>.05,'The inside of segment '+i+' folds over. Widen the bend or shorten its approaches.')
    requireShape(Math.abs(r.rise)/(r.end-r.start)<=MAX_GRADE+EPS,'Grade exceeds 25% on segment '+i+' after the landings.')
    r.crossings.sort((a,b)=>a.distance-b.distance)
    let last=head
    for(const c of r.crossings){
      const half=c.width/2+c.ramp,drop=spec.curb?.height??0
      requireShape(Math.abs(r.rise)<EPS,'Place crossing '+i+' on a level segment.')
      requireShape(drop/c.ramp<=MAX_GRADE,'Curb cut exceeds 25% on segment '+i)
      requireShape(c.distance-half>last+.25&&c.distance+half<r.span-tail-.25,
        'Crossing '+i+' overlaps a bend, another ramp, or a road end.')
      last=c.distance+half
    }
  }
  return runs
}

function height(r:Run,s:number){
  return r.from[1]+r.rise*Math.max(0,Math.min(1,(s-r.start)/(r.end-r.start)))
}

function locate(r:Run,s:number,u:number,y:number):Vec{
  const {from,dir}=r
  return [from[0]+s*dir.x+u*dir.z,y,from[2]+s*dir.z-u*dir.x]
}

function strip(r:Run,s:number,e:number,u:number,v:number,y0:number,y1:number):RoadSurface['points']{
  const a=(x:number)=>locate(r,s===0?x*r.turn.a:s,x,y0)
  const b=(x:number)=>locate(r,e===r.span?r.span-x*r.turn.b:e,x,y1)
  return [a(u),b(u),b(v),a(v)]
}

// Four separating axes suffice for two quadrilaterals with shared directions;
// consider all eight to include oblique end caps and changes of direction.
function overlap(first:Vec[],second:Vec[]){
  for(const polygon of [first,second]){
    for(let i=0;i<4;i++){
      const a=polygon[i],b=polygon[(i+1)%4]
      const x=b[2]-a[2],z=a[0]-b[0]
      const project=(p:Vec)=>p[0]*x+p[2]*z
      const p=first.map(project),q=second.map(project)
      if(Math.max(...p)<Math.min(...q)-EPS||Math.max(...q)<Math.min(...p)-EPS)return false
    }
  }
  return true
}

function validateFootprint(runs:Run[],extent:number,closed:boolean){
  const quads=runs.map(r=>strip(r,0,r.span,-extent,extent,0,0))
  for(let i=0;i<quads.length;i++)for(let j=i+2;j<quads.length;j++){
    if(closed&&i===0&&j===quads.length-1)continue
    requireShape(!overlap(quads[i],quads[j]),'Road footprints overlap on segments '+i+' and '+j+'.')
  }
}

// Local +Z follows the 3D tangent. The engine consumes intrinsic XYZ Euler,
// not the yaw-then-pitch operation used to construct that basis.
function rotation(dir:Direction,sin:number,cos:number):Vec{
  const y=Math.asin(Math.max(-1,Math.min(1,dir.x*cos)))
  if(Math.abs(dir.x*cos)>1-1e-12)return [0,y,0]
  return [Math.atan2(-sin,dir.z*cos),y,Math.atan2(dir.x*sin,dir.z)]
}

function support(entities:Entity[],r:Run,id:string,name:string,u:number,v:number,
    s:number,e:number,y0:number,y1:number,base:number){
  // At a level bend meet the outside corners of each band. The two
  // overlapping boxes have the same top and exactly cover the mitred strip.
  if(s===0)s=Math.min(u*r.turn.a,v*r.turn.a)
  if(e===r.span)e=r.span-Math.min(u*r.turn.b,v*r.turn.b)
  const dy=y1-y0,run=e-s,length=Math.hypot(run,dy)
  const co=run/length,si=dy/length
  const up:Vec=[-si*r.dir.x,co,-si*r.dir.z]
  const center=locate(r,(s+e)/2,(u+v)/2,(y0+y1)/2)
  const box=(key:string,p:Vec,h:number,len:number,angle:Vec)=>{
    entities.push({id:key,name,p,body:{mode:'fixed',shape:'box',size:[v-u,h,len],friction:.79,rotation:angle}})
  }
  if(Math.abs(dy)>EPS){
    const depth=Math.abs(dy)*co+.036
    const p=center.map((k,i)=>k-up[i]*depth/2) as Vec
    box(id,p,depth,length,rotation(r.dir,si,co))
  }
  // A horizontal plinth closes the low end of a slope and fills the verge
  // down to ground level. This also acts as the whole body of a flat span.
  const low=Math.min(y0,y1),h=low-base
  box(id+(Math.abs(dy)>EPS?'.base':''),[center[0],low-h/2,center[2]],h,run,[0,Math.atan2(r.dir.x,r.dir.z),0])
}

function curbLift(r:Run,s:number,full:number){
  for(const c of r.crossings){
    const distance=Math.abs(s-c.distance)-c.width/2
    if(distance<c.ramp)return full*Math.max(0,distance/c.ramp)
  }
  return full
}

function paint(r:Run,s:number,e:number,half:number,offset:number,emit:(kind:RoadFinish,quad:RoadSurface['points'])=>void){
  const mark=(kind:RoadFinish,a:number,b:number,u:number,v:number)=>{
    if(b-a>.012)emit(kind,strip(r,a,b,u,v,height(r,a),height(r,b)))
  }
  const cuts=r.crossings.map(c=>[c.distance-c.width/2-.23,c.distance+c.width/2+.23])
  let from=s
  for(const [a,b] of [...cuts,[e,e]]){
    const until=Math.min(a,e)
    if(until>from){
      for(const k of [-1,1]){
        const u=k*(half-.19)
        mark('edge',from,until,u-.05,u+.05)
      }
      // Keep dashes away from mitres, so the ends never fold onto themselves.
      if(half>=2)for(let t=Math.floor((from+offset)/5)*5-offset;t<until;t+=5){
        mark('center',Math.max(from,t,.09),Math.min(until,t+2.77,r.span-.09),-.056,.056)
      }
    }
    from=Math.max(from,b)
  }
}

export function compileRoad(input:unknown):CompiledRoad{
  const spec=RoadSchema.parse(input)
  const {id,closed}=spec,half=spec.width/2,lip=spec.curb?.width??0,raise=spec.curb?.height??0
  const extent=half+lip+spec.sidewalk
  const levels=spec.points.map(p=>p[1]),min=Math.min(...levels)
  const base=spec.base??min-.25
  requireShape(base<=min-.04&&Math.max(...levels)-base<500,'Road base must be 4 cm or more below every point, within 500 m.')
  const runs=prepare(spec,extent)
  validateFootprint(runs,extent,closed)
  const entities:Entity[]=[],surfaces:RoadSurface[]=[],centerline:Vec[]=[[...spec.points[0]]]
  let length=0,plan=0
  for(const [segment,r] of runs.entries()){
    const emit=(kind:RoadFinish,points:RoadSurface['points'])=>surfaces.push({kind,segment,points})
    const boundaries=[0,r.span]
    if(Math.abs(r.rise)>EPS){
      if(r.start>EPS)boundaries.push(r.start)
      if(r.end<r.span-EPS)boundaries.push(r.end)
    }
    for(const c of r.crossings){
      const a=c.distance-c.width/2,b=c.distance+c.width/2
      boundaries.push(a-c.ramp,a,b,b+c.ramp)
      if(spec.markings){
        const count=Math.max(1,Math.floor((spec.width-.5)/.84)),step=(spec.width-.50)/count
        for(let i=0;i<count;i++){
          const u=-half+.25+(i+.5)*step
          emit('zebra',strip(r,a,b,u-step*.246,u+step*.246,r.from[1],r.from[1]))
        }
      }
    }
    boundaries.sort((a,b)=>a-b)
    for(let i=0;i<boundaries.length-1;i++){
      const s=boundaries[i],e=boundaries[i+1]
      const y0=height(r,s),y1=height(r,e)
      const h0=curbLift(r,s,raise),h1=curbLift(r,e,raise)
      const z0=y0+h0,z1=y1+h1
      const name=spec.name+' · '+(segment+1)
      const key=id+'.s'+segment+'.p'+i
      const add=(suffix:string,u:number,v:number,a:number,b:number)=>support(entities,r,key+'.'+suffix,name,u,v,s,e,a,b,base)
      const surface=(kind:RoadFinish,u:number,v:number,a:number,b:number)=>{
        if(v-u<EPS)return
        const pts=strip(r,s,e,u,v,a,b)
        emit(kind,pts)
        if(!closed){
          const drop=(p:Vec):Vec=>[p[0],base,p[2]]
          if(!segment&&!i)emit('skirt',[pts[0],pts[3],drop(pts[3]),drop(pts[0])])
          if(segment===runs.length-1&&e===r.span)emit('skirt',[pts[2],pts[1],drop(pts[1]),drop(pts[2])])
        }
      }
      surface('road',-half,half,y0,y1)
      // Where a curb cut is flush, one box spans both sidewalks and road.
      const raised=h0>EPS||h1>EPS
      const span=raised?half:extent
      add('deck',-span,span,y0,y1)
      for(const k of [-1,1]){
        const sign=k>0?'left':'right'
        const order=(a:number,b:number):[number,number]=>k>0?[a,b]:[-b,-a]
        surface('curb',...order(half,half+lip),z0,z1)
        surface('walk',...order(half+lip,extent),z0,z1)
        if(raised)add(sign,...order(half,extent),z0,z1)
        const wall=(u:number,a:number,b:number,kind:RoadFinish)=>{
          const [lo,hi]=strip(r,s,e,u,u,z0,z1)
          const face:RoadSurface['points']=[lo,hi,[hi[0],b,hi[2]],[lo[0],a,lo[2]]]
          emit(kind,face)
        }
        if(raised)wall(k*half,y0,y1,'curb')
        wall(k*extent,base,base,'skirt')
      }
      if(spec.markings)paint(r,s,e,half,plan,emit)
      length+=Math.hypot(e-s,y1-y0)
      centerline.push(e===r.span?[...r.to]:locate(r,e,0,y1))
    }
    plan+=r.span
  }
  return {id,entities,surfaces,centerline,length,closed}
}
