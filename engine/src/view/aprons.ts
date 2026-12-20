// SPDX-License-Identifier: MIT
// Edges between a building and a different source of terrain. Compact packed
// cells stay in the signed map. Only nearby cells allocate any GPU resources.
import * as T from 'three'
import {groundcover} from './botany/understory'
import {covers} from '../content/landscape'
import type {SiteFit} from '../content/siteFit'
type Entry=SiteFit['frontages'][number]
type Batch={record:Entry;area:T.Box3;bed:T.Box3;group?:T.Group;plants?:T.InstancedMesh[]}

// The signed Int16 origin is a packing pivot, not a distance proxy. Long
// borders can start beside the camera while their pivot is a block away.
// Read packed coordinates once without expanding any render geometry.
function extent(record:Entry):Batch{
  const {spec,data}=record,area=new T.Box3(),bed=new T.Box3()
  const v=new DataView(data.buffer,data.byteOffset,data.byteLength)
  const origin=new T.Vector3(...spec.origin),p=new T.Vector3(),end=spec.faces*22
  const point=(i:number)=>p.set(v.getInt16(i,true),v.getInt16(i+2,true),v.getInt16(i+4,true))
    .multiplyScalar(.002).add(origin)
  for(let i=0;i<end;i+=22){
    area.expandByPoint(point(i))
    area.expandByPoint(point(i+6))
    area.expandByPoint(point(i+12))
  }
  for(let i=end;i<data.byteLength;i+=10)bed.expandByPoint(point(i))
  area.union(bed)
  return {record,area,bed}
}

function surface(record:Entry,material:T.ShaderMaterial){
  const {spec,data}=record
  const buffer=new DataView(data.buffer,data.byteOffset,data.byteLength)
  const p=new Int16Array(spec.faces*9),ink=new Uint8Array(spec.faces*12)
  for(let i=0,k=0;i<spec.faces;i++,k+=22){
    for(let j=0;j<9;j++)p[i*9+j]=buffer.getInt16(k+2*j,true)
    for(let j=0;j<3;j++)ink.set(data.subarray(k+18,k+22),i*12+j*4)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(p,3))
  g.setAttribute('ink',new T.BufferAttribute(ink,4,true))
  const mesh=new T.Mesh(g,material)
  mesh.name='site.'+spec.id+'.pavement'
  mesh.scale.setScalar(.002)
  mesh.receiveShadow=true
  return mesh
}

// A stream owns the shared prototypes. A cell owns only its instance buffer,
// transform and pavement. Dropping one of two adjacent cells must never
// invalidate the other cell's vertex attributes.
class BedLibrary{
  private entries=new Map<number,{geometry:T.BufferGeometry;users:number}>()
  constructor(private compact:boolean){}
  take(slot:number){
    let row=this.entries.get(slot)
    if(!row){
      row={geometry:groundcover(slot,this.compact),users:0}
      this.entries.set(slot,row)
    }
    row.users++
    return row.geometry
  }
  release(o:T.InstancedMesh){
    const slot=o.userData.coverSlot,row=this.entries.get(slot)!
    o.dispose()
    if(!--row.users){
      row.geometry.dispose()
      this.entries.delete(slot)
    }
  }
}

function plantings(record:Entry,material:T.ShaderMaterial,compact:boolean,pool:BedLibrary){
  const {spec,data}=record,plants:T.InstancedMesh[]=[]
  const buffer=new DataView(data.buffer,data.byteOffset,data.byteLength)
  const beds=covers.map(():number[]=>[])
  for(let i=spec.faces*22;i<data.length;i+=10)beds[data[i+7]].push(i)
  const m=new T.Matrix4(),scale=new T.Vector3()
  for(const [type,offsets]of beds.entries()){
    if(!offsets.length)continue
    const group=new T.InstancedMesh(pool.take(type),material,offsets.length)
    group.name='site.'+spec.id+'.plants.'+type
    group.userData.coverSlot=type
    group.userData.prototype=covers[type].id
    for(const [instance,i]of offsets.entries()){
      const size=data[i+6]/200
      m.makeRotationY(data[i+9]*.024543693).scale(scale.set(size,size*(1+.12*data[i+8]),size))
      m.setPosition(.002*buffer.getInt16(i,true),.002*buffer.getInt16(i+2,true),.002*buffer.getInt16(i+4,true))
      group.setMatrixAt(instance,m)
    }
    group.receiveShadow=true
    group.castShadow=!compact
    plants.push(group)
  }
  return plants
}

function paving(record:Entry,material:T.ShaderMaterial){
  const group=new T.Group()
  group.position.fromArray(record.spec.origin)
  group.name=record.spec.name;group.userData.frontage=record.spec.id
  group.add(surface(record,material))
  return group
}

export function assembleApron(record:Entry,material:T.ShaderMaterial,compact:boolean){
  const group=paving(record,material)
  for(const mesh of plantings(record,material,compact,new BedLibrary(compact)))group.add(mesh)
  return group
}

export class ApronStream{
  private readonly batches:Batch[]
  private readonly pool:BedLibrary
  constructor(records:Entry[],private root:T.Group,private base:T.ShaderMaterial,private compact:boolean){
    this.batches=records.map(extent)
    this.pool=new BedLibrary(compact)
  }
  update(eye:T.Vector3){
    const near=this.compact?48:76,radius=this.compact?95:145
    for(const row of this.batches){
      const d=row.area.distanceToPoint(eye)
      if(!row.group){
        if(d>radius)continue
        row.group=paving(row.record,this.base)
        this.root.add(row.group)
      }
      const distance=row.record.spec.clumps?row.bed.distanceToPoint(eye):Infinity
      if(!row.plants&&distance<near){
        row.plants=plantings(row.record,this.base,this.compact,this.pool)
      }
      if(row.plants){
        if(distance>near+14){
          for(const mesh of row.plants){mesh.removeFromParent();this.pool.release(mesh)}
          row.plants=undefined
        }else for(const mesh of row.plants){
          // Retain warmed buffers within the release margin, off the draw list.
          if(distance>=near){if(mesh.parent)mesh.removeFromParent()}
          else if(!mesh.parent)row.group.add(mesh)
        }
      }
      if(d>radius+24){
        row.group.removeFromParent()
        for(const o of row.group.children)if(o instanceof T.Mesh)o.geometry.dispose()
        row.group=undefined
      }
    }
  }
}
