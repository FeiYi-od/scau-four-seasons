// SPDX-License-Identifier: MIT
import type {ContactRow} from './surface'

type Row=(number|boolean|null|number[])[]
type Block=[string,number,number,number,number,number,number[],Row[]]
type Envelope={name?:string;pages?:ContactRow[];relief?:{bytes:number;fans?:Block[]}
  entryTape?:{bytes:number};fanTape?:{schema:number;bytes:number;stamp:number}}

/** Resolve the vertex suffix before the entry tape. Keep the exact original
 * array shapes, order, paving flags and address ordinals, including retired
 * faces. Coordinates can start at an odd byte offset in a larger buffer. */
export function expandFanTape(header:Envelope,data:Uint8Array){
  const tape=header.fanTape,blocks=header.relief?.fans
  if(!tape||header.name!=='relief'||tape.schema!==1||!Array.isArray(blocks)||blocks.length>12000||
    !Number.isSafeInteger(tape.bytes)||tape.bytes<18||tape.bytes%18||tape.bytes>Math.min(data.length,8e6)||
    !Number.isSafeInteger(tape.stamp)||!Array.isArray(header.pages)||header.pages.length>40000)
    throw Error('Invalid fan tape')
  const end=data.length-tape.bytes,entries=header.entryTape?.bytes??0
  if(!header.relief||!Number.isSafeInteger(header.relief.bytes)||header.relief.bytes<0||
    !Number.isSafeInteger(entries)||entries<0||
    header.pages.some(page=>!Number.isSafeInteger(page[3])||page[3]<0)||
    header.pages.reduce((size,page)=>size+18*page[3],header.relief.bytes+entries)!==end)
    throw Error('Invalid fan tape boundary')

  const view=new DataView(data.buffer,data.byteOffset+end,tape.bytes)
  const layout=JSON.stringify(blocks)
  let h=2166136261,at=0
  for(let i=0;i<layout.length;i++)h=Math.imul(h^layout.charCodeAt(i),16777619)
  function words(n:number){
    const a=new Array<number>(n)
    for(let j=0;j<n;j++){
      const v=view.getInt16(at,true)
      if(v===-32768)throw Error('Invalid fan coordinate')
      h=Math.imul(h^v,16777619)
      a[j]=v;at+=2
    }
    return a
  }
  for(const b of blocks){
    if(!Array.isArray(b)||b.length!==8||!Number.isSafeInteger(b[4])||b[4]<1||!Array.isArray(b[7]))
      throw Error('Invalid fan tape block')
    const used=new Set<number>()
    for(const row of b[7]){
      if(!Array.isArray(row)||row.length!==3&&(row.length!==4||row[3]!==true))
        throw Error('Invalid fan tape row')
      const [face,marker,n]=row
      if(typeof face!=='number'||!Number.isSafeInteger(face)||face<0||face>=b[4]||used.has(face)||
         marker!==null||typeof n!=='number'||!Number.isSafeInteger(n)||n<0||n>127||n>0&&n%2===0||
         at+18*(1+n)>view.byteLength)throw Error('Invalid compact fan')
      used.add(face)
      row[1]=words(9)
      row[2]=words(n*9)
    }
  }
  if(at!==view.byteLength||(h>>>0)!==tape.stamp)throw Error('Changed fan tape')
  delete header.fanTape
  return data.subarray(0,end)
}
