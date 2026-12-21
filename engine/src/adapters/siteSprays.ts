// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {Atlas} from '../content/surface'
import {PlantMask,type PlantData} from './sitePlantings'
import raw from './siteSprays.json'

type Site=Pick<Atlas,'geometry'|'source'|'pages'>
export type Spray=[number,number,number,number,number,number]
export type TrainedTree={source:string;p:Vec;faces:number;yaw:number;sprays:Spray[]}
export type TrainedData=Pick<PlantData,'schema'|'pages'|'source'|'geometry'|'planting'>&{trees:TrainedTree[]}
export type Sprays=ReturnType<typeof bindSprays>
export const crownCode=1
export const sprayId=(t:TrainedTree)=>'site.crown.'+t.source

export function bindSprays(atlas:Site,source:TrainedData){
  if(atlas.source!==source.source||atlas.geometry.sha256!==source.geometry)return
  const byId=new Map<string,TrainedTree&{id:string;name:string}>()
  if(source.schema!==1||!/^[0-9a-f]{64}$/.test(source.planting))throw Error('Invalid crown inventory')
  const counts=source.trees.map(t=>{
    if(!/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(t.source)||byId.has(sprayId(t))||!Number.isSafeInteger(t.faces)||t.faces<1||
      t.p.length!==3||!t.p.every(Number.isFinite)||!Number.isFinite(t.yaw)||
      !t.sprays.length||t.sprays.some(q=>q.length!==6||!q.every(Number.isFinite)||
        q.slice(3).some(r=>r<=0||r>12)||Math.hypot(q[0]-t.p[0],q[1]-t.p[1],q[2]-t.p[2])>54))
      throw Error('Invalid crown specimen '+t.source)
    const id=sprayId(t)
    byId.set(id,{...t,id,name:'华山 12、13 栋 · 中庭树冠 '+(byId.size+1)})
    return t.faces
  })
  return {byId,mask:new PlantMask(atlas,source.pages,counts),trees:source.trees,source}
}

const cache=new WeakMap<Site,Sprays>()
export function spraysFor(atlas:Site){
  if(!cache.has(atlas))cache.set(atlas,bindSprays(atlas,raw as unknown as TrainedData))
  return cache.get(atlas)
}
