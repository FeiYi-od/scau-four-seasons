// SPDX-License-Identifier: MIT
import type * as T from 'three'
import type {WestGrade} from '../content/xiyuanWest'
import {fieldTrim} from '../content/huashanAthletics'
import {pathStone,roadCoats} from '../content/landscape'
import {sportsHallY,sportsRise,sportsWeight,trackShoulder} from '../content/huashanSports'

// Keep the pool lining, water, railings, stand risers, light towers and
// court paint rigid. Path meshes also contain pavement outside the site.
export function sportsMesh(o:T.Mesh,grade:WestGrade,moved:WeakSet<T.BufferGeometry>){
  const name=o.name
  const rigid=/^(hstrack-(track|west|court\d+)|hspool-(921932536|court\d+))-\d+$/.test(name)
  const path=/^hspool-(road_mesh|verge)-0$/.test(name)
  if(!rigid&&!path)return false
  const g=o.geometry
  if(moved.has(g))return true
  if(name==='hstrack-track-0')fieldTrim(g)
  if(rigid)g.translate(0,sportsRise,0)
  else{
    const p=g.getAttribute('position')
    // The path and its skirt were laid on the old survey, not the level
    // pool deck. Even inside the court, the old slope varies by metres.
    // Move each vertical column once, keeping its authored paving reveal.
    for(let i=0;i<p.count;i++)
      p.setY(i,p.getY(i)+grade.delta(p.getX(i),p.getZ(i)))
    p.needsUpdate=true
  }
  g.computeBoundingBox()
  g.computeBoundingSphere()
  moved.add(g)
  return true
}

export function sportsWsp(grade:WestGrade,p:Int16Array,ink:Uint8Array|Float32Array,
  ox:number,oy:number,oz:number,q:number,material:number,band:number){
  const r=q*32768
  if(ox+r<=-1520||ox-r>=-1329||oz+r<=-397||oz-r>=-116)return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const x=ox+q*p[i],z=oz+q*p[i+2],k=sportsWeight(x,z)
    // A grid triangle can extend past the analytic weight. Carry its
    // continuous height through every copy of the outer turf vertex.
    const shoulder=band===0&&material===0&&ink[j+3]===4&&trackShoulder(x,z,grade.surface.shape.step)
    // The tiled return towards Hall 20 extends outside the level court.
    // Its signed stone and edging follow the pool approach, like the GLB.
    const paving=band===0&&(ink[j+3]===pathStone[3]||ink[j+3]===roadCoats[2][3])
    const apron=grade.court&&paving&&material===0&&x> -1380&&x< -1366&&z>=-132&&z< -116
    if(!k&&!shoulder&&!apron)continue
    const kind=ink[j+3],rgb=(ink[j]<<16)+(ink[j+1]<<8)+ink[j+2]
    const soil=band===0&&material===0&&(kind===4||kind===5||kind===7||kind===9||
      rgb===0x99b761||rgb===0xb3ab92||rgb===0x797b77||rgb===0xaeaa99)
    // RoadOverlay has already applied the stone and coping finishes
    // to pool-walk. Both must follow the grade of the adjoining paving.
    const road=material===0&&(paving||rgb===0xb5ad99||rgb===0xe2dfa9||rgb===0x797b72)
    const y=oy+q*p[i+1]
    if(!soil&&!road&&(z> -128||x> -1330))continue
    const hall=soil||road?undefined:sportsHallY(x,y,z)
    let dy=hall===undefined?sportsRise*(k>.93?1:k):hall-y
    if(soil||road){
      dy=grade.delta(x,z)
      if(soil){
        const cover=grade.surface.height(x,z)-.012
        const weight=Math.min(1,2*k)
        dy+=weight*(cover-y-dy)
      }
    }
    // Keep rounded turf below the running surface on the inner lip.
    const h=p[i+1]+(shoulder?Math.floor(dy/q+1e-7):Math.round(dy/q))
    if(h>=-32768&&h<=32767)p[i+1]=h
  }
}
