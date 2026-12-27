// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {groundProjection,originalFace} from '../src/adapters/mapGroundProjection'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {rimReplacement} from '../src/content/groundRims'
import {pavingEnd} from '../src/content/pavingEnds'

const world=compile(loadSources('campus'),'campus'),atlas=world.atlas!,s=surfaceFor(world)!
const pages=new SpatialPages(atlas,'.')
const ends=[
  ['3b1e156dbffcd536',16,273,1963,1],
  ['28c8e109d0d07c8d',9,472,2431,1],
  ['50be594b8b6b083f',20,367,3327,1],
  ['4d7c450bc290119b',0,252,1824,0],
  ['e26ddfe1439a26aa',7,254,1811,0],
  ['7a6c8c514aba2cf5',10,413,1259,1],
  ['ebc531eed754f266',3,156,1305,1]
]as const

// stone -> [old command stamp, old triangles, extended triangles].
// Earlier maps have only the clipped side. Never accept an arbitrary
// triangle count or use a replacement on a neighbouring parent.
const returns=new Map<number,[number,number,number]>([
  [367,[3815139114,4,6]],[472,[3134456019,4,11]],[252,[405708185,3,6]],
  [254,[3834832396,4,10]],[413,[247514765,3,10]]
])

// [native turf donor, fixed axis, fixed ordinate, triangles].
const lawns=new Map<number,[number,number,number,number][]>([
  [252,[[1824,0,-194000,6]]],
  [254,[[1810,2,770000,4],[1821,2,782000,3]]],
  [413,[[1247,2,946000,4],[1259,0,2278000,9]]]
])

function physical(page:string,chunk:number){
  const ref=pages.locate({page,chunk,sourceFace:0})
  const apply=groundProjection(atlas,s,ref.bounds)
  for(const b of pages.blocks(ref)){
    if(b.part[5]!==0||!(b.ink instanceof Uint8Array))continue
    const mesh=apply(b.chunk,b.fragment,b.part,b.position.slice(),b.ink.slice())
    if(b.chunk!==chunk)continue
    const [n,x,y,z,q]=b.part
    function point(i:number,k:number){
      const p=mesh.position,a=i*9+k*3
      return [x+p[a]*q,y+p[a+1]*q,z+p[a+2]*q].map(v=>Math.round(v*2000))
    }
    const children=(id:number)=>{
      const out:number[]=[]
      for(let i=n;i<mesh.position.length/9;i++)if(originalFace(i,n,mesh.parents)===id)out.push(i)
      return out
    }
    return {point,children}
  }
  throw Error('missing source '+page)
}

test('Seven clipped verges / only the named stone is recut and every edge meets the real grass tip',()=>{
  const rims=s.layers!.relief!.groundEdges!.rims!
  let retained=0
  for(const [page,k,stone,grass,side] of ends){
    const block=rims.get(page,k)!,match=pavingEnd(block)!
    const {point,children}=physical(page,k)
    assert.equal(match.cut(stone),true)
    assert.equal(match.cut(grass),false)
    assert.deepEqual(point(stone,0),point(stone,1))
    const all=children(stone),ids=all.filter(i=>i>=block[4])
    // Dingying keeps its existing return on the other side of 254.
    const command=block[6].find(row=>row[1]===stone)!
    const extension=returns.get(stone)
    const extended=extension&&command[2]!==extension[0]
    const count=extended?extension[2]:extension?.[1]??4
    assert.equal(command[3].length,9*count)
    assert.equal(ids.length,2*Math.ceil(count/2))
    assert.equal(all.length,ids.length+(stone===254?2:0))
    const prior=structuredClone(block)
    const turf=[...lawns.get(stone)??[]]
    if(stone===254&&block[6].some(q=>q[1]===1820)){
      turf.push([1820,2,786000,3])
      const priorBed=structuredClone(block)
      priorBed[6]=priorBed[6].filter(row=>row[1]!==1820)
      assert.match(pavingEnd(priorBed)!.recipe(1820),/ground_rims\.py/)
      assert.match(pavingEnd(priorBed)!.recipe(1821),/paving_ends\.py/)
    }
    if(stone===156&&block[6].some(row=>row[1]===1305)){
      // Only the wall was added. Both native tops and the clipped stone
      // remain available at their original addresses.
      assert.match(match.recipe(1305),/paving_ends\.py/)
      assert(!match.cut(346)&&!match.cut(1305))
      assert.deepEqual(point(346,0),[-236000,13984,-1122000])
      assert.deepEqual(point(1305,0),[-236980,13876,-1122000])
      const walls=children(1305).filter(i=>i>=block[4])
      assert.equal(walls.length,4)
      assert.deepEqual(walls.map(i=>{
        const [a,b,c]=[0,1,2].map(j=>point(i,j))
        for(const v of [a,b,c])assert.equal(v[2],-1122000)
        return Math.sign((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))
      }),[-1,-1,1,1])
      const damaged=structuredClone(block)
      damaged[6].find(row=>row[1]===1305)![3][1]++
      assert.throws(()=>rimReplacement(damaged),/Unverified paving/)
      prior[6]=prior[6].filter(row=>row[1]!==1305)
      assert.match(pavingEnd(prior)!.recipe(1305),/ground_rims\.py/)
    }
    if(stone===273&&block[6].length>1){
      // The four longer turf triangles now meet at every surveyed knot.
      for(const [id,n] of [[534,2],[625,2],[1964,3],[1970,3]]){
        assert(match.cut(id))
        assert.match(match.recipe(id),/paving_ends\.py/)
        assert.deepEqual(point(id,0),point(id,1))
        const split=children(id).filter(i=>i>=block[4])
        assert.equal(split.length,2*Math.ceil(n/2))
        for(let j=1;j<n;j++)assert.deepEqual(point(split[j-1],1),point(split[j],0))
      }
      prior[6]=prior[6].filter(q=>q[1]===stone)
      assert(!pavingEnd(prior)!.cut(1964))
      const partial=structuredClone(block)
      partial[6].pop()
      assert.throws(()=>rimReplacement(partial),/Unverified paving/)
    }
    if(turf.some(([id])=>block[6].some(q=>q[1]===id))){
      assert(extended)
      for(const [id,axis,level,n] of turf){
        const row=block[6].find(q=>q[1]===id)!
        assert.equal(row[0],id)
        assert.equal(row[3].length,n*9)
        assert.equal(match.cut(id),false)
        assert.match(match.recipe(id),/paving_ends\.py/)
        assert.notDeepEqual(point(id,0),point(id,1))
        const walls=children(id).filter(i=>i>=block[4])
        assert.equal(walls.length,2*Math.ceil(n/2))
        for(const i of walls.slice(0,n)){
          const [a,b,c]=[0,1,2].map(j=>point(i,j))
          for(const v of [a,b,c])assert.equal(v[axis],level)
          const m=2-axis
          assert((b[m]-a[m])*(c[1]-a[1])!==(b[1]-a[1])*(c[m]-a[m]))
        }
        const changed=structuredClone(block)
        changed[6].find(q=>q[1]===id)![3][1]++
        assert.throws(()=>rimReplacement(changed),/Unverified paving/)
      }
      prior[6]=prior[6].filter(q=>!turf.some(([id])=>q[1]===id))
      if(stone===254&&command[2]===1577910147){
        // A re-seated bed must include its full signed course. Recover
        // the preceding packet to verify both earlier generations.
        assert.throws(()=>pavingEnd(prior),/Unverified paving/)
        const row=prior[6].find(q=>q[1]===stone)!
        row[2]=3099921990
        row[3].splice(36,54,
          25770,-630,-18000,24800,-626,-16600,24897,-648,-16740,
          25770,-630,-18000,24897,-648,-16740,25285,-690,-17300,
          25770,-630,-18000,25285,-690,-17300,25770,-686,-18000,
          24800,-626,-16600,24800,-655,-16600,24897,-648,-16740,
          24897,-648,-16740,24994,-681,-16880,25091,-686,-17020,
          24897,-648,-16740,25091,-686,-17020,25285,-690,-17300)
        const previous=structuredClone(block)
        previous[6]=previous[6].filter(q=>q[1]!==1820).map(q=>q[1]===stone?row:q)
        assert.match(pavingEnd(previous)!.recipe(1810),/paving_ends\.py/)
      }
      const earlier=pavingEnd(prior)!
      assert(earlier.cut(stone))
      for(const [id] of turf)assert.match(earlier.recipe(id),/ground_rims\.py/)
    }
    if(extended){
      // Exact old packet, including every pre-existing neighbouring command.
      const clipped=structuredClone(prior)
      const row=clipped[6].find(r=>r[1]===stone)!
      row[2]=extension[0]
      row[3].length=extension[1]*9
      assert.equal(pavingEnd(clipped)!.cut(stone),true)
      const tampered=structuredClone(block)
      const payload=tampered[6].find(r=>r[1]===stone)![3]
      payload[payload.length-1]++
      assert.throws(()=>rimReplacement(tampered),/Unverified paving/)
      for(const id of ids.slice(extension[1],count)){
        const [a,b,c]=[0,1,2].map(j=>point(id,j))
        const u=b.map((n,i)=>n-a[i]),v=c.map((n,i)=>n-a[i])
        assert(u[0]*v[2]===v[0]*u[2],'vertical only')
        assert(u[1]*v[2]!==u[2]*v[1]||u[0]*v[1]!==u[1]*v[0])
      }
    }
    // Child tops meet each other on an entire edge; the short end is
    // shared with the exact lawn point in elevation or a vertical side.
    assert.deepEqual(point(ids[0],1),point(ids[1],0))
    assert.deepEqual(point(ids[0],2),point(ids[1],2))
    for(const corner of [side,(side+1)%3]){
      const knot=point(grass,corner)
      assert(ids.some(i=>[0,1,2].some(j=>point(i,j).every((x,a)=>x===knot[a]))))
    }
    const previous=structuredClone(prior)
    previous[6]=previous[6].filter(row=>row[1]!==stone)
    if(previous[6].length){
      assert.equal(rimReplacement(previous),undefined)
      for(const [,source] of previous[6]){
        assert.equal(match.cut(source),false)
        assert.match(match.recipe(source),/ground_rims\.py/)
      }
      retained++
    }
    const wrong=structuredClone(block)
    wrong[6].find(q=>q[1]===stone)![3][0]++
    assert.throws(()=>rimReplacement(wrong),/Unverified paving/)
  }
  assert.equal(retained,3)
})

test('Taishan 20 / the intruding grass ring clears the original stone, including the old 58mm spike',()=>{
  const {point}=physical('7a6c8c514aba2cf5',10)
  for(const [i,j] of [[585,2],[587,0],[588,0]])
    assert.deepEqual(point(i,j),[2280500,-17964,937000])
  for(const [i,j] of [[583,2],[585,0],[586,0]])
    assert.deepEqual(point(i,j),[2280248,-17960,937000])
  for(const [i,j] of [[581,2],[583,0],[584,0]])
    assert.deepEqual(point(i,j),[2280000,-17956,937000])
})

test('Dingying and Taishan 20 / both grass courses share every lowered corner',()=>{
  const {point}=physical('e26ddfe1439a26aa',7)
  const west=physical('7a6c8c514aba2cf5',10).point
  const block=s.layers!.relief!.groundEdges!.rims!.get('e26ddfe1439a26aa',7)!
  const seated=block[6].find(q=>q[1]===254)![2]===1577910147
  const end=[-388500,seated?-3242:-3178,772500],far=[-388000,-3358,772000]
  const mid=end.map((value,i)=>(value+far[i])/2)
  for(const [i,j] of [[618,2],[625,0],[626,0],[627,0],[635,1]])assert.deepEqual(point(i,j),end)
  for(const i of [626,630])assert.deepEqual(point(i,2),mid)
  assert.deepEqual(point(630,1),far)
  assert.deepEqual(point(626,1),point(630,0))
  assert.deepEqual(west(565,0),[2278000,seated?-17892:-17876,936000])
  assert.deepEqual(west(565,0),west(566,1))
})
