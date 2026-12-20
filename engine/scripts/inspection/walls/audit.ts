// SPDX-License-Identifier: MIT
// Offline, disposable worlds. Load the complete inspected area only here,
// never in a recording or an active player simulation.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import type {Vec,WorldDef} from '../../../src/content/schema'
import {World} from '../../../src/kernel/world'
import {HEIGHT,RADIUS} from '../../../src/kernel/protocol'
import {ready} from '../../../src/kernel/physics'
import {Rays,type Observation} from '../../qa/support-pages'
import {Section} from '../../qa/support-section'
import {config} from '../../qa/support-tracks'

type XY=[number,number]
type Floor=[string|null,number,XY[],XY[][]]
type Barrier=[string|null,number,number,number,number,number,number,number]
type Placement={angle:number;scale:number;translation:Vec}
export type Panel={obj:number;node:string;family:string;mesh:number;a:XY;b:XY;thickness:number;
  bottom:number;top:number;color:string;faces:number[][]}
export type Site={id:string;panels:Panel[];counts:Record<string,number>;files:Record<string,string>;
  nav:{placement:Placement;floors:Floor[];walls:Barrier[]}}
type Face={source:string;vertices:number[];error:number}
export type Probe={station:number;side:number;y:number;floor:number;name:string|null;
  from:Vec;to:Vec;support:string;land?:number;barrier?:number}
export type Result={id:string;site:string;panel:Panel;stage:string;visual:Face[];clear:Probe[];stats:Record<string,number>}
const datum=6.13
const count=(table:Record<string,number>,key:string)=>table[key]=(table[key]??0)+1
const key=(x:number,z:number)=>Math.floor(x*20)*1e6+Math.floor(z*20)
const tol=.005
export class SceneMatch extends Section{
  private near=new Map<number,number[][]>()
  readonly matches=new Map<number[],Face[]>()
  constructor(panels:Panel[]){
    super([])
    for(const panel of panels)for(const face of panel.faces){
      this.matches.set(face,[])
      for(const x of new Set([face[3]-tol,face[3]+tol]))
        for(const z of new Set([face[5]-tol,face[5]+tol])){
          const id=key(x,z),bucket=this.near.get(id)??[]
          if(!bucket.includes(face))bucket.push(face)
          this.near.set(id,bucket)
        }
    }
  }
  override project(x:number,y:number,z:number,bx:number,by:number,bz:number,cx:number,cy:number,cz:number,source:()=>string){
    const bucket=this.near.get(key(x,z))
    if(!bucket)return
    const vertices=[x,y,z,bx,by,bz,cx,cy,cz]
    for(const row of bucket){
      const error=Math.max(...vertices.map((v,i)=>Math.abs(v-row[i+3])))
      if(error<=tol)this.matches.get(row)!.push({vertices,source:source(),error})
    }
  }
  unique(row:Panel){
    return row.faces.flatMap(face=>{
      const found=this.matches.get(face)!
      return found.length===1?found:[]
    })
  }
}

export function role(p:Panel){
  // Exclude short returns, fitted equipment, signage, glazing and panels
  // with ambiguous names even when they happen to be opaque in this export.
  if(/门|闸|活动|遮阳|玻璃|窗|幕墙|柜|屏幕|餐|架|位|设备|招牌|灯箱|百叶|栏|格栅|展板|陈设|标识|TXT_|door|glass/i.test(p.node))return false
  return /结构|梯|墙|室内|立面|围护|廊|庭|卫生间|厕所|东厕|外墙/.test(p.node)&&
    p.top-p.bottom>=2.5&&p.thickness>=.07&&p.thickness<=.50
}

export function inside([x,z]:XY,ring:XY[]){
  let yes=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))yes=!yes
  }
  return yes
}

export function local([x,z]:XY,p:Placement):XY{
  const a=x-p.translation[0],b=-z-p.translation[1],c=Math.cos(p.angle),s=Math.sin(p.angle)
  return [(a*c+b*s)/p.scale,(b*c-a*s)/p.scale]
}
// Keep a source-layout witness independently of the runtime sweep. Distances
// are measured to the original centrelines. The circumscribed radius bounds
// even the enlarged square ends built by the importer. Physics has the final say.
export function barriers([x,y]:XY,vertical:number,s:Site){
  const {placement:{scale},walls}=s.nav
  return walls.flatMap(([name,a,b,c,d,low,high,r],index)=>{
    if(vertical<low||vertical>high)return []
    const u=c-a,v=d-b
    const f=Math.min(1,Math.max(0,((x-a)*u+(y-b)*v)/(u*u+v*v||1)))
    const distance=Math.hypot(x-a-u*f,y-b-v*f)*scale
    const radius=(r??0)*scale
    return [{index,name,distance,gap:distance-RADIUS-Math.hypot(radius,Math.min(radius,.055))}]
  }).sort((a,b)=>a.gap-b.gap)
}

export function plane(p:Panel){
  const dx=p.b[0]-p.a[0],dz=p.b[1]-p.a[1],length=Math.hypot(dx,dz)
  const u=dx/length,v=dz/length
  const point=(s:number,d:number):XY=>[p.a[0]+u*s-v*d,p.a[1]+v*s+u*d]
  const coords=([x,,z]:Vec):XY=>[(x-p.a[0])*u+(z-p.a[1])*v,(z-p.a[1])*u-(x-p.a[0])*v]
  return {point,coords,length}
}
function probe(w:World,s:Site,p:Panel,result:Result){
  const {stats,clear}=result,{placement,floors}=s.nav
  const h=w.physics,{point,length}=plane(p),elevation=placement.translation[2]-datum
  const layers=floors.map((f,i)=>({i,f,y:f[1]+elevation})).filter(({y})=>y>=p.bottom-.16&&y<=p.top-HEIGHT)
  if(!layers.length)return 'no-floor-height'
  const margin=RADIUS+.15,half=Math.ceil((length/2-margin)/.52)
  const distance=.69+p.thickness/2
  for(let i=-half;i<=half;i++)for(const side of [-1,1]){
    const station=length/2+(length/2-margin)*i/half
    const [x,z]=point(station,side*distance),[x1,z1]=point(station,-side*distance)
    const q=local([x,z],placement)
    for(const {i:floor,f:[name,,ring,holes],y} of layers){
      if(!inside(q,ring)||holes.some(h=>inside(q,h)))continue
      const ground=h.support([x,y,z],.08,.10)
      if(!ground||Math.abs(ground.y-y)>.055){count(stats,'support');continue}
      const from:Vec=[x,ground.y+.012,z],to:Vec=[x1,ground.y+.012,z1]
      if(h.standBlocker(from,['player'])){count(stats,'start');continue}
      if(h.traceWalk(from,to,['player'])){count(stats,'blocked');continue}
      if(h.standBlocker(to,['player'])){count(stats,'end');continue}
      const land=h.support(to,.12,8)?.y
      const nearest=barriers(local(point(station,0),placement),y-elevation+HEIGHT/2,s)[0]
      const barrier=nearest?.gap<=0?nearest.index:undefined
      clear.push({station,side,y,floor,name,from,to,support:ground.id,land,barrier})
    }
  }
  if(clear.length)return 'candidate'
  return stats.blocked?'blocked':stats.start||stats.end?'no-clear-stance':stats.support?'no-physical-floor':'outside-floor'
}
export function inspect(def:WorldDef,input:{sites:Site[];source:string}){
  if(!def.atlas||def.atlas.source!==input.source)throw Error('Different upstream versions')
  const panels=input.sites.flatMap(s=>s.panels.filter(role))
  const matcher=new SceneMatch(panels)
  const taps=new Map<string,Observation>()
  for(const p of panels)for(const [,,,x,y,z] of p.faces){
    const k=Math.floor(x/2)+'/'+Math.floor(z/2)
    if(!taps.has(k))taps.set(k,{p:[x,y,z],tick:0,part:'feet',faces:[]})
  }
  const pages=new Rays(def,[...taps.values()],false,undefined,matcher).read()
  console.log('volume',pages.pages,pages.triangles)
  const results:Result[]=[]
  for(const site of input.sites){
    const w=new World(def),stats:Record<string,number>={}
    try{
      for(const p of site.panels){
        const {length,point}=plane(p),n=Math.ceil(length/8)
        for(let i=0;i<=n;i++){
          const [x,z]=point(length*i/n,0)
          w.physics.ensure([x,p.bottom,z])
        }
      }
      w.physics.step(()=>{})
      for(const p of site.panels){
        const id=site.id+'/'+p.obj+'/'+p.faces[0][0]
        const visual=role(p)?matcher.unique(p):[]
        const result:Result={id,site:site.id,panel:p,stage:'',visual,clear:[],stats:{}}
        const [cx,cz]=plane(p).point(plane(p).length/2,0)
        const active=w.doors.some(d=>Math.hypot(d.p[0]-cx,d.p[2]-cz)<plane(p).length/2+3)
        result.stage=!role(p)?'role':visual.length!==4?'unmatched':active?'active-door':probe(w,site,p,result)
        count(stats,result.stage)
        results.push(result)
      }
    }finally{w.dispose()}
    console.log(site.id,stats)
  }
  return results
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  await ready()
  process.env.QA_OUT??='local/inspection/walls'
  const {def,out}=config(),src=JSON.parse(readFileSync(resolve(out,'source.json'),'utf8'))
  const rows=inspect(def,src)
  writeFileSync(resolve(out,'audit.json'),JSON.stringify({version:def.version,source:src.source,rows})+'\n')
}
