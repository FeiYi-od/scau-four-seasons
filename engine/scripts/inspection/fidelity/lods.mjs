// SPDX-License-Identifier: MIT
// Re-mesh the separate connected pieces of the author's template. Keep a
// separate index per material so an edge collapse cannot join the chair to
// the adjacent tabletop. This experiment does not rewrite either source.
import {MeshoptSimplifier as optimizer} from 'meshoptimizer'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gzipSync} from 'node:zlib'

function island(data,group,shell){
  const positions=[],corners=[],table=new Map()
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  for(const face of group){
    for(let i=face*9;i<face*9+9;i+=3){
      const p=data.positions.slice(i,i+3),key=p.join(',')
      if(!table.has(key)){
        table.set(key,positions.length/3);positions.push(...p)
        for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k])}
      }
      corners.push(table.get(key))
    }
  }
  const rgb=data.rgb.slice(group[0]*3,group[0]*3+3)
  if(group.some(i=>rgb.some((channel,k)=>channel!==data.rgb[3*i+k])))throw Error('split material first')
  const span=max.map((v,k)=>v-min[k])
  return {p:Float32Array.from(positions),index:Uint32Array.from(corners),group,rgb,min,max,span,shell}
}
function simplify(piece,level,limit){
  const {p,index,span,shell}=piece
  const length=Math.max(...span)
  if(level==='near'){
    const [reduced]=optimizer.simplify(index,p,3,Math.min(index.length,24),.0025,['ErrorAbsolute'])
    return reduced.length?reduced:index
  }
  // Hide small fittings as a unit at distance. Never remove the entire
  // seat profile, the tube carrying the seat or a thin load-bearing leg.
  const foot=piece.min[2]<.018&&piece.max[2]<.06
  if(!foot&&(length<.10||length<.30&&span[2]<.075))return new Uint32Array()
  let error=shell?limit:Math.min(.02,limit*1.34)
  if(length>.55&&span[2]>.25)error=Math.min(.015,error)
  if(length>.72&&span[2]<.075)error=Math.min(.016,error)
  // Reduce the top and bottom rings of a straight tube together, avoiding
  // slanted disconnected spikes. Four longitudinal chords in the far tier.
  if(!shell&&index.length===96&&p.length===72){
    const tube=thinTube(p,foot)
    if(tube)return tube
  }
  if(foot&&length<.10)error=.026
  const count=Math.min(index.length,shell?144:36)
  if(shell){
    // Allow the two faces of a thin curved backrest to move together.
    // A fresh buffer keeps every trial independent, even when we tighten
    // the budget several times. Do not move a foot or any support joint.
    const vertices=p.slice(),ids=index.slice()
    const [n]=optimizer.simplifyWithUpdate(ids,vertices,3,new Float32Array(p.length),3,[0,0,0],
      null,count,error,['ErrorAbsolute'])
    if(n>0)return {ids:ids.subarray(0,n),vertices}
    return index
  }
  const [reduced]=optimizer.simplify(index,p,3,count,error,['ErrorAbsolute'])
  return reduced.length?reduced:index
}
function thinTube(pos,foot){
  // Detect two planes perpendicular to the long axis. Only accept a real
  // two-ring tube. The axis is from opposing centres. Emit the two end
  // surfaces for exposed feet, no internal faces between tube sections.
  const mean=ids=>{
    const v=[0,0,0]
    for(const i of ids)for(let k=0;k<3;k++)v[k]+=pos[3*i+k]/ids.length
    return v
  }
  const sub=(a,b)=>a.map((p,j)=>p-b[j])
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-b[(i+1)%3]*a[(i+2)%3])
  const v=i=>[pos[3*i],pos[3*i+1],pos[3*i+2]]
  const ids=Array.from({length:pos.length/3},(_,i)=>i)
  const spreads=[0,1,2].map(j=>Math.max(...ids.map(i=>v(i)[j]))-Math.min(...ids.map(i=>v(i)[j])))
  const major=spreads.indexOf(Math.max(...spreads)),centre=mean(ids)
  const low=ids.filter(i=>v(i)[major]<centre[major]),high=ids.filter(i=>!low.includes(i))
  if(low.length!==12||high.length!==12)return
  const A=mean(low),B=mean(high),D=sub(B,A),u=sub(v(low[0]),A),w=cross(D,u)
  const h=Math.hypot(...D),r=Math.hypot(...u)
  if(h<r*(foot?1.7:8)||r<1e-6)return
  for(const ring of [low,high]){
    const base=ring===low?A:B
    const angle=i=>Math.atan2(dot(sub(v(i),base),w)/h,dot(sub(v(i),base),u))
    if(ring.some(i=>{
      const v0=sub(v(i),base)
      return Math.abs(dot(v0,D))>.0002*h||Math.abs(Math.hypot(...v0)-r)>.0002
    }))return
    ring.sort((a,b)=>angle(a)-angle(b))
  }
  // A signed angle at the negative axis may round to ±π on just one rim.
  // Find the rotational offset that actually pairs the two rings.
  const target=sub(v(low[0]),A)
  const score=i=>dot(sub(v(i),B),target)
  const offset=high.indexOf(high.reduce((a,b)=>score(a)>score(b)?a:b))
  high.push(...high.splice(0,offset))
  const result=[],step=foot?4:3
  if(foot)result.push(low[0],low[8],low[4],high[0],high[4],high[8])
  for(let k=0;k<12;k+=step){
    const next=(k+step)%12
    result.push(low[k],low[next],high[k],high[k],low[next],high[next])
  }
  return new Uint32Array(result)
}
function assemble(parts,level,limit=0){
  const out={position:[],color:[],shell:[],index:[]}
  for(const part of parts){
    const change=level==='source'?part.index:level==='current'?part.retained:simplify(part,level,limit)
    const ids=change.ids??change,points=change.vertices??part.p
    if(!ids.length)continue
    const mapping=new Map()
    for(const i of ids){
      if(!mapping.has(i)){
        mapping.set(i,out.position.length/3)
        out.position.push(...points.subarray(3*i,3*i+3))
        out.color.push(...part.rgb)
        out.shell.push(+part.shell)
      }
      out.index.push(mapping.get(i))
    }
  }
  if(out.index.length%3||out.color.length!==out.position.length)throw Error('invalid model')
  return out
}

// Orthographic coverage at the same metre scale in every view, without
// lighting, MSAA, shadows, post effects, or camera-dependent culling.
export function raster(model,angle,elevation,width,shellOnly=false){
  const cos=Math.cos(angle),sin=Math.sin(angle),s=Math.sin(elevation),c=Math.cos(elevation)
  const pts=new Float64Array(model.position.length)
  const a=model.position,t=model.index
  for(let i=0;i<a.length;i+=3){
    const h=a[i+2]-.43,v=-sin*a[i]+cos*a[i+1]
    pts[i]=(cos*a[i]+sin*a[i+1])*(width/2.32)+width/2
    pts[i+1]=(h*c+v*s)*(width/2.32)+width/2
    pts[i+2]=-v*c+h*s
  }
  const depth=new Float32Array(width*width).fill(-Infinity)
  for(let i=0;i<t.length;i+=3){
    if(shellOnly&&!model.shell[t[i]])continue
    const a=3*t[i],b=3*t[i+1],c=3*t[i+2]
    const x=pts[a],y=pts[a+1],u=pts[b]-x,v=pts[b+1]-y,r=pts[c]-x,s=pts[c+1]-y
    const det=u*s-v*r
    if(Math.abs(det)<1e-6)continue
    const loX=Math.max(0,Math.floor(x+Math.min(0,u,r))),hiX=Math.min(width,Math.ceil(x+Math.max(0,u,r)))
    const loY=Math.max(0,Math.floor(y+Math.min(0,v,s))),hiY=Math.min(width,Math.ceil(y+Math.max(0,v,s)))
    for(let j=loY;j<hiY;j++)for(let k=loX;k<hiX;k++){
      const m=((k+.5-x)*s-(j+.5-y)*r)/det,n=((j+.5-y)*u-(k+.5-x)*v)/det
      if(m<0||n<0||m+n>1)continue
      const d=(1-m-n)*pts[a+2]+m*pts[b+2]+n*pts[c+2]
      const idx=k+j*width
      if(d>depth[idx])depth[idx]=d
    }
  }
  return depth
}
function overlap(a,b){
  let union=0,same=0
  for(let i=0;i<a.length;i++){
    const u=a[i]!==-Infinity,v=b[i]!==-Infinity
    if(u||v)union++
    if(u&&v)same++
  }
  if(!union)throw Error('Empty reference')
  return same/union
}
const views=Array.from({length:12},(_,i)=>[i*Math.PI/6,[.21,.46,.78][i%3]])
function pack(m){
  const raw={
    p:Float32Array.from(m.position),
    c:Uint8Array.from(m.color),s:Uint8Array.from(m.shell),t:Uint16Array.from(m.index)
  }
  if(m.position.length>=65536*3||m.position.some(p=>Math.abs(p)>1.63))throw Error('example overflow')
  const bytes=Object.values(raw).map(t=>Buffer.from(t.buffer))
  const compressed=gzipSync(Buffer.concat(bytes),{level:9})
  return {size:m.position.length/3,triangles:m.index.length/3,bytes:compressed.length,data:compressed.toString('base64')}
}
function measure(m,ref){
  const all=views.map(([a,e],i)=>overlap(ref.views[i],raster(m,a,e,320)))
  const mask=raster(m,0,Math.PI/2,460,true)
  const errors=[]
  let seat=0,visible=0
  for(let i=0;i<mask.length;i++){
    if(Math.abs(ref.top[i]-.022)>.066)continue
    seat++
    if(mask[i]===-Infinity)continue
    visible++
    errors.push(Math.abs(ref.top[i]-mask[i])*1000)
  }
  if(!seat)throw Error('Empty seat')
  errors.sort((a,b)=>a-b)
  const mean=all.reduce((a,b)=>a+b)/all.length
  return {mean,minimum:Math.min(...all),all,topOverlap:overlap(ref.top,mask),support:visible/seat,
    p95mm:errors.length?errors[Math.floor(errors.length*.95)]:null}
}
export async function reduceTemplate(data){
  await optimizer.ready
  const shells=new Set(data.shells.flat()),legacy=new Set(data.legacy)
  const parts=data.islands.map(g=>{
    const piece=island(data,g,shells.has(g[0]))
    piece.retained=piece.index.filter((_,i)=>legacy.has(g[Math.floor(i/3)]))
    return piece
  })
  const source=assemble(parts,'source'),current=assemble(parts,'current')
  const near=assemble(parts,'near')
  let limit=.005,mid=assemble(parts,'mid',limit)
  while(mid.index.length>current.index.length&&limit<.036){
    limit+=.00025
    mid=assemble(parts,'mid',limit)
  }
  const ref={views:views.map(([a,e])=>raster(source,a,e,320)),top:raster(source,0,Math.PI/2,460,true)}
  const result={}
  for(const [name,model] of Object.entries({source,current,mid,near})){
    const packet=pack(model)
    result[name]={...packet,metrics:measure(model,ref)}
  }
  return {mesh:result,errorTarget:limit}
}
async function build(input,output){
  const doc=JSON.parse(readFileSync(join(input,'lineage.json')))
  const report={upstream:doc.upstream,geometry:doc.geometry,templates:[]}
  mkdirSync(output)
  for(const t of doc.templates){
    const data=JSON.parse(readFileSync(join(input,t.master+'.json')))
    const test=await reduceTemplate(data)
    const cases={...t,errorTarget:test.errorTarget,variants:{}}
    for(const [id,{data,...m}] of Object.entries(test.mesh)){
      cases.variants[id]=m
      console.log(t.master,id,m.triangles,m.bytes,+(100*m.metrics.mean).toFixed(2),
        +(100*m.metrics.topOverlap).toFixed(2),+(100*m.metrics.support).toFixed(2),m.metrics.p95mm?.toFixed(2))
    }
    writeFileSync(join(output,t.master+'.json'),JSON.stringify(test.mesh))
    report.templates.push(cases)
  }
  writeFileSync(join(output,'metrics.json'),JSON.stringify(report,null,2))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await build(process.argv[2],process.argv[3])
