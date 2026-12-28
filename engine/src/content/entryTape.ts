// SPDX-License-Identifier: MIT
import type {EntryPlan} from './entrance'
import type {ContactRow} from './surface'

type Envelope={name?:string;pages?:ContactRow[];relief?:{bytes:number;entries?:EntryPlan}
  entryTape?:{schema:number;bytes:number;counts:number[]}}
type Edit=EntryPlan['blocks'][number]['edits'][number]
const stride=35 // LE block:u16, face:u32, RGBA, old XYZ×3:i16, new Y×3:i16, recipe:u8

/** Expand only the transport suffix. Contacts, grid runs and edge offsets
 * remain in their original frame; callers see the same signed WSP edits. */
export function expandEntryTape(header:Envelope,data:Uint8Array){
  const tape=header.entryTape,plan=header.relief?.entries
  if(!tape||header.name!=='relief'||tape.schema!==1||!plan||!Array.isArray(plan.blocks)||
    !Array.isArray(plan.recipes)||!plan.recipes.length||plan.recipes.length>256||
    !Array.isArray(tape.counts)||tape.counts.length!==plan.blocks.length||plan.blocks.length>512||
    !Number.isSafeInteger(tape.bytes)||tape.bytes<stride||tape.bytes>Math.min(data.length,64000*stride)||
    !tape.counts.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=64000)||
    tape.counts.reduce((a,b)=>a+b,0)*stride!==tape.bytes)throw Error('Invalid entry tape')
  const end=data.length-tape.bytes
  // Never read a truncated tail from the last grid or edge rows, even
  // for offline callers which do not instantiate ContactLayers.
  if(!header.relief||!Array.isArray(header.pages)||header.pages.length>40000||
    !Number.isSafeInteger(header.relief.bytes)||header.relief.bytes<0||
    header.pages.reduce((size,page)=>size+18*page[3],header.relief.bytes)!==end)
    throw Error('Invalid entry tape boundary')
  const v=new DataView(data.buffer,data.byteOffset+end,tape.bytes)
  let at=0,total=0
  function words(offset:number,n:number){
    const result:number[]=[]
    for(let i=0;i<n;i++){
      const value=v.getInt16(offset+2*i,true)
      if(value===-32768)throw Error('Invalid entry coordinate')
      result.push(value)
    }
    return result
  }
  for(const [i,b] of plan.blocks.entries()){
    const n=tape.counts[i],inline=b.edits
    if(!Array.isArray(inline)||!Array.isArray(b.extension)||!Number.isSafeInteger(b.before)||
        n+inline.length>b.before||(total+=n+inline.length+b.extension.length)>64000)
      throw Error('Invalid entry tape block')
    // Nine-coordinate edits stay inline. Merge in source-face order,
    // rejecting a duplicate or a reordered row in either stream.
    const result:Edit[]=[]
    let j=0,previous=-1
    for(let k=0;k<n||j<inline.length;){
      const next=k<n?v.getUint32(at+2,true):Infinity
      if(j<inline.length&&inline[j][0]<next){
        const row=inline[j++]
        if(row[3].length!==9||row[0]<=previous)throw Error('Invalid inline entry')
        result.push(row)
        previous=row[0]
      }else{
        const recipe=v.getUint8(at+34)
        if(k>=n||v.getUint16(at,true)!==i||next<=previous||next>=b.before||recipe>=plan.recipes.length)
          throw Error('Invalid entry tape address')
        result.push([next,[v.getUint8(at+6),v.getUint8(at+7),v.getUint8(at+8),v.getUint8(at+9)],
          words(at+10,9),words(at+28,3),recipe])
        previous=next
        at+=stride
        k++
      }
    }
    b.edits=result
  }
  delete header.entryTape
  return data.subarray(0,end)
}
