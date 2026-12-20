// SPDX-License-Identifier: MIT
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type {Vec} from '../../content/schema'

/** A single transport trunk, including recessed catches, rubber feet,
 * a pressed aluminium lid and a plated label. Batch by surface. */
export function flightCase(size:Vec,color:string){
  const g=new T.Group()
  const batches=[color,0x162024,0xa6b1b6,0xff753a].map((c,i)=>({
    material:new T.MeshStandardMaterial({color:c,roughness:[.61,.88,.32,.45][i],metalness:i===2?.64:i===0?.18:.02}),
    parts:[] as T.BufferGeometry[]
  }))
  function panel(i:number,dim:Vec,p:Vec,r=.003){
    const b=r?new RoundedBoxGeometry(...dim,1,Math.min(r,...dim.map(v=>v*.46))):new T.BoxGeometry(...dim)
    const a=b.index?b.toNonIndexed():b
    a.translate(...p)
    batches[i].parts.push(a)
  }
  panel(0,[.989,.269,.551],[0,-.046,0],.039)
  panel(0,[.985,.085,.553],[0,.158,0],.028)
  panel(1,[1.005,.033,.57],[0,.101,0],.01)
  panel(2,[1.008,.006,.571],[0,.11,0],.0014)
  panel(1,[.716,.009,.493],[0,.205,0])
  for(const side of [-1,1]){
    const x=side*.479
    panel(1,[.039,.157,.25],[x,-.054,0],.016)
    panel(2,[.026,.023,.17],[side*.502,-.013,0],.009)
    panel(1,[.029,.029,.128],[side*.502,-.013,0],.009)
    for(const end of [-1,1]){
      const z=end*.257
      panel(1,[.061,.403,.072],[x,.005,z],.016)
      panel(1,[.13,.039,.082],[side*.432,-.189,end*.246],.01)
      panel(2,[.071,.064,.079],[x,.176,z],.013)
      panel(1,[.103,.135,.027],[side*.337,.068,end*.28])
      panel(2,[.078,.105,.021],[side*.337,.066,end*.291])
      panel(1,[.052,.081,.014],[side*.337,.063,end*.305])
      panel(3,[.042,.057,.014],[side*.337,.07,end*.313])
      for(const dx of [.39,.224,.186])panel(0,[.022,.179,.019],[dx*side,-.056,end*.275])
    }
  }
  for(const {material,parts} of batches){
    const geometry=mergeGeometries(parts,false)!
    g.add(new T.Mesh(geometry,material))
    for(const x of parts)x.dispose()
  }
  const c=document.createElement('canvas')
  c.width=512;c.height=160
  const ctx=c.getContext('2d')!
  ctx.fillStyle='#0f202b';ctx.fillRect(0,0,512,160)
  ctx.fillStyle='#fb7738'
  for(let i=0;i<3;i++){
    ctx.beginPath();ctx.moveTo(20+i*30,120);ctx.lineTo(56+i*30,40)
    ctx.lineTo(74+i*30,40);ctx.lineTo(38+i*30,120);ctx.closePath();ctx.fill()
  }
  ctx.fillStyle='#f4f9ef';ctx.font='bold 49px sans-serif';ctx.fillText('五山 · 器材',159,77)
  ctx.font='bold 24px monospace';ctx.fillText('SPORTS   /   KIT    016',161,119)
  const label=new T.CanvasTexture(c);label.colorSpace=T.SRGBColorSpace;label.anisotropy=4
  const mark=new T.MeshStandardMaterial({map:label,roughness:.44})
  for(const end of [-1,1]){
    const plate=new T.Mesh(new T.PlaneGeometry(.29,.091),mark)
    plate.rotation.y=end<0?Math.PI:0
    plate.position.set(0,-.015,.277*end)
    g.add(plate)
  }
  g.scale.set(size[0]/1.039,size[1]/.42,size[2]/.64)
  return g
}

/** Two-colour compression-moulded soft toy. Indexed stripes continue
 * through rebounds, revealing spin and the identity of each round. */
export function softRound(radius:number,color:string){
  const geo=new T.SphereGeometry(radius,32,24),attr=geo.attributes.position
  const values=new Float32Array(attr.count*3)
  const cap=new T.Color('#ff6728'),tail=new T.Color(color),ring=new T.Color('#fff9cf')
  for(let i=0;i<attr.count;i++){
    const z=attr.getZ(i)/radius
    const band=Math.abs(z)<.098||z>.68&&z<.782
    const r=band?.966:1
    attr.setXYZ(i,attr.getX(i)*r,attr.getY(i)*r,attr.getZ(i)*r)
    ;(band?ring:z<0?cap:tail).toArray(values,i*3)
  }
  geo.setAttribute('color',new T.BufferAttribute(values,3));geo.computeVertexNormals()
  return new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.667}))
}
