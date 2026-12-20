// SPDX-License-Identifier: MIT
import type {Entity,Vec} from './schema'
type Body=NonNullable<Entity['body']>
export type Rotational=Extract<Body,{shape:'lathe'}>
type Row=[number,number]

// The envelope is used only for coarse filters. The narrow phase always
// uses the rings, not a cylinder or the enclosing box.
export function latheBounds(b:Rotational){
  let r=0,min=Infinity,max=-Infinity
  for(const [y,d] of b.profile){min=Math.min(min,y);max=Math.max(max,y);r=Math.max(r,d)}
  return {r,min,max}
}
export function envelope(b:Body):Vec{
  if(b.shape==='box')return b.size
  if(b.shape==='ball')return [b.radius*2,b.radius*2,b.radius*2]
  const {r,min,max}=latheBounds(b)
  return [2*r,2*Math.max(Math.abs(min),Math.abs(max)),2*r]
}
export const bottom=(b:Body)=>b.shape==='box'?-b.size[1]/2:b.shape==='ball'?-b.radius:latheBounds(b).min

const cross=(a:Row,b:Row,c:Row)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
const intersects=(a:Row,b:Row,c:Row,d:Row)=>{
  for(let j=0;j<2;j++)if(Math.max(a[j],b[j])<Math.min(c[j],d[j])||Math.min(a[j],b[j])>Math.max(c[j],d[j]))return false
  return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0
}
function closed(profile:Row[]){
  const low=profile[0],top=profile[profile.length-1],rows=[...profile]
  if(low[1])rows.unshift([low[0],0])
  if(top[1])rows.push([top[0],0])
  return rows
}
export function validProfile(profile:Row[]){
  if(profile.length<2)return false
  const rows=closed(profile),n=rows.length
  // Return down the inside is allowed (a raised rim). A self-intersection
  // would otherwise create both a visible tear and a one-sided wall.
  if(rows[n-1][0]-rows[0][0]<.002)return false
  for(let i=0;i<n-1;i++){
    const a=rows[i],b=rows[i+1],prev=rows[(i+n-1)%n]
    if(i>0&&a[1]<.001||a[0]<rows[0][0]||Math.hypot(b[1]-a[1],b[0]-a[0])<.0004)return false
    if(Math.abs(cross(prev,a,b))<1e-11&&(prev[0]-a[0])*(b[0]-a[0])+(prev[1]-a[1])*(b[1]-a[1])>0)return false
    for(let j=i+2;j<n-1;j++)if(intersects(a,b,rows[j],rows[j+1]))return false
  }
  return true
}

/** A shared, indexed Y-up surface for fixed contacts and optional art.
 * Collapse each pole to one vertex, never to a ring of zero-area faces. */
export function latheMesh({profile,sides}:Rotational){
  const v:number[]=[],tri:number[]=[]
  let previous:number[]|undefined
  for(const [y,r] of closed(profile)){
    const row:number[]=[]
    for(let i=0;i<sides;i++){
      const angle=i*Math.PI*2/sides
      row.push(r||!i?v.length/3:row[0])
      if(r||!i)v.push(Math.cos(angle)*r,y,Math.sin(angle)*r)
    }
    if(previous)for(let i=0;i<sides;i++){
      const j=(i+1)%sides
      if(previous[i]!==previous[j])tri.push(previous[i],row[i],previous[j])
      if(row[i]!==row[j])tri.push(previous[j],row[i],row[j])
    }
    previous=row
  }
  return {vertices:new Float32Array(v),indices:new Uint32Array(tri)}
}

// A triangle shell intersects at its surface. For authoring, also test
// points strictly inside it (e.g. a small item buried in a large pot).
// Project onto the nearest polygon side instead of assuming a circle.
export function insideLathe(b:Rotational,[x,y,z]:Vec){
  const arc=2*Math.PI/b.sides
  const angle=(Math.floor(Math.atan2(z,x)/arc)+.5)*arc
  const r=(x*Math.cos(angle)+z*Math.sin(angle))/Math.cos(.5*arc)
  const rows=closed(b.profile)
  let inside=false
  for(let i=1;i<rows.length;i++){
    const [ay,ar]=rows[i-1],[by,br]=rows[i]
    if((ay>y)!==(by>y)&&r<ar+(y-ay)/(by-ay)*(br-ar))inside=!inside
  }
  return inside
}
