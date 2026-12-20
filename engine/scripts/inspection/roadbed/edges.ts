// SPDX-License-Identifier: MIT
// Keep only the high dry part of a pavement at a measured shoreline.
// Clipping is in XZ but carries the original triangle's Y barycentrically.
import assert from 'node:assert/strict'
import type {Vec} from '../../../src/content/schema'
import type {SurfaceData} from '../../../src/content/surface'
import type {WaterField} from '../../../src/content/water'
import type {RoadEdge} from '../../../src/content/roadEdges'
import {HEIGHT} from '../../../src/kernel/protocol'
import {encode} from '../ascent/encode'
import {quays,shoreline} from './dry'
import {approach,sidewalk,path,single,profile,type tags,type survey,type Stamp} from './source'

type Plane=(p:Vec)=>number
const project=([x,,z]:Vec,[u,,v]:Vec):Plane=>{
  const a=v-z,b=x-u,l=Math.hypot(a,b)
  return ([i,,j])=>((i-x)*a+(j-z)*b)/l
}
function sides(poly:Vec[]){
  return poly.map((p,i)=>project(p,poly[(i+1)%poly.length]))
}
export function clearance(a:Vec[],b:Vec[]){
  let margin=-Infinity
  for(const [p,q] of [[a,b],[b,a]])for(const f of sides(p)){
    const [lo,hi]=[Math.min(...p.map(f)),Math.max(...p.map(f))]
    const x=q.map(f)
    if(Number.isFinite(lo))margin=Math.max(margin,Math.min(...x)-hi,lo-Math.max(...x))
  }
  return margin
}
// A clip produces complementary convex pieces. The cut vertex is shared.
function split(poly:Vec[],fn:Plane){
  const positive:Vec[]=[],negative:Vec[]=[]
  for(const [i,p] of poly.entries()){
    const q=poly[(i+1)%poly.length],a=fn(p),b=fn(q)
    if(a>=0)positive.push(p)
    if(a<=0)negative.push(p)
    if(a*b<0){
      const cut=p.map((v,j)=>v+(q[j]-v)*a/(a-b)) as Vec
      positive.push(cut);negative.push(cut)
    }
  }
  return [positive,negative]
}
export function subtract(poly:Vec[],obstacle:Vec[]){
  if(clearance(poly,obstacle)>.011)return [poly]
  // Shoreline walls can collapse to a segment on projection. In this case
  // include the end caps; do not split a road by an unbounded straight line.
  const axes=sides(obstacle).filter(f=>Number.isFinite(f(obstacle[0])))
  if(axes.length<3||Math.abs(axes[0](obstacle[2]))<1e-7)axes.push(p=>p[0],p=>p[2])
  const planes:Plane[]=[]
  for(const fn of axes){
    const lo=Math.min(...obstacle.map(fn))-.011,hi=Math.max(...obstacle.map(fn))+.011
    planes.push(p=>fn(p)-hi,p=>lo-fn(p))
  }
  const kept:Vec[][]=[]
  planes.sort((a,b)=>Math.min(...poly.map(b))-Math.min(...poly.map(a)))
  for(const fn of planes){
    const [outside,inside]=split(poly,fn)
    if(outside.length>=3)kept.push(outside)
    if(inside.length<3)break
    poly=inside
  }
  return kept
}
const bounds=(p:Vec[])=>{
  const x=p.map(v=>v[0]),z=p.map(v=>v[2])
  return {left:Math.min(...x),right:Math.max(...x),back:Math.min(...z),front:Math.max(...z)}
}
export function protectedFaces(s:SurfaceData,water:WaterField){
  const rocks=quays(s),waterFaces=water.bodies.flatMap(b=>b.faces)
  const mesh=rocks.concat(waterFaces).map(t=>({t,...bounds(t)}))
  return (p:Vec[])=>{
    const b=bounds(p)
    return mesh.filter(m=>m.left<=b.right+.02&&m.right>=b.left-.02&&m.back<=b.front+.02&&m.front>=b.back-.02).map(m=>m.t)
  }
}
const spans:[id:string,start:number,end:number][]=[
  ['613986272.0',6,11],['865860594.0',1,2],['857432458.0',3,10],['986109450.0',2,4],['856024874.0',2,4]
]

export function edges(s:SurfaceData,water:WaterField,source:ReturnType<typeof survey>,info:ReturnType<typeof tags>,
  height:(x:number,z:number)=>number){
  const tile=s.shape.tile,roads=s.roads!,protectedNear=protectedFaces(s,water)
  const dry=shoreline(water.bodies,quays(s)),seen=new Set<string>()
  const faces:{triangle:Vec[];kind:string}[]=[],pages=new Map<string,RoadEdge[]>()
  const proof:{id:string;stamp:Stamp;peak:number;count:number}[]=[]
  for(const [id,start,end] of spans){
    assert.ok(single(info.get(id)))
    const way=roads.meta.roads.find(w=>w[0]===id)!,line=way[4].slice(start,end+1)
    function near(x:number,z:number){
      for(let j=1;j<line.length;j++){
        const [a,b]=line[j-1],[u,v]=line[j],dx=u-a,dz=v-b
        const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
        if(Math.hypot(x-a-t*dx,z-b-t*dz)<=way[2]/2+.9)return true
      }
      return false
    }
    const box=bounds(line.map(([x,z])=>[x,0,z]))
    const zone={x:(box.left+box.right)/2,z:(box.back+box.front)/2,r:Math.max(box.right-box.left,box.front-box.back)/2+8}
    profile(source,zone,[],(t,fragment)=>{
      if(t.slope>.4||![sidewalk,approach,path].includes(t.colour))return
      const {x,y,z,dx,dy,dz,u,v,w,stamp}=t
      const a:Vec=[x,y,z],b:Vec=[x+dx,y+dy,z+dz],c:Vec=[x+u,y+v,z+w]
      if(![a,b,c].some(([i,,j])=>near(i,j)))return
      const size=Math.max(Math.hypot(dx,dz),Math.hypot(u,w),Math.hypot(dx-u,dz-w))
      if(size>10)return
      const stampKey=stamp.page+'/'+stamp.chunk+'/'+stamp.face
      if(seen.has(stampKey))return
      let peak=-Infinity,seed=false
      const n=Math.ceil(size/.24)
      for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++){
        const X=x+(i*dx+j*u)/n,Y=y+(i*dy+j*v)/n,Z=z+(i*dz+j*w)/n
        if(roads.bridge(X,Z)||roads.nearDeck(X,Z))return
        const gap=Y-height(X,Z)
        peak=Math.max(peak,gap)
        if(gap>.065&&near(X,Z)&&!dry(X,Z,.8)&&dry(X,Z,0))seed=true
      }
      // Refuse a second traversable level beneath a supposed road edge.
      if(!seed||peak>=HEIGHT-.02)return
      const triangle=t.det>0?[a,c,b]:[a,b,c]
      const protectedSet=protectedNear(triangle)
      let pieces=[triangle]
      for(const q of protectedSet)pieces=pieces.flatMap(p=>subtract(p,q))
      const count=faces.length
      for(const p of pieces)for(let i=1;i<p.length-1;i++){
        const tri=[p[0],p[i],p[i+1]].map(q=>q.map(r=>Math.round(r*100)/100) as Vec)
        const [[X,Y,Z],[U,V,W],[A,B,C]]=tri
        const area=(W-Z)*(A-X)-(U-X)*(C-Z)
        if(area<.001||Math.hypot((V-Y)*(C-Z)-(W-Z)*(B-Y),(U-X)*(B-Y)-(V-Y)*(A-X))>.495*area)continue
        assert.ok(protectedSet.every(q=>clearance(tri,q)>.001))
        const key=Math.floor((X+U+A)/(3*tile))+'/'+Math.floor((Z+W+C)/(3*tile))
        if(!pages.has(key))pages.set(key,[])
        pages.get(key)!.push([id,stamp.page,stamp.chunk,fragment,stamp.face])
        faces.push({kind:'edge',triangle:tri})
      }
      if(faces.length>count){
        seen.add(stampKey)
        proof.push({id,stamp,peak,count:faces.length-count})
      }
    })
  }
  assert.equal(new Set(proof.map(row=>row.id)).size,spans.length)
  const {rows,parts}=encode('roadbed',tile,faces)
  return {rows,parts,refs:[...pages.values()],proof}
}
