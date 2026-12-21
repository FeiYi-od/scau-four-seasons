// SPDX-License-Identifier: MIT
import {Euler,Matrix4,Object3D,Quaternion,Vector3} from 'three'
import type {Actor} from '../../kernel/protocol'
import {reliefManifest,type Relief} from '../../systems/shuttleFoot'
import {manifest,type Service} from '../../systems/shuttleService'

/** Rig v2 stores both webbing poses at full size. Only the occupied
 * position is latched, including when restoring a saved passenger. */
export function passengerKit(nodes:Map<string,Object3D>){
  if(!nodes.has('Belt00Open'))return
  const harness=new Map<string,[Object3D,Object3D]>()
  for(const [key,open] of nodes){
    const slot=/^Belt(\d{2})Open$/.exec(key)?.[1]
    if(!slot)continue
    const closed=nodes.get('Belt'+slot+'Closed')
    if(!closed)continue
    open.scale.setScalar(1);closed.scale.setScalar(1)
    open.visible=true;closed.visible=false
    harness.set(slot,[open,closed])
  }
  let active=''
  function update(actor:Actor,host:string,service?:Service,tick=0,relief?:Relief){
    const key=actor.riding===host?'00':actor.seated?.host===host?actor.seated.slot.slice(-2):''
    const crew=service?manifest(host,service,tick):relief&&reliefManifest(host,relief,tick)
    const t=actor.transition
    const sliding=relief?.returning!==undefined||service&&t?.host===host&&t.kind==='mount'&&t.index/t.duration>.04
    const driver=sliding?'':crew?.driver.seat.slice(-2)??''
    const closed=key+driver+
      (crew?.riders.find(r=>r.progress===1)?.seat.slice(1)??'')
    if(closed===active)return
    for(const [id,[open,belt]] of harness){
      belt.visible=key===id||id===driver||
        !!crew?.riders.some(r=>r.progress===1&&r.seat==='s'+id)
      open.visible=!belt.visible
    }
    active=closed
  }
  return {update,radio:handset(nodes)}
}

/** Independent controls for authored activities. The rigid handset,
 * button, two indicator lamps and elastic cord share a common bind pose.
 * The mesh is wholly local. No microphone or network is involved. */
function handset(nodes:Map<string,Object3D>){
  const mic=nodes.get('RadioHandset'),ptt=nodes.get('RadioPTT'),tx=nodes.get('RadioTX'),
    rx=nodes.get('RadioRX'),cord=nodes.get('RadioCable')
  if(!mic||!ptt||!rx||!tx||!cord)return
  const spec=mic.userData.ws_mount,push=ptt.userData.ws_mount
  if(!spec?.plug||!spec.raised_gltf||!push?.press_gltf)return
  const flip=(xyz:number[])=>new Vector3(-xyz[0],xyz[1],-xyz[2])
  const start=mic.position.clone(),end=flip(spec.raised_gltf),press=flip(push.press_gltf)
  const loc=[ptt,tx,rx].map(n=>n.position.clone().sub(start))
  const plug=new Vector3().fromArray(spec.plug).sub(start),reel=cord.position.clone()
  const rest=plug.clone().add(start).sub(reel),axis=rest.clone().normalize(),length=rest.length()
  const align=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),axis)
  const upright=new Matrix4().makeRotationFromQuaternion(align.clone().invert())
  const to=new Vector3(),turn=new Quaternion(),rotation=new Euler()
  tx.scale.setScalar(1);rx.scale.setScalar(1);tx.visible=rx.visible=false
  cord.matrixAutoUpdate=false
  return (lift:number,talking=false,receiving=false)=>{
    const t=Math.min(1,Math.max(0,lift))
    mic.position.lerpVectors(start,end,t);mic.position.y+=.34*t*(1-t)
    mic.quaternion.setFromEuler(rotation.set(-spec.tilt_rad*t,spec.twist_rad*t,0,'XYZ'))
    let i=0
    for(const node of [ptt,tx,rx]){
      node.quaternion.copy(mic.quaternion)
      node.position.copy(loc[i++])
      if(node===ptt&&talking)node.position.add(press)
      node.position.applyQuaternion(mic.quaternion).add(mic.position)
    }
    tx.visible=talking;rx.visible=receiving&&!talking
    to.copy(plug).applyQuaternion(mic.quaternion).add(mic.position).sub(reel)
    const stretch=to.length()/length
    turn.setFromUnitVectors(axis,to.normalize()).multiply(align)
    cord.matrix.compose(reel,turn,to.set(1,stretch,1)).multiply(upright)
    cord.matrixWorldNeedsUpdate=true
  }
}
