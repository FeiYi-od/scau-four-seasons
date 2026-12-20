// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Group,Quaternion,Vector3 as V,type SkinnedMesh} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {createAvatar} from '../src/view/avatar'
import {Boarding,entryFrame} from '../src/view/avatar/boarding'
import type {Point} from '../src/view/avatar/geometry'

const raw=(file:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+file+'.gz'))).buffer
const {steps,seat,grip,foot,entry}:{steps:Point[];seat:Point;grip:Point;foot:Point;entry:Point[]}=
  JSON.parse(readFileSync('content/vehicles/coach.json','utf8'))
const up=new V(0,1,0)
const ease=(x:number)=>{const u=Math.min(1,Math.max(0,x));return u*u*(3-2*u)}
const deck:Point=[seat[0],0,seat[2]]

test('boarding / both doors, actual skin clears risers, other shoe and seat before settling',async()=>{
  const {scene}=await new GLTFLoader().parseAsync(raw('coach.glb'),'')
  for(const via of entry){
    const side=Math.sign(via[0]),a=createAvatar(raw('player.bin'))
    const main=via===entry[0]||via===entry[1]
    const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
    const {position:p,sleeve}=mesh.geometry.attributes
    const hand:number[]=[],shoes:[number[],number[]]=[[],[]],legs:number[]=[]
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i)
      if(y<.135)shoes[Number(x>0)].push(i)
      if(y>.135&&y<.84&&sleeve.getX(i)<.85)legs.push(i)
      if(y<.88&&sleeve.getX(i)>.95&&x*side>0)hand.push(i)
    }
    const get=(i:number)=>mesh.applyBoneTransform(i,new V().fromBufferAttribute(p,i))
      .applyQuaternion(a.root.quaternion).add(a.root.position)
    const hits=[0,0,0]
    let hold=0
    try{
      for(let i=0;i<=(main?107:44);i++){
        const stage=i/107,contact=ease(stage),f=stage*.65+.19
        const turn=ease((f+.14)/.42)*(1-ease((f-.54)/.38))
        const yaw=side*(1.31*(1-ease(1.65*f))+Math.PI*.5*turn)
        a.root.position.set(...via).lerp(new V(...deck),contact)
        a.root.rotation.y=yaw
        const inverse=a.root.quaternion.clone().invert()
        const point=(v:V):Point=>v.sub(a.root.position).applyQuaternion(inverse).toArray()
        const local=(p:Point)=>point(new V(...p))
        const door=entryFrame(scene,inverse,seat,steps,side,point)
        assert.ok(door.front)
        const mirror=([x,y,z]:Point)=>local([2*seat[0]-x,y,z])
        a.update({action:'ride',dt:1/90,time:i/90,speed:0,strafe:0,charge:0,release:0,still:0,
          side,yaw,grounded:true,vertical:0,steer:0,pitch:0,carry:null,held:null,contact,
          transfer:{via:local(via),dock:local(deck),stage,gear:0},
          ride:{seat:[0,seat[1],0],leftGrip:mirror(grip),rightGrip:local(grip),leftRest:mirror(foot),
            rightRest:local(foot),cabin:{door,steps:steps.map(([x,y,z])=>local([side*x,y,z]))}}})
        a.root.updateMatrixWorld(true)
        const context=via.join('/')+' @ '+i
        assert(a.rig.kneeL.position.distanceTo(a.rig.kneeR.position)>.15,'knee '+context)
        // Dimensions of the metal jamb and three deployed treads come
        // from the generated shell in scripts/inspection/coach_detail.py.
        const closest=Math.min(...hand.map(get).map(v=>
          Math.max(Math.abs(v.x-side*1.147)-.0395,Math.abs(v.z+3.886)-.0235)))
        assert(closest>-.006,'finger '+context)
        if(closest<.007)hold++
        const feet=shoes.map(list=>list.map(get))
        const dirs=[up]
        for(const b of [a.rig.footL,a.rig.footR]){
          for(const u of [new V(1,0,0),new V(0,0,1)])dirs.push(u.applyQuaternion(b.quaternion).applyQuaternion(a.root.quaternion))
        }
        assert(dirs.some(u=>{
          const [l,r]=feet.map(f=>f.map(v=>v.dot(u)))
          return Math.max(Math.min(...l)-Math.max(...r),Math.min(...r)-Math.max(...l))>.005
        }),'crossed feet '+context)
        const treads=[[1.35,.31],[1.102,.218],[.904,.226]]
        for(let j=0;j<steps.length;j++){
          const [,y,z]=steps[j],[cx,w]=treads[j]
          const over=(v:V)=>Math.abs(v.x-side*cx)<w*.5&&Math.abs(v.z-z)<.478
          const k=Number(j%2?side>0:side<0)
          if(feet[k].some(v=>over(v)&&Math.abs(v.y-y)<.009))hits[j]++
          for(const shoe of feet)assert(!shoe.some(v=>over(v)&&v.y<y-.002&&v.y>y-.248),'riser '+j+' '+context)
        }
        if(i>=45&&main){
          const cushion=legs.some(k=>{
            const v=get(k)
            return Math.abs(v.x-seat[0])<.2525&&Math.abs(v.y-1.16)<.048&&Math.abs(v.z+3.275)<.237
          })
          assert(!cushion,'seat '+context)
        }
      }
      assert(hold>=9,'support at '+via)
      if(main)assert(hits.every(n=>n>=10),'each step must support an alternating sole at '+via)
    }finally{a.dispose()}
  }
})

test('boarding / low cabins without posts do not invent handrails, including a reversed step',()=>{
  const shell=new Group(),low:Point=[0,.532,0]
  for(const steps of [[],[[.627,.145,0]]] as Point[][]){
    const door=entryFrame(shell,new Quaternion(),low,steps,-1,p=>p.toArray())
    assert(!door.front&&!door.rear)
    const trace:V[]=[]
    for(let i=0;i<=200;i++){
      const j=i<100?i:200-i
      const motion=new Boarding(door,steps,{stage:j/100,via:[-.966,0,0],dock:[0,0,0]},-1)
      const pelvis=new V()
      motion.spine(pelvis,.914)
      const foot=motion.foot(1,new V(.13,.251,-.38),.105)
      assert(Number.isFinite(foot.yaw+foot.pitch+foot.p.length()))
      if(i<100)trace.push(pelvis)
      else if(i>100)assert(trace[j].distanceTo(pelvis)<1e-7)
      else assert(Math.abs(pelvis.y-.64)<.001)
    }
  }
})
