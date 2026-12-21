// SPDX-License-Identifier: MIT
// Build a compact independent finish index from the exact signed render
// volumes. No Blender tree, renderer, navigation costs or network required.
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {readSpatialAsset} from '../../src/content/compileAtlas'
import {unpack,SurfaceData,type Atlas,type Page} from '../../src/content/surface'
import {Finishes,type FinishHeader,type FinishChart} from '../../src/content/finishes'
import {arenaSlabs} from '../../src/adapters/arenaGarage'
import arenaPlan from '../../content/venues/arena.json'
import type {Vec} from '../../src/content/schema'
import {decodeFragment,type Fragment} from '../../src/view/pageGeometry'
const source='content/campus/atlas.json'
const atlas:Atlas=JSON.parse(readFileSync(source,'utf8'))
const support=new SurfaceData(gunzipSync(readSpatialAsset(atlas.contact)))
const meta:FinishHeader={schema:1,geometry:atlas.geometry.sha256,contact:atlas.contact.sha256,charts:[]}
const payload:Buffer[]=[]
function write(chart:Omit<FinishChart,'blocks'>,samples:Uint8Array){
  const {cols,rows}=chart
  assert.equal(cols*rows,samples.length)
  const index=Buffer.alloc(cols*rows/64),blocks=new Map<string,number>(),tile=Buffer.alloc(64)
  const entries:Buffer[]=[]
  let n=0
  const counts=[0,0,0,0]
  for(let j=0;j<rows;j+=16)for(let i=0;i<cols;i+=16){
    tile.fill(0)
    for(let z=0;z<16;z++)for(let x=0;x<16;x++){
      const code=samples[(j+z)*cols+i+x]
      counts[code]++
      tile[z*4+(x>>2)]|=code<<((x&3)*2)
    }
    const key=tile.toString('latin1')
    if(!blocks.has(key)){blocks.set(key,entries.length);entries.push(Buffer.from(tile))}
    index.writeUInt32LE(blocks.get(key)!,4*n++)
  }
  payload.push(index)
  for(const entry of entries)payload.push(entry)
  meta.charts.push({...chart,blocks:blocks.size})
  console.log(chart.hosts.join(','),chart.palette.map((m,i)=>m+' '+counts[i]).join(' / '),entries.length,'unique tiles')
}

function outdoors(){
  const {data,header}=unpack<{pages:Page[]}>(readSpatialAsset(atlas.geometry))
  const {x,z,width,height}=support.shape,step=.5,cols=width/step,rows=height/step
  const samples=new Uint8Array(cols*rows)
  const top=new Int32Array(cols*rows).fill(-2147483648)
  let offset=0,faces=0
  for(const page of header.pages){
    const start=offset
    offset+=page[10]
    // mesh.py pins all semantic ground faces to level zero. Include both
    // finer levels as well for narrow strips of paving and exterior steps.
    const {data:bytes,header:fragments}=unpack<Fragment[]>(gunzipSync(data.subarray(start,offset)))
    let at=0
    for(const part of fragments){
      const [n,ox,oy,oz,s,kind]=part
      if(kind!==0){at+=n*(kind>=2?27:22);continue}
      const decode=decodeFragment(bytes,at,part)
      let next=decode.next()
      while(!next.done)next=decode.next()
      const {position:p,ink}=next.value
      at=next.value.at
      for(let t=0;t<n;t++){
        const k=ink[t*12+3],r=ink[t*12],b=ink[t*12+2]
        // See groundPaint.ts. The road uses the hard, non-resonant preset.
        const code=k===4||k===7||k===8?1:k===9?2:k===5?0:
          k>=40&&k<=42||k===0&&r>160&&r<185&&b>112&&b<156?3:-1
        if(code<0)continue
        const a=t*9
        const ax=ox+p[a]*s,ay=oy+p[a+1]*s,az=oz+p[a+2]*s
        const u=(p[a+3]-p[a])*s,v=(p[a+5]-p[a+2])*s
        const q=(p[a+6]-p[a])*s,w=(p[a+8]-p[a+2])*s
        const uy=(p[a+4]-p[a+1])*s,qy=(p[a+7]-p[a+1])*s
        const det=u*w-v*q
        if(Math.abs(det)<1e-7||Math.hypot(uy*w-qy*v,qy*u-uy*q)>Math.abs(det)*1.1)continue
        const i0=Math.max(0,Math.ceil((ax+Math.min(0,u,q)-x)/step-.5))
        const i1=Math.min(cols-1,Math.floor((ax+Math.max(0,u,q)-x)/step-.5))
        const j0=Math.max(0,Math.ceil((az+Math.min(0,v,w)-z)/step-.5))
        const j1=Math.min(rows-1,Math.floor((az+Math.max(0,v,w)-z)/step-.5))
        if(i1<i0||j1<j0)continue
        faces++
        for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
          const px=x+(i+.5)*step,pz=z+(j+.5)*step
          const dx=px-ax,dz=pz-az,m=(dx*w-dz*q)/det,l=(dz*u-dx*v)/det
          if(m< -1e-6||l< -1e-6||m+l>1.000001)continue
          const y=ay+uy*m+qy*l,h=Math.round(y*1000),a=j*cols+i
          if(h<top[a]||Math.abs(y-support.height(px,pz))>.28)continue
          top[a]=h
          samples[a]=code
        }
      }
    }
  }
  console.log('Terrain triangles sampled',faces)
  write({hosts:['surface.ground.*','surface.land.*'],x,z,cols,rows,step,palette:['solid','grass','soil','stone']},samples)
}
function arena(){
  // Co-registered with arena.glb's court / gym-wood plus gym-court:
  // the painted key and line work lie over the same timber.
  const floor=arenaPlan.boxes.find(b=>b.id==='floor')!
  const hosts=arenaSlabs(floor.center as Vec,floor.size as Vec).map(e=>e.id)
  const x=83,z=448,step=.125,cols=944,rows=1040
  const samples=new Uint8Array(cols*rows)
  const box=(u:number,v:number,w:number,d:number)=>Math.abs(u)<=w&&Math.abs(v)<=d
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const a=x+(i+.5)*step,b=z+(j+.5)*step
    let value=0
    if(a>=105.275&&a<194.125&&b>=531.38&&b<582.6)value=2
    else{
      // Same hard-edged surface boundaries as grounds/terrain.ts. Omit the
      // sub-pixel lawn fibres at the edge of each joint.
      const street=b-482.1-.0075*(a-97)
      const entry=box(a-100.72,b-468.88,9.05,5.66)||Math.abs(a-98.5)<1.43||Math.abs(a-124.02)<1.38
      const path=box(a-155.35,b-493.28,4.07,3.01)||Math.abs(a-118.2)<2.61||Math.abs(a-146.5)<3.65
      const hill=Math.min(454.25+.017*(a-173),448.4+.246*(a-135))
      if(Math.abs(street)<7.25||Math.abs(b-hill)<3.31)value=3
      else if(box(a-150,b-493.92,65,1.28)&&!path||b<=472.77&&Math.abs(street)>=9.11&&!entry)value=1
    }
    samples[j*cols+i]=value
  }
  write({hosts,x,z,cols,rows,step,palette:['stone','grass','wood','solid']},samples)
}
outdoors()
arena()
const json=Buffer.from(JSON.stringify(meta)),prefix=Buffer.alloc(4)
prefix.writeUInt32LE(json.length)
const raw=Buffer.concat([prefix,json,...payload])
const finishes=new Finishes(raw,meta)
assert.equal(finishes.at('arena.floor',150,547),'wood')
assert.equal(finishes.at('arena.deck.east',175,548),'wood')
assert.equal(finishes.at('arena.garage.floor',175,548),undefined)
assert.equal(finishes.at('arena.floor',97,467),'stone')
assert.equal(finishes.at('arena.floor',113,467),'grass')
assert.equal(finishes.at('surface.deck.3.8',113,467),undefined)
// Different Node/zlib releases can encode the same byte stream differently.
// Authenticate the entire archived file first. Only an exact decoded match,
// including the signed header and all chart samples, may reuse that archive.
const path='campus/finishes.bin.gz',publish=process.argv.includes('--write')
const existing=atlas.finishes&&existsSync('public/'+path)?atlas.finishes:undefined
if(existing)assert.equal(existing.path,path)
const current=existing&&readSpatialAsset(existing)
const same=current&&gunzipSync(current,{maxOutputLength:12*1048576}).equals(raw)
if(!same&&!publish)throw Error('Finish samples or source references changed. Rebuild using --write')
if(publish&&!same){
  const data=gzipSync(raw,{level:9})
  const ref={path,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')}
  writeFileSync('public/'+path,data)
  writeFileSync(source,JSON.stringify({...atlas,finishes:ref},null,2)+'\n')
  console.log('Decoded',raw.length,'bytes',ref)
}else console.log('Verified',raw.length,'decoded bytes',existing)
