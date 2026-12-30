// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'

// navigation.py / building_areas closes the whole plan of the roof, including
// two open passages. Both ways have been walked under their original slabs.
// One centre cell per metre. The first and last stations are unchanged roads.
const passages=[
  {id:'205482913.0',plot:'1492101746',type:'residential',width:7.2,
    edge:[67.67,497.73,68.91,584.78],x:69,z:560,dx:0,dz:1,join:10,
    mm:[-430,-435,-440,-440,-440,-435,-430,-425,-420,-405]},
  {id:'957193801.0',plot:'957193796',type:'path',width:1.9,
    edge:[775.65,-433.37,678.42,-433.77],x:687,z:-434,dx:1,dz:0,join:17,
    mm:[-9270,-9310,-9335,-9360,-9380,-9400,-9410,-9420,-9430]}
]

// Mount after all support corrections. Never write the road or portal bytes,
// and leave the no-vehicle bit on every original cell. A changed crossing
// must be resurveyed as a unit. Other verified passages remain available.
export function roadFoot(s:SurfaceData):Map<number,number>{
  const g=s.roads,foot=new Map<number,number>()
  if(!g)return foot
  for(const a of passages){
    const way=g.meta.roads.find(w=>w[0]===a.id)
    if(!way||way[2]!==a.width||way[3]!==a.type||
       !way[4].some(([x,z],i,line)=>i>0&&line[i-1][0]===a.edge[0]&&line[i-1][1]===a.edge[1]&&
         x===a.edge[2]&&z===a.edge[3]))continue
    const cells:number[]=[]
    const intact=a.mm.every((mm,i)=>{
      const x=a.x+i*a.dx,z=a.z+i*a.dz,middle=i>0&&i<a.mm.length-1
      if(g.at(x,z)!==(middle?128:a.join)||!s.inBounds(x,z,1)||s.isWet(x,z)||
        g.upper(x,z)!==undefined||Math.round(s.roadHeight(x,z)*1000)!==mm)return false
      const levels=s.levels(x,z)
      if(!levels.some(q=>q.id.startsWith('surface.ground.')&&Math.round(q.y*1000)===mm)||
        levels.some(q=>q.y>mm/1000+.02&&q.y<mm/1000+1.8))return false
      if(i===Math.floor(a.mm.length/2)&&!levels.some(q=>q.id.startsWith('surface.architecture-roof-'+a.plot+'.')&&
        q.y>=mm/1000+1.8))return false
      if(middle)cells.push(g.cell(x,z))
      return true
    })
    if(intact)for(const k of cells)foot.set(k,17)
  }
  return foot
}
