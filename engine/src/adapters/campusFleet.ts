// SPDX-License-Identifier: MIT
import type {Vec,Entity} from '../content/schema'
import * as T from 'three'
import type {TravelState} from '../kernel/protocol'
import {vehicleSignals,vehicleLens,vehicleId} from '../view/vehicleLighting'
import {coachwork,surfaces,type Surface,type Decode,type Optics} from '../view/vehicle/finish'
import {nearTyres} from '../view/vehicle/tyre'
import {commuterFinish} from '../view/vehicle/bikeFinish'
import {prepareCommuter} from '../view/vehicle/commuter'
import {blueTyre,yellowTyre} from './campusTyres'
import {dashboard,instrumentSpeed,type Panel} from '../view/vehicle/instruments'

// Compatibility data for the two immutable, node-merged GLBs. Bind to the
// exact exported bytes, never to a user's map, entity ID, name or paint.
const calibrations=new Map<string,{blue:boolean;lamp:Vec}>([
  ['f9fa8371728c262d2ef176000b21ad610955fd15d50d626c8d85480357f0549d',{blue:true,lamp:[0,.031,-.04735]}],
  ['e924a36bc736231caea2a30aeb11c15f45c4515b538a084e6008020142de77e2',{blue:false,lamp:[0,.09137,-.059]}]
])

// Rubber casing only. Hub caps and spindle ends extend beyond its sides.
const commuters=new Map<string,[radius:number,halfWidth:number,display:'lcd'|'led']>([
  ['047afff4ce5296d39698b490efbf5ca0686f6e80e2a5fb846ac6a260e1dc86ff',[.322,.0225,'lcd']],
  ['e7f798f9a83736edb3f469c0d00f84e5957152a265f73bc289d9527fe6e5f1c2',[.211,.044,'led']]
])
// Measured top face of the existing glass, in the fork frame: y, z, width, depth.
const plate=new T.Vector4(.4055,.083,.06,.051)

// Only the signed exports have these clear spaces. The two battery fronts
// face -Z, the original moped plate faces +Z. Local y, z, dz/dy, pitch (mm).
const blueFront=new T.Vector4(.467,.11606,0,-41)
const yellowFront=new T.Vector4(.425,.0809,.1475,-38)
const mopedPlate=new T.Vector4(.542,.626,0,29)

// Use the published phone code verbatim, never derive a number from an ID.
// Pool assignment can change without remounting the material.
export function fleetMark(target:T.Vector2,defs?:ReadonlyMap<string,Entity>){
  let last:string|undefined
  return (host:string)=>{
    if(last===host)return
    last=host
    const unit=defs?.get(host)
    const short=unit?.tags?.includes('shared')&&!unit.ride?.cabin&&unit.name.match(/ · (\d{3}|[HLP]\d{4})$/)?.[1]
    if(!short)target.set(-1,0)
    else if(short.length===3)target.set(0,Number(short))
    else target.set(10+'HLP'.indexOf(short[0]),Number(short.slice(1)))
  }
}

export function mountFleet(mesh:T.Object3D,digest:string){
  const spec=calibrations.get(digest)
  const fork=mesh.getObjectByName('Steering')
  if(!spec||!fork)return
  if(!vehicleLens(mesh)){
    const lens=new T.Object3D()
    lens.name='VehicleHeadlamp'
    lens.position.fromArray(spec.lamp)
    fork.add(lens)
  }
  return spec
}


// Legacy exports collapsed Blender's 22 BSDFs to a single vertex-colour
// primitive. Decode this palette once for these hashes only. Values sampled
// from the original blue.blend and yellow.blend Principled nodes.
const generic:Surface=[.44,.06]
const rubber:Surface=[.73,0,'rubber'],saddle:Surface=[.46,.01,'saddle']
const lens:Surface=[.16,.13,'lens'],stop:Surface=[.19,.18,'stop']
const reflective:Surface=[.24,.23,'reflector'],lever:Surface=[.31,.38,'lever']
const blue:Record<number,Surface>={
  0x037bdf:[.264,.16,'panel'],0x056fcb:[.29,.09,'panel'],0x03b3fa:[.29,.01,'panel'],
  0x161c25:[.245,.24],0x252933:[.29,.58],0x526174:[.32,.77],0x9fa9b2:[.26,.72],
  0x06191f:[.13,.27],0x1d3a49:[.14,.27],0x384450:[.44,.06],
  0x121722:[.38,0],0x181b20:rubber,0x1f2328:[.68,0,'rubber'],
  0xe0efef:lens,0xff4f30:stop,0xffa326:reflective,0xd71e31:reflective
}
const yellow:Record<number,Surface>={
  0xffbe01:[.298,.028,'panel'],0xffe343:[.27,.03,'panel'],0x25282b:[.48,.09],
  0x282a30:[.36,.33],0x121316:[.41,0],0x16191d:rubber,0x1a1b1f:[.63,0],
  0x222326:[.64,0,'rubber'],0x202125:[.31,.64],0x313238:[.42,.08],
  0x535252:[.59,.29],0x777981:[.265,.82],0xbdc1c6:[.22,.85],0x24242a:saddle,
  0x484444:[.71,0],0x212936:[.17,.28],0xff9617:reflective,0xdeecec:lens,0xf8f5d8:lens
}
const readBlue:Decode=(node,p,c)=>{
  if(node==='Frame'&&c===0x1f2531&&p.y>.62)return saddle
  if(node==='Frame'&&c===0xd71e31&&p.y>.49)return stop
  if(node==='Steering'&&c===0xf5fafb&&p.y<.05)return lens
  if(node==='Steering'&&Math.abs(p.x)>.145&&p.y>.6&&p.y<.63&&p.z<.078&&
      (c===0x252933||c===0x121722||c===0x666b6e||c===0x979b9e))return lever
  return blue[c]??generic
}

// Extents in the local frame of the source part, metres. The low fork
// light has six vertical bars. The square lamp's 5 × 2 emitter array sits
// behind thirteen moulded ribs; the two tail pieces have 8 and 17 strips.
const blueOptics:Optics={
  head:{glass:[.031,.036,.0175,.010],array:[6,1,.010,.048]},
  tail:{glass:[.553,.0255,.0575,.010],array:[1,8,.062,.010]}
}
const yellowOptics:Optics={
  head:{glass:[.09095,.0354,.0319,.003986],array:[5,2,.010142,.0176]},
  tail:{glass:[.38758,.03095,.0205,.003186],array:[17,1,.003186,.065]}
}
const readYellow:Decode=(node,p,c)=>{
  if(node==='Frame'&&c===0xd00a18)return stop
  if(node==='Steering'&&c===0x282a30&&Math.abs(p.x)>.149&&p.y>.415&&p.y<.46&&p.z<.181)return lever
  return yellow[c]??generic
}

// The yellow export placed the "限载 5 kg" relief facing inwards and
// buried the label in the upper wire. Rotate just the lettering on its
// backing. Share the corrected coordinates across instances; never write
// the loaded template or reorder its LOD / provenance indices.
const basketLabels=new WeakMap<T.BufferAttribute,T.BufferAttribute>()
function basketLabel(g:T.BufferGeometry){
  const pos=g.getAttribute('position')
  if(!(pos instanceof T.BufferAttribute))return
  let mounted=basketLabels.get(pos)
  if(!mounted){
    mounted=pos.clone()
    const rgb=g.getAttribute('color'),c=new T.Color()
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
      if(Math.abs(x)>.070||y<.296||y>.318||z>-.212)continue
      const colour=c.fromBufferAttribute(rgb,i).getHex()
      if(colour===0x282a30&&z<-.219)mounted.setXYZ(i,-x,y,-.4387-z-.0036)
      if(colour===0xffbe01||colour===0x121316)mounted.setZ(i,z-.0036)
    }
    basketLabels.set(pos,mounted);basketLabels.set(mounted,mounted)
  }
  g.setAttribute('position',mounted)
}

function panel(fork:T.Object3D,mode:Panel['mode'],p:Vec,pitch:number,width:number,height:number):Panel{
  const face=new T.Object3D()
  face.position.fromArray(p).sub(fork.position)
  face.rotation.x=-pitch
  face.name=mode==='speed'?'VehicleSpeed':'VehicleTrip'
  fork.add(face)
  return {face,width,height,mode}
}
export function campusMotor(mesh:T.Object3D,digest:string,id:string,tyreRange=3.35,showcase=false,defs?:ReadonlyMap<string,Entity>){
  const commuter=commuters.get(digest)
  if(commuter){
    prepareCommuter(mesh)
    const [radius,width,display]=commuter
    const {wet,reading,serial}=commuterFinish(mesh,radius,width,plate,display==='led'?mopedPlate:undefined)
    if(showcase)return
    const stamp=fleetMark(serial,defs)
    return (state:TravelState)=>{
      if(!mesh.visible)return
      wet.value=state.weather.wet
      const host=vehicleId(mesh,id),{v,active,brake}=vehicleSignals(state,host)
      stamp(host)
      reading.set(active?instrumentSpeed(v):-1,display==='lcd'?0:brake?2:1)
    }
  }
  const spec=mountFleet(mesh,digest)
  if(!spec)return
  const fork=mesh.getObjectByName('Steering')!
  const {material,drive,serial}=spec.blue?coachwork([.154,.07465,.245],blueOptics,blueFront):
    coachwork([.161,.173,.233],yellowOptics,yellowFront)
  const decode=spec.blue?readBlue:readYellow
  for(const name of ['Frame','RearWheel','Steering','FrontWheel']){
    const node=mesh.getObjectByName(name)
    if(!(node instanceof T.Mesh))continue
    if(!spec.blue&&name==='Steering')basketLabel(node.geometry)
    surfaces(node.geometry,name,decode)
    node.material=material
  }
  const wheels=tyreRange?nearTyres(mesh,spec.blue?blueTyre:yellowTyre,tyreRange):undefined
  if(showcase){wheels?.(0);return}
  const screens=spec.blue?[
    panel(fork,'speed',[0,1.04919,-.31327],1.195,.073,.075),
    panel(fork,'trip',[-.128,1.09802,-.25225],.42,.085,.047)
  ]:[panel(fork,'speed',[0,.9865,-.2112],Math.PI/2,.084,.064)]
  const display=dashboard(fork,screens,spec.blue?'#69efde':'#ffd448')
  const stamp=fleetMark(serial,defs)
  return (state:TravelState,eye:T.Vector3)=>{
    if(!mesh.visible)return
    const host=vehicleId(mesh,id),{v,active,head,rear,brake}=vehicleSignals(state,host)
    stamp(host)
    drive.set(head,rear,+brake,state.weather.wet)
    const distance=mesh.position.distanceTo(eye)
    wheels?.(distance)
    display(v,state.hour,active,brake,distance)
  }
}
