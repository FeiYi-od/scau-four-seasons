// SPDX-License-Identifier: MIT
// Resolve the legal parked chassis using both tyre contact points. The
// archived visual has its own baked datum, retained for drift inspection.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {SurfaceData,surfaceFor,registerSurface} from '../../src/content/surface'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {parkingPose} from '../../src/systems/chassis'
import {fitWheels,vehicleClearance} from '../../src/systems/riding'
import {forward,right,vadd,plane} from '../../src/kernel/math'
import {footSpace,planTransfer} from '../../src/systems/transfer'
import type {Entity,Vec} from '../../src/content/schema'

const exterior=process.argv.includes('--street')
const [raw,projection,ground,out,occupied]=process.argv.slice(2).filter(k=>k!=='--street')
assert(raw&&projection&&out,'stock-fit.ts raw.json contact-root ground.bin stock.json')
const stock=JSON.parse(readFileSync(raw,'utf8'))
const atlas=JSON.parse(readFileSync(join(projection,'content/campus/atlas.json'),'utf8'))
const volume=readFileSync(join(projection,'public/campus/surface.bin.gz'))
assert.equal(createHash('sha256').update(volume).digest('hex'),atlas.contact.sha256)
assert.equal(stock.geometry,atlas.geometry.sha256)
const def=compile(loadSources('campus'),'campus')
assert.equal(def.atlas?.geometry.sha256,stock.geometry)
const old=surfaceFor(def)!
const surface=new SurfaceData(gunzipSync(volume),old.roads,old.cover)
const family=String(stock.units[0].id).split('.').slice(0,2).join('.')+'.'
assert(family==='fleet.stock.'||family==='fleet.commuter.')
const rerun=new Set<string>(stock.units.map((u:{id:string})=>u.id))
def.entities=def.entities.filter(e=>(exterior?!rerun.has(e.id):!e.id.startsWith(family))&&(!e.tags?.includes('shared')||occupied))
registerSurface(def,surface)
await ready()
const world=new World(def),h=world.physics

type Parking={bay?:Vec;exterior?:boolean;range:number;rise:number;bearing?:number}
type Unit={id:string;key:string;name:string;p:Vec;yaw:number;asset:string;spans:[string,number,number,number][]
  bakedYaw?:number;origin?:{parking?:Parking}}
type Box={p:Vec;r:Vec;f:Vec;w:number;l:number}
type Slot={body:Box;walk:Box;lane:Box;key:string;group:string}
type Candidate={dx:number;dz:number;score:number}

// Spatial index of *signed* horizontal faces. The collision volume can
// miss the top of a table, raised slab or wall. Test the actual photo
// geometry at the front, rear and centre in addition to Rapier.
const data=readFileSync(ground)
assert.equal(data.subarray(0,32).toString('hex'),stock.geometry)
assert.equal(data.subarray(32,36).toString(),'MAT1','Regenerate the signed stock_ground archive')
const tri=new Float32Array(data.buffer,data.byteOffset+36,(data.byteLength-36)/4)
const grid=new Map<number,number[]>()
const cell=(x:number,z:number)=>x*8192+z
for(let i=0;i<tri.length;i+=10){
  const x=Math.floor(Math.min(tri[i],tri[i+3],tri[i+6])/2),X=Math.floor(Math.max(tri[i],tri[i+3],tri[i+6])/2)
  const z=Math.floor(Math.min(tri[i+2],tri[i+5],tri[i+8])/2),Z=Math.floor(Math.max(tri[i+2],tri[i+5],tri[i+8])/2)
  for(let u=x;u<=X;u++)for(let v=z;v<=Z;v++){
    const key=cell(u,v)
    let list=grid.get(key)
    if(!list)grid.set(key,list=[])
    list.push(i)
  }
}
function visibleSurface([x,y,z]:Vec){
  let highest=-Infinity,kind=-1
  for(const i of grid.get(cell(Math.floor(x/2),Math.floor(z/2)))??[]){
    const a=tri[i],b=tri[i+2],u=x-a,v=z-b
    const bx=tri[i+3]-a,bz=tri[i+5]-b,cx=tri[i+6]-a,cz=tri[i+8]-b
    const det=bx*cz-bz*cx,s=(u*cz-v*cx)/det,t=(v*bx-u*bz)/det
    if(s<0||t<0||s+t>1)continue
    const h=tri[i+1]*(1-s-t)+tri[i+4]*s+tri[i+7]*t-y
    if(h<1.96&&h>highest){highest=h;kind=tri[i+9]}
  }
  return {gap:highest,kind}
}
const visibleGap=(p:Vec)=>visibleSurface(p).gap
const grass=(kind:number)=>[4,7,8,9].includes(kind)
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[2]*b[2]
function overlaps(a:Box,b:Box){
  const dx=a.p[0]-b.p[0],dz=a.p[2]-b.p[2]
  if(Math.hypot(dx,dz)>a.w+a.l+b.w+b.l)return false
  for(const axis of [a.r,a.f,b.r,b.f]){
    const span=(box:Box)=>box.w*Math.abs(dot(box.r,axis))+box.l*Math.abs(dot(box.f,axis))
    if(Math.abs(dx*axis[0]+dz*axis[2])>=span(a)+span(b))return false
  }
  return true
}
const offsets:Candidate[]=[]
for(let i=-24;i<=24;i++)for(let j=-24;j<=24;j++){
  const dx=i*.12,dz=j*.12
  if(Math.hypot(dx,dz)>2.88)continue
  offsets.push({dx,dz,score:Math.hypot(dx,dz)})
}
for(let i=-216;i<=216;i++)for(let j=-216;j<=216;j++){
  const dx=i*.10,dz=j*.10,d=Math.hypot(dx,dz)
  if(d<=2.88||d>21.6)continue
  offsets.push({dx,dz,score:d})
}
offsets.sort((a,b)=>a.score-b.score)
const placed:Slot[]=[]
if(occupied){
  const previous=JSON.parse(readFileSync(occupied,'utf8'))
  assert.equal(previous.geometry,stock.geometry)
  for(const {id,key,p,yaw,entry,exit} of previous.units){
    const e=world.defs.get(id)
    assert(e?.ride&&e.body?.shape==='box','Missing occupied vehicle '+id)
    const r=right(yaw),f=forward(yaw),[width,,length]=e.body.size
    const box=(p:Vec,w:number,l:number)=>({p,r,f,w,l})
    placed.push({key,group:'occupied',body:box(vadd(p,f,-.04),width*.5+.055,length*.5+.075),
      lane:box(vadd(p,f,exit*.85),width*.5+.055,1.65),walk:box(vadd(entry,f,-exit*.56),.337,.94)})
  }
}
const round=(v:number)=>+v.toFixed(5)
const point=(v:Vec)=>v.map(round) as Vec
const rows=[]
// The pedestrian bit also covers large building footprints including the
// original open-air courtyards. Avoid actual paths and steps by their
// named source lines, and ask physics for real headroom at every stall.
function walkways(p:Vec){
  const checks:((x:number,z:number)=>boolean)[]=[]
  for(const [,,width,kind,way] of surface.roads?.meta.roads??[]){
    if(!['footway','steps','path','pedestrian'].includes(kind))continue
    const radius=Math.min(width*.5+.32,2.7)
    for(let i=1;i<way.length;i++){
      const [x,z]=way[i-1],[X,Z]=way[i],u=X-x,v=Z-z,d=u*u+v*v
      if(!d||Math.min(x,X)>p[0]+25||Math.max(x,X)<p[0]-25||Math.min(z,Z)>p[2]+25||Math.max(z,Z)<p[2]-25)continue
      checks.push((a,b)=>{
        const k=Math.max(0,Math.min(1,((a-x)*u+(b-z)*v)/d))
        return Math.hypot(a-x-u*k,b-z-v*k)<radius
      })
    }
  }
  return checks
}
type Correction={distance:number;rise:number;reason:string[];support:string;clearance:number[];material:number[];nearest:number}
type Match=Unit & {bakedP:Vec;pitch:number;entry:Vec;approach:Vec;exit:number;correction:Correction}
function parking(unit:Unit,entity:Entity){
  const policy=unit.origin?.parking
  if(policy?.bearing!=null)unit={...unit,bakedYaw:unit.yaw,yaw:policy.bearing}
  const yaw=unit.yaw,f=forward(yaw),r=right(yaw)
  const ride=entity.ride!,hull=entity.body?.shape==='box'?entity.body.size:undefined
  assert(hull&&ride.frontHub&&ride.rearHub)
  const front=ride.frontHub[2],rear=ride.rearHub[2]
  const nearby=placed.filter(slot=>plane(slot.body.p,unit.p)<35)
  const group=unit.name.split(' · ').at(-1)!
  const same=nearby.filter(slot=>slot.group===group)
  const paths=walkways(unit.p)
  const at=(p:Vec,w:number,l:number):Box=>({p,r,f,w,l})
  const footprint=(p:Vec,anchor:number,half:number)=>at(vadd(p,f,anchor),hull[0]*.5+.055,half)
  const reasons=new Set<string>()
  if(exterior)reasons.add('street-access')
  if(policy?.bay)reasons.add('assigned-bay')
  let chosen:{score:number;slot:Slot;row:Match}|undefined,nearest=Infinity
  for(const {dx,dz,score} of offsets){
    if(policy&&score>policy.range)break
    if(score>Math.min(chosen?.score??Infinity,nearest+1.4))break
    const exact=dx===0&&dz===0
    const mark=(cause:string)=>{if(exact)reasons.add(cause)}
    const seed=vadd(vadd(policy?.bay??unit.p,r,dx),f,dz)
    const x=seed[0],z=seed[2]
    if(surface.isWet(x,z)){mark('protected');continue}
    if(!exact&&paths.some(test=>test(x,z)))continue
    // Keep newly positioned stands off the centres of live campuses' roads.
    const road=(surface.roads?.at(x,z)??0)&63
    if(exterior&&!road){mark('enclosed');continue}
    if(!exact&&road>0&&road<=13)continue
    const body=footprint(seed,-.04,hull[2]*.5+.075)
    if(nearby.some(s=>overlaps(body,s.body)||overlaps(body,s.walk)||overlaps(body,s.lane))){
      mark('aisle');continue
    }
    const levels=surface.levels(x,z).sort((a,b)=>Math.abs(a.y-unit.p[1])-Math.abs(b.y-unit.p[1]))
    if(!levels.length){mark('support');continue}
    for(const level of levels){
      // A visually bare floor in a basement or on a roof can clear a
      // short drive test yet have no access to the road at all.
      if((exterior||policy?.exterior)&&!/^surface[.](land|ground)[.]/.test(level.id)){mark('enclosed');continue}
      if(policy&&Math.abs(unit.p[1]-level.y)>policy.rise){mark('level');continue}
      const start:Vec=[x,level.y,z]
      const {gap,kind}=visibleSurface(start)
      if(gap>.115||gap<-.13){mark('visual');continue}
      if(grass(kind)){mark('meadow');continue}
      h.refresh(start)
      h.ensure(start)
      const fit=fitWheels(h,entity,start,yaw,0,true)
      if(!fit){mark('support');continue}
      const aligned=policy?parkingPose(h,entity,fit.p,yaw):fitWheels(h,entity,fit.p,yaw,fit.pitch)
      if(!aligned){mark('wheels');continue}
      const {p,pitch}=aligned
      if(vehicleClearance(h,entity,p,yaw,pitch)){mark('blocked');continue}
      const tyres=[front,rear].map(d=>{
        const xy=vadd(p,f,-d*Math.cos(pitch))
        xy[1]-=d*Math.sin(pitch)
        return visibleSurface(xy)
      })
      if(tyres.some(t=>grass(t.kind))){mark('meadow');continue}
      const wheelGaps=tyres.map(t=>t.gap)
      const peak=Math.max(...wheelGaps.map(Math.abs))
      if(peak>.092){mark('tyres');continue}
      const rowError=same.length?Math.min(...same.map(s=>Math.abs((s.body.p[0]-body.p[0])*f[0]+(s.body.p[2]-body.p[2])*f[2]))):0
      const gradePenalty=Math.max(0,peak-.04)*9
      const cost=exact?0:score+.16*Math.abs(dz)+gradePenalty+Math.min(1.35,rowError*1.75)
      if(chosen&&cost>=chosen.score)continue
      for(const sign of [1,-1]){
        const lane=footprint(p,sign*.85,1.65)
        if(nearby.some(s=>overlaps(lane,s.body))){mark('exit');continue}
        let clear=true,last=aligned
        for(let k=1;k<=8;k++){
          const position=vadd(p,f,.21*sign*k)
          position[1]=last.p[1]
          const step=fitWheels(h,entity,position,yaw,last.pitch,true)
          if(!step||vehicleClearance(h,entity,step.p,yaw,step.pitch)||visibleGap(step.p)>.16){clear=false;break}
          last=step
        }
        if(!clear){mark('exit');continue}
        for(const side of [1,-1]){
          const stand=vadd(p,r,.756*side)
          const walk=at(vadd(stand,f,sign*.59),.337,.94)
          if(nearby.some(s=>overlaps(walk,s.body))){mark('aisle');continue}
          const approach=vadd(stand,f,sign*1.15)
          const from=footSpace(h,approach)
          if(!from||visibleGap(from)>.13){mark('approach');continue}
          if(exterior){
            // A few apparently open racks are inside sealed building
            // outlines. Require a continuous approach from the street.
            const road=world.space.navigation.outdoor!
            const anchor=road.nearest(from,2.5,{},q=>
              Math.abs(from[1]-q[1])<.28&&world.space.trace(q,from,'walk').status==='clear')
            if(anchor<0){mark('street-access');continue}
          }
          const t=planTransfer(h,{...world.actor,p:from,yaw},'mount',entity.id,entity.id,p,yaw,side,0,hull)
          if(!t||t.side!==side){mark('boarding');continue}
          const near=footSpace(h,vadd(vadd(p,r,.655*side),f,sign*.12))
          if(!near||visibleGap(near)>.13||!planTransfer(h,{...world.actor,p:near,yaw},'mount',entity.id,entity.id,p,yaw,side,0,hull)){
            mark('approach');continue
          }
          nearest=Math.min(nearest,policy?.bay?plane(p,unit.p):score)
          const row={...unit,bakedP:unit.p,p:point(p),pitch:round(pitch),entry:point(from),approach:point(near),exit:sign,
            correction:{distance:round(plane(p,unit.p)),rise:round(p[1]-unit.p[1]),reason:[...reasons],
              support:level.id,material:[kind,...tyres.map(t=>t.kind)],clearance:wheelGaps.map(round),nearest:round(nearest)}}
          chosen={score:cost,slot:{key:unit.key,body,lane,walk,group},row}
          break
        }
        if(chosen?.score===cost)break
      }
    }
  }
  if(!chosen)return null
  placed.push(chosen.slot)
  return chosen.row
}

try{
  // Fit unsupported raised platforms first. Otherwise the closest,
  // grade-matched strip may have already been taken by adjacent racks.
  const priority=(u:Unit)=>Math.abs(surface.height(u.p[0],u.p[2])-u.p[1])>.95?1:0
  for(const item of (stock.units as Unit[]).sort((a,b)=>priority(b)-priority(a))){
    const result=parking(item,world.defs.get('fleet.'+item.asset)!)
    if(!result)console.warn('Missing',item.key,item.name)
    else rows.push(result)
  }
}finally{world.dispose()}
console.log('Fitted',rows.length,'of',stock.units.length,'moved',rows.filter(r=>r.correction.distance>0).length,
  'maximum',Math.max(...rows.map(r=>r.correction.distance)))
assert.equal(rows.length,stock.units.length,'Refusing an incomplete parking manifest')
// Keep pre-existing unit offsets stable when a linked site is added, for
// Agent source links and line-based merges from other authors.
rows.sort((a,b)=>Number(!!a.origin)-Number(!!b.origin)||a.key.localeCompare(b.key))
const {units,...header}=stock
const output=JSON.stringify({...header,fittedContact:atlas.contact.sha256}).slice(0,-1)+',"units":[\n'+rows.map(r=>JSON.stringify(r)).join(',\n')+'\n]}\n'
writeFileSync(out,output,{flag:'wx'})
