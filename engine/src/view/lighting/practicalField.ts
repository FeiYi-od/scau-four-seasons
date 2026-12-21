// SPDX-License-Identifier: MIT
import {unpack} from '../../content/surface'
import {lightCells,type Grid} from './field'

export const probeBudget=860000
export type LensTags={node:string;vertices:number;faces:number;runs:[number,number,number][]}
export type PracticalField=Grid&{schema:1;sha256:string;day:number;tint:string;lamps:number;tags:LensTags[]}
export type PracticalData={header:PracticalField;data:Uint8Array}

export function unpackPractical(bytes:Uint8Array):PracticalData{
  const result=unpack<PracticalField>(bytes),{header:h,data}=result
  if(h.schema!==1||!Number.isSafeInteger(h.lamps)||h.lamps<1||h.lamps>2048||
     !/^#[a-f0-9]{6}$/i.test(h.tint)||!/^[a-f0-9]{64}$/.test(h.sha256)||
     !Number.isFinite(h.day)||h.day<0||h.day>1||
     h.size.length!==3||h.min.length!==3||h.pitch.length!==3||
     !h.size.every(n=>Number.isSafeInteger(n)&&n>=3&&n<=224)||
     !h.min.every(Number.isFinite)||!h.pitch.every(n=>Number.isFinite(n)&&n>0)||
     lightCells(h)>probeBudget||data.byteLength!==lightCells(h)*4||!Array.isArray(h.tags))throw Error('Invalid fixture volume')
  for(const entry of h.tags){
    if(!entry.node||!Number.isSafeInteger(entry.faces)||!Number.isSafeInteger(entry.vertices)||
       entry.faces<1||entry.vertices<3||entry.vertices>8e6)throw Error('Invalid fixture mesh')
    let end=0
    for(const r of entry.runs){
      if(r.length!==3||!r.every(Number.isSafeInteger)||r[0]<end||r[1]<1||r[0]+r[1]>entry.vertices||r[2]<1||r[2]>2)
        throw Error('Invalid fixture address')
      end=r[0]+r[1]
    }
  }
  return result
}
