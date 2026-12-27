// SPDX-License-Identifier: GPL-3.0-only
import type {SurfaceData} from '../content/surface'
import type {Fragment} from './pageGeometry'
import directory from './runhuaEaves.json'

// QN north wing, rebuilt by scripts/inspection/runhuaEaves.ts. Keep the
// original cap height, roof, curtain walls, underside and visible fascia.
// Reshape only the ten top faces whose inner rim lies under the flat roof.
type Sheet={frame:number[];rows:number[][]}
const pages:Record<string,Record<number,Sheet>>=directory.pages
const extra=(sheet:Sheet)=>sheet.rows.reduce((n,r)=>n+(r.length-16)/6,0)
const reserve=new Map(Object.entries(pages).map(([key,page])=>
  [key,Object.values(page).reduce((n,row)=>n+extra(row),0)]))

export function runhuaEaves(geometry:string,layers?:SurfaceData['layers']){
  if(geometry!==directory.geometry||!layers?.relief?.entries||!layers.elevation)return
  const owner=(page:string,address:number)=>layers.component(page,address)?.id===directory.host
  if(!owner('9511a79cacfd7eae',2842+1446))return
  function fit(page:string,chunk:number,fragment:number,part:Fragment,p:Int16Array,ink:Uint8Array,prior?:Uint32Array){
    const sheet=pages[page]?.[chunk]
    if(!sheet)return
    if(sheet.frame[0]!==fragment||part.some((v,i)=>v!==sheet.frame[i+1])||
       p.length!==9*(part[0]+2*(prior?.length??0))||ink.length*3!==p.length*4)
      throw Error('Stale Runhua eave frame')
    for(const row of sheet.rows){
      const f=row[0]
      if(!owner(page,fragment+f)||f>=part[0]||row.slice(1,10).some((v,i)=>p[9*f+i]!==v)||
         ink.subarray(f*12,f*12+12).some((v,i)=>v!==[209,216,223,0][i%4]))
        throw Error('Stale Runhua eave face')
    }
    const count=extra(sheet),position=new Int16Array(p.length+9*count),paint=new Uint8Array(ink.length+12*count)
    const parents=new Uint32Array((prior?.length??0)+count/2)
    position.set(p);paint.set(ink)
    if(prior)parents.set(prior)
    let end=p.length/9,id=prior?.length??0
    for(const row of sheet.rows){
      const f=row[0]
      if(row.length>16)parents[id++]=f
      for(let i=10;i<row.length;i+=6){
        const at=i===10?f:end++
        for(let k=0;k<3;k++){
          const a=at*9+3*k
          position[a]=row[i+2*k];position[a+1]=p[9*f+1];position[a+2]=row[i+2*k+1]
        }
        if(at!==f)paint.set(ink.subarray(f*12,f*12+12),at*12)
      }
    }
    return {position,ink:paint,parents,extra:count}
  }
  return {fit,reserve:(page:string)=>reserve.get(page)??0,directory}
}
