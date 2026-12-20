// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {gateObjects} from '../src/adapters/gate'
import {readSpatialAsset} from '../src/content/compileAtlas'
import {type Page,type Atlas,unpack} from '../src/content/surface'
import {FixtureDistance} from '../src/view/fixtureDistance'
import {GateFit} from '../src/view/gateFit'
import {decodeFragment,type Fragment} from '../src/view/pageGeometry'

function boundaries(){
  const edges=new Set<string>()
  return {
    add(a:string,b:string){
      const key=a<b?a+'|'+b:b+'|'+a
      if(!edges.delete(key))edges.add(key)
    },
    vertices(){
      return new Set([...edges].flatMap(e=>e.split('|')))
    }
  }
}

test('the approach uses only signed source corners and opens no new seams, including at split planters',()=>{
  const atlas:Atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
  const {entities,fragments}=gateObjects()
  atlas.fragments=fragments
  assert.equal(new GateFit('other').distances(atlas,entities).size,0)
  const gate=new GateFit(atlas.geometry.sha256,atlas,entities)
  assert.equal(gate.distances(atlas,[]).size,0)
  const groups=gate.distances(atlas,entities)
  const page=Object.keys(fragments)[0]
  const [chunk,first,n,host]=fragments[page][0]
  assert.equal(gate.distances({...atlas,fragments:{[page]:[[chunk,first+1,n,host]]}},entities).size,0)
  const {header,data:src}=unpack<{pages:Page[]}>(readSpatialAsset(atlas.geometry))
  let offset=0,count=0,tris=0,bytes=0,ball=0,bowl=0,leaf=0,petal=0,tape=0
  const material=new T.MeshBasicMaterial()
  const saw=new Set<string>(),before=boundaries(),after=boundaries()
  for(const row of header.pages){
    const at=offset,id=row[11]
    offset+=row[10]
    const ranges=groups.get(id)
    if(!ranges)continue
    const {header:parts,data}=unpack<Fragment[]>(gunzipSync(src.subarray(at,offset)))
    let cursor=0
    const chunks=parts.map((part,i)=>{
      const [,x,y,z,s]=part
      const pass=decodeFragment(data,cursor,part)
      let t=pass.next()
      while(!t.done)t=pass.next()
      cursor=t.value.at
      const {position,ink}=t.value
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.BufferAttribute(position,3))
      g.setAttribute('ink',new T.BufferAttribute(ink,4,true))
      const mesh=new T.Mesh(g,material)
      mesh.position.set(x,y,z);mesh.scale.setScalar(s)
      const foot=gate.fit(id,i,part,position,material)?.mesh.geometry
      return {mesh,foot,bytes:0}
    })
    const prep=gate.finish!.prepare(id,chunks)
    while(!prep.next().done){}
    for(const [i,spans] of ranges){
      const {mesh,foot}=chunks[i],full=mesh.geometry
      const view=new FixtureDistance(mesh,spans,foot)
      count++
      bytes+=view.bytes
      tris+=view.count
      for(const [d,expected] of [[12,false],[22,false],[23,false],[23.1,true],[22,true],[21,false],[99,true]] as const){
        view.select(d,21,true)
        assert.equal(view.active,expected)
        assert.equal(mesh.geometry,expected?view.geometry:full)
      }
      const g=mesh.geometry
      assert.equal(g.userData.sourceCorners,true)
      for(const key in g.attributes)assert.equal(g.attributes[key],full.attributes[key])
      const idx=g.index!.array,ink=g.getAttribute('ink').array,p=g.getAttribute('position').array
      const swatch=(v:number)=>ink[v*4]*65536+ink[v*4+1]*256+ink[v*4+2]
      const point=(v:number)=>[mesh.position.x,mesh.position.y,mesh.position.z].map((o,k)=>Math.round(o*2000+p[3*v+k])).join(',')
      const host=(v:number)=>fragments[id].find(([part,a,n])=>part===i&&v>=a*3&&v<(a+n)*3)?.[3]
      function measure(a:number,b:number,c:number,outline:ReturnType<typeof boundaries>){
        const [u,v,w]=[a,b,c].map(point)
        outline.add(u,v);outline.add(v,w);outline.add(w,u)
      }
      for(const span of spans)for(let f=span.first;f<span.end;f++){
        if(ink[12*f+3]===19)measure(3*f,3*f+1,3*f+2,before)
      }
      for(let k=0;k<idx.length;k+=3){
        const a=idx[k],b=idx[k+1],c=idx[k+2],key=host(a)
        assert(key)
        assert.equal(host(b),key)
        assert.equal(host(c),key)
        saw.add(key)
        const tag=ink[4*a+3]
        for(const u of [b,c])assert.equal(ink[4*u+3],tag)
        if(tag===19){
          measure(a,b,c,after)
          if(key.includes('.stone.'))ball++
          else bowl++
          if(swatch(a)===0xeec533||swatch(a)===0x282a2b){
            tape++
            assert.equal(swatch(b),swatch(a))
            assert.equal(swatch(c),swatch(a))
          }
        }else if(ink[4*a]>ink[4*a+1])petal++
        else leaf++
      }
      view.dispose()
      foot?.dispose()
    }
  }
  material.dispose()
  const srcBoundary=before.vertices(),lowBoundary=after.vertices()
  const tears=[...lowBoundary].filter(v=>!srcBoundary.has(v))
  if(process.env.QA_METRICS)console.log({count,tris,bytes,ball,bowl,leaf,petal,tape,edges:[srcBoundary.size,lowBoundary.size],tears:tears.length})
  assert.deepEqual(tears,[])
  assert.equal(count,8)
  assert.equal(saw.size,24)
  assert(tape>0&&petal>0&&leaf>0)
  assert(tris<26000&&bytes<148000)
})
