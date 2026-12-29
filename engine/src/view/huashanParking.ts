// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {WestGrade} from '../content/xiyuanWest'
import {paved,streetY} from '../content/huashanFork'
import {stopMopeds} from '../content/huashanStop'
import {outerCrossover} from './outerCrossover'
import {chassis} from './vehicle/models'
import {courtY} from '../content/huashanLakeside'

// Each parking instance has its own paint and smoked windows. Keep the
// shared wheel, lamp and cabin buffers and all motor pool templates.
const enamel={
  wagon:[25690,26804,26280],hatch:[6226,5767,5112],
  sedan:[36896,37420,36175],fastback:[1245,5505,14811],cove:[917,12714,9372]
}
function contactShade(grade:WestGrade,car:WestGrade['parking'][number]){
  const {x,y,z,yaw,width,length,w,axle}=car
  // The forecourt slabs already supplied a fitted wheel plane.
  const slab=car.slab
  const slope=Math.tan(car.tilt),cross=Math.tan(car.roll)
  const pos:number[]=[],rgb:number[]=[],indices:number[]=[]
  const dx=-Math.sin(yaw),dz=-Math.cos(yaw)
  const count=32
  const spot=(u:number,v:number,l:number,r:number,opacity:number,power:number)=>{
    const first=pos.length/3
    for(let i=0;i<=5;i++)for(let j=0;j<count;j++){
      const arg=j*Math.PI*2/count
      const shape=(x:number)=>Math.sign(x)*Math.pow(Math.abs(x),power)
      const s=u+l*shape(Math.cos(arg))*i/5,t=v+r*shape(Math.sin(arg))*i/5
      const a=dx*s-dz*t,b=dz*s+dx*t
      const h=slab?y+s*slope+t*cross:
        x===-1128.675&&z===-329.109?courtY([x+a,0,z+b]):paved(x+a,z+b)?streetY(grade.surface,x+a,z+b):grade.surface.height(x+a,z+b)+.114
      pos.push(a,h+.024-y,b)
      rgb.push(.007,.006,.005,opacity*[1,.968,.89,.77,.46,0][i])
      if(!i)continue
      const k=first+i*count+j,n=first+i*count+(j+1)%count
      indices.push(k-count,k,n,n,n-count,k-count)
    }
  }
  spot(0,0,length*.55,width*.597,.72,.41)
  for(const a of [axle,-axle])for(const b of [w,-w])spot(a,b,.398,.25,.91,.88)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,4))
  g.setIndex(indices)
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}))
  mesh.name='路面 · 停车阴影'
  return mesh
}
// f0696–0701. The cover sits a little to the passenger side of the
// tailgate, above a low blue plate. Build in the wagon's local frame so
// it shares the parked vehicle's lean, wheel plane and distance cutoff.
function rearSpare(model:T.Object3D){
  const pos:number[]=[],rgb:number[]=[],idx:number[]=[]
  const vertex=(x:number,y:number,z:number,color:number)=>{
    const c=new T.Color(color)
    pos.push(x,y,z)
    rgb.push(c.r,c.g,c.b)
    return pos.length/3-1
  }
  const x=.101,y=1.024,n=40
  const rings=[
    [.245,2.23,0x25292b],[.321,2.35,0x272a2c],[.335,2.431,0x1c2023],
    [.331,2.478,0x36393c],[.321,2.506,0x85898b],[.312,2.513,0xd2d5d3],
    [.308,2.517,0x707577],[.296,2.539,0xbcc2c3],[.254,2.568,0xc7cbcc],
    [.172,2.582,0xbfc4c4],[.098,2.587,0xbcc2c3]
  ]
  for(const [r,z,c] of rings){
    const a=pos.length/3
    for(let i=0;i<n;i++){
      const t=i*2*Math.PI/n
      vertex(x+r*Math.cos(t),y+r*Math.sin(t),z,c)
      if(!a)continue
      const u=a+i,v=a+(i+1)%n
      idx.push(u-n,v-n,u,u,v-n,v)
    }
  }
  const centre=vertex(x,y,2.588,0xbcc2c3)
  for(let i=0;i<n;i++)idx.push(centre-n+i,centre-n+(i+1)%n,centre)
  // The shallow pressed crease tapers to a point on each end.
  const arc=[[-.211,-.095],[-.142,-.016],[-.066,.056],[.021,.095],[.167,.115]]
  for(let i=0;i<arc.length;i++){
    const [u,v]=arc[i],h=(i===0||i===arc.length-1)?.001:.022
    const z=2.595-.3*Math.max(0,u*u+v*v-.016)
    const k=vertex(x+u,y+v-h,z,0xe1e3e1)
    vertex(x+u,y+v,z+.003,0x858b8c)
    vertex(x+u,y+v+h,z,0x757b7c)
    if(i)for(const a of [k,k+1])idx.push(a-3,a,a+1,a-3,a+1,a-2)
  }
  const strip=(w:number,lo:number,hi:number,z:number,c:number)=>{
    const i=vertex(-w,lo,z,c)
    vertex(w,lo,z,c);vertex(w,hi,z,c);vertex(-w,hi,z,c)
    idx.push(i,i+1,i+2,i,i+2,i+3)
  }
  strip(.237,.51,.679,2.461,0x8c9293)
  strip(.247,.307,.497,2.449,0x252a2c)
  strip(.23,.321,.479,2.452,0xaab4b8)
  strip(.219,.329,.47,2.454,0x164381)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const cover=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,metalness:.3,roughness:.36}))
  cover.name='工程学院 · 后门备胎罩'
  model.add(cover)
}
export function parkedAtLake(grade:WestGrade,sources:Record<string,T.Group>){
  const root=new T.Group()
  root.name='华山 · 湖边路侧停车'
  for(const car of grade.parking){
    const {asset,color,x,y,z,yaw,tilt}=car
    if(!sources[asset])continue
    const actual=chassis(sources[asset])
    const paint=new T.Color(color)
    actual.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      if(o.name.startsWith('glass')&&o.material instanceof T.MeshStandardMaterial){
        const glass=o.material.clone()
        glass.color.setHex(0x303a3a)
        glass.transparent=true;glass.opacity=.63;glass.depthWrite=false
        o.material=glass
      }
      const c=o.geometry.getAttribute('color') as T.BufferAttribute
      if(!c)return
      const [r,g,b]=enamel[asset]
      let changed:T.BufferAttribute|undefined
      for(let k=0;k<c.count;k++){
        if(Math.abs(c.getX(k)*65535-r)>.55||Math.abs(c.getY(k)*65535-g)>.55||Math.abs(c.getZ(k)*65535-b)>.55)continue
        const d=changed??=c.clone()
        d.setXYZ(k,paint.r,paint.g,paint.b)
      }
      if(changed)o.geometry.setAttribute('color',changed)
    })
    if(car.crossover||car.silverEstate)outerCrossover(actual,car.silverEstate)
    if(car.rearSpare)rearSpare(actual)
    actual.position.set(x,y,z)
    actual.rotation.set(tilt,yaw,car.roll,'YXZ')
    const lod=new T.LOD()
    lod.position.copy(actual.position)
    actual.position.set(0,0,0)
    const parked=new T.Group()
    parked.add(actual,contactShade(grade,car))
    lod.addLevel(parked,0)
    lod.addLevel(new T.Group(),86)
    root.add(lod)
  }
  if(sources.moped)for(const {color,x,y,z,yaw,tilt,trim} of stopMopeds(grade.surface)){
    const actual=chassis(sources.moped),body=new T.Color(color),front=new T.Color(trim)
    actual.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      const paint=o.name==='Steering'?front:body
      const c=o.geometry.getAttribute('color') as T.BufferAttribute
      if(!c)return
      let changed:T.BufferAttribute|undefined
      for(let k=0;k<c.count;k++){
        if(Math.abs(c.getX(k)*65535-10822)>.55||Math.abs(c.getY(k)*65535-17456)>.55||Math.abs(c.getZ(k)*65535-16920)>.55)continue
        const d=changed??=c.clone()
        d.setXYZ(k,paint.r,paint.g,paint.b)
      }
      if(changed)o.geometry.setAttribute('color',changed)
    })
    actual.rotation.set(tilt,yaw,0,'YXZ')
    const lod=new T.LOD()
    lod.position.set(x,y,z)
    lod.addLevel(actual,0)
    lod.addLevel(new T.Group(),66)
    root.add(lod)
  }
  return root
}
