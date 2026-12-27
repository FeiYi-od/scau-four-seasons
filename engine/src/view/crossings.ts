// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Roads} from '../content/roads'
import {vadd,delta} from '../kernel/math'
import type {Vec} from '../content/schema'
import {Shape} from './grounds/shape'
import {bridgeCuts} from './grounds/channel'
import {crossingDeck,wearingCourse} from './grounds/crossingDeck'
import type {Atlas} from '../content/surface'

// Short missing asphalt spans only. The same survey samples generate the
// side barriers, road-mask cut and geometry. No broad water exemption.
export function addCrossings(roads:Roads,scene:T.Scene,atlas?:Atlas,paint?:T.Material){
  for(const {id,sides:[left,right],width} of roads.meta.crossings){
    const batch=new Shape()
    const cuts=bridgeCuts(id,atlas)
    if(cuts)crossingDeck(batch,left,right,width,cuts)
    const point=(i:number,t:number,lift:number):Vec=>
      vadd(vadd(left[i],delta(right[i],left[i]),t),[0,lift,0])
    for(let i=1;i<left.length;i++){
      const ribbon=(a:number,b:number,lo:number,hi:number,color:number)=>{
        const base=batch.count
        for(const p of [point(i-1,a,lo),point(i-1,b,hi),point(i,b,hi),point(i,a,lo)])batch.point(...p,color)
        batch.quad(base,base+1,base+2,base+3)
      }
      // Split into strips to preserve crossfall, especially on the wider span.
      if(!cuts)for(let j=0;j<6;j++)ribbon(j/6,(j+1)/6,.009,.009,0x737876)
      for(const t of [0,1]){
        const d=(t?1:-1)/width
        ribbon(t,t,-.375,.078,0x90948f)
        ribbon(t,t-d*.207,.078,.078,0xe0decd)
        ribbon(t-d*.207,t-d*.207,.078,.009,0xa8aea4)
        ribbon(t-d*.27,t-d*.354,.016,.016,0xede5c9)
        for(const y of [.33,.69,1.04])batch.rod(point(i-1,t,y),point(i,t,y),y>1?.056:.022,y>1?.056:.022,0x718582,7)
        if(i%2===0||i===1||i===left.length-1){
          batch.rod(point(i,t,.04),point(i,t,1.04),.054,.045,0x738785,7)
        }
      }
    }
    const geometry=batch.geometry(false)
    const shared=cuts&&paint
    if(shared){
      // Use the same weathered road shader and the same lamps all the
      // way across. Road, kerbs and rails still share a single draw.
      const shades=geometry.getAttribute('color'),ink=new Uint8Array(shades.count*4)
      const colour=new T.Color()
      for(let i=0;i<shades.count;i++){
        const hex=colour.fromBufferAttribute(shades,i).getHex()
        ink[i*4]=hex>>16;ink[i*4+1]=hex>>8;ink[i*4+2]=hex
        ink[i*4+3]=hex===wearingCourse?5:0
      }
      geometry.deleteAttribute('color')
      geometry.setAttribute('ink',new T.BufferAttribute(ink,4,true))
    }
    const mesh=new T.Mesh(geometry,shared??new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
    mesh.name='campus.crossing.'+id
    mesh.receiveShadow=true
    scene.add(mesh)
  }
}
