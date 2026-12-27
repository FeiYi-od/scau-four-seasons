// SPDX-License-Identifier: MIT
import type {Atlas} from '../../content/surface'
import type {PlantMask} from '../../adapters/sitePlantings'
import type {Fragment} from '../pageGeometry'
import relief from './inlays.json'

// Turf and paving at Xiyuan dining hall share two batches with replacement
// trees. Keep the original planting masks and join only their visible corners.
const faces=[99,100,101,102,103,104,105,106,107,108,109,110,111]
const corners=[
  [8601,-2587,2000, 9676,-2593,568, 8205,-2666,605],
  [8601,-2587,2000, 8205,-2666,605, 7388,-2635,625],
  [8601,-2587,2000, 7388,-2635,625, 6568,-2625,645],
  [8601,-2587,2000, 6568,-2625,645, 5742,-2508,665],
  [5742,-2508,665, 2792,-1966,739, 2801,-1981,800],
  [2801,-1981,800, 8601,-2587,2000, 5742,-2508,665],
  [-2999,-1753,2599, -7727,-1746,1005, -9001,-1745,1398],
  [-2999,-1753,2599, 2801,-1981,800, 2534,-1940,746],
  [-12376,-1746,1123, -9001,-1745,1398, -9023,-1746,1039],
  [-9001,-1745,1398, -7727,-1746,1005, -9023,-1746,1039],
  [-14801,-1740,3201, -12376,-1746,1123, -13380,-1746,1146],
  [-14801,-1740,3201, -13699,-1746,1156, -14933,-1746,1187],
  [-14801,-1740,3201, -13380,-1746,1146, -13699,-1746,1156],
]

// These two runs are the only top surface between the original kerb
// and the grass. Exclude the opposite verge (43/0–2) and tree grates.
function paving(p:Int16Array,c:Uint8Array,first:number,last:number,stamp:number){
  const out:number[]=[]
  let h=0
  for(let face=first;face<=last;face++){
    h=(h*31+face)|0
    for(let i=0;i<9;i++)h=(h*31+p[9*face+i])|0
    for(let i=0;i<4;i++)h=(h*31+c[12*face+i])|0
    out.push(3*face,3*face+1,3*face+2)
  }
  if((h>>>0)!==stamp)throw Error('Stale Xiyuan paving')
  return out
}

// 0.5 mm ticks from (-1175,-2,-408). Targets are the original shared
// corners of eae1f3c59df19bc3/19 faces 314, 637 and 639 on its 2 mm grid.
// Keep the opposite edge of 107 at the paving. Moving that point to 639
// would open another crack. The two slivers use the existing 107/109
// corners as distinct outer/inner endpoints; their leading indices preserve
// the original owners for picking. No new vertices, material or support.
const join=[321,328,322, 328,321,329]
// The signatures describe the source lattice. Weld before WestGrade
// moves either band, keep the two index lists until the draw is ready.
export function seatTurf(atlas:Atlas,planting:PlantMask|undefined,page:string,chunk:number,part:Fragment,
                         position:Int16Array,ink:Uint8Array|Float32Array){
  if(!planting||page!=='71e29a91ebbbfa2b'||chunk!==43&&chunk!==61)return
  const mask=planting.indices(page,chunk,part[0],position.length/9-part[0])
  if(mask)return xiyuanTurf(atlas,page,chunk,part,position,ink,mask)
}

export function xiyuanTurf(atlas:Pick<Atlas,'geometry'|'layers'>,page:string,chunk:number,part:Fragment,
    position:ArrayLike<number>,ink:ArrayLike<number>,mask:Uint16Array|Uint32Array){
  if(page!=='71e29a91ebbbfa2b'||chunk!==43&&chunk!==61||atlas.geometry.sha256!==relief.geometry||
     !atlas.layers?.some(l=>l.path==='campus/sitefit.bin.gz'&&l.sha256===relief.sitefit))return
  const [n,x,y,z,q,m]=part
  // At the east tip another mixed planting batch contains just one turf
  // triangle. Its first corner is the last outside point of 43/99.
  if(chunk===61){
    const tip=[-18324,-2593,4568, -10799,-2584,4400, -10823,-2585,4379]
    if(n!==297||x!==-1161||y!==-2||z!==-410||q!==.0005||m||
       !(position instanceof Int16Array)||!(ink instanceof Uint8Array)||position.length!==9*n||ink.length!==12*n||
       mask.length!==402||mask.some((v,i)=>v!==i+(i<78?0:i<285?171:i<354?477:489))||
       tip.some((v,j)=>position[828+j]!==v||ink[(276+Math.floor(j/3))*4+3]!==4))
      throw Error('Stale Xiyuan east turf')
    return {near:mask,far:new Uint16Array([276,277,278,...paving(position,ink,93,95,1226741246)])}
  }
  if(n!==122||x!==-1175||y!==-2||z!==-408||q!==.0005||m||
    !(position instanceof Int16Array)||!(ink instanceof Uint8Array)||position.length!==9*n||ink.length!==12*n||
    mask.length!==198||mask.some((v,i)=>v!==(i<141?i:i+156)))throw Error('Stale Xiyuan planting mask')
  for(const [i,face] of faces.entries()){
    // vergeNormals encodes the fitted normal in RGB; kind 4 stays intact.
    if(corners[i].some((v,j)=>position[face*9+j]!==v||ink[(face*3+Math.floor(j/3))*4+3]!==4))
      throw Error('Stale Xiyuan turf '+face)
  }
  const stones=paving(position,ink,3,22,793880568)
  position.set([-3000,-1752,2600],315*3)
  for(const id of [316,325])position.set([-7728,-1748,1004],id*3)
  for(const id of [317,322,324])position.set([-9000,-1744,1400],id*3)
  position.set([-12376,-1748,1124],328*3)
  const near=new Uint16Array(mask.length+join.length)
  near.set(mask);near.set(join,mask.length)
  const far=new Uint16Array([...faces.flatMap(i=>[3*i,3*i+1,3*i+2]),...stones,...join])
  return {near,far}
}
