// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {gateObjects} from '../src/adapters/gate'
import {readSpatialAsset} from '../src/content/compileAtlas'
import {type Page,type Atlas,unpack} from '../src/content/surface'
import {decodeFragment,type Fragment} from '../src/view/pageGeometry'
import {GateFit} from '../src/view/gateFit'
import fit from '../src/view/gateFit.json'
import {packAxis,meridian,LatheFinish} from '../src/view/latheFinish'
import {paneCorners} from '../src/view/glazing'

function decode(n:number){
  assert(n>=256&&n<65536)
  const f=n-256,x=f%128/63-1,z=Math.floor(f/128)%128/63-1,y=1-Math.abs(x)-Math.abs(z)
  const u=y<0?(1-Math.abs(z))*Math.sign(x):x
  const v=y<0?(1-Math.abs(x))*Math.sign(z):z
  return {axis:new T.Vector3(u,y,v).normalize(),role:1+Math.floor(f/16384)}
}

test('profile corners keep silhouette breaks while the bulb and rolled return interpolate',()=>{
  const profile=meridian([[0,1],[1,1],[1.8,1.2],[1.8,.7],[1,.7]])
  assert.equal(profile.end[0],profile.start[1])
  assert.notEqual(profile.end[1],profile.start[2])
  for(const role of [1,2,3])for(let x=-4;x<=4;x++)for(let y=-4;y<=4;y++)for(let z=-4;z<=4;z++){
    if(!(x||y||z))continue
    const d=decode(packAxis(x,y,z,role))
    assert.equal(d.role,role)
    assert(d.axis.dot(new T.Vector3(x,y,z).normalize())>.9993)
  }
})

test('signed groups preserve foliage, tape, soil, ordinary panes and all source vertices',()=>{
  const atlas:Atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
  const {entities,fragments}=gateObjects()
  atlas.fragments=fragments
  const wrong=new LatheFinish('different',atlas,entities)
  assert.deepEqual(wrong.prepare(fit.pages[0],[]).next(),{done:true,value:0})
  const surface=new GateFit(atlas.geometry.sha256,atlas,entities)
  const {header,data:src}=unpack<{pages:Page[]}>(readSpatialAsset(atlas.geometry))
  const material=new T.MeshBasicMaterial()
  let offset=0,stone=0,vessel=0,tape=0,soil=0,foot=0,leaves=0,bytes=0,total=0,creases=0,joints=0
  const points=new Map<string,[number,number]>()
  const dot=(a:number,b:number)=>decode(a).axis.dot(decode(b).axis)
  for(const row of header.pages){
    const at=offset,id=row[11]
    offset+=row[10]
    if(!fit.pages.includes(id))continue
    const {header:parts,data}=unpack<Fragment[]>(gunzipSync(src.subarray(at,offset)))
    let cursor=0
    const chunks=parts.map((part,i)=>{
      const [,x,y,z,h]=part
      const task=decodeFragment(data,cursor,part)
      let t=task.next()
      while(!t.done)t=task.next()
      cursor=t.value.at
      const {position,ink}=t.value
      const base=surface.fit(id,i,part,position,material)
      if(base){
        const g=base.mesh.geometry,attr=g.getAttribute('paneCorner')
        bytes+=attr.array.byteLength
        foot+=attr.count/3
        for(const code of attr.array)assert.equal(decode(code).role,3)
        g.dispose()
      }
      const corners=ink instanceof Uint8Array?paneCorners(position,ink,x,y,z,h):undefined
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.BufferAttribute(position,3))
      g.setAttribute('ink',new T.BufferAttribute(ink,4,true))
      if(corners)g.setAttribute('paneCorner',new T.BufferAttribute(corners,1))
      const mesh=new T.Mesh(g,material)
      mesh.position.set(x,y,z);mesh.scale.setScalar(h)
      return {mesh,bytes:0,p:position.slice(),inks:ink.slice(),corners}
    })
    const pass=surface.finish!.prepare(id,chunks)
    let result=pass.next()
    while(!result.done)result=pass.next()
    assert.equal(result.value,chunks.reduce((a,c)=>a+c.bytes,0))
    bytes+=result.value
    for(const [i,{mesh,inks,corners,p}] of chunks.entries()){
      const pos=mesh.geometry.getAttribute('position').array
      assert.deepEqual(pos,p)
      const ink=mesh.geometry.getAttribute('ink').array
      const now=mesh.geometry.getAttribute('paneCorner')?.array
      const ranges=fragments[id].filter(r=>r[0]===i)
      const s=mesh.scale.x
      for(let j=0;j<p.length/3;j++){
        const host=ranges.find(([,start,count])=>j>=start*3&&j<(start+count)*3)?.[3]
        const tag=inks[4*j+3],c=inks[4*j]*65536+inks[4*j+1]*256+inks[4*j+2]
        const stripe=c===0xeec533||c===0x282a2b
        const curved=host&&tag===19&&c!==0x352922
        if(host&&tag===0)leaves++
        if(host&&c===0x352922)soil++
        if(host&&stripe)tape++
        assert.equal(ink[4*j+3],tag)
        if(!curved||stripe)for(let k=0;k<3;k++)assert.equal(ink[4*j+k],inks[4*j+k])
        if(!curved){
          assert.equal(now?.[j]??0,corners?.[j]??0)
          continue
        }
        const code=now![j],d=decode(code)
        const u=mesh.position.x+p[3*j]*s,v=mesh.position.y+p[3*j+1]*s,w=mesh.position.z+p[3*j+2]*s
        if(host.startsWith('gate.stone.')){
          stone++
          const [x,y,z]=entities.find(e=>e.id===host)!.p
          assert.equal(d.role,1)
          assert(d.axis.dot(new T.Vector3(u-x,v-y,w-z).normalize())>.9993)
        }else{
          vessel++
          assert.equal(d.role,2)
        }
        const key=[host,Math.round(u*2000),Math.round(v*2000),Math.round(w*2000)].join('/')
        const other=points.get(key)
        if(other){
          if(other[0]!==i)joints++
          if(other[1]!==code){assert(dot(other[1],code)<.69);creases++}
        }else points.set(key,[i,code])
      }
      total+=p.length/9
      mesh.geometry.dispose()
    }
  }
  material.dispose()
  if(process.env.QA_METRICS)console.log({stone,vessel,tape,soil,foot,leaves,total,bytes,creases,joints})
  assert.deepEqual([stone,vessel,tape,soil,foot,leaves],
    [6*2064*3,18*936*3,6*480*3,18*36*3,1350,45362*3])
  assert(creases>0&&joints>0)
  assert(bytes<545000)
})
