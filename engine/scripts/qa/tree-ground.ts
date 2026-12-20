// SPDX-License-Identifier: MIT
// Audit the actual delivery archive in world metres, without reading the
// private survey or asking WebGL to approximate a collision height.
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {readSpatialAsset} from '../../src/content/compileAtlas'
import {unpack,type Atlas,type Page,surfaceFor} from '../../src/content/surface'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {alignJoints} from '../../src/view/joints'
import {pavingUnder} from '../../src/view/botany/paving'
import {drape,earth,allowance} from '../../src/view/botany/ground'
// Independent boundary audit. Compare actual unoriented edge multisets
// before and after all moves and tessellation, for every individual chunk.
// This catches both displaced source seams and newly opened internal cuts.
function perimeter(p:Int16Array,ink:Uint8Array){
  const edges=new Map<string,number>()
  for(let k=0,i=3;k<p.length;k+=9,i+=12){
    if(ink[i]!==4&&ink[i]!==7)continue
    const a=p[k]+','+p[k+1]+','+p[k+2]
    const b=p[k+3]+','+p[k+4]+','+p[k+5]
    const c=p[k+6]+','+p[k+7]+','+p[k+8]
    const add=(a:string,b:string)=>{
      const id=a<b?a+'/'+b:b+'/'+a
      edges.set(id,(edges.get(id)??0)+1)
    }
    add(a,b);add(b,c);add(c,a)
  }
  for(const [id,n] of edges)if(n===2)edges.delete(id)
  return edges
}

const out=process.env.QA_OUT??'local/tree-ground'
mkdirSync(out,{recursive:true})
const surface=surfaceFor(compile(loadSources('campus'),'campus'))!
const atlas:Atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8')),{geometry}=atlas
const {header,data}=unpack<{pages:Page[]}>(readSpatialAsset(geometry))
const a=surface.trees,count=a.length/6,tile=surface.shape.tile
type Contact={x:number;y:number;z:number;before:number;after:number;grid:number;kind:number;allowed:boolean;source:string}
const hits=new Map<number,Contact>()
let boundaries=0,lost=0,opened=0
let offset=0,faces=0,added=0,preserved=0,changed=0
type Chunk=[number,number,number,number,number,number]
for(const [band,,,triangles,,,,,,,length,hash] of header.pages){
  const page=data.subarray(offset,offset+length)
  offset+=length
  if(band!==0)continue
  const {header:chunks,data:stream}=unpack<Chunk[]>(gunzipSync(page))
  let at=0,limit=allowance(triangles)
  for(const [chunk,[n,x,y,z,step,material]] of chunks.entries()){
    const base=at
    at+=n*(material>=2?27:22)
    if(material!==0)continue
    let p:Int16Array=new Int16Array(n*9),ink:Uint8Array=new Uint8Array(n*12)
    for(let i=0;i<n;i++){
      const k=stream[base+21*n+i]
      ink[3+12*i]=k
      for(let j=0;j<9;j++){
        const u=base+i+j*n*2
        p[i*9+j]=(stream[u]|stream[u+n]<<8)+(j<3?0:p[i*9+j%3])
      }
    }
    alignJoints(surface.shape.joins,p,x,y,z,step)
    // This imported venue has its own floor cuts. Check every triangle
    // touching the whole rectangle, not only vertices at a planted tree.
    const sourceEdges=perimeter(p,ink)
    const locked=new Map<number,Int16Array>()
    for(const pass of [0,1]){
      if(pass){
        const next=drape(surface,p,ink,x,y,z,step,limit,pavingUnder(atlas,hash,chunk))
        limit-=next.added;added+=next.added
        p=next.position;ink=next.ink
      }
      for(let i=0;i<p.length/9;i++){
        const kind=ink[i*12+3]
        if(kind!==4&&kind!==7)continue
        if(!pass)faces++
        const b=i*9
        const x0=x+p[b]*step,x1=x+p[b+3]*step,x2=x+p[b+6]*step
        const z0=z+p[b+2]*step,z1=z+p[b+5]*step,z2=z+p[b+8]*step
        if(Math.min(x0,x1,x2)<=-1090&&Math.max(x0,x1,x2)>=-1200&&
          Math.min(z0,z1,z2)<=-370&&Math.max(z0,z1,z2)>=-517){
          if(!pass){locked.set(i,p.slice(b,b+9));preserved++}
          else if(!locked.get(i)?.every((v,j)=>v===p[b+j]))changed++
        }
        const u=x1-x0,v=z1-z0,r=x2-x0,s=z2-z0,det=u*s-r*v
        if(Math.abs(det)<1e-6)continue
        const xs=Math.floor(Math.min(x0,x1,x2)/tile),xe=Math.floor(Math.max(x0,x1,x2)/tile)
        const zs=Math.floor(Math.min(z0,z1,z2)/tile),ze=Math.floor(Math.max(z0,z1,z2)/tile)
        for(let ti=xs;ti<=xe;ti++)for(let tj=zs;tj<=ze;tj++){
          const ids=surface.forest.get(ti*65536+tj)
          if(!ids)continue
          for(const k of ids){
            const dx=a[k]-x0,dz=a[k+2]-z0
            const m=(dx*s-dz*r)/det,h=(u*dz-v*dx)/det
            if(Math.min(m,h,1-m-h)<-1e-6)continue
            const dy=(data:Int16Array)=>a[k+1]-y-step*(data[b+1]*(1-m-h)+data[b+4]*m+data[b+7]*h)
            const value=dy(p),row=hits.get(k)
            const field=pass?'after':'before'
            if(row){
              if(Math.abs(row[field])>Math.abs(value)){
                row[field]=value
                if(pass){row.kind=kind;row.source=hash}
              }
            }else hits.set(k,{x:a[k],y:a[k+1],z:a[k+2],before:value,after:Infinity,kind,
              grid:surface.height(a[k],a[k+2]),
              allowed:earth(surface,a[k],a[k+1],a[k+2])!==undefined,source:hash})
          }
        }
      }
    }
    const after=perimeter(p,ink)
    boundaries+=sourceEdges.size
    for(const [id,n] of sourceEdges)if(after.get(id)!==n){if(!lost)console.warn({lost:id,n,after:after.get(id),x,y,z,step,hash});lost++}
    for(const [id,n] of after)if(sourceEdges.get(id)!==n){if(!opened)console.warn({opened:id,n,before:sourceEdges.get(id),x,y,z,step,hash});opened++}
  }
  assert.equal(at,stream.length)
}
function stats(values:number[]){
  const s=values.map(Math.abs).sort((a,b)=>a-b)
  return {count:s.length,median:s[s.length>>1],p95:s[Math.floor(s.length*.95)],p99:s[Math.floor(s.length*.99)],
    max:s.at(-1),over3cm:s.filter(q=>q>.03).length,over10cm:s.filter(q=>q>.1).length,over30cm:s.filter(q=>q>.3).length}
}
const rows=[...hits].map(([k,row])=>({tree:k/6,...row}))
const eligible=rows.filter(e=>e.allowed)
const report={count,faces,added,boundaries,lost,opened,preserved,changed,supported:rows.length,outside:count-rows.length,excluded:rows.length-eligible.length,
  before:stats(eligible.map(p=>p.before)),after:stats(eligible.map(p=>p.after)),
  visibleToGrid:stats(eligible.map(p=>p.after+p.grid-p.y)),
  contacts:stats(Array.from({length:count},(_,i)=>a[6*i+1]-surface.height(a[6*i],a[6*i+2])))}
console.log(report)
writeFileSync(out+'/roots.json',JSON.stringify({report,rows:rows.sort((a,b)=>Math.abs(b.after)-Math.abs(a.after))}))

const residuals=rows.filter(p=>p.allowed&&Math.abs(p.after)>.03)
const csv=['tree,x_m,y_m,z_m,tree_minus_grass_before_m,tree_minus_grass_after_m,grid_minus_grass_after_m,material,scene_page_id',
  ...residuals.map(p=>[p.tree,p.x.toFixed(1),p.y.toFixed(2),p.z.toFixed(1),p.before.toFixed(5),p.after.toFixed(5),
    (p.after+p.grid-p.y).toFixed(5),p.kind,p.source].join(','))]
writeFileSync(out+'/tree-ground.csv',csv.join('\n')+'\n')
writeFileSync(out+'/tree-ground.json',JSON.stringify({geometry:{bytes:geometry.bytes,path:geometry.path,sha256:geometry.sha256},report},null,2)+'\n')
assert.ok(boundaries>0)
assert.equal(lost,0,'material or chunk boundary displaced')
assert.equal(opened,0,'new boundary introduced inside soil')
assert.ok(preserved>0,'source venue geometry must be present')
assert.equal(changed,0,'protected source geometry changed')
assert.ok(report.after.p95<.024&&report.after.over10cm<report.before.over10cm*.08)
assert.ok(rows.every(row=>Number.isFinite(row.after)&&Number.isFinite(row.before)))
