// SPDX-License-Identifier: MIT
import type {SurfaceData} from '../../content/surface'
import type {Fragment} from '../pageGeometry'
import correction from './zhuming.json'

// R41 · 竹铭草海, lawn_colour() in src/campus/r41/lawn.py. Its green
// decorative skin sampled the old R28c heights. The paths and the player
// now follow the assembled terrain. Keep the original path cut and the
// crown's 22 mm maximum over the new surface, never raise a buried edge.
// Only these eight WSP pages contain the original skin in bands 0 and 1.
export const zhumingPages=new Set(['d578fbd4e509c1a1','468c68157665a5e9','5ffa82621921b0f3','130074ae3e82a1ff',
  '84994e0923ad7d5d','ab5fc17b3f43f266','a426752929a8bdfa','89c2b31d814371c9'])

// Midlines measured from the 201 overlapping #aa947a walking faces.
// The north and fork alignments follow the actual paving through the
// shared bend. The third strip comes in at the west edge of the lawn.
const paths=[
  [[-853.5,-99],[-835.05,-61.05],[-832.1,-53.7],[-825.6,-23.2],[-820.55,-10.15],[-810.1,9.7]],
  [[-852,-66.7],[-828,-32.9]],
  [[-851.9,-15.5],[-848.65,13.2]]
]
function heightLimit(x:number,z:number){
  const radius=Math.hypot(x+818.6,z+58.3)
  let d=Infinity
  for(const line of paths)for(let i=1;i<line.length;i++){
    const [a,b]=line[i-1],dx=line[i][0]-a,dz=line[i][1]-b
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
    d=Math.min(d,Math.hypot(x-a-dx*t,z-b-dz*t))
  }
  // Original path half-width of 2.3 m, 40 mm cut. Return to the turf
  // over a verge, allowing for the long edge of each simplified triangle.
  // The spiral paving sits on a further 23 mm recessed bed (courtyard).
  const edge=Math.min(x+851,-775-x,8-z,129+z)
  const crown=Math.min(.022,.012*edge-.012)
  const path=Math.max(0,Math.min(1,(d-2.3)/1.4))
  const ring=Math.max(0,Math.min(1,(radius-11.2)/1.4))
  return Math.min(-.04+path*(crown+.04),-.063+ring*(crown+.063))
}

// A vertex may occur on both sides of a stream boundary. Quantise its
// original XZ at the finest WSP step, common to all 1,032 distinct points.
export const lawnCorner=(x:number,z:number)=>Math.round((x+851)*2000)*524288+Math.round((z+129)*2000)
let table:Map<number,number>|undefined
function clearances(){
  if(table)return table
  table=new Map()
  let id=0
  for(const [step,mm] of correction)table.set(id+=step,mm)
  return table
}

export function isZhumingTurf(key:string,ink:Uint8Array,a:number){
  return ink[a]===67&&ink[a+1]===96&&ink[a+2]===37&&ink[a+3]===0&&
    zhumingPages.has(key)&&ink.subarray(a+4,a+12).every((v,k)=>v===ink[a+k%4])
}

// The fitted swatch is shared with ordinary meadow. Only the signed
// source faces on this rendering copy have a ceiling after WestGrade.
const ceilings=new WeakMap<Int16Array,number[]>()
export function capZhumingTurf(p:Int16Array){
  const limits=ceilings.get(p)
  if(!limits)return
  for(let i=0;i<limits.length;i+=2){
    const j=limits[i]
    p[j]=Math.min(p[j],limits[i+1])
  }
}

export function zhumingTurf(s:SurfaceData,key:string,part:Fragment,p:Int16Array,ink:Uint8Array,
    offsets?:ReadonlyMap<number,number>){
  // The authoring survey also visits these fragments before terrain is
  // mounted. Feeding the fitted turf back as a raw meadow would resample
  // the contact grid that the residuals below were solved against.
  if(!s.layers?.relief||!zhumingPages.has(key))return
  const [count,x,y,z,q,kind]=part
  if(kind!==0||q!==.001&&q!==.0005)return
  const limits:number[]=[]
  let skin:{position:Int16Array;ink:Uint8Array}|undefined
  for(let i=0,a=0;i<9*count;i+=9,a+=12){
    if(!isZhumingTurf(key,ink,a))continue
    if(p[i]===p[i+3]&&p[i+1]===p[i+4]&&p[i+2]===p[i+5])continue
    skin??={position:p.slice(),ink:ink.slice()}
    offsets??=clearances()
    for(let j=i,b=a;j<i+9;j+=3,b+=4){
      const east=x+p[j]*q,south=z+p[j+2]*q
      const top=s.height(east,south)+heightLimit(east,south)
      // The baked residual covers long faces spanning a change of slope.
      // See scripts/inspection/entries/zhuming.ts. Apply on both LODs.
      const mm=offsets.get(lawnCorner(east,south))??0
      const drop=mm*(.001/q)
      const h=Math.min(p[j+1],Math.round((top-y)/q))-drop
      // The grade moves the support but cannot lift an already buried
      // edge above its original WSP height less the crossing residual.
      limits.push(j+1,p[j+1]-drop)
      if(h< -32768)throw Error('Zhuming turf outside page')
      skin.position[j+1]=h
      // Reuse the meadow's material and normal field on the rendering
      // copy. Keep the original swatch and face addresses in the archive.
      skin.ink[b]=153;skin.ink[b+1]=183;skin.ink[b+2]=97;skin.ink[b+3]=4
    }
  }
  if(skin)ceilings.set(skin.position,limits)
  return skin
}
