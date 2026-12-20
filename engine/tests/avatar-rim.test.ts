// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Quaternion,Vector3 as V,type SkinnedMesh} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {createAvatar} from '../src/view/avatar'
import {cabinRim} from '../src/view/avatar/rim'
import {rimHandoff} from '../src/systems/cabin'
import {handwheel,rackLock} from '../src/systems/steering'
import type {Point} from '../src/view/avatar/geometry'

const raw=(file:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+file+'.gz'))).buffer
const skin=raw('player.bin')

test('steering / both hands keep their own material contacts without a handoff at centre',()=>{
  for(const s of [-1,1]){
    const seat=rimHandoff(0,s).turn
    assert(s*seat>25*Math.PI/180&&s*seat<=Math.PI/6)
    let prev=rimHandoff(-7,s).turn
    for(let i=-7000;i<=7000;i++){
      const turn=i*.001,h=rimHandoff(turn,s)
      assert(Math.abs(h.turn-prev)<.0021)
      assert.equal(h.release,0)
      assert(Math.abs(h.turn-turn-seat)<1e-6)
      prev=h.turn
    }
  }
})

for(const name of ['coach','wagon','sedan','hatch','fastback','so7','cove'])test('steering / '+name+' actual hands clear the rotated spokes through both locks',async()=>{
  const {scene}=await new GLTFLoader().parseAsync(raw(name+'.glb'),'')
  const source=JSON.parse(readFileSync('content/vehicles/'+name+'.json','utf8'))
  const {seat,grip,foot,steeringAxis,steeringPivot}=source
  const spec={...source,wheelbase:source.axleLength,cabin:source},lock=rackLock(spec)
  const n=new V(...steeringAxis).normalize(),x=new V(1,0,0),u=n.clone().cross(x)
  const a=createAvatar(skin)
  try{
    const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
    const {position:p,sleeve}=mesh.geometry.attributes
    const pads:number[][]=[[],[]]
    for(let i=0;i<p.count;i++){
      if(p.getY(i)<.88&&sleeve.getX(i)>.95)pads[Number(p.getX(i)>0)].push(i)
    }
    const local=([x,y,z]:Point,s=1):Point=>[(x-seat[0])*s,y,z-seat[2]]
    const rim=cabinRim(scene,new Quaternion(),n,local(steeringPivot),grip[0]-seat[0],0)
    assert(Math.abs(rim.radius-(name==='coach'?.195:.169))<.002)
    const v=new V()
    for(let i=-108;i<=108;i++){
      const steer=i*lock/108,turn=rim.turn=handwheel(spec,steer)
      const target=(s:number)=>x.clone().multiplyScalar(s*rim.radius).applyAxisAngle(n,rimHandoff(turn,s).turn).add(rim.centre)
      a.firstPerson(i>=0)
      a.update({action:'ride',dt:1/90,time:(i+108)/90,speed:3,strafe:0,charge:0,release:0,still:0,
        side:-1,yaw:0,grounded:true,vertical:0,steer,pitch:-.6,carry:null,held:null,contact:1,
        ride:{seat:[0,seat[1],0],leftGrip:target(-1).toArray(),rightGrip:target(1).toArray(),
          leftRest:local(foot,-1),rightRest:local(foot),cabin:{rim,steps:[]}}})
      a.root.updateMatrixWorld(true)
      for(const s of [-1,1] as const){
        const j=s<0?'L':'R',w=a.rig[`hand${j}`]
        const arm=w.position.clone().sub(a.rig[`elbow${j}`].position)
        const aim=new V(0,-1,0).applyQuaternion(w.quaternion)
        assert(arm.angleTo(aim)<.87,'folded wrist '+i+' '+j)
        let spoke=Infinity,gap=Infinity
        for(const b of pads[Number(s>0)]){
          mesh.applyBoneTransform(b,v.fromBufferAttribute(p,b)).sub(rim.centre)
          const h=v.dot(n),d=Math.hypot(v.dot(x),v.dot(u))
          gap=Math.min(gap,Math.hypot(h,d-rim.radius)-rim.tube)
          // Test the enclosing slabs of both lateral spokes (plus the
          // lower spoke on car wheels) in the moving wheel's own frame.
          const X=Math.abs(v.applyAxisAngle(n,-turn).dot(x)),Y=v.dot(u)
          const horizontal=Math.max(Math.abs(h-.008)-.027,Math.abs(Y+.008)-.033,X-.172,.06-X)
          const bottom=Math.max(Math.abs(h)-.014,Math.abs(X-.024)-.024,Math.abs(Y+.116)-.065)
          spoke=Math.min(spoke,horizontal,name==='coach'?1:bottom)
        }
        assert(spoke>0,'spoke '+i+' '+j)
        assert(gap>-.005,'rim '+i+' '+j)
        assert(gap<.005,'unloaded grip '+i+' '+j)
      }
    }
  }finally{a.dispose()}
})
