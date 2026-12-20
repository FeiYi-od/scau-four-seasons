// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {TreeRoot} from '../forest'
import {random} from './shape'

// Low-frequency occlusion of the sky seen in distant glass. Three strips
// retain parallax across the avenue using the actual specimen positions,
// heights and crown radii. No second scene, dynamic texture or mirror pass.
const gardens=new WeakMap<T.Object3D,{map:T.CanvasTexture;depth:T.Vector3}>()
export const gardenOf=(root:T.Object3D)=>gardens.get(root)
export function glassGarden(root:T.Group,trees:TreeRoot[],leaves:T.CanvasTexture,compact:boolean){
  if(!trees.length)return
  const c=document.createElement('canvas')
  const h=compact?64:96
  c.width=h*8;c.height=h*3
  const ctx=c.getContext('2d')!
  const rng=random(1408),depth=new T.Vector3()
  const size=leaves.image.width*.5
  for(let band=0;band<3;band++){
    const row=trees.filter(([,,z])=>(z>490?0:z>462?1:2)===band)
    if(!row.length)continue
    depth.setComponent(band,row.reduce((n,t)=>n+t[2],0)/row.length)
    ctx.setTransform(h/16,0,0,h/16,-78*h/16,(band+1)*h)
    for(const [x,y,,r,top] of row){
      const high=top+y
      ctx.strokeStyle='#524c43';ctx.lineWidth=.38
      ctx.beginPath();ctx.moveTo(x,-y);ctx.lineTo(x,-high*.51);ctx.stroke()
      for(let i=0;i<10;i++){
        const tile=i%4,dx=Math.cos(i*2.4)*r*.51,dy=Math.sin(i*2.4)*top*.12
        ctx.lineWidth=.14
        ctx.beginPath();ctx.moveTo(x,-high*.35);ctx.lineTo(x+dx,dy-high*.62);ctx.stroke()
        ctx.drawImage(leaves.image,(tile&1)*size,(tile>>1)*size,size,size,
          x+dx-r*.68,dy-high*(.91+rng()*.04),r*1.36,top*.56)
      }
    }
  }
  const map=new T.CanvasTexture(c)
  map.flipY=false
  gardens.set(root,{map,depth})
  leaves.addEventListener('dispose',()=>{map.dispose();gardens.delete(root)})
}
