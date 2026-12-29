// SPDX-License-Identifier: MIT
import type {SurfaceData,ContactPage} from './surface'
import {cabinShift,parcelSlide,crestPad} from './huashanParcelGrade'
import {priorBed,seatSpur,spurDelta} from './huashanSpurProfile'
export {spurDelta} from './huashanSpurProfile'

export function spurContacts(s:SurfaceData,edges:Map<ContactPage,Float32Array>,fit?:(row:ContactPage,p:Float32Array)=>Float32Array){
  const pagesByCell=new Map<number,Set<ContactPage>>()
  const delta=spurDelta(s)
  const updates=new Map<ContactPage,ContactPage>()
  // The portal and the two adjoining landings have already been graded.
  // Replace each affected page once after assembly. This also invalidates
  // its lazy support query if another street inspected it during startup.
  for(const pages of s.pages.values())for(const row of pages){
    if(updates.has(row)||!/^surface\.hsreal-(lower-paving|east-rail|east-steps)\.-(3[012]|29)\.-(9|10|11|12)$/.test(row.key))continue
    const old=edges.get(row)
    const source=old??s.triangles(row)
    const a=!old&&fit?fit(row,source.slice()):source.slice()
    let changed=false
    for(let j=0;j<a.length;j+=3){
      // The central stair belongs to the fixed sunken garden. Its last
      // five treads are as high as the displaced east landing.
      if(j%9===0&&(row.kind==='hsreal-east-steps'||row.kind==='hsreal-east-rail')){
        const cx=(source[j]+source[j+3]+source[j+6])/3
        const cz=(source[j+2]+source[j+5]+source[j+8])/3
        if(cx<=-1012&&cz>=-323&&cz<=-318){j+=6;continue}
      }
      const dx=parcelSlide(row.kind,source[j],source[j+1],source[j+2])
      if(dx>0){
        a[j]=source[j]+dx
        a[j+2]=source[j+2]+cabinShift(row.kind,source[j],source[j+2]);changed=true
        const key=s.cell(a[j],a[j+2])
        let pages=pagesByCell.get(key)
        if(!pages)pagesByCell.set(key,pages=new Set())
        pages.add(row)
      }
      if(row.kind==='hsreal-lower-paving'){
        const y=crestPad(a[j],a[j+1],a[j+2])
        if(y!==a[j+1]){a[j+1]=y;changed=true}
      }
      const dy=delta(a[j],a[j+2],row.kind==='hsreal-lower-paving'?a[j+1]:undefined)
      if(dy!==0){a[j+1]+=dy;changed=true}
    }
    if(changed){
      const next={...row}
      updates.set(row,next)
      edges.set(next,a)
      edges.delete(row)
    }else updates.set(row,row)
  }
  for(const pages of s.pages.values())for(let i=0;i<pages.length;i++){
    const next=updates.get(pages[i])
    if(next)pages[i]=next
  }
  // The east lip of the upper landing now crosses a 32 m page edge.
  // Retain its original ID while indexing the newly reached tile.
  for(const [key,rows] of pagesByCell){
    const pages=s.pages.get(key)??[]
    for(const row of rows){
      const next=updates.get(row)
      if(next&&!pages.includes(next))pages.push(next)
    }
    s.pages.set(key,pages)
  }
  seatSpur(s)
  for(let j=0;j<s.trees.length;j+=6){
    const x=s.trees[j],z=s.trees[j+2]
    if(x< -1010||x> -926||z< -368||z> -278)continue
    // Stems planted in soil keep their original root depth on the
    // coarse terrain lattice. The paved pockets follow their slab.
    const h=priorBed(s,x,z)
    s.trees[j+1]+=Math.abs(s.trees[j+1]-h)<.025?s.height(x,z)-h:delta(x,z)
  }
}
