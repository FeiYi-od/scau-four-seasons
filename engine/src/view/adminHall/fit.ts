// SPDX-License-Identifier: GPL-3.0-only
// OSM 614119172. Keep the eight original shells complete when the detail
// pages leave. Both display and capture use the same joined shell.
// Display-only band changes preserve material and WSP pick addresses.
import {detailSpans} from '../detailSpans'
import directory from './index.json'
import {adminSeams} from './seams'

export function adminHall(geometry:string){
  const join=adminSeams(geometry)
  if(join)return detailSpans(geometry,directory,'行政楼 · 八片屋面及南向窗扇',join)
}
