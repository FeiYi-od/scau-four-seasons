// SPDX-License-Identifier: GPL-3.0-only
import type {Fragment} from '../pageGeometry'
import seams from './seams.json'

type Source=[number,number,number[]]
const pages=seams.pages as unknown as Record<string,Record<number,Source>>

/** Same source corner, once on a coarse sheet and once on a finer hip.
 * Apply the signed 0.5–2 mm joins to the full survey and live WSP alike. */
export function adminSeams(geometry:string){
  if(geometry!==seams.geometry)return
  return (page:string,chunk:number,part:Fragment,p:Int16Array)=>{
    const row=pages[page]?.[chunk]
    if(!row)return
    const [n,step,edits]=row
    if(n!==part[0]||step!==part[4]||part[5]!==0)throw Error('Stale administrative roof frame')
    for(let j=0;j<edits.length;j+=4){
      // Base-nine digits are signed shifts of at most four half-mm
      // cells. Check all three input coordinates before changing any.
      const code=edits[j],i=3*Math.floor(code/729)
      if(i>=n*9||p[i]!==edits[j+1]||p[i+1]!==edits[j+2]||p[i+2]!==edits[j+3])
        throw Error('Stale administrative roof vertex')
      p[i]+=Math.floor(code/81)%9-4
      p[i+1]+=Math.floor(code/9)%9-4
      p[i+2]+=code%9-4
    }
  }
}
