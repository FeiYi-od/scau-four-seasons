// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Entity} from '../../content/schema'

// The source contains 192 luminaires on a single hanging grid. Project them
// once, before frustum culling compacts instance matrices. Geometry outside
// the view can still illuminate the court without 192 global point lights.
export function arenaField(root:T.Object3D,entities:Entity[],compact:boolean){
  const density=compact?4:8
  const x0=104,z0=512,w=96*density,h=72*density
  const pixels=new Uint8Array(w*h*4)
  const air=new T.Vector3(),local=new T.Vector3(),matrix=new T.Matrix4()
  const fixtures:number[]=[],lamps:T.Vector3[]=[]
  const samples:number[]=[]
  let lights=0,height=0
  function stamp(x:number,z:number,rx:number,rz:number,channel:number,gain:number){
    const dx=1/(rx*density),dz=1/(rz*density)
    const cx=(x-x0)*density-.5,cz=(z-z0)*density-.5
    const left=Math.max(0,Math.ceil(cx-1/dx)),right=Math.min(w-1,Math.floor(cx+1/dx))
    const top=Math.max(0,Math.ceil(cz-1/dz)),bottom=Math.min(h-1,Math.floor(cz+1/dz))
    for(let j=top;j<=bottom;j++){
      const f=1-((j-cz)*dz)**2
      for(let i=left;i<=right;i++){
        const k=(j*w+i)*4+channel,t=f-((i-cx)*dx)**2
        if(t>0)pixels[k]=Math.min(255,pixels[k]+Math.round(gain*t*t))
      }
    }
  }
  root.updateWorldMatrix(true,true)
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||o.material.name!=='gym-led')return
    if(o instanceof T.InstancedMesh){
      o.geometry.computeBoundingBox()
      const bounds=o.geometry.boundingBox!
      bounds.getCenter(local);local.y=bounds.min.y
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,matrix)
        air.copy(local).applyMatrix4(matrix).applyMatrix4(o.matrixWorld)
        lights++;height+=air.y
        fixtures.push(air.x,air.y,air.z)
        // R = soft spill, G = luminous area seen in a polished surface.
        stamp(air.x,air.z,5.9,6.2,0,99)
        stamp(air.x,air.z,1.13,.85,1,97)
        stamp(air.x,air.z,.68,.48,1,157)
      }
    }else if(o.parent?.name==='foyer'){
      // Ceiling downlights in this export are merged with wall signs.
      // Sample only downward luminous faces above the door transoms.
      const p=o.geometry.getAttribute('position'),n=o.geometry.getAttribute('normal')
      for(let i=0;i<p.count;i++){
        if(n.getY(i)>-.95)continue
        air.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld)
        if(air.y<4.5)continue
        const k=lamps.findIndex(q=>q.distanceToSquared(air)<.08)
        if(k<0){lamps.push(air.clone());samples.push(1)}
        else lamps[k].lerp(air,1/++samples[k])
      }
    }
  })
  // A = lobby light. Keep this separate from the bowl above the lobby.
  lamps.sort((a,b)=>a.x-b.x)
  for(const p of lamps){
    stamp(p.x,p.z,2.7,4.6,3,180)
    fixtures.push(p.x,p.y,p.z)
  }
  const row=new T.Vector4(0,0,0,1)
  if(lamps.length>1)row.set(lamps[0].x,lamps[0].y,lamps[0].z,(lamps.at(-1)!.x-lamps[0].x)/(lamps.length-1))
  // B = penumbra around fixed contact footprints. Moving objects already
  // have live contact shadows. Do not leave a baked shadow when a door opens.
  for(const {id,p:[x,y,z],body,yaw} of entities){
    if(!id.startsWith('arena.')||body?.mode!=='fixed'||body.shape!=='box'||body.rotation||yaw)continue
    const [sx,sy,sz]=body.size
    if(y-sy/2>.18||y+sy/2<.23)continue
    const dx=sx/2,dz=sz/2,spread=Math.min(1.9,.68+sy*.21)
    const left=Math.max(0,Math.floor((x-dx-x0-spread)*density)),right=Math.min(w,Math.ceil((x+dx-x0+spread)*density))
    const top=Math.max(0,Math.floor((z-dz-z0-spread)*density)),bottom=Math.min(h,Math.ceil((z+dz-z0+spread)*density))
    for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
      const a=Math.max(0,Math.abs(x0+(i+.5)/density-x)-dx),b=Math.max(0,Math.abs(z0+(j+.5)/density-z)-dz)
      const k=(j*w+i)*4+2
      pixels[k]=Math.max(pixels[k],Math.round(255*Math.max(0,1-Math.sqrt(a*a+b*b)/spread)**3))
    }
  }
  const map=new T.DataTexture(pixels,w,h)
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true;map.needsUpdate=true
  return {lights,fixtures,row,uniforms:{hallField:{value:map},hallUV:{value:new T.Vector4(x0,z0,density/w,density/h)},
    hallHeight:{value:height/Math.max(lights,1)}}}
}
