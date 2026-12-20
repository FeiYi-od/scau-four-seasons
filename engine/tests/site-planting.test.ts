// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {mapGround} from '../src/adapters/mapGround'
import {matchPlanting,plantingFor} from '../src/adapters/sitePlantings'
const def=compile(loadSources('campus'),'campus')
const atlas=def.atlas!,s=surfaceFor(def)!,plants=plantingFor(atlas)!
const pages=new SpatialPages(atlas,'.')
test('Site planting / the same 16 stems own both ends of their authored contact ranges',()=>{
  const contacts=new Map([...s.pages.values()].flat().map(p=>[p.key,p]))
  assert.equal(plants.trees.length,16)
  const seen=new Set<string>()
  for(const t of plants.trees){
    const [x,y,z]=t.p
    assert.ok(!seen.has(t.id));seen.add(t.id)
    const {ends,spans}=t.contact
    assert.ok(ends[0]<y&&ends[1]>y+1.5)
    let count=0
    for(const span of spans){
      const [id,start,n]=s.layers?.fit?.activeSpan(span)??span
      const row=contacts.get(id)
      assert.ok(row,id)
      const p=s.triangles(row)
      for(let i=9*start;i<9*(start+n);i+=3){
        assert.ok(Math.hypot(p[i]-x,p[i+2]-z)<.32,t.id)
        assert.ok(ends.some(h=>Math.abs(h-p[i+1])<.006),t.id)
      }
      count+=n
    }
    assert.equal(count,12)
    function query(f:object){
      const r=mapGround(def,{schema:1,...f})
      assert.ok(r.available)
      assert.equal(r.items[0]?.id,t.id,t.id)
      assert.equal(r.items[0]?.collision?.id,spans[0][0])
      assert.deepEqual(r.items[0].p,t.p)
    }
    query({id:t.id})
    query({hit:{point:[x+.1,y+2,z],treeRoot:t.p.map(Math.fround),treeCode:t.code,treeContact:atlas.contact.sha256}})
    query({kind:'tree',around:{center:t.id,radius:.5}})
  }
})
test('Site planting / index omits only source triangles and keeps all other addresses',()=>{
  let filtered=0,full=0
  const counts=new Map<number,number>()
  for(const [key,rows] of Object.entries(plants.spec.pages)){
    const blocks=pages.blocks(pages.locate({page:key,chunk:0,sourceFace:0}))
    for(const r of rows){
      const [chunk,n]=r
      assert.equal(blocks[chunk].part[0],n)
      assert.equal(blocks[chunk].part[5],0)
      const index=plants.indices(key,chunk,n,0)!
      if(!index.length)full++
      const retained=new Uint8Array(n).fill(1)
      for(let i=2;i<r.length;i+=3){
        retained.fill(0,r[i],r[i]+r[i+1])
        counts.set(r[i+2],r[i+1]+(counts.get(r[i+2])??0))
      }
      let a=0
      for(let j=0;j<n;j++)if(retained[j])for(let k=0;k<3;k++)assert.equal(index[a++],3*j+k)
      assert.equal(index.length,a)
      filtered+=n-index.length/3
    }
  }
  plants.trees.forEach((v,k)=>assert.equal(counts.get(k),v.faces))
  assert.equal(filtered,134852)
  assert.equal(full,46)
})
test('Site planting / changed map keeps original art, corrupt or conflicting masks cannot partially mount',()=>{
  const g={...atlas.geometry,sha256:'a'.repeat(64)}
  assert.equal(matchPlanting({...atlas,geometry:g},plants.spec),undefined)
  const row=Object.values(plants.spec.pages)[0][0]
  assert.throws(()=>plants.indices(Object.keys(plants.spec.pages)[0],row[0],row[1]+1,0))
  const dup=structuredClone(plants.spec)
  const pages=Object.values(dup.pages)[0];pages.push(pages[0])
  assert.throws(()=>matchPlanting(atlas,dup))
  const thin=structuredClone(plants.spec)
  Object.values(thin.pages)[0][0][3]--
  assert.throws(()=>matchPlanting(atlas,thin))
})
