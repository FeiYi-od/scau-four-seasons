// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'
import {roadFoot} from './roadFoot'
import {stairPoints} from './roadStairs'
import {bridgeKind,bridgeSite} from './ningyinRail'
import {updateCosts,type Sample} from './roadCrossing'

/** The walkway can pass where the older driving grid has a gap. Only the
 * walking graph gets the extra cells. Both graphs still use the same
 * foreground walls, wet edges, elevation tests and temporary closures. */
export function walkingRoutes(s:SurfaceData,project:Sample){
  const roads=s.roads,relief=s.layers?.relief
  if(!roads||!relief)return
  const cells=new Map<number,number>(),centres=new Map<number,number>()
  const add=(x:number,z:number,cost:number,prior:number)=>{
    const k=roads.cell(x,z)
    if(k<0||roads.cost[k]!==prior||prior&63||cells.has(k))throw Error('Stale walking cell '+x+'/'+z)
    for(const u of [-.499,.499])for(const v of [-.499,.499]){
      if(s.isWet(x+u,z+v))throw Error('Wet walking cell '+x+'/'+z)
    }
    cells.set(k,cost)
    centres.set(k,z)
  }
  const signed=relief.entries?.sites.get(bridgeKind)
  if(signed){
    const way='693383709.0',path=roads.meta.roads.find(r=>r[0]===way)
    if(!bridgeSite(signed)||!path||path[2]!==2.3||path[3]!=='footway'||
       path[4].join('/')!=='-596.3,-335.44/-549.17,-335.47')throw Error('Stale Ningyin path')
    const centre=-335.4524
    const original=roads.survey
    const parts=new Map<number,NonNullable<ReturnType<typeof s.pages.get>>>()
    for(const x of [-594,-576,-560]){
      const k=s.cell(x,centre)
      parts.set(k,s.pages.get(k)!.filter(r=>r.layer==='relief'&&r.support&&r.kind===bridgeKind))
    }
    // Preserve both the signed source and the real arch profile. The
    // visible steps are part of the same footbridge as the wheeling strip.
    const arch=(x:number,z:number)=>{
      if(x< -595||x> -559||Math.abs(z-centre)>1.71)return
      let top:{id:string;y:number;way:string}|undefined
      for(const row of parts.get(s.cell(x,z))??[])project(row,x,z,y=>{
        if(!top||y>top.y)top={id:row.key,y,way}
      })
      return top
    }
    // Sample the continuous centre of the arch. The source narrows at
    // the crown so the integer Z beside it is on a different stone.
    for(let i=0;i<=30*8;i++){
      const x=-593+i/8
      if(!arch(x,centre))throw Error('Missing Ningyin support '+x)
    }
    for(let x=-592;x<=-564;x++)add(x,centre,17,64)
    // The final two land cells are outside the arch, on the original lane.
    // They previously routed the last two metres behind the end of the rail.
    for(let x=-559;x<=-558;x++)add(x,centre,17,64)
    roads.survey=(x,z)=>arch(x,z)??original?.(x,z)
  }
  const span=relief.spec.span
  if(span?.way==='1492124755.0'){
    // The footbridge crosses diagonally through two river cells. Leave
    // their entire water mask alone, and sample only the signed deck.
    const path=roads.meta.roads.find(r=>r[0]===span.way)
    if(!path||path[3]!=='path'||path[2]!==1.9||path[4].slice(5,7).join('/')!=='-355.34,344.2/-359.54,344'||
       span.page!=='bbabc238a88025e1'||span.chunk!==2||span.fragment!==1176||
       span.faces.join('/')!=='233/235/241/226/208/212'||span.count!==16||
       span.channel!=='river_1147537347')throw Error('Stale channel crossing')
    const [[a,b],[c,d]]=path[4].slice(5,7)
    for(const x of [-357,-356]){
      const z=b+(d-b)*(x-a)/(c-a)
      for(const u of [-.5,0,.5])for(const v of [-.5,0,.5]){
        const row=s.pages.get(s.cell(x+u,z+v))?.find(r=>r.key===span.key&&r.support)
        let hit=false
        if(row)project(row,x+u,z+v,()=>{hit=true})
        if(!hit)throw Error('Missing channel deck '+[x+u,z+v])
      }
      add(x,z,17,0)
    }
  }
  for(const [k,cost] of roadFoot(s))add(roads.x(k),roads.z(k),cost,128)
  const stairs=stairPoints(s)
  if(cells.size||stairs)roads.walk={cells,centres,portals:updateCosts(roads,cells,true),stairs}
}
