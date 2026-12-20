// SPDX-License-Identifier: MIT
// Decode all certified pages with the browser's decoder. Check every span
// before and after handover, including adjacent ranges and late page loads.
import assert from 'node:assert/strict'
import {BufferAttribute,Box3,Vector3} from 'three'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {projectStock} from '../campus/stock-render'
import {readSpatialAsset} from '../../src/content/compileAtlas'
import {unpack,type Atlas,type Page} from '../../src/content/surface'
import {decodeFragment,type Fragment} from '../../src/view/pageGeometry'
import {StockMask} from '../../src/view/stockMask'

const src=JSON.parse(readFileSync('content/vehicles/stock.json','utf8'))
for(const group of ['commuter','coach-parked','street-parked']){
  const file='content/vehicles/'+group+'.json'
  if(!existsSync(file))continue
  const extras=JSON.parse(readFileSync(file,'utf8'))
  assert.equal(extras.geometry,src.geometry)
  src.units.push(...extras.units)
  src.summary.retained+=extras.summary.retained
}
const atlas:Atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
const {data,header}=unpack<{pages:Page[]}>(readSpatialAsset(atlas.geometry))
atlas.pages=header.pages
const keys=new Set<string>(src.units.map((u:{id:string})=>u.id))
const table=projectStock(src,atlas,keys)!
assert.equal(projectStock(src,atlas,new Set()),undefined)
const mask=new StockMask(table,src.geometry)
type Part={p:BufferAttribute;copy:Int16Array|Float32Array;x:number;y:number;z:number;step:number;level:number}
const parts=new Map<string,Map<number,Part>>(),chunks=new Map<string,Set<number>>()
for(const row of table.units){
  const spans=row[8]
  for(let i=0;i<spans.length;i+=4){
    const page=table.pages[spans[i]]
    if(!chunks.has(page))chunks.set(page,new Set())
    chunks.get(page)!.add(spans[i+1])
  }
}
for(const id of keys)assert(mask.setHidden(id,true))
let offset=0,wide=0,extra=0
for(const page of atlas.pages){
  const hash=page[11],len=page[10],start=offset
  offset+=len
  const ids=chunks.get(hash)
  if(!ids)continue
  const {data:bytes,header}=unpack<Fragment[]>(gunzipSync(data.subarray(start,offset)))
  const partsById=new Map<number,Part>()
  parts.set(hash,partsById)
  let at=0
  for(const [index,part] of header.entries()){
    const [n,x,y,z,step,kind]=part
    if(ids.has(index)){
      const decode=decodeFragment(bytes,at,part)
      let next=decode.next()
      while(!next.done)next=decode.next()
      const p=mask.align(hash,index,next.value.position,x,y,z,step)
      if(p instanceof Float32Array){wide++;extra+=p.byteLength/2}
      partsById.set(index,{p:new BufferAttribute(p,3),copy:p.slice(),x,y,z,step,level:page[0]})
    }
    at+=n*(kind>=2?27:22)
  }
  assert.equal(at,bytes.length)
  mask.attach(hash,index=>partsById.get(index)?.p)
}
const counts=[0,0,0],empty=(array:ArrayLike<number>,first:number,n:number)=>{
  for(let i=first*9;i<(first+n)*9;i++)if(array[i])return false
  return true
}
let total=0,peakError=0
for(const [id,p,,,pitch,,,faces,spans] of table.units){
  const box=new Box3()
  for(let i=0;i<spans.length;i+=4){
    const part=parts.get(table.pages[spans[i]])!.get(spans[i+1])!
    const first=spans[i+2],n=spans[i+3]
    assert(empty(part.p.array,first,n),id+' late page visibility')
    counts[part.level]+=n
    total+=n
  }
  assert(mask.setHidden(id,false))
  for(let i=0;i<spans.length;i+=4){
    const part=parts.get(table.pages[spans[i]])!.get(spans[i+1])!
    const first=spans[i+2],n=spans[i+3]
    assert(!empty(part.p.array,first,n),id+' visible')
    for(let k=first*9;k<(first+n)*9;k+=3){
      const vertex=new Vector3(part.x+part.p.array[k]*part.step,part.y+part.p.array[k+1]*part.step,part.z+part.p.array[k+2]*part.step)
      box.expandByPoint(vertex)
    }
  }
  assert(faces>0&&Math.abs(pitch)<.38)
  const mid=box.getCenter(new Vector3())
  const delta=Math.hypot(mid.x-p[0],mid.z-p[2])
  const height=id.startsWith('fleet.coach.')?3.45:1.85
  assert(delta<.32&&box.min.y>=p[1]-.45&&box.max.y<p[1]+height,id+' moved bounds '+[delta,box.min.y-p[1],box.max.y-p[1]])
  peakError=Math.max(peakError,delta)
}
for(const [hash,map] of parts){
  for(const item of map.values())assert.deepEqual(item.p.array,item.copy,'Changed neighbours after restore')
  mask.detach(hash)
}
for(const id of keys)mask.setHidden(id,true)
for(const [hash,map] of parts){
  mask.attach(hash,i=>map.get(i)?.p)
  for(const unit of table.units){
    const spans=unit[8]
    for(let i=0;i<spans.length;i+=4)if(table.pages[spans[i]]===hash){
      assert(empty(map.get(spans[i+1])!.p.array,spans[i+2],spans[i+3]),'Escaped hidden range after reload')
    }
  }
  mask.detach(hash)
}
assert.equal(total,src.summary.retained)
console.log({vehicles:keys.size,levels:counts,faces:total,pages:parts.size,wide,extra,peakError,
  bytes:JSON.stringify(table).length,gzip:gzipSync(JSON.stringify(table)).length})
