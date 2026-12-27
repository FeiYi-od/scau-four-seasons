// SPDX-License-Identifier: MIT
import type {SurfaceData,ContactPage} from './surface'
import {onRoad} from './huashanAvenue'
import {cabinShift,parcelSlide,crestPad} from './huashanParcelGrade'

// Preserve both landings, the upper carriageway, the parcel dock and the
// parked lorry. Extend the toe by four metres into the service apron. The
// correction is shared by soil, kerbs, wheel stops, paving and contacts.
// The two travel targets in this apron sit at -3.84 and +5.27 m.
// Only the patch between them is free to change. The original 22.5%
// centre of the spur stays on its authored rise beyond the apron.
const samples=[0,0,.012,.054,.119,.183,.248,.283,.323,.35,.337,.304,.263,.218,.168,.113,.061,.016,0]
const smooth=(u:number)=>u<0?0:u>1?1:u*u*(3-2*u)
function profile(t:number){
  const i=Math.floor(t),u=t-i
  const a=samples[i],b=samples[i+1]
  const m=i===0?0:(b-samples[i-1])*.5,n=i===samples.length-2?0:(samples[i+2]-a)*.5
  return a+(b-a)*smooth(u)+u*(1-u)*(m*(1-u)-n*u)
}
export function spurDelta(s:SurfaceData){
  const axis=onRoad(s,'865860595.0')
  return (x:number,z:number)=>{
    if(x<=-991.2||x>=-963.25||z<=-302.4||z>=-285.4)return 0
    const {s:u,t:v}=axis.project(x,z)
    const d=u===0?(x+986.6)*.993989-(z+290.42)*.109418:u
    if(d<=-3.5||d>=5)return 0
    // Leave the service landing, the lower bank anchor and both sets
    // of vehicle wheels where they are. The toe widens as it climbs.
    const spread=smooth((d+1.63)/2.94)
    const side=v>0?1.43+2.13*spread:3.78
    const core=v>0?.21+2.53*spread:2.78
    const w=smooth((side-Math.abs(v))/(side-core))
    const loading=smooth((-987.3-x)/.54)*(1-smooth((-287.06-z)/.53))
    return profile(2*(d+4))*w*(1-loading)
  }
}

export function spurContacts(s:SurfaceData,edges:Map<ContactPage,Float32Array>,fit?:(row:ContactPage,p:Float32Array)=>Float32Array){
  const pagesByCell=new Map<number,Set<ContactPage>>()
  const delta=spurDelta(s)
  const updates=new Map<ContactPage,ContactPage>()
  // The portal and the two adjoining landings have already been graded.
  // Replace each affected page once after assembly. This also invalidates
  // its lazy support query if another street inspected it during startup.
  for(const pages of s.pages.values())for(const row of pages){
    if(updates.has(row)||!/^surface\.hsreal-(lower-paving|east-rail|east-steps)\.-3[12]\.-(9|10|11)$/.test(row.key))continue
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
      const dy=delta(a[j],a[j+2])
      if(dy>0){a[j+1]+=dy;changed=true}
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
  for(let j=0;j<s.trees.length;j+=6)s.trees[j+1]+=delta(s.trees[j],s.trees[j+2])
}
