// SPDX-License-Identifier: MIT
import {lowerGallery} from './huashanGarden'
import type {Vec} from './schema'
import type {SurfaceData} from './surface'

// tools/gamekit/huashan_lakeside.py and #48. The street grid is on the
// earth beneath the two stepped walks. Sample only their signed surfaces.
export function stairPoints(s:SurfaceData){
  if(!s.layers?.cuts?.sites.some(site=>site.asset==='hscourts'))return
  const g=s.roads!,points=new Map<number,Vec>()
  const add=(x:number,z:number,tread=false)=>{
    const k=g.cell(x,z),bed=s.height(x,z)
    const prefix=tread?'surface.hsreal-east-steps.':'surface.hsreal-lower-paving.'
    let y=bed
    for(const h of s.levels(x,z))if(h.id.startsWith(prefix)&&h.y>y&&h.y<bed+2.12)y=h.y
    // The steepest metre spans four 15 cm rises. A missing tread must
    // not silently select the ground or a different floor in this cell.
    const prior=points.get(k-1)
    if(y===bed||s.isWet(x,z)||![143,207].includes(g.cost[k])||prior&&Math.abs(prior[1]-y)>.61)
      throw Error('Stale Huashan stair '+[x,z])
    points.set(k,[x,y,z])
  }
  const east=g.meta.roads.find(w=>w[0]==='hs.link.d10-11.2')
  const court=g.meta.roads.find(w=>w[0]==='hs.walk.d10-11.court')
  if(!east&&!court&&!s.west)return
  const axis=s.west
    ?'-1029.62,-320.79/-1022.963,-320.765/-1016.495,-320.813/-1012.032,-320.836'
    :'-1027.35,-320.6/-1011.6,-320.6/-1008.75,-320.6'
  if(!east||east[2]!==1.5||east[3]!=='footway'||east[4].join('/')!==
     '-998.8433,-352.5809/-1002,-355.5/-1008,-355.5/-1024,-355.5/-1029.06,-355.5/-1029.06,-345.5/-1026.978,-342.84'||
     !court||court[2]!==2.45||court[3]!=='footway'||court[4].join('/')!==axis)
    throw Error('Stale Huashan stair centres')
  // Stay just inside the metre cell when the axis falls on its boundary.
  for(let x=-1029;x<=-1002;x++)add(x,-355.499,x>=-1024&&x<=-1008)
  if(s.west){
    // The garden replaces the straight climb. Its western end is 44 cm
    // clear of the planter, but the rounded cell centre clips that bed.
    const line=court[4],start=line[0][0],end=line.at(-1)![0]
    for(let i=Math.round(start),j=1;i<=Math.round(end);i++){
      const x=Math.max(start,Math.min(i,end))
      while(line[j][0]<x)j++
      const [a,b]=line[j-1],[c,d]=line[j],z=b+(d-b)*(x-a)/(c-a)
      const k=g.cell(x,z)
      // A real upper entry also shares this column near the retaining
      // wall. The ground and the buried paving are both below the garden.
      const floor=s.levels(x,z).find(q=>q.id==='surface.huashan-east-walk.-34.-11'&&
        Math.abs(q.y-lowerGallery)<.005)
      if(!floor||s.isWet(x,z)||k!==g.cell(i,-321)||points.has(k)||g.cost[k]!==(i===Math.round(end)?207:143))
        throw Error('Stale Huashan stair landing '+[x,z])
      points.set(k,[x,floor.y,z])
    }
  }else for(let x=-1027;x<=-1009;x++)add(x,-320.6,x>=-1026)
  for(let z=-354;z<=-345;z++)add(-1029,z)
  add(-1028,-344)
  add(-1027,-343)
  return points
}
