// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,SkinnedMesh,Vector3} from 'three'
import cart from '../content/packs/campus.cart.json'
import {PackSchema} from '../src/content/schema'
import type {Vehicle} from '../src/kernel/protocol'
import {pilotLocal} from '../src/systems/cabin'
import {sittingInCart,shoe} from '../src/systems/cart'
import {createAvatar} from '../src/view/avatar'
import {campusCart,mountCart} from '../src/view/vehicle/cart'
import {chassis} from '../src/view/vehicle/models'

const spec=PackSchema.parse(cart).entities!.find(e=>e.id==='fleet.cart')!.ride!
const vehicle=():Vehicle=>({speed:0,odometer:0,wheelTravel:0,frontTravel:0,support:0,pitch:0,roll:0,
  side:0,steer:0,steerRate:0,yaw:0,lastBell:0,cartSeat:sittingInCart()})

test('cart / the front drops below the thighs and restores the entire closed basket',()=>{
  const source=campusCart(),cart=chassis(source),v=vehicle(),shade=new Mesh()
  const body=cart.getObjectByName('Chassis') as Mesh
  const initial=body.geometry.index,pose=mountCart(cart,spec,shade)
  v.casters=[-1.326,-1.816];v.springs=[.014,.006,.012,.023]
  cart.rotation.set(.093,-1.2,-.082,'YXZ')
  pose(v,.15)
  const gate=cart.getObjectByName('Basket.front')!
  assert(gate.rotation.x<-.45&&gate.rotation.x> -1.8)
  pose(v,.29)
  assert(gate.rotation.x< -2.8)
  const p=new Vector3(),leaf=gate.children[0] as Mesh
  const {index,attributes}=leaf.geometry
  let max=-Infinity,min=Infinity
  for(let i=0;i<index!.count;i++){
    p.fromBufferAttribute(attributes.position,index!.getX(i)).add(leaf.position).applyQuaternion(gate.quaternion).add(gate.position)
    max=Math.max(max,p.y);min=Math.min(min,p.y)
  }
  assert(max<.56&&min>.28&&min<.35,'wire in the leg opening')
  assert(cart.getObjectByName('Basket.left')!.rotation.y>.15)
  assert(cart.getObjectByName('Basket.right')!.rotation.y<-.15)
  let n=0
  body.traverseVisible(m=>{if(m instanceof Mesh)n+=m.geometry.index!.count})
  assert.equal(n,initial!.count,'lost an original tube')
  assert.equal((source.getObjectByName('Chassis') as Mesh).geometry.index,initial)
  for(const [i,k] of ['FL','FR','RL','RR'].entries()){
    const hub=cart.getObjectByName('Hub.'+k)!
    const patch=new Vector3()
    for(let j=0;j<4;j++)patch.add(p.fromBufferAttribute(shade.geometry.attributes.position,4*i+j))
    shade.localToWorld(patch.multiplyScalar(.25))
    const contact=hub.getWorldPosition(p).add(new Vector3(0,-spec.wheelRadius+.002,0).applyQuaternion(cart.quaternion))
    assert(contact.distanceTo(patch)<1e-6,'contact lost on a bank')
  }
  pose(v,0)
  assert(!gate.visible)
  assert.equal(body.geometry.index,initial)
  delete v.cartSeat
  pose(v)
  assert(!gate.visible)
})

test('cart / idle, light and full thrust, reverse, drag and braking follow the physical shoe contacts',()=>{
  const v=vehicle(),stroke=v.cartSeat!,z=pilotLocal(spec,true)[2]
  const a=createAvatar(Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer)
  const skin=a.root.getObjectByName('player-skin') as SkinnedMesh
  const p=skin.geometry.attributes.position,point=new Vector3()
  const feet=[[],[]] as number[][]
  for(let i=0;i<p.count;i++)if(p.getY(i)<.21)feet[Number(p.getX(i)>0)].push(i)
  let tick=0
  function frame(){
    a.update({action:'sit',time:++tick/90,dt:1/90,speed:2,strafe:0,yaw:0,looking:0,grounded:true,
      vertical:0,pitch:-.12,sitting:{height:.554,depth:.45,yaw:0},basketSeat:{origin:[0,0,-z],stroke},
      charge:0,release:0,steer:0,carry:null,held:null,ride:null})
    a.root.updateMatrixWorld(true)
    for(const k of ['L','R'] as const){
      assert(a.rig[`arm${k}`].scale.y<1.01&&a.rig[`thigh${k}`].scale.y<1.01)
      assert(a.rig[`hand${k}`].position.z<-.14,'arm stuck at waist')
    }
    return feet.map(indices=>{
      let y=Infinity
      for(const i of indices)y=Math.min(y,skin.applyBoneTransform(i,point.fromBufferAttribute(p,i)).y)
      return y
    })
  }
  try{
    for(let j=0;j<35;j++)frame()
    assert(frame().every(y=>y>.05),'coasting shoes did not lift')
    for(const reverse of [false,true])for(const side of [-1,1] as const)for(const phase of [.22,.31,.445,.5]){
      Object.assign(stroke,{phase,reverse,side,power:reverse?.45:1})
      const soles=frame(),i=Number(side>0)
      assert(Math.abs(soles[i])<.005&&soles[1-i]>.05,'wrong planted shoe')
      const patch=a.soles[i],target=shoe(spec,v,[0,0,0],side,phase)
      assert(patch.valid&&Math.hypot(patch.x-target[0],patch.z+z-target[2])<.002)
    }
    Object.assign(stroke,sittingInCart(),{drag:1})
    const sole=frame()
    assert(sole[0]>.05&&Math.abs(sole[1])<.005)
    stroke.brake=1
    assert(frame().every(y=>Math.abs(y)<.005))
  }finally{a.dispose()}
})

test('cart / the knees independently clear a ramp break ahead of the front axle',()=>{
  const a=createAvatar(Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer)
  const stroke=sittingInCart()
  stroke.brake=1
  const at=new Vector3(),skin=a.root.getObjectByName('player-skin') as SkinnedMesh
  const p=skin.geometry.attributes.position
  try{
    for(const grade of [.33,.16,-.135,-.33,0]){
      const height=(x:number,z:number)=>x<0?.04-grade*(z+.42):0
      a.update({action:'sit',time:1,dt:1/90,speed:.4,strafe:0,grounded:true,
        vertical:0,pitch:-.12,sitting:{height:.554,depth:.45,yaw:0},basketSeat:{origin:[0,0,.209],stroke,height},
        charge:0,release:0,steer:0,carry:null,held:null,ride:null})
      a.root.updateMatrixWorld(true)
      const [left,right]=a.soles
      assert(left.valid&&right.valid)
      assert(Math.abs(left.y-height(left.x,left.z))<.001)
      assert(Math.abs(left.pitch-Math.atan(grade))<.001)
      assert(Math.abs(right.y)<.001)
      const minimum=[Infinity,Infinity]
      for(let i=0;i<p.count;i++)if(p.getY(i)<.21){
        skin.applyBoneTransform(i,at.fromBufferAttribute(p,i))
        const side=Number(p.getX(i)>0)
        minimum[side]=Math.min(minimum[side],at.y-height(at.x,at.z))
      }
      for(const gap of minimum)assert(Math.abs(gap)<.005,'ramp sole gap '+gap)
    }
  }finally{a.dispose()}
})
