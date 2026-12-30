// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {groundProjection,originalFace} from '../src/adapters/mapGroundProjection'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'

const world=compile(loadSources('campus'),'campus'),atlas=world.atlas!,s=surfaceFor(world)!
const pages=new SpatialPages(atlas,'.')
const fine='bbed05e86178bc78',coarse='1a46c56d7a480428'

// Reuse the complete page projection. These two slabs are not in the
// same detail level or even on the same local coordinate lattice.
function inspect(page:string,chunk:number){
  const ref=pages.locate({page,chunk,sourceFace:0}),apply=groundProjection(atlas,s,ref.bounds)
  for(const b of pages.blocks(ref)){
    if(b.part[5]!==0||!(b.ink instanceof Uint8Array))continue
    const mesh=apply(b.chunk,b.fragment,b.part,b.position.slice(),b.ink.slice())
    if(b.chunk!==chunk)continue
    const [n,x,y,z,q]=b.part,offsets=[x,y,z]
    const face=(id:number)=>Array.from(mesh.position.subarray(id*9,id*9+9),
      (value,i)=>Math.round(2000*(offsets[i%3]+q*value)))
    const pieces=(id:number)=>{
      const out:number[][]=[]
      for(let i=n;i<mesh.position.length/9;i++)
        if(originalFace(i,n,mesh.parents)===id)out.push(face(i))
      return out
    }
    return {face,pieces,q}
  }
  throw Error('Missing installed dry course '+page+'/'+chunk)
}

const lo=inspect(coarse,6),hi=inspect(fine,2)
test('East walk / the stone and original soil meet over the whole signed edge',()=>{
  assert.equal(lo.q,.002)
  assert.equal(hi.q,.0005)
  const stone=hi.face(3),soil=lo.face(336)
  const a=stone.slice(6),b=stone.slice(0,3),d=soil.slice(0,3),c=soil.slice(3,6)
  assert.deepEqual([a,b],[[1917800,-9860,599200],[1908000,-9660,600800]])
  assert.deepEqual([c,d],[[1917800,-9864,599200],[1908000,-9668,600800]])
  assert.deepEqual(hi.pieces(3),[[...a,...c,...b],[...b,...d,...c]])
  assert.equal(lo.pieces(336).length,0)
})

test('East walk / a coarse crossing resolves at an existing earth corner with no second step',()=>{
  const corner=[1896400,-9448,602400]
  for(const [i,j] of [[324,0],[326,2],[327,2],[329,1],[347,1],[348,2],[349,2]])
    assert.deepEqual(lo.face(i).slice(3*j,3*j+3),corner)
  const a=lo.face(347).slice(0,3),b=lo.face(327).slice(0,3)
  assert.deepEqual([a,b],[[1908000,-9660,600800],[1908000,-9668,600800]])
  assert.deepEqual(lo.pieces(347),[[...a,...b,...corner],[...corner,...corner,...b]])
  assert.deepEqual(lo.pieces(348),[])
  assert(!s.isWet(948.2,301.2))
  assert(Math.abs(s.height(948.2,301.2)+4.72)<1e-6)
})

test('Huijing / the signed residential earth, not the neighbour page, owns the west lip',()=>{
  const table=s.layers!.relief!.groundEdges!,read=(key:string,chunk:number)=>{
    const values=table.get(key,chunk)![7],result=new Map<number,number[]>()
    for(let k=0,id=-1;k<values.length;k+=3){
      id+=values[k]
      result.set(id,values.slice(k+1,k+3))
    }
    return result
  }
  const signed=read('e28c7efe0b05a4f0',4)
  assert.deepEqual(signed.get(4),[4,8])
  assert.deepEqual(signed.get(304*3+1),[-4,-4])
  assert.equal(read('fbb0c1336beeb563',2).has(5),false)
})
