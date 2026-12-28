// SPDX-License-Identifier: MIT
import receipt from '../content/pitchBank.json'
import {pitchBankSource} from '../content/pitchBank'
import {signedXiyuan,xiyuanCorners,xiyuanSource} from '../content/xiyuanGrade'
import type {SurfaceData} from '../content/surface'
import type {Block,SpatialPages} from './mapGeometryPages'
import {groundProjection,originalFace} from './mapGroundProjection'
import type {Placement} from './mapGeometryPlacement'

type Panel={position:Int16Array;added:number;placement:Placement}
type Sheet=[string,number,number,number,number,number[],number[][]]
const sheets=new Map((receipt.sheets as Sheet[]).map(([page,chunk,,,,ids])=>[page+'/'+chunk,ids]))
const street=new Map(xiyuanCorners.map(([page,chunk,,,,corners])=>
  [page+'/'+chunk,[...new Set(corners.map(c=>Math.floor(c/3)))]]))
const projected=new WeakMap<Block,Map<number,Panel>>()

/** Resolve the signed ordinals against the real pre-fan parents. A parent
 * may include a surviving track chord as well as more than one graded fan.
 * Keep the complete set, in draw order, without re-emitting the raw face. */
export function surveyPanels(pages:SpatialPages,s:SurfaceData|undefined,block:Block){
  const {page}=block.ref
  const key=page+'/'+block.chunk,grass=sheets.has(key)
  if(!grass&&!street.has(key))return
  const layer=s?.layers?.relief
  if(!s||!layer||!(grass?layer.spec.entries?.recipes?.includes(pitchBankSource):signedXiyuan(layer)))return
  const saved=projected.get(block)
  if(saved)return saved
  const apply=groundProjection(pages.atlas,s,block.ref.bounds)
  const placement:Placement={site:'relief',asset:layer.file.path,sha256:layer.file.sha256,
    recipe:grass?pitchBankSource:xiyuanSource,status:'fitted'}
  for(const b of pages.blocks(block.ref)){
    if(b.part[5]!==0||!(b.ink instanceof Uint8Array))continue
    const mesh=apply(b.chunk,b.fragment,b.part,b.position.slice(),b.ink.slice())
    const ids=(grass?sheets:street).get(page+'/'+b.chunk)
    if(!ids)continue
    const n=b.part[0],faces=new Map<number,number[]>()
    for(const i of ids){
      const parent=originalFace(i,n,mesh.source)
      if(!(parent<n)||!(grass?[4]:[0,5]).includes(b.ink[12*parent+3]))throw Error('geometry-survey-parent')
      faces.set(parent,[])
    }
    for(let i=0;i<mesh.position.length/9;i++){
      const list=faces.get(originalFace(i,n,mesh.parents))
      if(list)list.push(...mesh.position.subarray(i*9,i*9+9))
    }
    const panels=new Map<number,Panel>()
    for(const [i,coords] of faces)panels.set(i,{position:Int16Array.from(coords),added:coords.length/9-1,placement})
    projected.set(b,panels)
  }
  return projected.get(block)
}
