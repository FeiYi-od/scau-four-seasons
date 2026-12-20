// SPDX-License-Identifier: MIT
import {BufferGeometry,Group,Mesh,Vector3,type Object3D} from 'three'
import {clamp} from '../../kernel/math'

// The rear gate sits under the push handle. Use the opposite end as a
// drop leaf. Side panels release on their rear uprights before the front
// folds, leaving a full-width edge at the seat and no wire over the knees.
const gateAngle=.176
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)}

/** Identify whole tube sections by the original millimetre centreline. */
export function basketSection(name:string,{x,y,z}:Vector3){
  const side=y>0?2:3
  switch(name){
    case 'Basket bumpers':return 1
    case 'Basket corners':return x>0?1:0
    case 'Basket runners':return z>550?1:0
    case 'Basket belts':return z<=550||x<-172?0:x>277&&Math.abs(y)<138?1:side
    case 'Basket ribs':return z>553?side:0
    default:return 0
  }
}

function panels(body:Mesh<BufferGeometry>){
  const full=body.geometry.index!,pieces:number[][]=[[],[],[],[]]
  for(const group of body.geometry.groups){
    const indices=pieces[group.materialIndex??0]
    for(let i=group.start;i<group.start+group.count;i++)indices.push(full.getX(i))
  }
  const fixed=new BufferGeometry().setIndex(pieces[0]).index!
  const hinges=pieces.slice(1).map((indices,i)=>{
    const hinge=new Group(),side=i===1?-1:1
    const g=new BufferGeometry().setIndex(indices)
    for(const [name,attribute] of Object.entries(body.geometry.attributes))g.setAttribute(name,attribute)
    const wire=new Mesh(g,body.material)
    wire.receiveShadow=body.receiveShadow;wire.castShadow=body.castShadow
    hinge.name=['Basket.front','Basket.left','Basket.right'][i]
    if(i)hinge.position.set(side*.174,.55,.15)
    else hinge.position.set(0,.55,-.325)
    wire.position.copy(hinge.position).negate()
    hinge.add(wire);body.add(hinge)
    return hinge
  })
  return {fixed,full,hinges}
}

export function cartHatch(root:Object3D){
  const body=root.getObjectByName('Chassis') as Mesh<BufferGeometry>
  let parts:ReturnType<typeof panels>|undefined,previous=0
  return (stage:number)=>{
    const open=smooth(stage/.29)
    if(previous===open)return
    parts??=panels(body)
    if(!open||!previous){
      body.geometry.setIndex(open?parts.fixed:parts.full)
      for(const piece of parts.hinges)piece.visible=!!open
    }
    previous=open
    const [leaf,left,right]=parts.hinges
    leaf.rotation.x=-2.94*smooth((stage-.052)/.238)
    left.rotation.y=gateAngle*smooth(stage/.186)
    right.rotation.y=-left.rotation.y
  }
}
