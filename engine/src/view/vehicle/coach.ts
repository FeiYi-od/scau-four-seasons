// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Entity,Vec} from '../../content/schema'
import {HZ,type TravelState} from '../../kernel/protocol'
import {cabinDoor,cabinWheels,steeringTurn} from '../../systems/cabin'
import {vehicleId,vehicleSignals} from '../vehicleLighting'
import {registerOverlay} from '../modelSource'
import {reflectionPose} from '../reflection'
import {prepareCommuter} from './commuter'
import {gateTicks} from '../../kernel/vehicleShell'
import {passengerKit} from './passengerKit'
import type {ShuttleRadio} from './shuttleRadio'
import {fitTail} from './tailgate'
import {telemetry} from './instruments'

type Spec=NonNullable<Entity['ride']>
type Screen=NonNullable<NonNullable<Spec['cabin']>['dashboard']>
type Motion={node:T.Object3D;rest:T.Vector3;slide:T.Vector3;side:number;tread:boolean;yaw?:number}
const keys=['FL','FR','RL','RR'] as const
const dynamic=['headlamp','brake','signal','display','route','instruments','RadioTX','RadioRX']
const smooth=T.MathUtils.smoothstep

// Segment coordinates use the little glass panel's own 244 x 104 design
// grid. A single solid-colour draw works without canvas, font or texture.
const bars=[
  [1,0,9,0],[10,1,10,9],[10,11,10,19],[9,20,1,20],
  [0,19,0,11],[0,9,0,1],[1,10,9,10],
]
const mask=[63,6,91,79,102,109,125,7,127,111]
const glyph:Record<string,number[][]>={
  D:[[0,0,0,20],[0,0,7,0],[7,0,11,4],[11,4,11,16],[11,16,7,20],[7,20,0,20]],
  R:[[0,0,0,20],[0,0,9,0],[9,0,11,2],[11,2,11,8],[11,8,9,10],[9,10,0,10],[4,10,11,20]],
  B:[[0,0,0,20],[0,0,8,0],[8,0,11,3],[11,3,11,7],[11,7,8,10],[8,10,0,10],
     [8,10,11,13],[11,13,11,17],[11,17,8,20],[8,20,0,20]],
  P:[[0,0,0,20],[0,0,9,0],[9,0,11,2],[11,2,11,8],[11,8,9,10],[9,10,0,10]],
  k:[[0,0,0,20],[10,7,0,15],[5,11,11,20]],
  m:[[0,7,0,20],[0,7,12,7],[6,7,6,20],[12,7,12,20]],
  '/':[[0,21,8,0]],h:[[0,0,0,20],[0,7,10,7],[10,7,10,20]],
  ':':[[0,4,0,7],[0,13,0,16]]
}
function panel(root:T.Object3D,face:T.Object3D,screen:Screen){
  const g=new T.BufferGeometry()
  const budget=18*(screen.strip?148:88)
  const points=new T.BufferAttribute(new Float32Array(budget),3).setUsage(T.DynamicDrawUsage)
  const ink=new T.BufferAttribute(new Float32Array(budget),3).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',points);g.setAttribute('color',ink)
  g.boundingSphere=new T.Sphere(new T.Vector3(),Math.hypot(...screen.size)/2)
  const light=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,fog:false})
  const mesh=new T.Mesh(g,light)
  mesh.name='CoachDisplay'
  mesh.position.fromArray(screen.center)
  const normal=new T.Vector3(...screen.normal).normalize()
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),normal)
  // A second narrow strip can share this same mesh, GPU program, lifetime
  // and speed sample. Both centres are in the author's chassis space.
  const strip=screen.strip
  const local=strip?new T.Vector3(...strip.center).sub(mesh.position).applyQuaternion(mesh.quaternion.clone().invert()):undefined
  if(local&&strip)g.boundingSphere.union(new T.Sphere(local,Math.hypot(...strip.size)/2))
  root.add(mesh)
  registerOverlay(mesh,()=>face)
  reflectionPose(mesh,()=>{
    mesh.visible=false
    return ()=>{mesh.visible=true}
  })
  const white=new T.Color(0xf3fcfc),cyan=new T.Color(0x62ecd8)
  const red=new T.Color(0xff714f),amber=new T.Color(0xffce62)
  const dim=new T.Color(0x2b5655)
  let cursor=0,last='',atStrip=false
  const vertex=(x:number,y:number,c:T.Color)=>{
    if(atStrip&&local&&strip)points.setXYZ(cursor,local.x+(x/240-.5)*strip.size[0],local.y+(.5-y/52)*strip.size[1],local.z)
    else points.setXYZ(cursor,(x/244-.5)*screen.size[0],(.5-y/104)*screen.size[1],0)
    ink.setXYZ(cursor++,c.r,c.g,c.b)
  }
  function segment(x:number,y:number,X:number,Y:number,w:number,c:T.Color){
    const d=w/(2*Math.hypot(X-x,Y-y)),a=(Y-y)*d,b=(x-X)*d
    vertex(x+a,y+b,c);vertex(X-a,Y-b,c);vertex(X+a,Y+b,c)
    vertex(x+a,y+b,c);vertex(x-a,y-b,c);vertex(X-a,Y-b,c)
  }
  function symbol(ch:string,x:number,y:number,s:number,w:number,c:T.Color){
    const list=glyph[ch]??bars
    const bits=list===bars?mask[Number(ch)]:-1
    for(let i=0;i<list.length;i++)if(bits&(1<<i)){
      const [a,b,u,v]=list[i]
      segment(x+a*s,y+b*s,x+u*s,y+v*s,w,c)
    }
  }
  function draw(speed:number,mode:string,time:string,load:number){
    const level=strip?Math.round(load*10):0
    const next=mode+speed+'/'+time+'/'+level
    if(last===next)return
    last=next;cursor=0;atStrip=false
    const color=mode==='R'?amber:mode==='B'?red:cyan
    symbol(mode,9,34,1.7,4.2,color)
    segment(39,17,39,87,1.8,color)
    const n=String(Math.min(speed,999)),scale=n.length===3?2.44:3.35
    for(let i=0;i<n.length;i++)
      symbol(n[i],98+((i-(n.length-1)/2)*14.5-5)*scale,52-10*scale,scale,scale*2.47,white)
    let x=163
    for(const ch of time){
      symbol(ch,x,21,1.03,2.5,white)
      x+=ch===':'?6:16
    }
    for(const [i,ch] of Array.from('km/h').entries())symbol(ch,165+i*18,60,1,2.4,color)
    if(strip){
      atStrip=true
      symbol(mode,5,13,1.3,3.4,color)
      symbol('k',122,20,.65,1.4,color)
      symbol('m',131,20,.65,1.4,color)
      symbol('/',142,20,.65,1.4,color)
      symbol('h',150,20,.65,1.4,color)
      segment(31,8,31,44,1.9,dim)
      for(let i=0;i<n.length;i++)symbol(n[i],66+(i-(n.length-1)/2)*26,8,1.79,3.57,white)
      for(let i=0;i<10;i++)segment(172+i*7,39,172+i*7,29-i*2.4,4.4,i<level?color:dim)
    }
    g.setDrawRange(0,cursor);points.needsUpdate=true;ink.needsUpdate=true
    mesh.userData.readout={speed,mode,time}
  }
  return {draw,dispose(){mesh.removeFromParent();g.dispose();light.dispose()}}
}

/** Each pool slot owns its materials, not an actor or a clock. Rebinding
 * and replaying the same state therefore gives exactly the same pose. */
export function mountCoach(mesh:T.Object3D,id:string,spec:Spec,radio?:ShuttleRadio){
  const cabin=spec.cabin
  if(!cabin)throw Error('Missing driving compartment: '+id)
  const nodes=new Map<string,T.Object3D>(),motions:Motion[]=[]
  const own=new Map<string,T.MeshStandardMaterial>()
  mesh.traverse(o=>{
    const key=o.userData.ws_part
    if(typeof key!=='string')return
    nodes.set(key,o)
    const door=o.userData.ws_door as {side:number;travel:Vec;yaw?:number}|undefined
    if(door)motions.push({node:o,rest:o.position.clone(),side:door.side,slide:new T.Vector3(...door.travel),
      yaw:door.yaw,tread:key.startsWith('step')})
    if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return
    // The loader may already have prepared a shared GLB template. Isolate
    // the mutable slots before restoring the per-vertex physical finish.
    if(dynamic.includes(key)||key.startsWith('glass'))o.material=o.material.clone()
    if(key.startsWith('glass')){
      o.castShadow=false;o.receiveShadow=false
      o.material.transparent=true;o.material.depthWrite=false;o.material.forceSinglePass=true
    }
  })
  prepareCommuter(mesh)
  for(const [key,node] of nodes)if(node instanceof T.Mesh&&node.material instanceof T.MeshStandardMaterial&&
    (dynamic.includes(key)||key.startsWith('glass')))own.set(key,node.material)
  const steering=nodes.get('steering'),axis=new T.Vector3(...spec.steeringAxis).normalize()
  const wheels=keys.map((key,i)=>{
    const node=nodes.get('wheel'+key)
    const pad=nodes.get('caliper'+key)
    return {key,node,i,y:node?.position.y??0,pad,padY:pad?.position.y??0}
  })
  const kit=passengerKit(nodes)
  let receiving=false,talking=false
  // Each lens has a per-instance material. Its mesh is shown only while lit.
  for(const key of ['RadioTX','RadioRX']){
    const m=own.get(key)
    if(m)m.emissive.setHex(key==='RadioTX'?0xff2818:0x15ed67)
  }
  const tail=spec.basket?.tailgate?fitTail(nodes,spec.basket):undefined
  const forkWheel=cabin.trike?nodes.get('front'):undefined
  const hub=forkWheel?.position.clone()
  const screen=cabin.dashboard,front=own.get('glassFront')
  const rest=front?.opacity??0,at=new T.Vector3(),driver=new T.Vector3(...cabin.eye)
  const lamp=(key:string,k:number)=>{const m=own.get(key);if(m)m.emissiveIntensity=k}
  let display:ReturnType<typeof panel>|undefined
  const release=()=>{display?.dispose();display=undefined}
  mesh.addEventListener('removed',release)
  const update=(state:TravelState,eye:T.Vector3)=>{
    if(!mesh.visible){release();return}
    const host=vehicleId(mesh,id),t=state.actor.transition
    const {v,active,head,rear,brake}=vehicleSignals(state,host)
    kit?.update(state.actor,host,v.service,state.tick,v.curb?.relief)
    // The dispatcher calls on arrival. No voice track or microphone input.
    const rx=v.service?.phase==='boarding'&&!v.service.initial&&state.tick-v.service.since<HZ
    const tx=radio?.transmitting(host)===true&&state.actor.riding===host&&!t&&!state.actor.seated
    if(kit?.radio&&(tx!==talking||rx!==receiving)){
      talking=tx;receiving=rx
      kit.radio(0,tx,rx)
    }
    if(tail)tail.rotation.x=(v.tail?.step??0)/gateTicks*Math.PI/2
    const pose=cabinWheels(spec,v)
    for(const {key,node,i,y,pad,padY} of wheels){
      if(node)node.position.y=y+(v.springs?.[i]??0)
      const w=pose[key]
      if(pad){
        pad.position.y=padY+(v.springs?.[i]??0)
        pad.rotation.y=w.steer
      }
      node?.rotation.set(-w.travel/(i<2?spec.frontRadius??spec.wheelRadius:spec.wheelRadius),w.steer,0,'YXZ')
    }
    steering?.quaternion.setFromAxisAngle(axis,steeringTurn(spec,v))
    if(forkWheel&&hub){
      // The spring moves in chassis +Y. The front tyre is a child
      // of the pitched, turning fork, so undo that rotation first.
      forkWheel.position.set(0,v.springs?.[0]??0,0).applyAxisAngle(axis,-v.steer).add(hub)
      forkWheel.rotation.x=-pose.FL.travel/(spec.frontRadius??spec.wheelRadius)
    }
    const transfer=t?.host===host&&(t.kind==='mount'||t.kind==='dismount')?t:undefined
    const open=transfer?cabinDoor(transfer):0
    for(const {node,rest,side,slide,tread,yaw} of motions){
      node.position.copy(rest)
      if(yaw!==undefined){
        node.rotation.y=transfer?.side===side?yaw*open*(transfer.swing??1):0
        continue
      }
      if(!open||transfer?.side!==side)continue
      if(tread)node.position.addScaledVector(slide,smooth(open,.04,.88))
      else{
        // Lift out of the seals before running aft. Keep the front tyre
        // clear when the last input left the steered wheels at full lock.
        const outward=smooth(open,0,.31),aft=smooth(open,.19,1)
        node.position.x+=outward*slide.x+side*aft*.09*smooth(Math.abs(v.steer),.17,.49)
        node.position.y+=outward*slide.y
        node.position.z+=aft*slide.z
      }
    }
    lamp('headlamp',head*2.18);lamp('brake',rear*1.7)
    lamp('signal',open?.86:head*1.12)
    lamp('display',active?1.12:.25);lamp('route',active?1.16:.27)
    lamp('instruments',active?.81:0)
    const range=at.copy(driver).applyQuaternion(mesh.quaternion).add(mesh.position).distanceTo(eye)
    if(front)front.opacity=rest*(.28+.72*smooth(range,.29,1.36))
    if(!screen||!active||range>4){release();return}
    if(!display){
      // A yoke or handlebar can carry its own screen. Author its centre in chassis
      // coordinates like every other display, then attach at the pivot.
      if((cabin.yoke||cabin.trike)&&steering){
        const local=new T.Vector3(...screen.center).sub(steering.position)
        display=panel(steering,steering,{...screen,center:local.toArray()})
      }else display=panel(mesh,nodes.get('cockpit')??mesh,screen)
    }
    const {n,mode,time}=telemetry(v,state.hour,brake)
    display.draw(n,n===0&&!brake?'P':mode,time,v.engine?.load??0)
  }
  return Object.assign(update,{release,radio:kit?.radio,dispose(){
    release();mesh.removeEventListener('removed',release)
    for(const m of own.values())m.dispose()
  }})
}
