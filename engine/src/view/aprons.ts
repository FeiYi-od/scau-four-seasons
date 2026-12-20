// SPDX-License-Identifier: MIT
// Edges between a building and a different source of terrain. Compact packed
// cells stay in the signed map. Only nearby cells allocate any GPU resources.
import * as T from 'three'
import type {SiteFit} from '../content/siteFit'
type Entry=SiteFit['frontages'][number]
type Batch={record:Entry;centre:T.Vector3;radius:number;group?:T.Group}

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

// One little rosette, rush or broad-leaf clump is shared by the whole bed.
// The narrow root, twisted tip, bent spine and ridgeline use true 3D faces.
function plant(form:number,compact:boolean){
  const p:number[]=[],ink:number[]=[]
  const count=form===2?(compact?17:27):compact?10:16
  for(let i=0;i<count;i++){
    const t=(i+.5)/count
    const a=2.399963*i+form,ax=Math.cos(a),az=Math.sin(a)
    const radius=(.68-.49*t)*(.87+.13*Math.sin(i*7.95))
    const high=(form===1?1.18:form===2?1.36:.84)*(.48+.42*t+.12*Math.sin(i*3.18))
    const half=(form===1?.047:form===2?.12:.082)*(.64+.36*(1-t))
    const arch=(form===1?.05:.32)*(1-t)
    const turn=(i%2?1:-1)*.22
    const v=(s:number,f:number)=>{
      const width=f*half*Math.sin(s*3.14)
      const reach=radius*(.17+.83*s)+(form===2?.26:0)*Math.sin(s*2.38)
      p.push(ax*reach-az*(width+turn*s*s),high*s+arch*Math.sin(4.5*s)-Math.abs(width)*.4,
             az*reach+ax*(width+turn*s*s))
      const gain=(.41+s*.63)*(1-.145*Math.abs(f))*(.91+.18*Math.cos(i*4.2))
      ink.push(Math.round((form===1?166:92)*gain),Math.round((form===1?178:149)*gain),Math.round((form===2?69:54)*gain),93)
    }
    const face=(...a:number[])=>{for(let j=0;j<a.length;j+=2)v(a[j],a[j+1])}
    if(compact){
      face(0,0,.56,1,.56,-1)
      face(.56,-1,.56,1,1,0)
    }else for(const r of [1,-1]){
      face(0,0,.42,r,.44,0)
      face(.44,0,.42,r,.74,r)
      face(.44,0,.74,r,.74,0)
      face(.74,0,.74,r,1,0)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('ink',new T.Uint8BufferAttribute(ink,4,true))
  return g
}

export function assembleApron(record:Entry,material:T.ShaderMaterial,compact:boolean){
  const {spec,data}=record,group=new T.Group()
  const buffer=new DataView(data.buffer,data.byteOffset,data.byteLength)
  group.position.fromArray(spec.origin)
  group.name=spec.name;group.userData.frontage=spec.id
  group.add(surface(record,material))
  const beds:number[][]=[[],[],[]]
  for(let i=spec.faces*22;i<data.length;i+=10)beds[data[i+7]].push(i)
  const m=new T.Matrix4()
  for(const [type,offsets]of beds.entries()){
    if(!offsets.length)continue
    const plants=new T.InstancedMesh(plant(type,compact),material,offsets.length)
    plants.name='site.'+spec.id+'.plants.'+type
    for(const [instance,i]of offsets.entries()){
      const size=data[i+6]/200
      m.makeRotationY(data[i+9]*.024543693).scale(new T.Vector3(size,size*(1+.12*data[i+8]),size))
      m.setPosition(.002*buffer.getInt16(i,true),.002*buffer.getInt16(i+2,true),.002*buffer.getInt16(i+4,true))
      plants.setMatrixAt(instance,m)
    }
    plants.receiveShadow=true
    plants.castShadow=!compact
    group.add(plants)
  }
  return group
}

export class ApronStream{
  private readonly batches:Batch[]
  constructor(records:Entry[],private root:T.Group,private base:T.ShaderMaterial,private compact:boolean){
    this.batches=records.map(record=>({record,centre:new T.Vector3(...record.spec.origin),radius:compact?95:145}))
  }
  update(eye:T.Vector3){
    for(const row of this.batches){
      const d=row.centre.distanceTo(eye)
      if(!row.group){
        if(d>row.radius)continue
        row.group=assembleApron(row.record,this.base,this.compact)
        this.root.add(row.group)
      }
      if(d>row.radius+24){
        row.group.removeFromParent()
        for(const o of row.group.children)if(o instanceof T.Mesh){
          if(o instanceof T.InstancedMesh)o.dispose()
          o.geometry.dispose()
        }
        row.group=undefined
      }else for(const mesh of row.group.children)if(mesh instanceof T.InstancedMesh)
        mesh.visible=d<(this.compact?48:76)
    }
  }
}
