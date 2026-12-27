// SPDX-License-Identifier: MIT
// Compare real, reachable, human-sized sweeps on the assembled campus.
// Keep only paths whose starting stance is free, with a floor below, that
// crossed the rendered obstacle before the missing contact was restored.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {Vector3} from 'three'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor} from '../../src/content/surface'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {Ground,rot,type Box,type P,type Trim} from '../src/ground'
import {campusContacts} from '../src/campusContacts'
import R from '@dimforge/rapier3d-compat'

await ready()
const out=process.env.OUTPUT||'local/v15'
const def=compile(loadSources('campus'),'campus'),w=new World(def)
const boxes:Box[]=[]
for(const e of def.entities){
  const b=e.body
  if(b?.mode==='fixed'&&b.shape==='box')boxes.push([e.id,...e.p,...b.size,b.rotation??e.yaw??0])
}
const web=(name:string)=>JSON.parse(readFileSync('local/v15/web/'+name+'.json','utf8'))
const data=surfaceFor(def)!,deck=web('apron'),trim:Trim=web('clearance')
const before=new Ground(data,boxes,deck,false,{...trim,structures:undefined,crowns:undefined})
const g=new Ground(data,boxes,deck,false,trim)
campusContacts(w,g)
const shape=new R.Capsule(.416,.235)
const signatures=new Set<string>()
const rows:{id:string,at:P,dir:P,old:number,now:number,hit:string,free:boolean,deepest:number,gap:number,side:number,back:number}[]=[]
const tested=new Set<string>()
const skip=new Set<string>()
const down={x:0,y:-1,z:0}
let area=''
function probe(id:string,q:P,d:P){
 const cell=Math.floor(q.x/19)+':'+Math.floor(q.z/19)
 if(cell!==area){g.focus([q]);before.focus([q]);area=cell}
 const at={x:q.x-d.x*.84,y:q.y+.22,z:q.z-d.z*.84}
 const floor=g.world.castRayAndGetNormal(new R.Ray(at,down),1.77,false)
 if(!floor||floor.normal.y<.85)return
 at.y-=floor.timeOfImpact
 if(q.y-at.y<.26||!g.safe(at,1.58)||!before.safe(at,1.58))return
 const hash=[id,Math.round(at.x*2),Math.round(at.z*2),Math.round(d.x*2),Math.round(d.z*2)].join()
 if(signatures.has(hash))return
 signatures.add(hash)
 const from={...at,y:at.y+.919}
 const cast=(a:Ground)=>a.world.castShape(from,rot(0),d,shape,.004,1.125,false)
 const original=cast(before)
 if(original&&original.time_of_impact<.885)return
 const hit=cast(g)
 if(!hit||hit.time_of_impact>=.827)return
 const name=g.names.get(hit.collider.handle)!
 if(name!==id)return
 const walk=(a:Ground)=>{
   const p={...at}
   let gap=Infinity,deepest=0
   for(let i=0;i<45;i++){
     a.slide(p,d.x*.024,d.z*.024,1.57,true)
     gap=Math.min(gap,Math.hypot(p.x-q.x,p.z-q.z))
     if(a===g){
       const pos={...p,y:p.y+.919}
       const c=hit.collider.contactShape(shape,pos,rot(0),.001)
       if(c)deepest=Math.max(deepest,-c.distance)
     }
   }
   return {p,along:(p.x-at.x)*d.x+(p.z-at.z)*d.z,deepest,gap,side:Math.abs((p.x-at.x)*d.z-(p.z-at.z)*d.x)}
 }
 const left=walk(before),right=walk(g)
 if(left.along<.88)return
 const home={...right.p}
 for(let i=0;i<26;i++)g.slide(home,-.024*d.x,-.024*d.z,1.57,true)
 const back=(right.p.x-home.x)*d.x+(right.p.z-home.z)*d.z
 rows.push({id,at,dir:d,old:left.along,now:right.along,hit:name,free:back>=Math.min(.24,right.along-.025),deepest:right.deepest,gap:right.gap,side:right.side,back})
 tested.add(id)
}
for(const [id,tris] of Object.entries(trim.structures!)){
 const key='prop.'+id
 for(const tri of tris){
   const v=(k:number)=>new Vector3().fromArray(tri,k)
   const a=v(0),b=v(3),c=v(6),normal=b.clone().sub(a).cross(c.clone().sub(a))
   if(normal.lengthSq()<.00004)continue
   normal.normalize()
   if(Math.abs(normal.y)>.25)continue
   const p=a.add(b).add(c).divideScalar(3),d=normal.setY(0).normalize()
   probe(key,p,{x:d.x,y:0,z:d.z})
   probe(key,p,{x:-d.x,y:0,z:-d.z})
 }
 if(!tested.has(key))skip.add(key)
}
for(const e of def.entities){
 const b=e.body
 if(!b||e.ride||!(b.shape==='lathe'||b.shape==='box'&&b.mode!=='fixed'&&Math.min(...b.size)>.21))continue
 const [x,y,z]=e.p
 for(let k=0;k<8;k++){
   const t=k*Math.PI/4
   probe(e.id,{x,y:b.shape==='lathe'?y+.42:y+.12,z},{x:Math.sin(t),y:0,z:Math.cos(t)})
 }
}
// A round chair leg can be sidestepped. Reject crossing the actual
// patch, interpenetration or failing to retrace the available approach.
// Two adjacent cases can have less than 24 cm of clear space between
// them; a safe retreat to the start must still be possible.
const faults=rows.filter(r=>r.deepest>.002||r.gap<.211||r.now>.84&&r.side<.225||!r.free)
const summary={attempts:signatures.size,crossedBefore:rows.length,objects:tested.size,passed:rows.length-faults.length,failed:faults.length}
mkdirSync(out,{recursive:true})
writeFileSync(join(out,'contact-sweeps.json'),JSON.stringify({summary,rows,notIsolated:[...skip],faults}))
console.log(summary)
g.world.free();before.world.free();w.dispose()
assert(rows.length>25,'Not enough unobstructed approaches')
assert.equal(faults.length,0)
