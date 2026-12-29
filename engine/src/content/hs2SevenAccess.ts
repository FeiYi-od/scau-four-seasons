// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'
import type {Vec} from './schema'
import type {XZ} from './roads'
import {updateCosts} from './roadCrossing'

// The west flight in f1174–1177 faces along the facade. The survey's
// perpendicular bridge is gone. Use the mouth between the two flights
// and double back parallel to the handrail before crossing the landing.
const walk:XZ[]=[
  [-1080.8246,-247.7464],[-1080.5651,-248.5831],[-1079.2,-250.32],
  [-1080.1257,-254.5098],[-1080.4066,-254.7294],[-1086.7875,-256.3958],
  [-1089.0584,-256.6467],[-1094.7896,-256.579],[-1095.0489,-256.6968],
  [-1095.1291,-259.5483],[-1094.8445,-259.5884],[-1093.1,-259.64]
]
export function sevenApproach(s:SurfaceData){
  const g=s.roads
  if(!g)return
  const spur=g.meta.roads.find(r=>r[0]==='hs.link.d07.2')
  const street=g.meta.roads.find(r=>r[0]==='852603770.0')
  if(!street||!spur||spur[4].join('/')!=='-1094.5101,-249.4055/-1093.018,-257.508')return
  const i=street[4].findIndex(p=>p.join()==='-1090.57,-248.68')
  if(i<0||street[4][i+1]?.join()!=='-1069.03,-238.27')return
  const foot=(x:number,z:number):Vec=>[x,s.roadHeight(x,z),z]
  const corners=walk.map(([x,z])=>foot(x,z))
  if(Math.abs(corners[6][1]-.637)>.025||Math.abs(corners[9][1]-2.67)>.025)return
  // The perpendicular from the court crosses a parked scooter. Enter
  // through the gap between the two bays from the street midpoint.
  const anchor:XZ=[-1079.8,-243.475]
  street[4].splice(i+1,0,anchor)
  spur[4]=[anchor,...walk]

  // The court and the replacement flight also exist without relief.
  // Only the extra walking cells and their portals belong to that layer.
  if(!g.walk)return

  // Grid centres near the cheeks straddle two support levels. Sample
  // each cell on the path and close the sides of the flight. The grid
  // can still reach the east flight across the shared court.
  const via=new Map<number,Vec>(),changes=new Map<number,number>()
  for(let j=1;j<walk.length;j++){
    const [a,b]=walk[j-1],[u,v]=walk[j]
    const n=Math.ceil(Math.hypot(u-a,v-b)*10)
    for(let l=0;l<=n;l++){
      const x=a+(u-a)*l/n,z=b+(v-b)*l/n,k=g.cell(x,z)
      const [cx,cz]=[g.x(k),g.z(k)],prev=via.get(k)
      if(prev&&Math.hypot(prev[0]-cx,prev[2]-cz)<=Math.hypot(x-cx,z-cz))continue
      via.set(k,foot(x,z))
    }
  }
  for(let x=-1096;x<=-1081;x++)for(let z=-260;z<=-253;z++){
    if(x> -1089&&z!==-253)continue
    const k=g.cell(x,z)
    if(via.has(k))continue
    // Keep the west screen and both rails closed at grade. No shortcut
    // from the old parapet or from underneath the return platform.
    changes.set(k,0)
    g.walk.cells.delete(k)
  }
  const steps=g.walk.stairs??=new Map()
  for(const [k,p] of via){
    steps.set(k,p)
    changes.set(k,128)
    g.walk.cells.set(k,14)
  }
  updateCosts(g,changes)
  g.walk.portals=updateCosts(g,g.walk.cells,true)

  const court=([x,y,z]:Vec)=>Math.hypot(x+1080.8246,z+247.7464)<2.08&&Math.abs(y-s.roadHeight(x,z))<.18
  const entry=([x,y,z]:Vec)=>Math.hypot(x+1093.1,z+259.64)<1.98&&Math.abs(y-2.67)<.18
  return (a:Vec,b:Vec)=>{
    if(court(a)&&entry(b))return {points:corners.slice(1,-1),preferred:true}
    if(entry(a)&&court(b))return {points:corners.slice(1,-1).reverse(),preferred:true}
  }
}
