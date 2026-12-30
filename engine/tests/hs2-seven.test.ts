// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {build} from '../src/content/hs2Teaching'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import type {Point as P,WestGrade} from '../src/content/xiyuanWest'
import {Lot} from '../src/view/xiyuanWest'
import {checkTreeSeat,treeSeats} from './fixtures/hs2-trees'

const surface=surfaceFor(compile(loadSources('campus'),'campus'))!
const distance=(a:P,b:P)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const fromAxis=([x,,z]:P)=>(39.62*(z+151.87)-8.84*(x+920.15))/Math.hypot(39.62,8.84)

test('Yangzijiang Road / the low rail continues past the stair turn and stops at the grass',()=>{
  const rails:[P,P][]=[],risers:[P,P][]=[],upper:[P,P][]=[],barrier:P[]=[]
  build(surface,()=>undefined,(id,p)=>{
    if(id!=='hs2-teach-seven-wall')return
    for(let i=0;i<p.length;i+=3)barrier.push([p[i],p[i+1],p[i+2]])
  })
  build(surface,(p,name)=>{
    if(!name.includes('七号楼东山墙'))return
    const m=new Lot({surface} as WestGrade,p,0)
    m.pipe=(a,b,r)=>{
      if(r===.036&&fromAxis(a)<4&&fromAxis(b)<4)rails.push([a,b])
    }
    m.quad=(a,b,c,_d,ink)=>{
      if(ink!==0xd4d1c8&&ink!==0xd7d5ce)return
      // The return flight uses the same stone but starts across the landing.
      if(fromAxis(b)>6)upper.push([b,c])
      else risers.push([b,c])
    }
    return m
  })
  assert.equal(risers.length,6)
  assert.equal(upper.length,6)
  for(const [i,[l,r]]of upper.entries()){
    assert(Math.abs(l[0]+936.99+2.11*i/6)<.001&&Math.abs(l[2]+145.116)<.001)
    assert(Math.abs(l[1]-1.12-.896*i/6)<.001)
    assert(Math.abs(r[1]-l[1]-.896/6)<.001&&distance(l,r)<.001)
  }
  assert.equal(rails.length,3)
  for(const [l,r]of risers){
    assert(r[1]-l[1]>.15&&r[1]-l[1]<.18)
    assert(fromAxis(l)>3.68)
  }
  assert.deepEqual(rails[0][1],rails[1][0])
  assert.deepEqual(rails[1][1],rails[2][0])
  const [[foot,bend],,[,end]]=rails
  // The road-facing ends in f0560–0568 are separated by 6.17 m
  // after the bend. Allow the setback needed to clear the roadway.
  assert(Math.abs(distance(bend,end)-6.17)<.23)
  assert(Math.abs(foot[1]-1.16)<.04&&Math.abs(bend[1]-1.96)<.055&&Math.abs(end[1]-2.06)<.045)
  for(const p of rails.flat()){
    assert(fromAxis(p)>3.68&&fromAxis(p)<3.90)
    assert(barrier.some(q=>distance(p,q)<.001&&Math.abs(q[1]-p[1]-.014)<.001))
  }
})

test('Yangzijiang Road / the stair meets the existing upper approach and preserves the tree beds',()=>{
  const support=(x:number,z:number,h:number)=>assert(surface.levels(x,z).some(
    q=>q.id.startsWith('surface.hs2-teach-seven-deck.')&&Math.abs(q.y-h)<.01),[x,z,h].join())
  for(let j=1;j<=20;j++){
    const f=j/20
    support(-932.154-1.896*f,-149.45-.423*f,.244+.992*f)
    support(-935.3,-148.44+5.54*f,1.236-.116*f)
    support(-936.99-2.11*f,-143.993,1.12+.896*f)
  }
  support(-935.3,-140.1,1.12)
  for(const id of [671,672,8675,12250])checkTreeSeat(surface,treeSeats.find(s=>s[0]===id)!)
})
