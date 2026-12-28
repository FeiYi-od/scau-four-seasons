// SPDX-License-Identifier: MIT
import type {Elevations} from './elevation'
import type {Renewal,SiteCut} from './siteCuts'

type Section=SiteCut['render'][number]
const host='campus.plot.918104239',sides='144d046c1671f696',ends='3fde80d22e04821d'

// terrain743/footings.py#walls. Two 102 mm footings under the stone
// skirt. Each 6-face L1 segment has two separate 2-face L2 end caps.
// [first face, lowest intersected paving mm (rounded down), cap A, cap B].
// 52 and 82 already clear the walk. 64 is under the overhang, but its
// inner end is 55–157 mm outside the stair base and visible from the south.
const runs=[
  [4,2921,6,0,9,0],[10,2892,6,2,6,4],[16,2893,3,0,6,6],
  [22,2905,3,2,3,4],[28,2916,3,6,3,8],[34,2947,3,10,3,12],
  [40,2908,2,0,3,14],[46,2949,3,16,3,18],[58,2941,3,24,3,26],
  [64,2929,3,28,3,30],[70,2926,3,32,6,8],[76,2925,6,10,9,2]
]
const stamps:Record<number,number>={2:4052542306,3:533514720,6:339391379,9:3866011525,11:2572098325}

export function veterinaryFootings(r:Renewal,elevation?:Pick<Elevations,'owner'|'component'>):SiteCut|undefined{
  if(!elevation||r.geometry!=='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2'||
    r.contact!=='ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236'||
    r.ledger!=='c34051d3e21b8530bbac3f4b5b95ffaa3a8a84df154f982924827d70c584a7d2')return
  const entry=elevation.owner('architecture-entry-1-918104239')
  if(entry?.id!==host+'.entry-1'||entry.added!==12||entry.faces!==12||
    elevation.component(sides,144+110)!==entry||elevation.component(sides,144+168)?.id!==host+'.portico-1')
    throw Error('Changed veterinary entrance')
  const render:Section[]=[[11,144,188],[2,28,2],[3,30,35],[6,82,13],[9,104,8]].map(
    ([chunk,fragment,faces])=>({page:chunk===11?sides:ends,chunk,fragment,faces,drop:[],lower:[]}))
  // Keep the original plan, thickness and base. Only the upper corners
  // move, in half-mm units. A 5 mm bedding allowance clears the paving.
  const lower=(chunk:number,first:number,mm:number)=>{
    const row=render.find(r=>r.chunk===chunk)!,origin=chunk===11?4000:3000
    const vertices=chunk===11?[0,1,2,3,4,5,8,10,11,14,16,17]:[2,4,5]
    for(const v of vertices){
      if(elevation.component(row.page,row.fragment+first+Math.floor(v/3)))
        throw Error('Occupied veterinary footing')
      row.lower.push([first*3+v,2*(2969-origin),2*(mm-5-origin)])
    }
  }
  for(const [first,mm,a,i,b,j] of runs){
    lower(11,first,mm);lower(a,i,mm);lower(b,j,mm)
  }
  return {site:'veterinary918104239-footings',asset:'wsp.ground',sha256:r.geometry,fallback:false,
    grid:[],physical:[],render}
}

export function verifyVeterinaryFootings(row:Section,v:Int16Array){
  let h=2166136261
  for(const [i,,to] of row.lower)for(const n of [i,v[i*3],v[i*3+1],v[i*3+2],to])h=Math.imul(h^n,16777619)
  if((h>>>0)!==stamps[row.chunk])throw Error('Changed veterinary footing')
}
