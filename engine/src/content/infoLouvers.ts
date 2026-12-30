// SPDX-License-Identifier: MIT
import type {SiteCut} from './siteCuts'
import packet from './infoLouvers.json'

// Compatibility for the signed central layer predating the district builder's
// roof_faces pass. New bakes own these runs natively. The GLB, legacy fallback,
// picking and authoring capture all use the same validated mask.
export function withAnnexRoof(layer:string,geometry:string,sites:SiteCut[]){
  return withRoofSpans(layer,geometry,sites,packet,'center-info-building','infobldg','614119185')
}

export function withRoofSpans(layer:string,geometry:string,sites:SiteCut[],record:typeof packet,
    owner:string,asset:string,parcel:string){
  if(layer!==record.layer||geometry!==record.geometry)return sites
  return sites.map(site=>{
    if(site.site!==owner||site.asset!==asset||site.sha256!==record.model||
       site.fallback===false||!site.retire?.includes('campus.plot.'+parcel+'.roof'))return site
    const render=site.render.slice()
    for(const {page,chunk,fragment,faces,first,n} of record.spans){
      const i=render.findIndex(row=>row.page===page&&row.chunk===chunk)
      if(i<0){
        render.push({page,chunk,fragment,faces,drop:[[first,n]],lower:[]})
        continue
      }
      const row=render[i]
      if(row.fragment!==fragment||row.faces!==faces||row.lower.some(([v])=>v>=3*first&&v<3*(first+n)))
        throw Error('Conflicting roof source for '+owner)
      const drop=row.drop.slice()
      drop.push([first,n])
      render[i]={...row,drop:drop.sort((a,b)=>a[0]-b[0])}
    }
    return {...site,render}
  })
}
