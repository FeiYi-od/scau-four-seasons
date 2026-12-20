// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import R from '@dimforge/rapier3d-compat'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {type Physics,ready} from '../src/kernel/physics'
import {rot,vadd,xyz} from '../src/kernel/math'
import {doorRange,openingFits} from '../src/systems/doorSweep'
import {toVehicle,vehicleQ} from '../src/systems/riding'

await ready()
const cars=compile(loadSources('campus'),'campus').entities.filter(e=>e.ride?.cabin?.door)
assert(cars.length>=4)
test('hinged door / mirror the whole arc on banked roads, detect a partial opening and a mid-leaf obstruction',()=>{
  for(const e of cars)for(const side of [-1,1])for(const yaw of [0,1.294,-1.67]){
    const foot:Vec=[51,-2,2.1],v={yaw,pitch:.1,roll:-.122}
    const at=(pt:Vec)=>vadd(foot,toVehicle(pt,yaw,v.pitch,v.roll))
    const door=e.ride!.cabin!.door!,{tip,hinge}=door
    const a=tip[0]-hinge[0],b=tip[2]-hinge[2]
    const reach=a*Math.cos(door.yaw)+b*Math.sin(door.yaw)
    const probe=(local:Vec,shape:R.Shape)=>{
      const centre=xyz(at(local)),q=rot(vehicleQ(yaw,v.pitch,v.roll))
      const p={blocked:((pos,trial,ignore,angle)=>{
        assert.deepEqual(ignore,['player',e.id])
        return shape.intersectsShape(centre,q,trial,xyz(pos),rot(angle!))?'barrier':null
      }) as Physics['blocked']} as Physics
      assert.equal(doorRange(p,e,foot,v,-side),1)
      return doorRange(p,e,foot,v,side)
    }
    const fence=(dx:number)=>probe([side*(hinge[0]+dx+.02),.89,0],new R.Cuboid(.02,.67,2.5))
    assert.equal(fence(reach+.25),1)
    assert.equal(fence(.49),0)
    const partial=fence(reach+.028)
    assert(partial<1&&partial>0&&openingFits(door,partial),e.id+' partial '+partial)
    // A bollard halfway along the door misses both the hinge and tip.
    const angle=door.yaw*.49
    const middle:Vec=[side*(hinge[0]+.58*(Math.cos(angle)*a+Math.sin(angle)*b)),.54,
      hinge[2]+.58*(Math.cos(angle)*b-Math.sin(angle)*a)]
    assert.equal(probe(middle,new R.Ball(.034)),0)
    middle[1]=-.064
    assert.equal(probe(middle,new R.Ball(.034)),1)
  }
})
