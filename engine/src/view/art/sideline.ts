// SPDX-License-Identifier: MIT
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type {Vec} from '../../content/schema'

/** Screen-printed vinyl. The markings belong to the pad in the world,
 * so a player can pick a side by colour even with all HUD layers off. */
function print(colour:string){
  const c=document.createElement('canvas')
  c.width=768;c.height=608
  const p=c.getContext('2d')!
  p.fillStyle=colour;p.fillRect(0,0,c.width,c.height)
  const shadow=p.createLinearGradient(0,0,0,c.height)
  shadow.addColorStop(0,'#fff1');shadow.addColorStop(.44,'#00162318');shadow.addColorStop(1,'#041d3680')
  p.fillStyle=shadow;p.fillRect(0,0,c.width,c.height)
  p.save()
  p.lineWidth=41;p.strokeStyle='#fcfff02a'
  for(const r of [138,213,288,363]){
    p.beginPath();p.arc(647,477,r,0,Math.PI*2);p.stroke()
  }
  p.transform(1,0,-.22,1,63,0)
  p.fillStyle='#fffbe7'
  for(let i=0;i<3;i++)p.fillRect(64+i*53,210-i*34,34,168+i*34)
  p.fillRect(223,345,32,33)
  p.font='900 128px sans-serif';p.fillText('五山',275,318)
  p.font='700 36px sans-serif';p.fillText('软 弹 社',286,377)
  p.restore()
  p.strokeStyle='#fffde537';p.lineWidth=2;p.setLineDash([8,5]);p.strokeRect(19,18,c.width-38,c.height-36)
  p.setLineDash([])
  const fold=p.createLinearGradient(0,0,18,0)
  fold.addColorStop(0,'#071a2733');fold.addColorStop(.5,'#06182311');fold.addColorStop(1,'#fff0')
  for(let i=0;i<5;i++){
    p.fillStyle=fold;p.fillRect(0,0,18,c.height)
    p.translate(192,0)
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return map
}
export function sideline([x,y,z]:Vec,colour:string){
  const root=new T.Group()
  const frame=new T.MeshStandardMaterial({color:'#253942',roughness:.77})
  const ink=new T.MeshStandardMaterial({map:print(colour),roughness:.85})
  const pad=new T.Mesh(new RoundedBoxGeometry(x-.016,y-.19,z-.06,2,.053),frame)
  pad.position.y=.063
  root.add(pad)
  const panel=new T.PlaneGeometry(z-.161,y-.293)
  for(const sign of [-1,1]){
    const print=new T.Mesh(panel,ink)
    print.position.set(sign*x*.5,.063,0);print.rotation.y=sign*Math.PI*.5
    root.add(print)
  }
  const base=new T.Mesh(new RoundedBoxGeometry(x,.235,z,2,.035),frame)
  base.position.y=-y/2+.1175;root.add(base)
  return root
}
