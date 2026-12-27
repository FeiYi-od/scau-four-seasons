// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {compileAtlas} from '../src/content/compileAtlas'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {pick} from '../src/view/pick'
import type {View} from '../src/view/scene'
import {transferredFace} from '../src/view/sourceRanges'
import {adminHall} from '../src/view/adminHall/fit'
import directory from '../src/view/adminHall/index.json'
import {adminSeams} from '../src/view/adminHall/seams'
import {SurfaceLayers,backingCorner} from '../src/view/surfaceLayers'
import {paneCorners} from '../src/view/glazing'
import plans from '../src/view/adminHall/layers.json'
import gate from '../src/view/gateLayers.json'

test('OSM 614119172 / the eight shells and south windows match the joined survey and retain WSP picks at every distance',()=>{
  const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!
  const {surface}=compileAtlas('content/campus/atlas.json')
  const pages=new SpatialPages(atlas,'.'),fit=adminHall(atlas.geometry.sha256)!
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide})
  assert.equal(adminHall('stale'),undefined)
  assert.equal(fit.reserve('other'),0)
  const load=(page:string)=>pages.blocks(pages.locate({page,chunk:0,sourceFace:0}))
  const weld=adminSeams(atlas.geometry.sha256)!
  assert.equal(adminSeams('stale'),undefined)
  const keys=new Set([...directory.pages,...directory.hosts.map(row=>row.host)])
  let joined=0
  const source=new Map([...keys].map(page=>{
    const blocks=load(page)
    for(const b of blocks){
      if(!(b.ink instanceof Uint8Array))continue
      surface.layers?.elevation?.adjust(page,b.fragment,b.position)
      surface.layers?.cuts?.render(page,b.chunk,b.fragment,b.position)
      surface.layers?.fit?.render(page,b.chunk,b.fragment,b.position,b.ink)
    }
    return [page,blocks.map(b=>{
      const position=b.position.slice()
      weld(page,b.chunk,b.part,position)
      for(let i=0;i<position.length;i+=3){
        if(position[i]===b.position[i]&&position[i+1]===b.position[i+1]&&position[i+2]===b.position[i+2])continue
        const u=12*Math.floor(i/9)
        const color=b.ink[u]*65536+b.ink[u+1]*256+b.ink[u+2]
        assert([0x32614a,0xe9e5d8,0xd6cfbb].includes(color))
        for(let j=0;j<3;j++)assert(Math.abs(position[i+j]-b.position[i+j])*b.part[4]<=.002)
        joined++
      }
      return {...b,joined:position}
    })]
  }))
  assert.equal(joined,1333)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.01,220)
  const w={def,state:{tick:1},defs:new Map(def.entities.map(e=>[e.id,e]))}
  const view={scene,camera,bindings:new Map(),w,player:{root:new T.Group()}} as unknown as View
  const resolve=geometryReader(def)
  const moved=new Set<string>(),levels=[0,0,0]
  let ceramic=0,lining=0,fascia=0,area=0,raw=0,bytes=0,tilted=0
  const glass=new Map<string,number>()
  const rooms:Array<{middle:T.Vector3;seed:number;panes:number}>=[]
  for(const s of [-1,1])for(const [l,r,f,n,top,d] of [[6.917,30.359,-7.633,7,33.628,1.22],[24.29,39.361,-12.436,4,26.367,.93]]){
    for(let j=0;j<n;j++)for(let k=0;k<7;k++){
      const x=s*(l+(r-l)/n*(j+.5)+(j===0?.31:j===n-1?-.31:0))
      const h=k===0?top-1.81-d:top-5.426-d-3.58*(k-1)
      if(h>=9.5&&!(l<7&&Math.abs(x)>24.29&&h<25.5))
        rooms.push({middle:new T.Vector3(x-491.27,h-1.45,194.52-f),seed:0,panes:0})
    }
  }
  assert.equal(rooms.length,100)
  for(const {host,chunk} of directory.hosts){
    const b=source.get(host)![chunk],[,x,y,z,q]=b.part
    assert(b.ink instanceof Uint8Array)
    const live=b.position.slice()
    const batch=fit.fit(host,chunk,b.part,live,b.ink,mat)!
    assert.deepEqual(live,b.joined)
    const g=batch.mesh.geometry,index=g.index!,v=g.getAttribute('position'),ink=g.getAttribute('ink')
    assert.equal(batch.count,fit.reserve(host))
    assert.equal(index.count,3*batch.count)
    assert.equal(transferredFace(g,batch.count),undefined)
    bytes+=batch.bytes
    const parent=new T.Group()
    parent.position.set(x,y,z);parent.scale.setScalar(q);parent.add(batch.mesh)
    scene.add(parent);scene.updateMatrixWorld(true)
    const checked=new Set<number>()
    let office=false
    for(let i=0;i<batch.count;i++){
      const r=transferredFace(g,i)!
      const id=r.page+'/'+r.chunk+'/'+r.sourceFace
      assert(!moved.has(id));moved.add(id)
      const b=source.get(r.page)![r.chunk]
      assert.equal(r.fragment,b.fragment)
      const level=atlas.pages.find(row=>row[11]===r.page)![0]
      levels[level]++
      const points:T.Vector3[]=[]
      for(let j=0;j<3;j++){
        const a=index.getX(3*i+j)
        points.push(new T.Vector3().fromBufferAttribute(v,a).applyMatrix4(batch.mesh.matrixWorld))
        for(let k=0;k<3;k++){
          const original=b.part[k+1]+b.part[4]*b.joined[r.sourceFace*9+j*3+k]
          assert(Math.abs(points[j].getComponent(k)-original)<1e-8,id)
        }
        for(let k=0;k<4;k++)assert.equal(ink.array[4*a+k],b.ink[12*r.sourceFace+j*4+k])
      }
      const [a,c,d]=points,kind=ink.array[4*index.getX(i*3)+3]
      if(kind===2){
        ceramic++
        const o=9*r.sourceFace,p=b.position
        raw+=Math.abs((p[o]-p[o+3])*(p[o+8]-p[o+5])-(p[o+2]-p[o+5])*(p[o+6]-p[o+3]))*b.part[4]**2*.5
        area+=Math.abs((a.x-c.x)*(d.z-c.z)-(a.z-c.z)*(d.x-c.x))*.5
        if(!checked.has(level)){
          const target=a.clone().add(c).add(d).divideScalar(3)
          camera.position.copy(target).add(new T.Vector3(.1,110,.1))
          camera.lookAt(target);camera.updateMatrixWorld()
          const hit=pick(view,.5,.5).hits[0]
          assert(hit.tile)
          for(const field of ['page','chunk','fragment','sourceFace'] as const)
            assert.equal(hit.tile[field],r[field])
          assert.equal(hit.tile.level,level)
          const read=resolve({schema:1,hit,limit:1})
          assert(read.available)
          assert.equal(read.selected!.tile.sourceFace,r.sourceFace)
          checked.add(level)
        }
      }else if(kind===6){
        const panel=g.getAttribute('paneCorner')
        const tags=[0,1,2].map(k=>panel.getX(index.getX(i*3+k)))
        const room=tags[0]>>2,uv=tags.map(k=>k&3)
        assert(room&&tags.every(k=>k>>2===room))
        assert(['013','032'].includes(uv.join('')))
        const diagonal=[points[0],points[uv.indexOf(3)]]
        const key=diagonal.flatMap(v=>v.toArray().map(y=>Math.round(y*2000))).join('/')
        if(glass.has(key)){
          assert.equal(glass.get(key),room)
          glass.set(key,0)
        }else glass.set(key,room)
        if(Math.abs(diagonal[0].z-diagonal[1].z)>.1)tilted++
        const center=diagonal[0].clone().lerp(diagonal[1],.5)
        const cell=rooms.find(({middle:m})=>Math.abs(m.x-center.x)<1&&Math.abs(m.y-center.y)<.9&&Math.abs(m.z-center.z)<.48)
        if(cell){
          cell.seed||=room;cell.panes++
          assert.equal(cell.seed,room)
          if(!office&&center.y>20){
            const target=a.clone().add(c).add(d).divideScalar(3)
            camera.position.copy(target).add(new T.Vector3(0,0,112))
            camera.lookAt(target);camera.updateMatrixWorld()
            const hit=pick(view,.5,.5).hits[0]
            assert(hit.tile)
            assert.equal(hit.tile.page,r.page)
            assert.equal(hit.tile.sourceFace,r.sourceFace)
            assert.equal(hit.tile.chunk,r.chunk)
            assert.equal(hit.tile.fragment,r.fragment)
            const resolved=resolve({schema:1,hit,limit:1})
            assert(resolved.available)
            assert.equal(resolved.selected!.tile.page,r.page)
            office=true
          }
        }
      }else if(ink.array[4*index.getX(i*3)]===0xe9)lining++
      else fascia++
    }
    assert.equal(checked.size,2)
    assert(office)
    scene.remove(parent)
    g.dispose()
  }
  assert.deepEqual(levels,[28,4274,272])
  assert.equal(glass.size,600+210+22*9+14*6+12)
  assert([...glass.values()].every(n=>n===0))
  assert.equal(tilted,19*2)
  assert(rooms.every(c=>c.panes===12))
  assert.deepEqual([ceramic,lining,fascia],[967,967,432])
  assert(Math.abs(raw-223.282)<.01)
  assert(Math.abs(area-223.2979745)<1e-7)
  assert(bytes<150000)
  // Donors remain independently streamable. No extra face, material or
  // previously attached terrain child may be changed by the transfer.
  for(const [page,blocks] of source)for(const b of blocks){
    if(!(b.ink instanceof Uint8Array))continue
    if(directory.hosts.some(h=>h.host===page&&h.chunk===b.chunk))continue
    const p=new Int16Array(b.position.length+18),ink=b.ink.slice()
    p.set(b.position);p.fill(123,b.position.length)
    assert.equal(fit.fit(page,b.chunk,b.part,p,ink,mat),undefined)
    assert(p.subarray(b.position.length).every(v=>v===123))
    assert.deepEqual(ink,b.ink)
    for(let i=0;i<b.part[0];i++){
      const removed=moved.delete(page+'/'+b.chunk+'/'+i)
      for(let k=0;k<9;k++)assert.equal(p[i*9+k],b.joined[i*9+(removed?k%3:k)])
    }
  }
  assert.equal(moved.size,0)
  mat.dispose()
})

test('ten upper trim faces only / measured gaps to brick and slab, all glass UVs unchanged',()=>{
  const {meta}=compileAtlas('content/campus/atlas.json'),reader=new SpatialPages(meta,'.')
  assert.equal(meta.geometry.sha256,plans.geometry)
  const layers=new SurfaceLayers(meta.geometry.sha256,{...gate,backings:[...gate.backings,...plans.backings]})
  const gaps:number[]=[]
  let extra=0
  for(const page of new Set(plans.backings.flatMap(p=>Object.keys(p.pages)))){
    const blocks=reader.blocks(reader.locate({page,chunk:0,sourceFace:0}))
    for(const b of blocks){
      if(!(b.ink instanceof Uint8Array))continue
      const [n,x,y,z,q]=b.part
      const uv=paneCorners(b.position,b.ink,x,y,z,q)
      const packed=layers.encode(page,b.chunk,n,b.ink,uv)
      if(!packed)continue
      extra+=packed.byteLength-(uv?.byteLength??0)
      for(let i=0;i<n;i++){
        if(packed[i*3]<=backingCorner){
          for(let k=0;k<3;k++)assert.equal(packed[i*3+k],uv?.[i*3+k]??0)
          continue
        }
        assert.equal(packed[i*3],packed[i*3+1])
        assert.equal(packed[i*3],packed[i*3+2])
        const code=(j:number)=>b.ink[j*12]*65536+b.ink[j*12+1]*256+b.ink[j*12+2]
        const bounds=(j:number,k:number)=>[b.position[9*j+k],b.position[9*j+k+3],b.position[9*j+k+6]]
        const depth=(j:number)=>z+q*b.position[9*j+2]
        const steel=code(i)===0x313538
        const gap=packed[i*3]-backingCorner
        gaps.push(gap)
        if(!steel)assert.equal(code(i),0xe9e5d8)
        const h=steel?35.482:gap===18?24.862:32.092
        const axis=(Math.min(...bounds(i,0))+Math.max(...bounds(i,0)))/2
        assert(bounds(i,2).every(a=>a===b.position[9*i+2]))
        let cover=false
        for(let j=0;j<n;j++){
          if(code(j)!==(steel?0x969185:0xb85641)||Math.round((depth(j)-depth(i))*1000)!==gap)continue
          if(!bounds(j,2).every(a=>a===b.position[9*j+2]))continue
          if(Math.min(...bounds(j,0))>=axis||Math.max(...bounds(j,0))<=axis)continue
          if(y+q*Math.min(...bounds(j,1))<h&&y+q*Math.max(...bounds(j,1))>h)cover=true
        }
        assert(cover,page+'/'+b.chunk+'/'+i)
      }
    }
  }
  assert.deepEqual(gaps.sort((a,b)=>a-b),[16,17,17,17,18,18,18,18,26,26])
  assert(extra<=21500)
})
