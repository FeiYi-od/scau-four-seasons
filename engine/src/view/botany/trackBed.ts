// SPDX-License-Identifier: MIT
import type {Fragment} from '../pageGeometry'

// Six WSP chunks contain banks crossing the track or equipment store.
// Preserve the outer grass vertices and bypass other campuses or exports.
const west='164dd999e6908eee',east='6b238447cac1d1ff'
const south='bc0a0b65edc46ae1',store='c78090533f3e60dc'
// The north and south ends of this narrow bank are on different
// fragments. Include the adjoining triangles so both sides of each
// source edge get exactly the same split, even when drape is disabled.
const storeFaces=[27,35,36,38,39,43,81]
export const bendReserve=(key:string)=>key===west?36:key===east?12:key===south?16:key===store?16:0
type Soil={position:Int16Array;ink:Uint8Array;parents?:Uint32Array;added:number}
type V=[number,number,number]
/** Fold the soil under the existing construction along shared
 * corners. Split each crossing face in three along a common edge chord.
 * No elevation changes to the adjacent natural vertices or the track.
 * Called once on a streamed page, after drape and before grass sampling. */
export function trackBed(key:string,chunk:number,part:Fragment,mesh:Soil):Soil{
  if(!(key===store&&(chunk===7||chunk===10)||key===west&&chunk===8||key===east&&chunk===1||key===south&&(chunk===11||chunk===16)))return mesh
  const [n,x,y,z,step,material]=part
  if(material!==0)return mesh
  if(key===store){
    if(y!==-1||!(chunk===7?n===883&&x===-233&&z===-622&&step===.002:
      n===88&&x===-234&&z===-557&&step===.001))return mesh
  }else if(step!==.001)return mesh
  else if(key===south){
    if(y!==-1||z!==-554||!(chunk===11?n===889&&x===-312:n===746&&x===-272))return mesh
  }else if(y!==-2||!(key===west?n===1140&&x===-276&&z===-697:n===359&&x===-246&&z===-696))return mesh
  const {position:p,ink}=mesh
  const more:number[]=[],paint:number[]=[],parents:number[]=[]
  // Liuyi centre translated along its 42.195 m half-straights. The fitted
  // concrete edge reaches r=47.64. Reserve the sagitta of the longest
  // 5.8 m terrain edge and the packed millimetre at the shared corner.
  const cx=key===south?-284.845:-284.611,cz=key===south?-584.462:-668.852
  // Keep the east bank rising outside the southeast store's slab. The
  // eight grass triangles share a chord at x = -231.75 across both source
  // blocks. The 2 mm block and the 1 mm block must meet on that edge.
  const side=key===store?(v:V)=>Math.max(x+step*v[0]+231.75,-577.1-z-step*v[2],z+step*v[2]+565.5):
    (v:V)=>Math.hypot(x+step*v[0]-cx,z+step*v[2]-cz)-47.76
  const cap=Math.round(((key===store?-3.008:key===south?-2.99:-2.994)-y)/step)
  for(let f=0;f<n;f++){
    const k=9*f,b=12*f
    if(ink[b+3]!==4)continue
    if(key===store?!(chunk===7?f===81:storeFaces.includes(f)):Math.max(p[k+1],p[k+4],p[k+7])<=cap)continue
    const v:V[]=[0,3,6].map(i=>[p[k+i],p[k+i+1],p[k+i+2]])
    const d=v.map(side),inside=d.map(r=>r<0)
    if(!inside.some(Boolean))continue
    for(let i=0;i<3;i++)if(inside[i])v[i][1]=Math.min(v[i][1],cap)
    if(inside.every(Boolean)){
      for(let i=0;i<3;i++)p[k+i*3+1]=v[i][1]
      continue
    }
    const a=inside[0]===inside[1]?2:inside[1]===inside[2]?0:1
    const b1=(a+1)%3,c=(a+2)%3
    const cut=(i:number):V=>{
      const t=d[a]/(d[a]-d[i])
      // Interpolate the input heights, then cap, so a neighbouring lower
      // face whose edge is already under the slab keeps exactly that edge.
      const coord=(j:number)=>Math.round((1-t)*p[k+3*a+j]+t*p[k+3*i+j])
      return [coord(0),Math.min(cap,coord(1)),coord(2)]
    }
    const u=cut(b1),w=cut(c)
    p.set([...v[a],...u,...w],k)
    more.push(...u,...v[b1],...v[c],...u,...v[c],...w)
    paint.push(...ink.subarray(b,b+12),...ink.subarray(b,b+12))
    parents.push(f)
  }
  if(!more.length)return mesh
  const added=more.length/9
  if(added>bendReserve(key))throw Error('Review Liuyi track source')
  const position=new Int16Array(p.length+more.length),colours=new Uint8Array(ink.length+paint.length)
  position.set(p);position.set(more,p.length)
  colours.set(ink);colours.set(paint,ink.length)
  return {position,ink:colours,added:mesh.added+added,parents:Uint32Array.from([...(mesh.parents??[]),...parents])}
}
