// SPDX-License-Identifier: MIT
import {withRoofSpans} from './infoLouvers'
import packet from './dingyingRoof.json'
import type {SiteCut} from './siteCuts'

// Exact continuation of the district's render mask. Keep the original
// distant model until the central GLB loads. No shell or contact edits.
export function withDingyingRoof(layer:string,geometry:string,sites:SiteCut[]){
  return withRoofSpans(layer,geometry,sites,packet,'center-dingying','dingying','693341412')
}
