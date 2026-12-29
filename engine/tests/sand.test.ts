// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {containsSand,SandBed,SAND_PIT} from '../src/systems/sand'

const {cx,cz,width,length,yaw}=SAND_PIT
function at(x:number,z:number):[number,number]{
  return [cx+Math.cos(yaw)*x+Math.sin(yaw)*z,cz-Math.sin(yaw)*x+Math.cos(yaw)*z]
}

test('a load leaves a sole-shaped depression and a smaller raised lip, not a rigid slab',()=>{
  const bed=new SandBed(),before=bed.heights.slice(),start=bed.contact(cx,cz)!
  bed.stamp(cx,cz,yaw,68,.6)
  const after=bed.contact(cx,cz)!
  assert(start.height-after.height>.01&&start.height-after.height<.025)
  assert(after.drag>0&&after.drag<start.drag)
  assert(bed.contact(...at(0,-.075))!.pressure>bed.contact(...at(.075,0))!.pressure)
  assert(bed.contact(...at(0,.08))!.pressure>0)
  let lost=0,rim=0
  for(let k=0;k<before.length;k++){
    const delta=bed.heights[k]-before[k]
    if(delta>0)rim+=delta
    else lost-=delta
  }
  assert(rim>0&&rim<lost)
  assert.equal(bed.revision,1)
  const other=new SandBed()
  assert.deepEqual(other.heights,before)
  bed.reset()
  assert.deepEqual(bed.heights,before)
  assert.equal(bed.contact(cx,cz)!.pressure,0)
})

test('mass, landing energy, hardening and bounded plastic deformation',()=>{
  const sink=(mass:number,speed:number)=>{
    const b=new SandBed(),y=b.contact(cx,cz)!.height
    b.stamp(cx,cz,0,mass,speed)
    return y-b.contact(cx,cz)!.height
  }
  assert(sink(80,.6)>sink(45,.6))
  assert(sink(65,3)>sink(65,.6))
  const bed=new SandBed()
  const load=()=>{
    const y=bed.contact(cx,cz)!.height
    bed.stamp(cx,cz,0,70,1)
    return y-bed.contact(cx,cz)!.height
  }
  assert(load()>load())
  for(let i=0;i<200;i++)load()
  assert(bed.heights.every(h=>Number.isFinite(h)&&h>=-.050001&&h<.04))
  assert(bed.pressure.every(p=>p>=0&&p<=1))
})

test('the rectangular boundary follows the runway and stops displacement at the rubber',()=>{
  const b=new SandBed()
  for(const sign of [-1,1]){
    const p=at(sign*(width/2+.001),sign*(length/2-.05))
    assert(!containsSand(...p))
    assert.equal(b.contact(...p),undefined)
    b.stamp(...at(sign*(width/2-.01),0),0,68,2)
    b.stamp(...at(0,sign*(length/2-.01)),0,68,2)
  }
  const before=b.revision
  b.stamp(50,50,0,70,2)
  assert.equal(before,b.revision)
  for(let j=0;j<b.nz;j++)for(const i of [0,b.nx-1])assert(Math.abs(b.heights[j*b.nx+i])<1e-7)
  for(let i=0;i<b.nx;i++)for(const j of [0,b.nz-1])assert(Math.abs(b.heights[j*b.nx+i])<1e-7)
})
