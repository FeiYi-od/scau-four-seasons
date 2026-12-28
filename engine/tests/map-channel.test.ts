// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {WaterField} from '../src/content/water'
import {addCrossings} from '../src/view/crossings'
import {channelBanks,channelReserve,bridgeCuts} from '../src/view/grounds/channel'
import plan from '../src/view/grounds/channel.json'
import tributary from '../src/view/grounds/tributary.json'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,land=surfaceFor(def)!
const stale={...atlas,geometry:{...atlas.geometry,sha256:'0'.repeat(64)}}

for(const route of [
  {name:'Qilin',body:'campus.water.p960.m577',plan,segments:325,triangles:662,maxOffset:.16,maxHeight:3.9},
  {name:'Poyang Road',body:'campus.water.m304.p276',plan:tributary,segments:30,triangles:78,maxOffset:.074,maxHeight:2.019}
])test(route.name+' / both banks follow original water edges and preserve every earlier child address',()=>{
  assert.equal(route.plan.geometry,atlas.geometry.sha256)
  assert.equal(route.plan.navigation,atlas.navigation?.sha256)
  const pages=new SpatialPages(atlas,'.'),water=WaterField.for(def,land)
  const wet=water.bodies.find(b=>b.id===route.body)!.faces.flat()
  let segments=0,triangles=0
  const blocks:Record<string,Record<string,{frame:number[];edges:number[][];joins?:number[][]}>>=route.plan.blocks
  for(const [page,rows] of Object.entries(blocks)){
    let reserve=0
    for(const [num,block] of Object.entries(rows)){
      const chunk=+num,ref=pages.locate({page,chunk,sourceFace:0})
      const {fragment,part,position,ink}=pages.blocks(ref)[chunk]
      const [n,x,y,z,q]=part
      assert(ink instanceof Uint8Array)
      assert.equal(ref.level,0)
      assert.deepEqual(block.frame,[fragment,n,q])
      assert.equal(channelBanks(stale,page,chunk,fragment,part,position,ink),undefined)
      assert.throws(()=>channelBanks(atlas,page,chunk,fragment+1,part,position,ink),/Stale/)
      // A previous drape operation may already own appended triangles.
      const p=new Int16Array(9*(n+2)),coat=new Uint8Array(12*(n+2))
      p.set(position);coat.set(ink)
      p.set(position.subarray(0,18),n*9);coat.set(ink.subarray(0,24),n*12)
      const bank=channelBanks(atlas,page,chunk,fragment,part,p,coat,Uint32Array.of(0))!
      assert.deepEqual(bank.position.subarray(0,p.length),p)
      assert.deepEqual(bank.ink.subarray(0,coat.length),coat)
      assert.equal(bank.parents[0],0)
      assert.equal(bank.position.length,p.length+bank.extra*9)
      assert.equal(bank.ink.length,coat.length+bank.extra*12)
      assert.equal(bank.parents.length,1+bank.extra/2)
      let added=0
      for(const [key,flags,...row] of block.edges){
        const face=Math.floor(key/3),side=key%3
        assert.ok(face>=0&&face<n&&ink[face*12+3]===3)
        const ends=[side,(side+1)%3].map(i=>{
          const k=9*face+3*i,X=x+q*p[k],Y=y+q*p[k+1],Z=z+q*p[k+2]
          assert.ok(wet.some(([a,b,c])=>Math.hypot(a-X,b-Y,c-Z)<.002))
          return [X,Y,Z]
        })
        const [[ax,ay,az],[bx,by,bz]]=ends
        const dx=bx-ax,dz=bz-az,length=Math.hypot(dx,dz)
        const matched:{station:number;gap:number}[]=[]
        for(let ptr=0;ptr<row.length;ptr+=9){
          assert.equal(bank.parents[1+Math.floor(added/2)],face)
          const start=p.length+9*added,paint=coat.length+12*added
          const points=[0,3,6].map(j=>{
            const X=x+q*bank.position[start+j],Y=y+q*bank.position[start+j+1],Z=z+q*bank.position[start+j+2]
            const t=((X-ax)*dx+(Z-az)*dz)/(length*length),cross=Math.abs((X-ax)*dz-(Z-az)*dx)/length
            const error=Math.abs(Y-ay-t*(by-ay))
            assert.ok(cross<route.maxOffset&&error<route.maxHeight)
            if(cross<.002){
              // A coincident historic water edge is insufficient. Confirm
              // contact with the actual, unrounded simulation triangle.
              const hit=water.at(X,Z)
              if(hit?.body.id===route.body&&Math.abs(Y-hit.level)<.002)
                matched.push({station:t,gap:Y-hit.level})
            }
            const kind=bank.ink[paint+4*(j/3)+3]
            assert.ok(kind===88||kind===9&&!(flags&1))
            return new T.Vector3(X,Y,Z)
          })
          assert.ok(new T.Triangle(...points).getArea()>1e-6)
          added++
        }
        matched.sort((a,b)=>a.station-b.station)
        assert.ok(matched.length>=2&&matched[0].station<matched.at(-1)!.station)
        assert.ok((flags&2?1:-1)*matched[0].gap>=-1e-8)
        assert.ok((flags&4?1:-1)*matched.at(-1)!.gap>=-1e-8)
        segments++
      }
      if(page==='f2ae2015d07781e6'&&chunk===4){
        // The wet corner is below the bridge. Close only the 9 mm
        // difference between original grass face 3 and stone face 57.
        const pier=pages.blocks(pages.locate({page:'99b0259b1297729e',chunk:1,sourceFace:57}))[1]
        const physical=(src:Int16Array,part:number[],i:number)=>[0,1,2].map(k=>
          Math.round(1000*(part[1+k]+src[i+k]*part[4])))
        const a=physical(position,part,3*9+6),b=physical(position,part,3*9)
        const c=physical(pier.position,pier.part,57*9+3),d=physical(pier.position,pier.part,57*9+6)
        assert.deepEqual(a,d)
        assert.deepEqual(c,[b[0],b[1]+9,b[2]])
        const start=p.length+9*added,m=[b[0],b[1]+5,b[2]]
        assert.deepEqual(Array.from({length:6},(_,i)=>physical(bank.position,part,start+i*3)),[a,b,m,a,m,c])
        assert.equal(bank.parents[1+added/2],3)
        added+=2
      }
      if(page==='bbabc238a88025e1'){
        // The old walls and the protected bridge faces were included in
        // the byte comparisons above. At both mouths the higher surface
        // must meet the lower lake along the exact shared boundary.
        assert.ok(block.joins)
        assert.equal(block.joins.length,chunk===1?3:2)
        for(const [key,code,u,v] of block.joins){
          const face=Math.floor(key/3)
          assert.deepEqual([code,u,v],[3,-490,-490])
          assert.ok(chunk===1?[700,701].includes(face):chunk===2&&face===316)
          assert.equal(ink[12*face+3],3)
          assert.equal(bank.parents[1+added/2],face)
          const vertex=(buffer:Int16Array,offset:number)=>
            [x+buffer[offset]*q,y+buffer[offset+1]*q,z+buffer[offset+2]*q]
          const start=p.length+9*added
          for(const [i,side] of [key%3,(key+1)%3].entries()){
            const old=vertex(position,9*face+3*side)
            const upper=vertex(bank.position,start+3*i),lower=vertex(bank.position,start+6+6*i)
            assert.deepEqual(upper,old)
            assert.equal(lower[0],upper[0])
            assert.equal(lower[2],upper[2])
            assert.ok(Math.abs(upper[1]-lower[1]-.49)<1e-6)
            for(const [X,Y,Z] of [lower,upper])
              assert.ok(wet.some(([a,b,c])=>Math.hypot(a-X,b-Y,c-Z)<.0002))
          }
          added+=2
        }
      }
      assert.equal(added,bank.extra)
      reserve+=added
    }
    assert.equal(channelReserve(stale,page),0)
    assert.equal(channelReserve(atlas,page),reserve)
    triangles+=reserve
  }
  assert.equal(segments,route.segments)
  assert.equal(triangles,route.triangles)
})

test('Qilin / every asphalt edge owns both deck joints even where the kerb shares its XZ',()=>{
  const pages=new SpatialPages(atlas,'.')
  const short=plan.cuts['694564812'],long=plan.cuts['896046315']
  function check(page:string,chunk:number,faces:number[],lip:number[][]){
    const ref=pages.locate({page,chunk,sourceFace:0})
    const {position,ink,part}=pages.blocks(ref)[chunk]
    for(const [i,face] of faces.entries()){
      assert.equal(ink[face*12+3],5)
      // The original asphalt sheet has unique, quantised 3D corners.
      // A shared plan coordinate alone can select the adjacent paver.
      for(const end of [lip[i+1],lip[i+2]]){
        assert.ok([0,3,6].some(j=>end.every((v,k)=>
          Math.abs(v-part[k+1]-position[face*9+j+k]*part[4])<1e-6)))
      }
    }
  }
  check('99b0259b1297729e',1,[80,79],short[0])
  check('99b0259b1297729e',1,[77],short[1])
  check('ee361a7a7d8d44b5',16,[135,134,140],long[0])
  check('f2ae2015d07781e6',1,[165,166],long[1])
})

test('Qilin / only the actual opening is bridged and every sampled lane agrees with its support',()=>{
  const roads=land.roads!,scene=new T.Scene(),fallback=new T.Scene()
  const shared=new T.ShaderMaterial({side:T.DoubleSide})
  addCrossings(roads,scene,atlas,shared)
  addCrossings(roads,fallback,stale,shared)
  assert.equal(scene.children.length,2)
  const cast=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
  let probes=0
  for(const [index,{id,width,sides:[left]}] of roads.meta.crossings.entries()){
    const deck=scene.children[index] as T.Mesh,other=fallback.children[index] as T.Mesh
    assert.equal(deck.name,'campus.crossing.'+id)
    assert.equal(deck.material,shared)
    assert.ok(deck.geometry.getAttribute('ink').normalized)
    assert.equal(other.name,deck.name)
    assert.ok(other.geometry.hasAttribute('color')&&!other.geometry.hasAttribute('ink'))
    assert.equal(bridgeCuts(id,stale),undefined)
    assert.equal(bridgeCuts(id,{...atlas,navigation:undefined}),undefined)
    const cuts=bridgeCuts(id,atlas)!
    const [x0,,z0]=left[0],dx=left.at(-1)![0]-x0,dz=left.at(-1)![2]-z0,length=Math.hypot(dx,dz)
    const station=([x,,z]:number[])=>((x-x0)*dx+(z-z0)*dz)/length
    const across=([x,,z]:number[])=>((z-z0)*dx-(x-x0)*dz)/length
    for(let k=1;k<16;k++){
      const v=width*k/16
      if(v<.38||v>width-.38)continue // outside the two painted edge lines
      const [lo,hi]=cuts.map(edge=>{
        const i=edge.findIndex(point=>across(point)>=v),a=edge[i-1],b=edge[i]
        const t=(v-across(a))/(across(b)-across(a))
        return station(a)+(station(b)-station(a))*t
      })
      // Include one sample outside each skewed boundary. The WSP approach
      // owns both outer samples; a second surface would overlap it.
      for(let j=-1;j<42;j++){
        const u=lo+(hi-lo)*(j+.42)/41,x=x0+(u*dx-v*dz)/length,z=z0+(u*dz+v*dx)/length
        cast.ray.origin.set(x,0,z)
        const hits=cast.intersectObject(deck,false)
        assert.equal(hits.length,j>=0&&j<41?1:0)
        if(hits.length)assert.ok(Math.abs(hits[0].point.y-land.height(x,z))<.015)
        probes++
      }
    }
    deck.geometry.dispose();other.geometry.dispose()
    assert.ok(other.material instanceof T.MeshLambertMaterial)
    other.material.dispose()
  }
  shared.dispose()
  assert.equal(probes,1204)
})
