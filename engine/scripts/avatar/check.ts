// SPDX-License-Identifier: MIT
/** CPU skinning regression suite. Run from the project root with tsx. */
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { SkinnedMesh, Vector3 } from 'three'
import { createAvatar, type AvatarFrame } from '../../src/view/avatar'

type Point=[number,number,number]
const load=(path:string)=>readFileSync(new URL('../../'+path,import.meta.url))
const raw=Uint8Array.from(gunzipSync(load('public/models/player.bin.gz')))
// CC0 packed source is quantized. Test it before socket repair, grooming
// and finger separation add vertices and faces to the in-memory skin.
const [sourceVertices,sourceIndices]=new Uint32Array(raw.buffer,0,2)
assert.equal(sourceVertices,12624)
assert.equal(sourceIndices/3,19018)
const sourceY=new Int16Array(raw.buffer,8,sourceVertices*3).filter((_,i)=>i%3===1)
assert.deepEqual([Math.min(...sourceY),Math.max(...sourceY)],[-31277,31148])
const avatar=createAvatar(raw.buffer)
await avatar.ready
const player=avatar.root.getObjectByName('player-skin')
assert(player instanceof SkinnedMesh)
const mesh=player
const {position,sleeve,skinIndex,skinWeight}=mesh.geometry.attributes
const index=mesh.geometry.index!
assert.equal(index.count/3,19966)
const {bones,boneInverses}=mesh.skeleton
assert.equal(bones.length,boneInverses.length)
for(const matrix of boneInverses)assert(Math.abs(matrix.determinant())>1e-7,'singular bind')
const neutral:AvatarFrame={
  dt:1/60,time:0,speed:0,strafe:0,grounded:true,vertical:0,action:'free',
  charge:0,release:0,steer:0,pitch:0,carry:null,ride:null,held:null
}
let tick=0
function step(frame:Partial<AvatarFrame>,frames=40){
  for(let i=0;i<frames;i++)avatar.update({...neutral,...frame,time:tick++/60})
  avatar.root.updateMatrixWorld(true)
  mesh.skeleton.update()
}
const bone=(name:string)=>avatar.root.getObjectByName(name)!
const p=new Vector3()
// Sample the fitted shape before skinning, just as the vertex shader does.
const posed=(i:number)=>mesh.getVertexPosition(i,p)
const hands:number[][]=[[],[]],feet:number[][]=[[],[]]
// Only the unposed mesh defines stature. An idle breath straightens
// the spine and lifts the head while each shoe remains in contact.
const weld=new Map<string,number>(),ids=new Int32Array(position.count)
const seams:[number,number][]=[]
let top=-Infinity,bottom=Infinity
step({},1)
for(let i=0;i<position.count;i++){
  const at=p.fromBufferAttribute(position,i)
  top=Math.max(top,at.y);bottom=Math.min(bottom,at.y)
  const key=at.toArray().join(),previous=weld.get(key)
  if(previous===undefined)weld.set(key,i)
  else seams.push([i,previous])
  ids[i]=previous??i
  for(let j=0;j<4;j++){
    const id=skinIndex.getComponent(i,j)
    assert(Number.isInteger(id)&&id>=0&&id<bones.length,'invalid joint')
    assert(skinWeight.getComponent(i,j)>=0,'negative joint weight')
  }
  const weight=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i)
  assert(Math.abs(1-weight)<1e-6,'skin weights must sum to one')
  const side=position.getX(i)<0?0:1
  if(position.getY(i)<.885&&sleeve.getX(i)>.9)hands[side].push(i)
  if(position.getY(i)<.032)feet[side].push(i)
}
assert(Math.abs(bottom)<1e-6&&Math.abs(top-bottom-1.76)<1e-6,'wrong bind height')
const edges=new Set<number>(),n=position.count
for(let i=0;i<index.count;i+=3)for(let j=0;j<3;j++){
  const a=ids[index.getX(i+j)],b=ids[index.getX(i+(j+1)%3)]
  assert(a!==b&&!edges.has(a*n+b),'degenerate or reversed face')
  edges.add(a*n+b)
}
for(const edge of edges)assert(edges.has((edge%n)*n+Math.floor(edge/n)),'open skin edge')
const other=new Vector3()
for(const model of ['human','kite'] as const)for(const outfit of ['home','court','trail'] as const){
  avatar.setModel(model)
  avatar.setOutfit(outfit)
  for(let sample=0;sample<3;sample++){
    step({},45)
    for(const [i,j] of seams){
      other.copy(posed(i))
      assert(other.distanceTo(posed(j))<1e-6,'split bind at UV seam')
    }
    for(const foot of feet)assert(Math.abs(Math.min(...foot.map(i=>posed(i).y)))<.002,`${model} ${outfit} sole`)
  }
}
avatar.setModel('human')
avatar.setOutfit('home')
step({action:'phone'})
assert(bone('phone').visible&&!bone('helmet').visible)
avatar.setOutfit('court')

// Check the deformed surface, not just the intended bone locations.
for(const [speed,strafe] of [[1.6,0],[-2.5,0],[3.9,0],[6,0],[0,3.9],[2.5,2.5]]){
  step({speed,strafe})
  let prev=bone('hip').position.y
  for(let j=0;j<90;j++){
    step({speed,strafe},1)
    const hip=bone('hip').position.y
    assert(Math.abs(hip-prev)<.025,'abrupt pelvis motion')
    prev=hip
    for(const foot of feet)assert(Math.min(...foot.map(i=>posed(i).y))>-.008,'sole below floor')
    if(speed===0){
      const gap=Math.min(...feet[1].map(i=>posed(i).x))-Math.max(...feet[0].map(i=>posed(i).x))
      assert(gap>0,'lateral movement crosses the feet')
    }
  }
}

const yAxis=new Vector3(0,1,0)
function checkHands(distance:(point:Vector3,side:number)=>number,margin=.023){
  for(const [side,hand] of hands.entries()){
    const gap=Math.min(...hand.map(i=>distance(posed(i),side)))
    assert(Math.abs(gap)<margin,`hand ${side} surface gap ${gap.toFixed(3)}m`)
  }
}
for(const pitch of [-1.25,-.6,0,.6,1.12])for(const raise of [0,.25,.5,.75,1]){
  const carry:Point=[.235-raise*.051,1.07+raise*.76+Math.sin(pitch)*(.5-raise*.34),-.46+.076*raise]
  const center=new Vector3(...carry)
  step({action:'carry',held:{round:true,halfWidth:.122},carry,pitch,charge:raise})
  checkHands(point=>point.distanceTo(center)-.122,.032)
}
for(let j=0;j<26;j++){
  const elbow=bone('sleeveR')
  const previous=elbow.quaternion.clone()
  step({release:1-j/25},1)
  assert(previous.angleTo(elbow.quaternion)<.85,'forearm flipped during throw')
}
for(let j=0;j<41;j++){
  const flight=j<29
  step({grounded:!flight,vertical:flight?5-j*.34:0,speed:2.7},1)
  assert(Number.isFinite(bone('footL').position.length()))
}


for(const [w,h,d,reach] of [[.24,.24,.24,.7],[1.05,.24,.2,.9]]){
  let previous:Vector3|undefined
  for(let deg=-90;deg<=90;deg+=5){
    const turn=deg*Math.PI/180
    const z=Math.max(reach,.355+Math.abs(Math.sin(turn))*w+Math.abs(Math.cos(turn))*d)
    const center=new Vector3(0,1.005,-z)
    step({action:'carry',carry:center.toArray(),held:{round:false,halfWidth:w,halfHeight:h,halfDepth:d,turn}})
    checkHands(point=>{
      point.sub(center).applyAxisAngle(yAxis,-turn)
      return Math.max(Math.abs(point.x)-w,Math.abs(point.y)-h,Math.abs(point.z)-d)
    },.032)
    const hand=bone('handL').position
    if(previous)assert(hand.distanceTo(previous)<.125,'large grab jump on a small rotation')
    previous=hand.clone()
  }
}

type Parked={asset:string;grip:Point;foot:Point}
const {vehicles}=JSON.parse(load('content/vehicles/parking.json').toString()) as {vehicles:Parked[]}
const mirror=([x,y,z]:Point):Point=>[-x,y,z]
for(const {asset,grip,foot} of vehicles){
  const spec=JSON.parse(load('content/vehicles/'+asset+'.json').toString())
  for(const steer of [-.57,-.25,0,.25,.57]){
    const pivot=new Vector3().fromArray(spec.steeringPivot)
    const axis=new Vector3().fromArray(spec.steeringAxis).normalize()
    const rotated=(v:Point)=>new Vector3(...v).sub(pivot).applyAxisAngle(axis,steer).add(pivot)
    const left=rotated(mirror(grip)),right=rotated(grip)
    const ride={seat:spec.seat,leftGrip:left.toArray(),rightGrip:right.toArray(),leftRest:mirror(foot),rightRest:foot}
    step({action:'ride',steer,ride})
    assert(bone('helmet').visible&&!bone('phone').visible)
    const handleAxis=right.clone().sub(left).normalize()
    checkHands((point,side)=>{
      point.sub(side===0?left:right)
      return point.addScaledVector(handleAxis,-Math.max(-.059,Math.min(.059,point.dot(handleAxis)))).length()-.016
    })
    for(const sole of feet)assert(Math.abs(Math.min(...sole.map(i=>posed(i).y))-foot[1])<.004,'footrest gap')
  }
}
step({})
assert(!bone('phone').visible&&!bone('helmet').visible)
avatar.dispose()
console.log(`Avatar OK · ${sourceIndices/3} → ${index.count/3} triangles · ${(top-bottom).toFixed(3)} m · ${bones.length} joints · ${tick} updates`)
