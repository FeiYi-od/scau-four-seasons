// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'

const pageKey='595642edea0d8482'
const kind='relief-steps-205381523'

// Coarse centimetres at the three outside stations of the southern bank.
// Keep these signatures in lockstep with teaching_court.SOUTH_BED. The
// migration verifier must distinguish old admissible feet from new ones.
const south=[
  [802,624,86,47],[804,624,58,-13],[806,624,25,-81],[808,624,-8,-79],[810,624,-37,-85],[812,624,-68,-81],
  [802,626,111,89],[804,626,82,27],[806,626,46,-13],[808,626,9,-8],[810,626,-35,-38],
  [804,628,109,89],[806,628,75,60],[808,628,34,25]
] as const
export function courtShoulder(s:SurfaceData){
  const e=s.layers?.relief?.entries,site=e?.sites.get(kind)
  if(!e||!site||site.host!=='campus.plot.205381523'||s.shape.step!==2||site.fillCM!==324||site.count!==424||
    site.source!=='src/campus/terrain743/terrace743.py#bed_under'||site.anchor.join('/')!==pageKey+'/3/1862/234')return false
  return south.every(([x,z,old,now])=>{
    const k=(z-s.shape.z)/2*s.cols+(x-s.shape.x)/2
    return s.grid[k]===now&&e.heights.get(k)===now-old
  })
}

/** Only the columns directly below or backing the six measured sections
 * of the East Court. The coarse street on the far side is never deep-cut. */
export function courtGrade(s:SurfaceData,k:number,old:number,next:number){
  const {x:x0,z:z0,step}=s.shape
  const x=x0+(k%s.cols)*step,z=z0+Math.floor(k/s.cols)*step
  if(z<550||z>624||x<800||x>810||step!==2||old-next<=80||old-next>240)return false
  const bank=z>=574&&z<=602
  const cap=[bank?undefined:94,bank?66:34,bank?-1:-18,bank?-67:-91,z>=572&&z<=602?-134:-91,-91][(x-800)/2]
  // The preceding signed course used -91 across the whole lower block.
  const shoulder=south.some(([a,b,before,after])=>a===x&&b===z&&old===before&&next===after)
  return (cap===next||shoulder)&&!!s.pages.get(s.cell(x,z))?.some(p=>p.kind===kind&&p.layer==='relief'&&p.support)
}

// Signed original terrain ordinals, including the two pre-split pieces
// of the path at its north end. Never authorise other turf on the page.
const cuts=[
  [3,1862,[22,23,26,27,28,29,30,31,34,35,38,39,40,41,42,45,47,48,49,52,55,56,58,59,62,63,65,66,503,504]],
  [4,2361,[149,150,151,152,154,155,168,169,178,179,182,187,188,189,191,192,193,194]],
  [6,8113,[15,17,18,19,20,22,25,28,31,33,35,36,38,39,40,41,42,44,45,46,47,53,56,57,58,59,60,61,
    62,64,65,66,67,68,70,71,72,73,74,75,76,78,79,81,83,84,86,91,94,95,96,97,98,99,102,103,104,
    105,106,107,108,109,110,111,112,113,114,115]],
  [7,8505,[143,144,145,146,147,153,154,155,226,227,230,231,232,233,235,236,237,238,239,
    243,244,245,252,253,257,258,259]]
] satisfies [number,number,number[]][]
export function courtTrim(page:string,chunk:number,fragment:number,face:number,swatch:number,shift:number){
  return page===pageKey&&swatch===0x99b76104&&shift<-.81&&shift>=-2.31&&
    (cuts.some(([c,f,ids])=>c===chunk&&f===fragment&&ids.includes(face))||
      (shift===-1.046&&((chunk===9&&fragment===16248&&face===13)||(chunk===10&&fragment===16348&&face===3))))
}
