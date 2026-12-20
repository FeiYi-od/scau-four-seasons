// SPDX-License-Identifier: MIT
// WAF1 is a table of independently addressable mono clips. A signed
// 16-bit difference is stored in two byte planes before normal HTTP
// compression. Reconstruction is bit exact, including integer wrap.
export type AudioPack='motion'|'water'|'field'
export type SoundDirectory=Partial<Record<AudioPack,string>>
export type Clip={id:string;group:string;rate:number;pcm:Int16Array}
export type Sample={group:string;gain:number;speed?:number;index?:number;delay?:number}
export const audioPacks:AudioPack[]=['motion','field','water']
export function readClips(bytes:ArrayBuffer):Clip[]{
  const bad=()=>Error('invalid-foley-bank')
  if(bytes.byteLength<12||bytes.byteLength>32*1024*1024)throw bad()
  const view=new DataView(bytes)
  if(view.getUint32(0)!==0x57414631)throw bad()
  const n=view.getUint32(4,true)
  if(n<12||n>65536||n+8>bytes.byteLength)throw bad()
  const {rate,clips}=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,8,n)))
  if(rate!==44100||!Array.isArray(clips)||!clips.length||clips.length>512)throw bad()
  const ids=new Set<string>()
  let at=8+n
  const result=clips.map(row=>{
    if(!Array.isArray(row)||row.length!==4)throw bad()
    const [id,group,size,order]=row
    if(typeof id!=='string'||typeof group!=='string'||!/^[a-z][a-z0-9-]{0,39}$/.test(id)||!id.startsWith(group+'-')||
       !/^[a-z][a-z0-9]{0,31}$/.test(group)||ids.has(id)||!Number.isSafeInteger(size)||size<32||
       size>rate*30||at+2*size>bytes.byteLength||![0,1,2].includes(order))throw bad()
    ids.add(id)
    const lo=new Uint8Array(bytes,at,size),hi=new Uint8Array(bytes,at+size,size)
    at+=2*size
    const pcm=new Int16Array(size)
    let prev=0,prev2=0
    for(let i=0;i<size;i++){
      const pred=order===2?2*prev-prev2:order===1?prev:0
      pcm[i]=pred+(lo[i]|hi[i]<<8)
      prev2=prev;prev=pcm[i]
    }
    return {id,group,rate,pcm}
  })
  if(at!==bytes.byteLength)throw bad()
  return result
}
