// SPDX-License-Identifier: MIT
// A smooth 2 m terrain triangle can cross a sharp outer edge of a street.
// Follow the original paving on the DRY side without flattening its bank.
import assert from 'node:assert/strict'
import type {WorldDef} from '../../../src/content/schema'
import {Rays,provenance,type Observation} from '../../qa/support-pages'
import type {SurfaceData} from '../../../src/content/surface'
import type {RoadbedSpec} from '../../../src/content/roadbed'
import {RoadRefinement,divisions as n} from '../../../src/content/roadRefinement'
import type {WaterField} from '../../../src/content/water'
import {shoreline,quays} from './dry'
import {verges as blockedVerges} from './verges'
import {profile,avenue,approach,pavement,path,sidewalk,single,type survey,type tags,type Stamp} from './source'

// Reviewed OSM spans, not XY masks. A span is eligible for remeasurement,
// never a command to move a vertex. The source evidence still decides.
// [minimum and maximum signed offset, max original slope, seed threshold,
// search radius] in metres. Bridges and area ownership are checked separately.
const bands={
  r69:[-.35,.25,.4,.04,2.5],road:[0,2.5,.4,.15,2.5],foot:[-.21,.6,.4,.065,2.5],
  gate:[0,2.5,.4,.04,2.5],walk:[-.36,.35,.55,.11,4],curb:[-.23,.5,.4,.11,4]
} as const
const spans:[id:string,start:number,end:number,mode:keyof typeof bands][]=[
  ['852603769.0',0,1,'r69'],['693294862.0',0,1,'r69'],
  ['1052608578.0',0,2,'road'],['986109450.0',2,4,'road'],
  ['613986272.0',6,11,'road'],['852603772.0',0,2,'road'],
  ['857432458.0',3,11,'foot'],['693376765.0',13,15,'foot']
]
type Row={id:string;key:number;x:number;z:number;colour:number;address:Stamp;target:number;before:number;offset:number}

export function aprons(def:WorldDef,s:SurfaceData,fitted:Int16Array,spec:RoadbedSpec,water:WaterField,
  source:ReturnType<typeof survey>,info:ReturnType<typeof tags>,verges=false){
  const {shape:h,cols:c}=s,step=h.step/n,width=(c-1)*n+1,roads=s.roads!
  const outside=shoreline(water.bodies,quays(s)),dryWater=shoreline(water.bodies)
  const dry=new Map<number,boolean>(),blocked=new Set<number>()
  function safeCell(k:number){
    if(dry.has(k))return dry.get(k)
    const i=k%c,j=(k/c)|0,x=h.x+i*h.step,z=h.z+j*h.step
    let ok=!s.omitted(j*(c-1)+i)&&s.inBounds(x,z,h.step)
    for(let u=0;ok&&u<=n;u++)for(let v=0;ok&&v<=n;v++){
      const a=x+u*step,b=z+v*step
      if(roads.bridge(a,b)||roads.nearDeck(a,b)||
        s.levels(a,b).some(l=>!l.id.startsWith('surface.ground.')&&!l.id.startsWith('surface.quay.')))ok=false
    }
    dry.set(k,ok)
    return ok
  }
  function safe(u:number,v:number){
    const k=Math.floor(u/n)+Math.floor(v/n)*c
    const x=h.x+u*step,z=h.z+v*step
    const coarse=!(u%n||v%n),radius=coarse?h.step:step
    if(s.isWet(x,z)||!outside(x,z,step)||coarse&&!dryWater(x,z,radius))return false
    if(water.floor)for(const [a,b] of [[0,0],[0,1],[0,-1],[1,0],[-1,0],[-1,1],[1,-1]]){
      const px=x+radius*a,pz=z+radius*b
      if(Math.abs(s.height(px,pz)-s.height(px,pz,water.floor))>.00001)return false
    }
    return safeCell(k)&&(u%n||safeCell(k-1))&&(v%n||safeCell(k-c))&&(u%n||v%n||safeCell(k-c-1))
  }
  const reviewed=spans.slice()
  if(source.gate)reviewed.push(['914308010.0',3,4,'gate'])
  if(verges)reviewed.push(
    ['188246622.0',6,7,'curb'],['865860597.0',0,1,'curb'],
    ['865561499.0',0,1,'curb'],['693383724.0',2,3,'curb'],
    ['858352692.0',21,23,'curb'],['854103390.0',0,1,'curb'],
    ['613986241.0',0,1,'walk'],['693376765.0',7,8,'walk'],
    ['693376765.0',16,17,'walk'],['1062376769.0',1,2,'curb'])
  const measurements=new Map<number,Row>(),corners=new Set<number>()
  for(const [id,start,end,mode] of reviewed){
    assert.ok(single(info.get(id)))
    const [minGap,maxGap,maxSlope,trigger,influence]=bands[mode]
    const verge=mode==='curb'||mode==='walk'
    const allowed=mode==='gate'?[avenue]:mode==='foot'||mode==='walk'?[path]:
      mode==='r69'?[approach,sidewalk,pavement]:[approach,sidewalk]
    const way=roads.meta.roads.find(w=>w[0]===id)!,line=way[4].slice(start,end+1)
    let radius=way[2]/2+1.01
    if(mode==='gate'){
      const strip=source.src.filter(s=>s.colour===avenue)
      assert.equal(strip.length,14)
      const [left,right]=strip[0].p
      assert.equal(strip[0].sourceFace,144609)
      assert.equal(strip.at(-1)!.sourceFace,152462)
      const x=(left[0]+right[0])/2,z=(left[2]+right[2])/2
      // The authored apron continues from the OSM endpoint to the plaza.
      line.push([x,z])
      radius=Math.hypot(right[0]-left[0],right[2]-left[2])/2+1
    }
    const xs=line.map(p=>p[0]),zs=line.map(p=>p[1])
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs)
    const zone={x:(minX+maxX)/2,z:(minZ+maxZ)/2,r:Math.max(maxX-minX,maxZ-minZ)/2+radius+2}
    const mesh=profile(source,zone,spec.render)
    if(mode==='r69')assert.ok(mesh.proof.matched>0)
    if(mode==='gate')assert.equal(mesh.proof.matched,14)
    const found:Row[]=[],seen=new Set<number>()
    for(let m=1;m<line.length;m++){
      const [a,b]=line[m-1],[d,e]=line[m],dx=d-a,dz=e-b,l2=dx*dx+dz*dz
      for(let u=Math.ceil((Math.min(a,d)-radius-h.x)/step);u*step<=Math.max(a,d)+radius-h.x;u++)
      for(let v=Math.ceil((Math.min(b,e)-radius-h.z)/step);v*step<=Math.max(b,e)+radius-h.z;v++){
        const key=u+width*v
        if(seen.has(key))continue
        const x=h.x+step*u,z=h.z+step*v,t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/l2))
        if(Math.hypot(x-a-t*dx,z-b-t*dz)>radius)continue
        seen.add(key)
        const faces=mesh.column(x,z),hit=faces[0]
        if(!hit||hit.slope>maxSlope||!allowed.includes(hit.colour))continue
        if(faces.some(f=>f.kind===5&&Math.abs(f.top-hit.top)>(mode==='gate' ? .26 : .22)))continue
        const before=s.height(x,z,fitted),target=hit.top,gap=target-before
        if(gap<minGap||minGap===0&&gap===0||gap>maxGap)continue
        if(!safe(u,v)){blocked.add(key);continue}
        found.push({id,key,x,z,colour:hit.colour,address:hit.stamp,target,before,offset:0})
      }
    }
    const seeds=found.filter(q=>Math.abs(q.target-q.before)>trigger)
    for(const p of found){
      if(!seeds.some(q=>(q.x-p.x)**2+(q.z-p.z)**2<=influence*influence+.01))continue
      const other=measurements.get(p.key)
      assert.ok(!other||Math.abs(other.target-p.target)<.001)
      if(!other){
        measurements.set(p.key,p)
        if(verge)corners.add(p.key)
      }
    }
  }
  const protection=verges?blockedVerges(def,s,[...measurements.values()].filter(p=>corners.has(p.key))):undefined
  const rejects=protection?.rejected??new Map<number,string>()
  for(const key of rejects.keys())measurements.delete(key)
  const proof=[...measurements.values()].sort((a,b)=>a.key-b.key)
  for(const row of proof){
    const i=(row.key%width)/n,j=Math.floor(row.key/width)/n
    if(corners.has(row.key)||!Number.isInteger(i)||!Number.isInteger(j))continue
    const k=i+j*c,cm=Math.round(row.target*100)
    if(!outside(row.x,row.z,h.step))continue
    if(Math.abs(source.under.readFloatLE(4*k)-6.13-s.grid[k]*.01)>.0051)continue
    if([k-c-1,k-c,k-c+1,k-1,k,k+1,k+c-1,k+c,k+c+1].some(q=>s.wet[q>>3]&(1<<(q&7))))continue
    if(fitted[k]!==s.grid[k]||Math.abs(cm-fitted[k])<2||Math.abs(cm-fitted[k])>40)continue
    fitted[k]=cm;spec.grid.push([k,s.grid[k],cm])
  }
  spec.grid.sort((a,b)=>a[0]-b[0])
  const base=new Map<number,number>()
  function level(k:number){
    let value=base.get(k)
    if(value===undefined){
      value=100*s.height(h.x+(k%width)*step,h.z+Math.floor(k/width)*step,fitted)
      base.set(k,value)
    }
    return value
  }
  const edges=[1,-1,width,-width,width-1,1-width]
  for(const row of proof){
    if(corners.has(row.key)||row.key%width%n||Math.floor(row.key/width)%n)row.offset=Math.round(100*row.target-level(row.key))
  }
  // Preserve the steep cross-section only where the visible outer edge
  // drops as well. Retain the source face of each measured lower neighbour.
  const outer=new Map<number,Observation>()
  for(const row of proof)if(row.offset>0)for(const edge of edges){
    const key=row.key+edge
    if(measurements.has(key)||outer.has(key)||row.target*100-level(key)<22)continue
    outer.set(key,{p:[h.x+(key%width)*step,level(key)*.01,h.z+Math.floor(key/width)*step],
      tick:0,air:false,part:'feet',faces:[]})
  }
  new Rays(def,[...outer.values()],false).read()
  const rim=new Map<number,{y:number;source:string}>()
  for(const [key,q] of outer){
    const below=q.faces.filter(f=>f.kind===4||f.kind===0&&[0xb3ab92,sidewalk].includes(f.rgb)).at(-1)
    if(!below||Math.abs(below.y-q.p[1])>2)continue
    rim.set(key,{y:below.y,source:provenance(def.atlas!.pages[below.page],below)})
  }
  // Keep the true downhill side. Limit the deviation at the last road
  // sample instead of dragging the outer slope or a water vertex upwards.
  for(let pass=0;pass<40;pass++){
    let changed=false
    for(const row of proof){
      const k=row.key,original=level(k),sign=Math.sign(row.offset)
      if(!sign)continue
      // An observed road edge over a steep cut can be a metre above
      // the interpolated bank. Retain the authored edge itself, rather
      // than letting a slope limiter erase it from the inside out.
      if(sign>0&&(row.target-row.before>.35||corners.has(k)&&row.colour===sidewalk&&row.target-row.before>.15)&&[sidewalk,approach].includes(row.colour))continue
      for(const edge of edges){
        const q=k+edge,neighbour=level(q),change=measurements.get(q)?.offset??0
        const length=step*(Math.abs(edge)===width-1?Math.SQRT2:1)
        const rise=sign*(original-neighbour)
        const bank=rim.get(q)
        const surveyed=sign>0&&bank?100*(row.target-bank.y)+8:0
        const limit=Math.max(length*51,rise*1.22+length*9,surveyed)
        const value=Math.max(0,Math.floor(limit-rise+sign*change+1e-6))
        if(value<Math.abs(row.offset)){row.offset=sign*value;changed=true}
      }
    }
    if(!changed)break
  }
  const values=new Map(proof.map(p=>[p.key,p.offset]))
  // A street vertex can be dry while a corner of its old 2 m fan reaches
  // a quay. Quantize that one displacement to a multiple of n and cancel
  // its interpolated influence exactly at every other fine sample.
  const compensated=[]
  for(const row of proof){
    const dryCorner=corners.has(row.key)
    if(row.key%width%n||Math.floor(row.key/width)%n||!dryCorner&&(outside(row.x,row.z,h.step)||row.colour!==path))continue
    const k=(row.key%width)/n+Math.floor(row.key/width)/n*c
    if(dryCorner)values.delete(row.key)
    if(fitted[k]!==s.grid[k]||!dryCorner&&Math.abs(row.target-row.before)>.2||
      [k-c-1,k-c,k-c+1,k-1,k,k+1,k+c-1,k+c,k+c+1].some(q=>s.wet[q>>3]&(1<<(q&7))))continue
    const cm=n*Math.round((dryCorner?row.offset:row.target*100-fitted[k])/n)
    if(!cm)continue
    fitted[k]+=cm;spec.grid.push([k,s.grid[k],fitted[k]])
    compensated.push({key:row.key,k,cm})
    for(let i=1-n;i<n;i++)for(let j=1-n;j<n;j++){
      const d=Math.max(Math.abs(i),Math.abs(j),Math.abs(i+j))
      if(!d||d>=n)continue
      const q=row.key+i+j*width
      values.set(q,(values.get(q)??0)-(cm/n)*(n-d))
    }
  }
  spec.grid.sort((a,b)=>a[0]-b[0])
  spec.refine=[...values].filter(([,delta])=>delta).sort((a,b)=>a[0]-b[0])
  const mesh=new RoadRefinement(s,spec.refine)
  function height(x:number,z:number){
    const i=(x-h.x)/h.step,j=(z-h.z)/h.step
    return s.height(x,z,fitted)+.01*mesh.offset((i|0)+(j|0)*c,i%1,j%1)
  }
  const summary=[...new Set(reviewed.map(([id])=>id))].map(id=>{
    const rows=proof.filter(row=>row.id===id)
    const peak=(a:number[])=>Math.max(0,...a.map(v=>Math.abs(v)))
    const errors=rows.map(r=>height(r.x,r.z)-r.target)
    return {id,count:rows.length,refined:rows.filter(r=>r.offset).length,
      before:peak(rows.map(r=>r.before-r.target)),after:peak(errors),large:errors.filter(v=>Math.abs(v)>.18).length}
  })
  return {height,proof,summary,compensated,entrances:protection?.entrances,rejects:verges?[...rejects]:undefined,rim:[...rim],excluded:blocked.size}
}
