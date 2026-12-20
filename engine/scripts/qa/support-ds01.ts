// SPDX-License-Identifier: MIT
// Optional source correspondence for a single DS01 site trace. Only read
// pinned Git blobs. No build scripts or code from the source are executed.
import {strict as assert} from 'node:assert'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import type {Run} from './support-tracks'
import type {Vec} from '../../src/content/schema'
import {HEIGHT} from '../../src/kernel/protocol'

const root=process.env.UPSTREAM,site=process.env.SITE,out=process.env.QA_OUT??'local/support'
if(!root||!site||!/^[a-z0-9_-]+$/.test(site))throw Error('Set UPSTREAM to a local source checkout and SITE to an authored DS01 id')
const run=JSON.parse(readFileSync(resolve(out,'tracks.json'),'utf8')) as Run
const evidence=JSON.parse(readFileSync(resolve(out,'evidence.json'),'utf8'))
const {source,version}=evidence.meta
assert(run.version===version&&/^[0-9a-f]{40}$/.test(source)&&run.tracks.length===1&&evidence.vertical)
const files:Record<string,string>={}
function read(path:string){
  const bytes=execFileSync('git',['-C',root!,'show',source+':'+path],{maxBuffer:64*1024*1024})
  files[path]=createHash('sha256').update(bytes).digest('hex')
  return bytes
}
const packet=(name:string)=>gunzipSync(read('web/source/web/'+name+'.gz'),{maxOutputLength:96*1024*1024})
const authored=JSON.parse(read('tools/site-geometry/layouts/'+site+'.json').toString())
const nav=JSON.parse(packet('site-nav').toString()).sites.find((entry:{id:string})=>entry.id===site)
type XY=[number,number]
type Line={id:string;a:Vec;b:Vec;width:number}
type Barrier={id:string;a:XY;b:XY;top:number;bottom:number;radius?:number}
type Floor={id:string;z:number;poly:XY[];holes?:XY[][]}
assert.deepEqual(nav.placement,authored.placement)
// Frontage generation can clip a polygon or append ramp strips. Always
// intersect the shipped entries. Restore an author id only on exact match.
function names<T extends {id:string}>(rows:T[],encode:(q:T)=>unknown){
  const ids=new Map<string,string>()
  for(const row of rows){
    const key=JSON.stringify(encode(row))
    ids.set(key,ids.has(key)?'':row.id)
  }
  return (q:unknown)=>ids.get(JSON.stringify(q))
}
const floor=names<Floor>(authored.floors,f=>[f.z,f.poly,f.holes??[]])
const ramp=names<Line>(authored.ramps,r=>[...r.a,...r.b,r.width])
const wall=names<Barrier>(authored.walls,w=>[...w.a,...w.b,w.bottom,w.top,w.radius??0])
const floors:Floor[]=nav.floors.map((q:[number,XY[],XY[][]],i:number)=>({
  id:floor(q)||'floors/'+i,z:q[0],poly:q[1],holes:q[2]}))
const ramps:Line[]=nav.ramps.map((q:number[],i:number)=>({
  id:ramp(q)||'ramps/'+i,a:q.slice(0,3),b:q.slice(3,6),width:q[6]}))
const walls:Barrier[]=nav.walls.map((q:number[],i:number)=>({
  id:wall(q)||'walls/'+i,a:q.slice(0,2),b:q.slice(2,4),bottom:q[4],top:q[5],radius:q[6]}))

// DS01 uses ENU. The existing importer subtracts 6.13 m vertically.
const datum=6.13,{angle,scale,translation:[tx,ty,tz]}=nav.placement
function local([x,y,z]:Vec):Vec{
  const a=x-tx,b=-z-ty,c=Math.cos(angle),s=Math.sin(angle)
  return [(a*c+b*s)/scale,(-a*s+b*c)/scale,y+datum-tz]
}
function intersection([u,v]:Vec,[x,y]:Vec,[a,b]:XY,[c,d]:XY){
  const det=(x-u)*(d-b)-(y-v)*(c-a)
  if(Math.abs(det)<1e-9)return
  const i=((a-u)*(d-b)-(b-v)*(c-a))/det,j=((a-u)*(y-v)-(b-v)*(x-u))/det
  if(i>0&&i<=1&&j>=0&&j<=1)return i
}
const paths=[],taps=run.tracks[0].samples,positions=taps.map(t=>local(t.p))
for(let i=1;i<positions.length;i++){
  const u=positions[i-1],v=positions[i],tick=taps[i].tick
  for(const f of floors)if(Math.abs(f.z-u[2])<.3)for(const [ring,points] of [f.poly,...f.holes??[]].entries()){
    for(let j=0;j<points.length;j++){
      const edge=[points[j],points[(j+1)%points.length]]
      const t=intersection(u,v,edge[0],edge[1])
      if(!t)continue
      const x=u[0]+t*(v[0]-u[0]),y=u[1]+t*(v[1]-u[1])
      const near=ramps.flatMap(r=>{
        const dx=r.b[0]-r.a[0],dy=r.b[1]-r.a[1],len=Math.hypot(dx,dy)
        const along=((x-r.a[0])*dx+(y-r.a[1])*dy)/len
        const side=Math.abs(((x-r.a[0])*dy-(y-r.a[1])*dx)/len)
        if(along<-.1||along>len+.1||side>r.width)return []
        return [{id:r.id,side,half:r.width/2,y:r.a[2]+(r.b[2]-r.a[2])*along/len+tz-datum}]
      })
      paths.push({tick,kind:'floor',id:f.id,ring,edge,local:[x,y],y:f.z+tz-datum,near})
    }
  }
  for(const w of walls){
    const t=intersection(u,v,w.a,w.b)
    if(!t)continue
    const center=u[2]+(v[2]-u[2])*t+HEIGHT/2
    paths.push({tick,kind:'wall',id:w.id,center,spansCenter:w.bottom<=center&&center<=w.top})
  }
}

const links:{mesh:string;vertices:number[];matches:unknown[]}[]=[
  ...evidence.vertical.map((f:{source:string;vertices:number[]})=>({mesh:f.source,vertices:f.vertices,matches:[]})),
  ...evidence.crossings.map((f:{mesh:string;face:{vertices:number[]}})=>({mesh:f.mesh,vertices:f.face.vertices,matches:[]}))]
for(const name of ['site-base','site-'+site]){
  const bytes=packet(name)
  assert.equal(bytes.toString('ascii',0,4),'DS01')
  const at=8+bytes.readUInt32LE(4),groups:number[][]=JSON.parse(bytes.toString('utf8',8,at)),n=(bytes.length-at)/14
  let k=0
  for(const [group,[count,,cx,cy,cz,sx,sy,sz]] of groups.entries()){
    const start=k
    const read=(i:number,p:number)=>((bytes[at+i+2*p*n]|bytes[at+i+(2*p+1)*n]<<8)<<16>>16)
    for(;k<start+count;k+=3){
      const x=cx+read(k,0)*sx,z=-cy-read(k,1)*sy
      for(const q of links){
        if(Math.abs(q.vertices[0]-x)>.005||Math.abs(q.vertices[2]-z)>.005)continue
        const xyz=[k,k+1,k+2].flatMap(i=>[cx+read(i,0)*sx,cz+read(i,2)*sz-datum,-cy-read(i,1)*sy])
        const error=Math.max(...xyz.map((v,i)=>Math.abs(v-q.vertices[i])))
        if(error<=.005)q.matches.push({name,group,face:(k-start)/3,error})
      }
    }
  }
  assert.equal(k,n)
}
writeFileSync(resolve(out,'origin.json'),JSON.stringify({site,source,files,paths,links},null,2)+'\n')
console.log({site,revision:source,matched:links.filter(q=>q.matches.length===1).length,total:links.length})
