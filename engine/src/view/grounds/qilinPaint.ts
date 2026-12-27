// SPDX-License-Identifier: MIT
import type {Stitch} from '../../content/relief'
import type {Fragment} from '../pageGeometry'

// Two orphaned tips of the former transverse stripe, 0.90–1.10 m above the
// Qilin trench. Never accept its continuation or the working centre line.
// Half-millimetre coordinates in the original fine-band WSP fragment.
const tips=[
  [10146,1091,7104,8994,1021,2796,9834,1080,7102],
  [8704,1012,2874,9834,1080,7102,8994,1021,2796],
  [5130,983,-10500,6328,929,-6014,5440,995,-10498],
  [6618,941,-6092,5440,995,-10498,6328,929,-6014],
]
const colour=[226,223,169,0]

export function qilinPaint(key:string,chunk:number,part:Fragment,seams:Stitch[],ink:Uint8Array){
  if(key!=='a218cf2064908541'||chunk!==0||seams.length!==tips.length)return false
  const [n,x,y,z,q,kind]=part
  if(n!==181||x!==649||y!==-14||z!==-247||q!==.0005||kind!==0)return false
  return seams.every(([i,old,patch,paving],k)=>{
    if(i!==175+k||paving||patch.length||old.length!==9||!tips[k].every((v,j)=>v===old[j]))return false
    for(let j=0;j<12;j++)if(ink[12*i+j]!==colour[j%4])return false
    return true
  })
}
