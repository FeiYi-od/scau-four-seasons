// SPDX-License-Identifier: MIT
import type {FanBlock} from './relief'
import signed from './stairPaving.json'
import roadOpenings from './roadOpenings.json'
import yanshan from './yanshanRoad.json'

// Retain the same WSP parent on coarse asphalt and narrow fine-band stone.
// Scope the extra permissions to complete, inspected replacement patches.
// Old maps have no patches for these parents and keep their original path.
type Panel=[number,number,number]
type Sheet=[string,number,number,number,Panel[]]
const panels=new Map(([...signed,...yanshan,...roadOpenings] as Sheet[]).map(([page,chunk,fragment,size,rows])=>
  [page+'/'+chunk,{fragment,size,rows:new Map(rows.map(([face,paint,stamp])=>[face,{paint,stamp}]))}]))
const road=[121,123,119,5],walk=[181,173,153,0],path=[170,148,122,0]

export function stairPaving(record:FanBlock,ink?:Uint8Array){
  const [page,chunk,fragment,size,,,,edits]=record
  const sheet=panels.get(page+'/'+chunk)
  if(!sheet)return
  let count=0
  for(const [face,old,patch,repaint] of edits){
    const item=sheet.rows.get(face)
    if(!item)continue
    // The two stone colours both use paint 0 in WSP. Only the signed
    // narrow-path parents may use their original #aa947a stone.
    const colour=item.paint===5?road:item.paint===0?walk:item.paint===0xaa947a?path:null
    if(!colour)throw Error('Unknown stair approach paint')
    if(ink)for(let i=0;i<12;i++)if(ink[12*face+i]!==colour[i%4])
      throw Error('Changed stair approach paint')
    let hash=2166136261
    for(const values of [colour,old,patch])for(const n of values)hash=Math.imul(hash^n,16777619)
    if(repaint||!patch.length||(hash>>>0)!==item.stamp)throw Error('Changed stair approach mesh')
    count++
  }
  if(!count)return
  if(sheet.fragment!==fragment||sheet.size!==size||sheet.rows.size!==count)
    throw Error('Incomplete stair approach')
  return sheet.rows
}
