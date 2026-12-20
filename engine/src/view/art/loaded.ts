// SPDX-License-Identifier: MIT
import * as T from 'three'
import {capacity,colourOf,radiusOf,roundSeat} from '../../content/loads'
import type {Entity} from '../../content/schema'
import type {TravelState} from '../../kernel/protocol'
import {exchange,indexOfRound} from '../../systems/hands'
import {devicePhase,remaining} from '../../systems/handheld'
import {softRound} from './equipment'
import {parts} from './moulding'

/** The carrier presents its stored contents as a single indexed draw. Once
 * released, the physical child takes over. Use its real slot, colour and
 * radius here too. No duplicate bodies, timers or inventory in the view. */
function slots(e:Entity,rotor:T.Object3D){
  const batch=parts()
  for(let i=0;i<capacity(e);i++){
    const ball=softRound(radiusOf(e),colourOf(e,i))
    const [x,y,z]=roundSeat(e,i),p=rotor.position
    batch.put(ball.geometry.translate(x-p.x,y-p.y,z-p.z),0xffffff)
    ball.material.dispose()
  }
  const balls=batch.build().children[0] as T.Mesh<T.BufferGeometry>
  balls.name='StoredRounds'
  rotor.add(balls)
  return balls.geometry
}

/** Cache movable parts once per assembled model. All displacements are
 * absolute, so restoring a save or rewinding changes the very next frame. */
export function bindTool(e:Entity,mesh:T.Object3D){
  const body=e.body,kind=e.grip?.tool
  if(body?.shape!=='box'||!kind)return
  if(kind==='camera'){
    const shutter=mesh.getObjectByName('Shutter')
    if(!shutter)return
    const rest=shutter.position.y
    return (s:TravelState)=>{
      const tap=1-T.MathUtils.smoothstep(devicePhase(s,e.id),0,.19)
      shutter.position.y=rest-.003*tap*body.size[1]/.116
    }
  }
  if(kind!=='blaster')return
  const button=mesh.getObjectByName('ToyButton'),rest=button?.position.z??0
  const strip=mesh.getObjectByName('ChargeStrip')
  const slide=mesh.getObjectByName('SoftSlide'),home=slide?.position.z??0
  const insert=mesh.getObjectByName('Insert'),pivot=insert?.position.clone()
  const rotor=mesh.getObjectByName('Carousel')
  const n=capacity(e),travel=.005*body.size[2]/(e.view?.design==='whirl'?.688:.414)
  const tray=rotor&&e.grip?.feed?.pattern==='carousel'?slots(e,rotor):undefined
  const stride=(tray?.index?.count??0)/n
  const lamps=strip instanceof T.Mesh?strip.geometry as T.BufferGeometry:undefined
  const marks=(lamps?.index?.count??0)/18
  return (s:TravelState)=>{
    const tap=1-T.MathUtils.smoothstep(devicePhase(s,e.id),0,.19)
    if(button)button.position.z=rest+travel*tap
    if(slide){
      // Derive the brief casing travel from the actual discharge tick.
      const phase=T.MathUtils.clamp(devicePhase(s,e.id)/.162,0,1)
      const pulse=Math.sin(Math.PI*Math.pow(phase,.68))
      slide.position.z=home+travel*2.52*pulse
    }
    const transfer=exchange(e,s)
    if(insert&&pivot){
      insert.position.copy(pivot)
      if(transfer){
        const off=transfer.offset
        insert.position.set(pivot.x+off[0],pivot.y+off[1],pivot.z+off[2])
      }
    }
    const left=remaining(e,s)
    if(lamps)lamps.setDrawRange(0,18*Math.ceil(marks*left/n))
    if(rotor&&tray){
      rotor.rotation.x=-indexOfRound(s,e)*Math.PI*2/n
      tray.setDrawRange((n-left)*stride,left*stride)
    }
  }
}
