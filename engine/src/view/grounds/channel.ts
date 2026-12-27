// SPDX-License-Identifier: MIT
import type {Atlas} from '../../content/surface'
import type {Fragment} from '../pageGeometry'
import plan from './channel.json'
import tributary from './tributary.json'

type Source=Pick<Atlas,'geometry'|'navigation'>
type Frame={frame:number[];edges:number[][];joins?:number[][]}
const sameWorld=tributary.geometry===plan.geometry&&tributary.navigation===plan.navigation
const blocks:Record<string,Record<number,Frame>>=sameWorld?{...plan.blocks,...tributary.blocks}:plan.blocks
const cuts:Record<string,number[][][]>=plan.cuts
const count=(f:Frame)=>f.edges.reduce((sum,row)=>sum+(row.length-2)/9,2*(f.joins?.length??0))
const extra=new Map(Object.entries(blocks).map(([key,page])=>[key,Object.values(page).reduce((sum,b)=>sum+count(b),0)]))
const active=(atlas:Source)=>atlas.geometry.sha256===plan.geometry&&atlas.navigation?.sha256===plan.navigation
export const channelReserve=(atlas:Source,page:string)=>active(atlas)?extra.get(page)??0:0
export function bridgeCuts(id:string,atlas?:Source){
  if(atlas&&active(atlas))return cuts[id]
}

/** The legacy WSP water faces are retained for provenance. Their wet edges
 * own these returns down to (or up from) the installed bank. The actual
 * water surface, walking grid and all original land vertices stay put. */
export function channelBanks(atlas:Source,page:string,chunk:number,fragment:number,part:Fragment,
    p:Int16Array,ink:Uint8Array,parents?:Uint32Array){
  const f=blocks[page]?.[chunk]
  if(!f||!active(atlas))return
  const [n,,,,q,material]=part
  if(material!==0||q!==f.frame[2]||f.frame[0]!==fragment||f.frame[1]!==n||
     p.length!==9*(n+2*(parents?.length??0))||ink.length*3!==p.length*4)
    throw Error('Stale channel section '+page+'/'+chunk)
  const extra=count(f),position=new Int16Array(p.length+extra*9),colour=new Uint8Array(ink.length+extra*12)
  const indices=new Uint32Array((parents?.length??0)+extra/2)
  position.set(p);colour.set(ink)
  if(parents)indices.set(parents)
  let end=p.length,paint=ink.length,id=parents?.length??0
  // Retain the earth pigment on grass above the stream. Where the
  // actual water table runs higher than its bank use the campus retaining
  // stone, not a vertical extension of the turf. No second sheet of water.
  const earth=[137,147,111,9],stone=[181,173,153,88],lining=[149,145,129,88]
  for(const row of f.edges){
    const source=Math.floor(row[0]/3)
    if(ink[source*12+3]!==3||(row.length!==20&&row.length!==38))throw Error('Stale channel edge')
    for(let i=2;i<row.length;i+=9){
      const swatch=row[1]&1?stone:row[1]&(i<row.length/2?2:4)?lining:earth
      if((i-2)%18===0)indices[id++]=source
      for(let j=0;j<9;j++)position[end++]=row[i+j]
      for(let j=0;j<3;j++){colour.set(swatch,paint);paint+=4}
    }
  }
  // Adjacent layers may also meet along the same XZ line. A triangular
  // taper needs two real triangles for the paired parent index. Split
  // its vertical end, retaining both of the in-situ sloping edges.
  for(const [key,code,u,v] of f.joins??[]){
    const source=Math.floor(key/3),a=source*9+key%3*3,b=source*9+(key+1)%3*3
    if(ink[source*12+3]!==code||u*v<0||Math.max(Math.abs(u),Math.abs(v))<2)
      throw Error('Stale channel joint')
    function vertex(i:number,dy=0){
      const y=p[i+1]+dy
      if(Math.abs(y)>32767)throw Error('Channel joint outside fragment')
      position[end++]=p[i];position[end++]=y;position[end++]=p[i+2]
      colour.set(stone,paint);paint+=4
    }
    indices[id++]=source
    if(u&&v){
      vertex(a);vertex(b);vertex(a,u)
      vertex(b);vertex(b,v);vertex(a,u)
    }else{
      const i=u?a:b,j=u?b:a,h=u||v,m=Math.round(h/2)
      vertex(j);vertex(i);vertex(i,m)
      vertex(j);vertex(i,m);vertex(i,h)
    }
  }
  return {position,ink:colour,parents:indices,extra}
}
