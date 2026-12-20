// SPDX-License-Identifier: MIT
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type {Vec} from '../../content/schema'
import {rounded} from './moulding'

let ash:T.CanvasTexture|undefined
function finish(){
  if(ash||typeof document==='undefined')return ash
  const c=document.createElement('canvas');c.width=c.height=512
  const p=c.getContext('2d')!
  p.fillStyle='#fff';p.fillRect(0,0,512,512)
  // Light ash, book matched along the longer edge of the worktop.
  const image=p.createImageData(512,332)
  let seed=3164
  for(let y=0;y<332;y++)for(let x=0;x<512;x++){
    const k=(y*512+x)*4,t=y+.026*x+Math.sin(x*.014+y*.04)*1.8
    const ring=t+16*Math.exp(-((x-285)**2*.000082+(y-113)**2*.0011))
    seed=Math.imul(1664525,seed)+1013904223
    const grain=.97+.021*Math.sin(ring*.63)+.015*Math.sin(ring*.24)+.018*Math.sin(ring*1.97)+.032*seed/2147483648
    image.data[k]=230*grain;image.data[k+1]=188*grain;image.data[k+2]=131*grain;image.data[k+3]=255
  }
  p.putImageData(image,0,0)
  // The enamel sign reads toward local +Z. A bowl and three steam
  // strokes are still readable when individual characters are tiny.
  p.fillStyle='#fff0cb';p.fillRect(0,346,410,156)
  p.save();p.translate(21,363)
  p.strokeStyle=p.fillStyle='#155547'
  p.lineWidth=7;p.lineCap='round'
  for(const x of [37,54,71])p.stroke(new Path2D('M'+x+' 49 c 8 -10 -9 -16 0 -26'))
  p.fill(new Path2D('M8 61 H101 Q96 95 54 95 Q14 95 8 61'))
  p.fillRect(34,99,40,6)
  p.font='800 68px "PingFang SC","Microsoft YaHei",sans-serif'
  p.textAlign='center';p.textBaseline='middle';p.fillText('取 餐 处',237,64)
  p.restore()
  ash=new T.CanvasTexture(c);ash.colorSpace=T.SRGBColorSpace;ash.anisotropy=4
  return ash
}

/** All pieces stay inside a single static collider. The flat carrying
 * surface reaches exactly +size.y/2, with no raised invisible obstacles. */
export function pickupCounter(size:Vec,trim='#23574c'){
  const pieces:T.BufferGeometry[]=[],green=new T.Color(trim)
  const box=(span:Vec,at:Vec,r:number,paint:T.ColorRepresentation,finish:'solid'|'grain'|'mark'='solid')=>{
    const g=rounded(span,r,r>10?2:1)
    g.clearGroups()
    const {position:p,uv}=g.attributes,c=new T.Color(paint),colors=new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++){
      c.toArray(colors,i*3)
      const u=.5+p.getX(i)/span[0]
      if(finish==='grain')uv.setXY(i,(6+500*u)/512,1-(163+p.getZ(i)*.51+p.getY(i)*.55)/512)
      else if(finish==='mark')uv.setXY(i,(5+400*u)/512,1-(424-140*p.getY(i)/span[1])/512)
      else uv.setXY(i,.92,.17)
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    pieces.push(g.translate(...at))
  }
  box([680,56,434],[0,-402,0],5,0x293932)
  box([730,744,486],[0,-5,0],14,green.clone().multiplyScalar(.69))
  box([738,18,494],[0,-366,0],5,0xbaa273,'grain')
  // Two rebated doors, shaded pull and solid top apron.
  for(const s of [-1,1])box([353,467,16],[s*179,-120,249],5,green)
  box([694,13,14],[0,129,244],2,0x17332b)
  box([715,219,16],[0,251,249],6,green)
  box([369,129,11],[0,251,262],4,0xfffdf6,'mark')
  box([743,13,494],[0,373,0],3,0x263d31)
  box([773,9,531],[0,383,0],3,0xba9f79,'grain')
  box([780,44,540],[0,408,0],12,0xffffff,'grain')
  const geo=mergeGeometries(pieces,false)!
  for(const part of pieces)part.dispose()
  geo.scale(size[0]/780,size[1]/860,size[2]/540)
  const mat=new T.MeshStandardMaterial({map:finish()??null,roughness:.68,vertexColors:true})
  const body=new T.Mesh(geo,mat)
  body.name='PickupCounter'
  body.castShadow=body.receiveShadow=true
  const group=new T.Group()
  group.add(body)
  return group
}
