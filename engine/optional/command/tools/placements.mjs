// SPDX-License-Identifier: MIT
import {layout} from '../src/campusLayout.js'
import {linePoints,gates} from '../src/breakthrough.js'
import {campusRoutes} from '../src/campusRoute.js'
import {confirmWidth} from './surface.mjs'

// Resolve only quantization bottlenecks on an existing road between major
// components. A wave costs one per ambiguous cell, zero on full-width roads.
// Refuse water, steps, footways, solids, and widths below the 1.50 m class.
// No contact vertex, blocked/driveable bit, or terrain height ever changes.
function connect(start,goal,plan,P,D,wet){
 const {w,n,track,cost,H,x0,z0}=D,prev=new Int32Array(n)
 let wave=[start],later=[]
 prev[start]=-1
 for(let depth=0;depth<=64&&wave.length;depth++){
  for(let head=0;head<wave.length;head++){
   const p=wave[head]
   if(track[p]>=165&&plan.connected(p,goal)){
    const fixed=[]
    for(let k=p;k>=0;k=prev[k]-1)if(track[k]<165){
     track[k]=165;fixed.push([x0+k%w,z0+Math.floor(k/w)])
    }
    return fixed
   }
   for(const step of [-w,-1,1,w]){
    const k=p+step
    if(k<0||k>=n||prev[k]||track[k]<150||Math.abs(H[p]-H[k])>38||
       step===-1&&p%w===0||step===1&&k%w===0)continue
    if(track[k]<165){
     if(!cost[k]||cost[k]&128||!confirmWidth(P,wet,x0+k%w,z0+Math.floor(k/w))){prev[k]=-2;continue}
     later.push(k)
    }else wave.push(k)
    prev[k]=p+1
   }
  }
  wave=later;later=[]
 }
 return []
}

export function placements(P,D,wet){
 const scenario=structuredClone({linePoints,gates,layout})
 const all=[...scenario.linePoints,...scenario.layout.points,...scenario.gates.flat(),...scenario.layout.spawns.flat()]
 const cell=([x,z])=>(z-D.z0)*D.w+x-D.x0
 const change=[],verified=[]
 // A relocated or closed first objective must not drag the whole campus
 // onto its own traffic island. Select the largest connected set instead.
 let home,count=0
 for(const [x,z] of all){
  if(!P.clear(x,z,1.65)||!P.clear(x,z,.4))continue
  const size=all.reduce((n,[a,b])=>n+Number(P.connected(x,z,a,b,1.65)),0)
  if(size>count){home=[x,z];count=size}
  if(size>all.length/2)break
 }
 if(!home)throw Error('No usable staging area on this campus')
 const ok=(x,z)=>P.clear(x,z,1.65)&&P.connected(x,z,...home,1.15)&&P.connected(x,z,...home,.4)
 const goal=cell(home)
 let plan=campusRoutes(D)(165)
 function join(p){
  if(plan.connected(cell(p),goal))return true
  const fixed=connect(cell(p),goal,plan,P,D,wet)
  if(!fixed.length)return false
  verified.push(...fixed)
  plan=campusRoutes(D)(165)
  return plan.connected(cell(p),goal)
 }
 function adjust(rows,name,spacing,boxes){
  for(const [i,p] of rows.entries()){
   const [x,z]=p
   if(ok(x,z)&&join(p))continue
   const box=boxes?.[Math.floor(i/16)]
   // Preserve the named locality, side, spacing and front. A larger change
   // needs an author decision, not an arbitrary spawn across the campus.
   const radius=p.length>2?24:16
   let distance=Infinity,best,nextDistance=Infinity,next
   for(let a=-radius;a<=radius;a++)for(let b=-radius;b<=radius;b++){
    const u=x+a,v=z+b,d=a*a+b*b
    if(d>=distance||d>radius*radius||!ok(u,v))continue
    if(box&&(u<box[0]||u>box[2]||v<box[1]||v>box[3]))continue
    if(rows.some(([ex,ez],j)=>i!==j&&Math.hypot(u-ex,v-ez)<spacing))continue
    if(plan.connected(cell([u,v]),goal)){distance=d;best=[u,v]}
    else if(d<nextDistance){nextDistance=d;next=[u,v]}
   }
   if(!best&&next&&join(next))best=next
   if(!best)throw Error('Review '+name+' '+i+' near '+x+','+z+': no connected placement within '+radius+' m')
   change.push({name,i,from:[x,z],to:best})
   p[0]=best[0];p[1]=best[1]
  }
 }
 scenario.gates.forEach((pads,i)=>adjust(pads,'gate'+i,8))
 scenario.layout.spawns.forEach((pads,i)=>adjust(pads,'spawn'+i,6,scenario.layout.sectors[i]))
 adjust(scenario.linePoints,'breakthrough',32)
 adjust(scenario.layout.points,'conquest',32)
 return {scenario,change,verified}
}
