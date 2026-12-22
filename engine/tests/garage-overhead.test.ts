// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import type {Vec} from '../src/content/schema'
import {overheadLimit,type Overhead} from '../src/view/overhead'
import {garageClearance} from '../src/view/arena/garageCamera'
import {boards} from '../src/view/arena/garageFixtures'

// Independent brute-force check along the actual boom, including a pivot
// at the height of the sign. A distant sign cannot be in two places at once.
function sweep(p:Vec,q:Vec,b:Overhead){
  let best=Infinity
  const plane=b.bottom-.38,y=Math.min(plane,p[1])
  for(let i=1;i<=50000;i++){
    const t=i/50000
    const x=p[0]+t*(q[0]-p[0]),z=p[2]+t*(q[2]-p[2])
    const edge=Math.max(0,Math.abs(x-b.x)-b.width*.5-.38,Math.abs(z-b.z)-b.depth*.5-.38)
    best=Math.min(best,y+(plane+.37*edge-y)/t)
  }
  const exact=overheadLimit(p,q,b,.38,.37)
  assert(exact<=best+1e-8&&best-exact<.003,JSON.stringify({p,q,b,exact,best}))
  return exact
}

test('garage / one point of the boom must meet both edges of an overhead object',()=>{
  const b={bottom:2.38,x:0,z:0,width:2.4,depth:.14}
  assert(sweep([-3,1.1,3],[3,4,0],b)>2)
  assert(sweep([-3,2.1,4],[3,4,0],b)>2.1)
  assert.equal(sweep([-3,2.1,0],[3,4,0],b),2)
  assert.equal(sweep([0,.8,0],[0,4,0],b),2)
  assert.equal(sweep([3,1,0],[3,4,0],b),sweep([-3,1,0],[-3,4,0],b))
  for(const s of boards){
    sweep([s.x-3,s.bottom-.9,s.z+4.1],[s.x+1.8,5,s.z-1],s)
    sweep([s.x+1,s.bottom,s.z-8],[s.x-5,0,s.z+.8],s)
  }
})

test('garage / passing the stair sign from the adjacent driving lane never drops the ceiling',()=>{
  const sign=boards.find(r=>r.z===513.2)!
  const x=167.4875
  let last:number|undefined
  for(let i=0;i<=160;i++){
    const z=512.36+i*.005
    const pivot:Vec=[x,-1.6,z],eye:Vec=[x,3,z-9.85]
    const cap=garageClearance(pivot,eye)
    assert(cap!==undefined&&Number.isFinite(cap))
    assert(overheadLimit(pivot,eye,sign,.38,.37)>=cap-1e-7)
    if(last!==undefined)assert(Math.abs(last-cap)<.01,'z '+z+' dropped '+Math.abs(last-cap))
    last=cap
  }
  assert.equal(garageClearance([x,4,513],[x,6,505]),undefined)
})
