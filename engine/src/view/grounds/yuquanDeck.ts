// SPDX-License-Identifier: MIT
import table from './yuquanTrim.json'

// Exact signed lifts of Yuquan Road 205495144. The caller verifies the
// original XYZ, ink and R74.3 source before this per-corner check.
const signed: Record<string, number[]> = table
export function yuquanTrim(page:string,chunk:number,fragment:number,face:number,swatch:number,corner:number,shift:number){
  if(!/^[a-f0-9]{16}$/.test(page)||![chunk,fragment,face,swatch,corner].every(n=>Number.isSafeInteger(n)&&n>=0)||
      swatch>0xffffffff||corner>2||!Number.isFinite(shift)||shift<=.81||shift>=4.096)return false
  const tick=Math.round(shift*2000)
  if(Math.abs(tick-shift*2000)>1e-6)return false
  const key=[page,chunk,fragment,swatch.toString(16).padStart(8,'0')].join('/')
  return signed[key]?.includes(face*65536+corner*16384+8192+tick)===true
}
