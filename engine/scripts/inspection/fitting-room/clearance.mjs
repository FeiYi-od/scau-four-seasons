// SPDX-License-Identifier: MIT
// An offline, CPU-only surface test. Keep it out of the game bundle.
// Edge crossings catch sleeves which penetrate a knee between two bones.
// This samples poses, not continuous collision or simulated cloth.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3,Box3,Triangle,Ray,SkinnedMesh} from 'three'
import {compile} from '../../../src/content/compiler.ts'
import {ready} from '../../../src/kernel/physics.ts'
import {World} from '../../../src/kernel/world.ts'
import {DT} from '../../../src/kernel/protocol.ts'
import {actorSample} from '../../../src/systems/actor.ts'
import {crouchDepth} from '../../../src/systems/stance.ts'
import {footSpeed} from '../../../src/systems/pace.ts'
import {openingStride,stride} from '../../../src/systems/stride.ts'
import {delta} from '../../../src/kernel/math.ts'
import {Footing} from '../../../src/view/avatar/ground.ts'
import {createAvatar} from '../../../src/view/avatar.ts'
import {wardrobe} from '../../../src/view/avatar/wardrobe.ts'
import {loadGarment} from './model.ts'

const flag=name=>process.argv.find(x=>x.startsWith('--'+name+'='))?.slice(name.length+3)
const full=process.argv.includes('--full'),output=flag('out')
const catalogue=JSON.parse(readFileSync('art/catalog.json','utf8'))
const characters=catalogue.characters.filter(x=>!flag('actor')||x.id===flag('actor'))
assert(characters.length,'No matching character')
const skin=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const report={directions:full?72:24,phases:full?20:8,actors:{},failures:[]}

function partition(list){
  const box=new Box3()
  for(const entry of list)box.union(entry.box)
  if(list.length<=10)return {box,list}
  const v=box.getSize(new Vector3()),axis=v.x>v.y&&v.x>v.z?'x':v.y>v.z?'y':'z'
  list.sort((a,b)=>a.center[axis]-b.center[axis])
  const mid=list.length>>1
  return {box,l:partition(list.slice(0,mid)),r:partition(list.slice(mid))}
}
function refit(node){
  node.box.makeEmpty()
  if(node.list)for(const item of node.list){
    const {a,b,c}=item.tri
    node.box.union(item.box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c))
  }
  else node.box.copy(refit(node.l)).union(refit(node.r))
  return node.box
}
function surface(body,name){
  const m=body.root.getObjectByName(name)
  assert(m instanceof SkinnedMesh,name+' must be a skinned part')
  const {attributes:{position},index}=m.geometry
  const points=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i))
  const triangles=[],used=new Set()
  for(let i=0;i<index.count;i+=3){
    const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)]
    // A1's bind-space lower sleeves are outside the waist seam.
    // Reject torso/waist triangles, which intentionally share a border.
    if(name==='outer'&&!ids.every(n=>Math.abs(points[n].x)>.222&&points[n].y<1.38))continue
    if(name==='lower'&&ids.every(n=>points[n].y<.12))continue
    const corners=ids.map(n=>points[n]),tri=new Triangle(...corners)
    triangles.push({tri,box:new Box3().setFromPoints(corners),center:tri.getMidpoint(new Vector3())})
    for(const j of ids)used.add(j)
  }
  assert(triangles.length>50,'Check the bind-space surface for '+name)
  const tree=partition(triangles),vertices=[...used]
  return {tree,update(){
    if(m.morphTargetInfluences)m.onBeforeRender()
    for(const i of vertices)m.getVertexPosition(i,points[i])
    refit(tree)
  }}
}

const ray=new Ray(),hit=new Vector3(),extentA=new Vector3(),extentB=new Vector3()
function crosses(a,b,{a:x,b:y,c:z}){
  ray.origin.copy(a);ray.direction.subVectors(b,a)
  const distance=ray.direction.length()
  if(!distance)return false
  ray.direction.divideScalar(distance)
  return ray.intersectTriangle(x,y,z,false,hit)&&hit.distanceToSquared(a)<distance*distance
}
function edges({a,b,c},tri){return crosses(a,b,tri)||crosses(b,c,tri)||crosses(c,a,tri)}
function intersects(a,b){
  if(!a.box.intersectsBox(b.box))return false
  if(a.list&&b.list){
    for(const x of a.list)for(const y of b.list){
      if(x.box.intersectsBox(y.box)&&(edges(x.tri,y.tri)||edges(y.tri,x.tri)))return true
    }
    return false
  }
  if(b.list||!a.list&&a.box.getSize(extentA).lengthSq()>b.box.getSize(extentB).lengthSq())
    return intersects(a.l,b)||intersects(a.r,b)
  return intersects(a,b.l)||intersects(a,b.r)
}

await ready()
const def=compile([{file:'audit',data:{schema:1,id:'audit',map:'audit',spawn:'audit.home',title:'Arm clearance',entities:[
  {id:'audit.floor',name:'Floor',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[128,.2,128]}},
  {id:'audit.home',name:'Origin',p:[0,0,0],anchor:{target:[0,1.6,-2]}}]}}],'audit')
const sequence=[
  ['stand',0,0,0,24],['down',0,0,1,48],['step',1,0,1,75],['back',-1,0,1,75],
  ['right',0,1,1,75],['left',0,-1,1,75],['backRight',-.707,.707,1,63],
  ['forwardLeft',.707,-.707,1,63],['stop',0,0,1,66],['up',0,0,0,51],
  ['jog',1,0,0,90],['drop',1,0,1,63],['standInMotion',1,0,0,51],['stop2',0,0,0,57],
  ['lowLeft',0,-1,1,81],['lowTurn',-.707,.707,1,78],['upBack',-1,0,0,60],['stop3',0,0,0,60]
]

function transitions(actor,inspect,orient,sprint,batch){
  const world=new World(def),support=new Footing(world)
  try{
    let previous=world.actor.p
    for(const [label,forward,right,low,length] of sequence){
      world.request({type:'crouch',low:!!low})
      world.request({type:'move',forward,right,sprint,orient})
      for(let i=0;i<length;i+=batch){
        world.advance(batch)
        const a=world.actor,d=delta(a.p,previous),dt=batch*DT
        previous=a.p
        const sample=actorSample(world.state,{velocity:[d[0]/dt,d[1]/dt,d[2]/dt]})
        const yaw=sample.bodyYaw
        actor.update({...sample,crouch:crouchDepth(a),yaw,stridePhase:a.stride,dt,time:world.state.tick*DT,
          ground:support.frame(a.p,yaw,d),carry:null,held:null,ride:null})
        inspect('transitions',{label,orient,sprint,batch,tick:world.state.tick})
      }
    }
  }finally{world.dispose()}
}

function steady(actor,inspect,sprint){
  const ground={height:()=>0,rise:0,motion:{x:0,z:0,yaw:0,reset:false}}
  for(let n=0;n<report.directions;n++){
    const angle=n*2*Math.PI/report.directions,x=Math.sin(angle),z=-Math.cos(angle)
    let phase=openingStride([x,0,z],0)
    const sampled=new Set()
    for(let i=-70;i<172;i++){
      const speed=i<0?0:Math.min(footSpeed(sprint,1),.217*(i+1))
      const dx=ground.motion.x=speed*x*DT,dz=ground.motion.z=speed*z*DT
      phase=stride(phase,speed,[dx,0,dz],0,1).phase
      actor.update({dt:DT,time:(70+i)*DT,crouch:1,speed:-speed*z,strafe:speed*x,grounded:true,vertical:0,
        action:'free',pitch:-.05,looking:0,yaw:0,charge:0,steer:0,release:0,held:null,carry:null,ride:null,
        stridePhase:phase,ground})
      const bin=Math.floor(phase*report.phases)
      if(i<79||sampled.has(bin))continue
      inspect('steady',{angle:Math.round(angle*180/Math.PI),sprint,bin})
      sampled.add(bin)
      if(sampled.size===report.phases)break
    }
    assert.equal(sampled.size,report.phases)
  }
}

for(const entry of characters){
  const actor=createAvatar(skin),base=await loadGarment(entry.id),suit=wardrobe(base)
  actor.mountModel(suit);actor.setModel('custom')
  try{
    const models=[base]
    for(const item of entry.outer){
      const coat=await loadGarment(item.id)
      suit.attach(coat);models.push(coat)
    }
    const lower=surface(base,'lower')
    // Each coat binds once to this actor's live rig. Sample the same pose
    // for every garment so changing jacket never changes the reference leg.
    const items=models.map(model=>{
      const id=model.appearance.outfit
      assert(suit.wear(id))
      return {id,skin:surface(model,'outer')}
    })
    assert(suit.wear(suit.options()[0]))
    for(const id of ['handL','handR'])items.push({id,skin:surface(base,id)})
    const stats=report.actors[entry.id]={steady:0,transitions:0,checks:0,hits:0}
    function inspect(stage,info){
      actor.root.updateMatrixWorld(true)
      stats[stage]++;lower.update()
      for(const item of items){
        item.skin.update()
        stats.checks++
        if(!intersects(item.skin.tree,lower.tree))continue
        stats.hits++
        if(report.failures.length<40)report.failures.push({actor:entry.id,part:item.id,...info,p:hit.toArray()})
      }
    }
    for(const sprint of [false,true])steady(actor,inspect,sprint)
    for(const batch of full?[1,3]:[3])for(const orient of ['view','travel'])
      for(const sprint of [false,true])transitions(actor,inspect,orient,sprint,batch)
    console.log(entry.id,stats)
  }finally{actor.dispose()}
}
if(output)writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
assert(!report.failures.length,JSON.stringify(report.failures.slice(0,5)))
