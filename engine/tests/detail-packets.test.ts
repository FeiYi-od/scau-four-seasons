// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {readSpatialAsset} from '../src/content/compileAtlas'
import {type Page,type Atlas,unpack} from '../src/content/surface'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {DetailStream,decodeDetails,type DetailDirectory} from '../src/view/detailPackets'

import {siteDetails} from '../scripts/inspection/continuity/delivery'
const catalog:DetailDirectory=JSON.parse(readFileSync('content/authoring/detail-packets.json','utf8'))
const sources=JSON.parse(readFileSync('content/authoring/detail-sources.json','utf8')) as {
  sets:{id:string;source:string;rows:[number,string,number,number,number,number][]}[]
}
const meta:Atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
meta.pages=unpack<{pages:Page[]}>(readSpatialAsset(meta.geometry)).header.pages
const sizes=new Map(meta.pages.map(r=>[r[11],r[3]]))
const pages=new SpatialPages(meta,'.')
const paints=[new T.MeshBasicMaterial(),new T.MeshBasicMaterial({transparent:true,depthWrite:false})]
function raw(path:string){
  return Uint8Array.from(gunzipSync(readFileSync('public/'+path))).buffer
}
function packet(id:string){return catalog.packets.find(r=>r.id===id)!}

test('web staging admits exactly the current campus detail packets',()=>{
  const packets=catalog.packets.map(p=>({...p,path:p.path.replace(/\.gz$/,'.'+p.sha256.slice(0,12)+'.gz')}))
  const directory={...catalog,packets}
  const files=Object.fromEntries(packets.map(p=>[p.path,{bytes:p.bytes,sha256:p.sha256}]))
  assert.deepEqual([...siteDetails(catalog,directory,meta.geometry.sha256,files)],Object.keys(files))
  assert.equal(siteDetails(undefined,undefined,meta.geometry.sha256,{}).size,0)
  const first=packets[0]
  assert.throws(()=>siteDetails(catalog,directory,'0'.repeat(64),files))
  assert.throws(()=>siteDetails(catalog,undefined,catalog.geometry,files))
  assert.throws(()=>siteDetails(catalog,{...directory,packets:packets.slice(1)},catalog.geometry,files))
  assert.throws(()=>siteDetails(catalog,directory,catalog.geometry,{...files,[first.path]:{bytes:first.bytes+1,sha256:first.sha256}}))
  assert.throws(()=>siteDetails(catalog,directory,catalog.geometry,{...files,['campus/parts/sub/'+first.id]:files[first.path]}))
  assert.throws(()=>siteDetails(catalog,directory,catalog.geometry,{}))
})

test('every presentation claim matches the signed WSP and the source catalogue',()=>{
  assert.equal(catalog.geometry,meta.geometry.sha256)
  const plots=new Set((JSON.parse(readFileSync('content/campus/plots.json','utf8')) as {id:string}[]).map(p=>p.id))
  const owned=new Set<string>()
  assert.equal(new Set(catalog.packets.map(p=>p.id)).size,catalog.packets.length)
  for(const p of catalog.packets){
    assert.ok(plots.has(p.host),p.host)
    const file=readFileSync('public/'+p.path)
    assert.equal(file.length,p.bytes)
    assert.equal(createHash('sha256').update(file).digest('hex'),p.sha256)
    const {pieces,masks}=decodeDetails(raw(p.path),p,sizes,paints)
    const rows=sources.sets.find(s=>s.id===p.id)!.rows
    assert.equal(rows.reduce((s,r)=>s+r[5],0),p.faces)
    assert.equal(rows.reduce((s,r)=>s+r[4],0),p.masked)
    const box=new T.Box3()
    for(const {mesh} of pieces){
      const g=mesh.geometry
      g.computeBoundingBox()
      box.union(g.boundingBox!.clone().applyMatrix4(mesh.matrix))
      g.dispose()
    }
    assert.deepEqual([...box.min.toArray(),...box.max.toArray()].map(x=>Math.round(x*1000)),p.bounds)
    for(const [page,chunk,fragment,faces,drop] of masks){
      const block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
      assert.equal(block.fragment,fragment)
      assert.equal(block.part[0],faces)
      assert.equal(block.part[5],0)
      for(const [first,n] of drop)for(let face=first;face<first+n;face++){
        const key=[page,chunk,face].join('/')
        assert.ok(!owned.has(key),key)
        owned.add(key)
      }
    }
  }
  assert.equal(owned.size,catalog.packets.reduce((n,p)=>n+p.masked,0))
})

test('preserve the six serving windows, 18 table frames, 108 seats and two complete fronts',()=>{
  const west=packet('west'),info=sources.sets.find(x=>x.id==='west')!
  const seat=info.rows.find(r=>r[1].includes('红蓝餐椅'))!
  assert.equal(seat[3],0)
  assert.equal(seat[5],108*264)
  assert.equal(info.rows.filter(r=>r[1].includes('灯箱 · ')&&!r[1].includes('二层')).length,6)
  const {mesh}=decodeDetails(raw(west.path),west,sizes,paints).pieces[0]
  const a=mesh.geometry.getAttribute('position'),ink=mesh.geometry.getAttribute('ink')
  const chairs=new Map<string,number>()
  const col=[1.42,3.54,5.685],row=[-7.52,-4.385,-1.32,1.75,4.83,7.7]
  const feet=new Set<number>()
  function nearest(ns:number[],p:number){return ns.reduce((j,n,i)=>Math.abs(n-p)<Math.abs(ns[j]-p)?i:j,0)}
  for(let i=0;i<a.count;i+=3){
    const x=(a.getX(i)+a.getX(i+1)+a.getX(i+2))/3000+mesh.position.x+373.04
    const y=(a.getY(i)+a.getY(i+1)+a.getY(i+2))/3000+mesh.position.y-5.123
    const z=127.05-((a.getZ(i)+a.getZ(i+1)+a.getZ(i+2))/3000+mesh.position.z)
    const u=nearest(col,x),v=nearest(row,z),t=v*3+u
    const rgb=ink.array[4*i]*65536+ink.array[4*i+1]*256+ink.array[4*i+2]
    // Cash trays share the red seat paint. Test both colour and the original row envelope.
    if(x<6.7&&(rgb===0x135487||rgb===0xba452e)){
      const key=[t,x>col[u]?1:-1,Math.round((z-row[v])/.623)].join('/')
      chairs.set(key,(chairs.get(key)??0)+1)
      assert.ok(y>.2&&y<.95)
    }else if(y<.1&&Math.abs(x-col[u])<.5&&Math.abs(z-row[v])<1)feet.add(t)
  }
  assert.equal(chairs.size,108)
  for(const n of chairs.values())assert.equal(n,264)
  assert.equal(feet.size,18)
  assert.equal(packet('join').masked,51)
  assert.ok(packet('wing').bounds[3]>-289000&&packet('wing').bounds[5]>87000)
  assert.ok(packet('fruit').masked>=116)
  assert.ok(packet('curve').masked>=9500)
  assert.ok(packet('shelves').faces>0)
})

test('an indoor packet downloads from the approach and draws only inside, even on a quick floor change',async()=>{
  const ref=packet('west'),stage=new T.Group()
  const hall=new T.Vector3(-365.61,5.123113,118.965)
  const lobby=new T.Vector3(-370.55,.211113,103.7)
  const street=new T.Vector3(-338.7,.282,82.15)
  const changes:number[]=[]
  let reads=0,finish!:(bytes:ArrayBuffer)=>void
  const stream=new DetailStream({...catalog,packets:[ref]},meta,stage,paints,path=>{
    assert.equal(path,ref.path)
    reads++
    return new Promise(resolve=>finish=resolve)
  },()=>changes.push(1))
  stream.focus(street)
  assert.equal(reads,0)
  stream.focus(lobby)
  assert.equal(stream.waiting,1)
  stream.focus(lobby.clone().add(new T.Vector3(0,2,-3.45)))
  finish(raw(ref.path))
  await stream.settle()
  assert.equal(stream.metrics.failures,0)
  assert.ok(stage.children.length>0)
  assert.ok(stage.children.every(m=>!m.visible))
  assert.equal(stream.metrics.faces,0)
  assert.deepEqual(changes,[])
  for(let i=0;i<2;i++){
    stream.focus(hall)
    assert.equal(stream.waiting,0)
    assert.deepEqual(stream.metrics.visible,['west'])
    assert.equal(stream.metrics.faces,ref.faces)
    stream.focus(lobby)
    assert.equal(stream.metrics.faces,0)
  }
  assert.equal(reads,1)
  assert.deepEqual(changes,[1,1,1,1])
  stream.focus(street)
  assert.equal(stream.metrics.bytes,0)
  assert.equal(stage.children.length,0)
})

test('optional parts never block entry; camera loads, mask activation and retirement are reversible',async()=>{
  const p=packet('fruit'),index={...catalog,packets:[p]}
  const stage=new T.Group(),bytes=raw(p.path)
  const changes:number[]=[]
  let finish!:(data:ArrayBuffer)=>void
  const stream=new DetailStream(index,meta,stage,paints,()=>new Promise(r=>finish=r),()=>changes.push(1))
  const eye=new T.Vector3(-365,1.78,116)
  stream.focus(new T.Vector3(0,0,0))
  assert.equal(stream.waiting,0)
  stream.focus(eye)
  assert.equal(stream.waiting,1)
  assert.equal(stage.children.length,0)
  const [page,chunk]=decodeDetails(bytes,p,sizes,paints).masks[0]
  const chunks=pages.blocks(pages.locate({page,chunk,sourceFace:0})).map(b=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(b.position.slice(),3))
    return {mesh:new T.Mesh(g,paints[0])}
  })
  const coords=chunks[chunk].mesh.geometry.getAttribute('position').array
  const before=coords.slice()
  stream.attach(page,chunks)
  assert.deepEqual(coords,before)
  finish(bytes);await stream.settle()
  assert.equal(stream.metrics.failures,0)
  assert.ok(stream.metrics.masked>=1)
  assert.notDeepEqual(coords,before)
  stream.detach(page)
  assert.deepEqual(coords,before)
  stream.attach(page,chunks)
  assert.notDeepEqual(coords,before)
  stream.focus(new T.Vector3(0,0,0))
  assert.equal(stream.metrics.bytes,0)
  assert.deepEqual(coords,before)
  assert.equal(stage.children.length,0)
  assert.deepEqual(changes,[1,1])
  stream.focus(eye)
  stream.focus(new T.Vector3(0,0,0))
  finish(bytes);await stream.settle()
  assert.equal(stage.children.length,0)
  assert.deepEqual(coords,before)
  assert.throws(()=>decodeDetails(bytes.slice(0,-1),p,sizes,paints))
  assert.throws(()=>decodeDetails(bytes,packet('west'),sizes,paints))
  assert.throws(()=>decodeDetails(bytes,p,new Map(),paints))
})
