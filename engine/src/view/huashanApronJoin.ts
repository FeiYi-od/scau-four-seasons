// SPDX-License-Identifier: MIT
import {BufferAttribute,BufferGeometry,Mesh,type Group} from 'three'
import type {SurfaceData} from '../content/surface'
import {quayPanels} from '../content/huashanQuay'
import type {Point as P} from '../content/xiyuanWest'

const built=new WeakSet<Group>()

// At the cycle ramp the original street is divided at 0.85 m intervals,
// the contact strip at 0.42 m. Close the visible diagonal with its own
// concrete finish. The inner margin disappears under the native surface.
export function apronJoin(root:Group,s:SurfaceData){
  if(built.has(root))return
  const source=root.getObjectByName('hslane-streets-0')
  if(!(source instanceof Mesh)||!source.parent)return
  const p:number[]=[],n:number[]=[],ink:number[]=[],idx:number[]=[]
  const put=(a:P,dh:number)=>{
    p.push(a[0],a[1]+dh,a[2])
    n.push(0,1,0)
    ink.push(107,100,85,255)
  }
  let k=7.5
  quayPanels(s,(a,b,c,d,j)=>{
    if(j!==0)return
    k+=.5
    if(k<42||k>=55.5)return
    if(!p.length){put(a,-.14);put(b,-.009)}
    const i=p.length/3-2
    put(d,.001)
    put(c,-.009)
    idx.push(i,i+1,i+3,i,i+3,i+2)
  },true)
  if(!idx.length)return
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(new Float32Array(p),3))
  g.setAttribute('normal',new BufferAttribute(new Float32Array(n),3))
  g.setAttribute('color',new BufferAttribute(new Uint8Array(ink),4,true))
  g.setIndex(idx)
  g.computeBoundingBox()
  g.computeBoundingSphere()
  const m=source.clone(false)
  m.name='huashan-12-apron-lip'
  m.geometry=g
  source.parent.add(m)
  built.add(root)
}
