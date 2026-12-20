// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,Mesh,Quaternion,SkinnedMesh,Triangle,Vector3} from 'three'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {takeaway} from '../src/view/art/takeaway'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const frame:AvatarFrame={time:4,dt:1/90,action:'carry',grounded:true,vertical:0,charge:0,release:0,
  pitch:-.14,steer:0,ride:null,speed:-1.174,strafe:.064,carry:[.00384,.93634,-.51226],
  held:{round:false,takeaway:true,mass:.78,halfWidth:.098,halfHeight:.092,halfDepth:.07,turn:-.39049}}

test('takeaway / the thumb and three curled pads meet the pleated bag in a walking carry',()=>{
  const a=createAvatar(data),bag=takeaway([.196,.184,.14])
  const paper=bag.getObjectByName('Takeaway.Paper') as Mesh
  const {position:surface}=paper.geometry.attributes,index=paper.geometry.index!
  const sheets:{t:Triangle;box:Box3}[]=[]
  const point=(i:number)=>new Vector3().fromBufferAttribute(surface,index.getX(i))
  for(let i=0;i<index.count;i+=3){
    const t=new Triangle(point(i),point(i+1),point(i+2))
    const box=new Box3().setFromPoints([t.a,t.b,t.c]).expandByScalar(.004)
    if(box.min.y<.059&&box.max.y>-.09)sheets.push({t,box})
  }
  // Measure the actual paper triangles. The physical box is deliberately
  // wider than the folded sides and would count a floating finger as contact.
  const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
  const {position,sleeve}=mesh.geometry.attributes
  const center=new Vector3(...frame.carry!)
  const p=new Vector3(),near=new Vector3(),q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-frame.held!.turn!)
  try{
    for(let tick=0;tick<90;tick++){
      a.update({...frame,time:4+tick/90,stridePhase:tick/90})
      if(tick%29)continue
      a.root.updateMatrixWorld(true)
      const gaps=[Array(4).fill(Infinity),Array(4).fill(Infinity)]
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
        if(sleeve.getX(i)<.95||y>.815||Math.abs(x)<.22||z>=.056)continue
        const pad=y>.783&&Math.abs(x)<.276&&z<-.006?0:z<.006?1:z<.034?2:3
        const hand=gaps[x<0?0:1]
        mesh.applyBoneTransform(i,p.fromBufferAttribute(position,i))
        p.sub(center).applyQuaternion(q)
        for(const {t,box} of sheets)if(box.containsPoint(p)){
          t.closestPointToPoint(p,near)
          hand[pad]=Math.min(hand[pad],near.distanceTo(p))
        }
        if(Math.abs(p.z)<.065&&p.y<.057&&p.y>-.086){
          const inset=(1-Math.abs(p.z)/.065)**2*(.0011+.0071*Math.max(0,(p.y+.06)/.119))
          assert(Math.abs(p.x)>.097-inset-.002, 'pad crossed the paper')
        }
      }
      for(const hand of gaps)assert(hand.every(d=>d<.003),hand.join('/'))
    }
  }finally{
    a.dispose()
    for(const child of bag.children)if(child instanceof Mesh){child.geometry.dispose();child.material.dispose()}
  }
})

test('takeaway / the hands roll continuously across corners instead of swapping faces',()=>{
  const a=createAvatar(data)
  const last=[new Vector3(),new Vector3()]
  try{
    for(let i=0;i<=100;i++){
      const turn=(i/100-.5)*2*Math.PI
      a.update({...frame,time:4+i/90,held:{...frame.held!,turn}})
      for(const [n,k] of (['L','R'] as const).entries()){
        const hand=a.rig[`hand${k}`],elbow=a.rig[`elbow${k}`]
        const bend=hand.position.clone().sub(elbow.position).angleTo(new Vector3(0,-1,0).applyQuaternion(hand.quaternion))
        if(i)assert(hand.position.distanceTo(last[n])<.032,'wrist jump '+i)
        assert(bend<.98,'wrist bend '+i+' '+bend)
        last[n].copy(hand.position)
      }
    }
  }finally{a.dispose()}
})
