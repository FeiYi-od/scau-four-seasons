// SPDX-License-Identifier: MIT
import {fitRetiredSides,type RetiredSide} from './retiredSides'
import {songshanSides} from './songshanLedger'
import {lectureKind,lectureWall} from './lectureSteps'
import type {ContactPage,SurfaceData} from './surface'
import type {EntryPlan} from './entrance'
import {fitQilinPortal} from './qilinPortal'
import {fitYuquanWalls} from './yuquanWalls'
import {fitYanshanPorch} from './yanshanPorch'
import {fitYanshanFootings} from './yanshanFootings'

type WallEdit=[face:number,owner:string,old:number[],vertices:number[]]
export type EntryWall=[id:string,faces:number,edits:WallEdit[]]

// The slabs, wall bodies and camera queries all consume these same vertices.
// Only cells that already owned an addressed wall participate. No extra body.
const aligned=new WeakMap<ContactPage,Float32Array>()
export const entranceWall=(page:ContactPage)=>aligned.get(page)
const words=(a:number[],n:number)=>Array.isArray(a)&&a.length===n&&a.every(Number.isSafeInteger)
export function fitEntranceWalls(s:SurfaceData,sites:ReadonlyMap<string,{fillCM?:number}>,rows:EntryWall[]|undefined,plan?:EntryPlan,
    retiredSides=new Map<string,RetiredSide>()){
  if(rows!==undefined&&(!Array.isArray(rows)||!rows.length||rows.length>128))throw Error('Invalid entrance walls')
  const pages=new Map<string,ContactPage>()
  if(rows)for(const list of s.pages.values())for(const row of list){
    if(row.layer||row.support)continue
    if(row.kind!=='wall-built'&&!(lectureWall(row.key)&&
        (row.kind==='wall-urban'||row.kind==='wall-urban_near')))continue
    const other=pages.get(row.key)
    if(other&&other!==row)throw Error('Ambiguous wall '+row.key)
    pages.set(row.key,row)
  }
  const changes=new Map<ContactPage,Float32Array>()
  let total=0
  for(const [id,count,edits] of rows??[]){
    const page=pages.get(id)
    if(!page||changes.has(page)||!Array.isArray(edits)||!edits.length||
       !Number.isSafeInteger(count)||count<1||edits.length>count||(total+=edits.length)>8192)
      throw Error('Invalid abutment page '+id)
    const before=s.triangles(page)
    if(count*9!==before.length)throw Error('Stale entrance wall '+id)
    const data=before.slice()
    const flight=lectureWall(id)
    let prev=-1
    for(const [face,owner,old,next] of edits){
      if(!Number.isSafeInteger(face)||face<=prev||face>=count||!sites.get(owner)?.fillCM||
         flight!==(owner===lectureKind)||!words(old,9)||!words(next,flight?9:3)||
         old.some((cm,k)=>Math.round(before[9*face+k]*100)!==cm))
        throw Error('Stale abutment '+id+'/'+face)
      for(let j=0;j<3;j++){
        if(flight){
          const x=next[j*3]*.01,z=next[j*3+2]*.01
          if(!s.pages.get(s.cell(x,z))?.includes(page))throw Error('Lecture wall spans new cells')
          for(let k=3*j;k<3*j+3;k++)data[9*face+k]=next[k]*.01
          continue
        }
        if(Math.abs(next[j]-old[j*3+1])>125)throw Error('Excessive abutment change')
        data[9*face+3*j+1]=next[j]*.01
      }
      prev=face
    }
    changes.set(page,data)
  }
  fitQilinPortal(s,plan,changes)
  fitYuquanWalls(s,plan,changes)
  fitYanshanFootings(s,changes)
  fitYanshanPorch(s,plan,changes)
  fitRetiredSides(s,changes,retiredSides)
  fitRetiredSides(s,changes,retiredSides,songshanSides(s))
  // Publish only once all source checks have succeeded.
  for(const [page,data] of changes)aligned.set(page,data)
}
