// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {flights,gateApron,gateContacts,gateFrame,gatePoint,gateRail,gateRailHeights} from '../src/content/huashanGate'
import type {Point} from '../src/content/xiyuanWest'

// Use a falling bed so a constant-height kerb cannot pass this test.
const bed=(x:number,z:number)=>-5.13+.019*(z+291)+.001*(x+1328)
const contacts=new Map<string,number[]>()
gateContacts((name,p)=>contacts.set(name,p),bed)
function includes(name:string,[x,y,z]:Point){
  const a=contacts.get(name)!
  for(let i=0;i<a.length;i+=3)if(Math.hypot(x-a[i],y-a[i+1],z-a[i+2])<1e-6)return true
  return false
}

test('Huashan east gate / footway follows the outside edge above the road coat',()=>{
  const {a,half,n}=flights[0]
  assert.equal(n,8)
  for(let i=0;i<=32;i++){
    const t=half*(i/16-1)
    const p=gateApron(t,bed),[x,y,z]=p
    const rise=y-bed(x,z)-.068
    assert(rise>.095&&rise<.11)
    assert(includes('huashan-entry',p))
    const toe=gatePoint(a,t,.055)
    assert(includes('huashan-entry',toe))
    assert(Math.abs(toe[1]-y)<.1*Math.hypot(toe[0]-x,toe[2]-z))
  }
})

test('Huashan east gate / handrails level off on the eighth riser and protect the landing',()=>{
  const {a,b,floor,top,n,half}=flights[0]
  assert.equal(gateRailHeights.length,5)
  for(const side of [-1,1]){
    const rail=gateRail(side),[foot,bend,end]=rail
    assert(Math.abs(foot[1]-floor-(top-floor)/n-.055)<1e-6)
    assert.equal(bend[1],end[1])
    const [station]=gateFrame(bend[0],bend[2])
    assert(station>b-(b-a)/n&&station<b)
    assert(gateFrame(end[0],end[2])[0]-station>1.5)
    for(const [x,y,z] of rail){
      const t=side*gateFrame(x,z)[1]
      assert(t>half-.14&&t<half)
      assert(includes('huashan-handrail',[x,y+gateRailHeights[4]+.027,z]))
    }
  }
})
