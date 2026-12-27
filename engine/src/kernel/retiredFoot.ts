// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {Vec} from '../content/schema'
import type {SurfaceData} from '../content/surface'
import {dingyingSide} from '../content/dingyingKerb'
import {priorSide} from './entryUpgrade'
import {rot,xyz,yawQ,zero} from './math'
import {RADIUS} from './protocol'
import type {World} from './world'

type Side={id:string;face:Float32Array;rise:number;legacy:boolean;x:number;z:number;dx:number;dz:number}
const bySurface=new WeakMap<SurfaceData,Map<number,Side[]>>()
const skin=.013

// Index only the retired paving triangles, once at restore time. A long
// chord can reach another tile, and its end can still touch a round foot.
// No retired wall or rigid body ever enters the active collision stream.
function catalogue(s:SurfaceData){
  const entries=s.layers!.relief!.entries!,index=new Map<number,Side[]>()
  const tile=s.shape.tile,r=2*RADIUS
  function edge(id:string,face:Float32Array,legacy=false){
    // Original cm coordinates had two vertices at the same XZ. Bound
    // the maximum drop by that vertical edge, not the road's long slope.
    for(let a=0;a<9;a+=3){
      const b=(a+3)%9,c=(a+6)%9
      if(face[a]!==face[b]||face[a+2]!==face[b+2])continue
      const rise=Math.abs(face[a+1]-face[b+1])
      if(!rise)return
      const x=face[a],z=face[a+2],u=face[c],v=face[c+2]
      if(x===u&&z===v)return
      const side={id,face,rise,legacy,x,z,dx:u-x,dz:v-z}
      for(let i=Math.floor((Math.min(x,u)-r)/tile);i<=Math.floor((Math.max(x,u)+r)/tile);i++)
        for(let j=Math.floor((Math.min(z,v)-r)/tile);j<=Math.floor((Math.max(z,v)+r)/tile);j++){
          const key=s.cell(i*tile,j*tile)
          let group=index.get(key)
          if(!group)index.set(key,group=[])
          group.push(side)
        }
      return
    }
  }
  // The original single-face Dingying archive predates span records.
  const old=entries.retiredWalls?.get(dingyingSide)
  if(old)edge(old.key,s.triangles(old),true)
  for(const {row,drop} of entries.retiredSides?.values()??[]){
    if(row.kind!=='wall-ground'||row.support||row.layer)continue
    const tape=s.triangles(row,true)
    for(const [first,n] of drop)for(let i=first;i<first+n;i++)edge(row.key,tape.subarray(9*i,9*i+9))
  }
  bySurface.set(s,index)
  return index
}

export function retiredAt(s:SurfaceData,x:number,z:number){
  const groups=bySurface.get(s)??catalogue(s)
  if(!groups.size)return
  const sides=groups.get(s.cell(x,z))
  // A retained step beside the strip may support an adjoining foot.
  // Check for that exact stationary contact within one shoe diameter.
  // Any actual descent still requires the *original* toe intersection.
  const near=sides?.filter(side=>{
    const u=x-side.x,v=z-side.z,{dx,dz}=side
    const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz)))
    return Math.hypot(u-t*dx,v-t*dz)<=(side.legacy?RADIUS+skin:2*RADIUS)
  })
  if(near?.length)return near
}

// At a grazing edge the contact normal can be nearly horizontal. Two
// strips can also intersect a single toe. Test each original face against
// the saved sphere, including its actual controller skin. Never accept
// a side merely because it belongs to the same page or crosses this XZ.
function retiredContact(sides:Side[],[x,y,z]:Vec,drop:number){
  for(const {face,rise,legacy} of sides){
    if(legacy){
      if(drop>rise+skin)continue
      const d=priorSide(face,[x,y+2*RADIUS,z])
      if(d!==undefined&&Math.abs(RADIUS-d+skin)<=.012)return true
      continue
    }
    const mesh=new R.TriMesh(face,new Uint32Array([0,1,2])),identity=rot(yawQ(0))
    const toe=mesh.contactShape(xyz(zero()),identity,new R.Ball(RADIUS),xyz([x,y+RADIUS,z]),identity,skin)
    if(!toe||toe.normal1.y<=0||toe.point1.y<y-skin)continue
    // A projected seam need not start on the old grid. If the measured
    // drop exceeds its own vertical edge, require the original sphere
    // to be tangent to the stamped triangle, not buried in it.
    if(drop<=rise+skin||Math.abs(toe.distance)<=skin)return true
  }
  return false
}

const steps='19979aec2c9156b0ce36dc73aca8dc8df4dea0b86f96cfb3fcbc1cc5c3878408'
const east='3671a47271171280e4fd5d94239121189ff5cd1061a128f9193b2b73d2ed6667'

export function pavingFoot(w:World,s:SurfaceData,q:Vec,grade:number,held:string[],sides:Side[]):Vec|undefined{
  const [x,y,z]=q,p=w.physics,ignore=['player',...held],base:Vec=[x,grade,z],top=grade+3*RADIUS
  p.ensure(q)
  const hit=p.cast([x,top,z],base,RADIUS,ignore,true)
  if(!hit||p.standBlocker(q,ignore)||p.waterAt(q))return
  const at:Vec=[x,top-hit.distance-RADIUS+skin,z],drop=y-at[1]
  const row=s.pages.get(s.cell(x,z))?.find(r=>r.key===hit.id)
  const stamp=s.layers?.source(hit.id)?.sha256
  const ramp=row?.layer==='eastapproach'&&stamp===east&&
    (row.kind==='eastapproach-walk'||row.kind==='eastapproach-wall')&&
    sides.some(r=>r.id==='surface.wall-ground.19.14')
  const stair=row?.layer==='architecture'&&stamp===steps&&
    (row.kind==='architecture-steps-way-865860588-0'||row.kind==='architecture-steps-way-865860590-0')
  const wall=row&&sides.some(r=>r.id===row.key&&!r.legacy)
  // The retained half of the page, a neighbouring original stair or
  // the east approach can already carry the round sole. Recasting onto
  // the centre ray alone would move an unchanged foot inside this face.
  if(row&&(stair||wall||ramp)){
    const bearing=p.support(q,.32,.52,ignore)
    if(!bearing||Math.abs(y-bearing.y)>RADIUS)return
    const toe=priorSide(s.triangles(row),[x,y+2*RADIUS,z])
    if(toe!==undefined&&Math.abs(drop)<=.01&&Math.abs(RADIUS-toe+skin)<=.01)return [...q]
    // The only surviving non-ground landing below an old seam is the
    // signed east approach. Require its exact live deck at the toe.
    if(!ramp||at[1]<grade||at[1]-grade>RADIUS)return
    const floor=p.support(at,.32,.52,ignore)
    if(!floor||Math.abs(at[1]-floor.y)>RADIUS||
       !(floor.id.startsWith('surface.ground.')||floor.id.startsWith('surface.eastapproach-walk.')))return
  }else{
    const bed=p.support(base,.06,.09,ignore)
    if(!bed||Math.abs(bed.y-grade)>.001)return
    if(!(bed.id.startsWith('surface.ground.')&&hit.id.startsWith('surface.ground.')||
      bed.id===hit.id&&row?.kind==='land'&&!row.layer&&sides.some(r=>r.id==='surface.wall-ground.-38.-14')))return
  }
  if(drop<=.004||!retiredContact(sides,q,drop)||p.waterAt(at)||
     p.standBlocker(at,ignore)||p.traceWalk(q,at,ignore))return
  return at
}
