// SPDX-License-Identifier: MIT
// The 12/13 court already owns a walkable tiled strip at the lower
// landing. The planted fork and its outer kerb end at that landing.
type P=[number,number,number]
type Site={court:boolean;surface:{levels(x:number,z:number):{id:string;y:number}[]}}
const blend=(x:number)=>x<=0?0:x>=1?1:x*x*(3-2*x)
export function courtMouth(g:Site){
  const weight=(x:number,z:number)=>!g.court||x<=-1113.85||x>=-1105.83||z<=-390.92||z>=-385.26?0:
    blend((x+1113.85)/2.12)*blend((z+390.92)/.97)*blend((-385.26-z)/1.26)
  const lift=(x:number,z:number,y:number,kind:'turf'|'road'|'curb'):P=>{
    const w=weight(x,z)
    if(!w)return [x,y,z]
    // At the overlapping tile seam, follow the upper floor, never
    // the raised wing behind the wall or the buried heightfield.
    const v=Math.max(-389.80,z-Math.max(0,z+386.90)*blend((-386.30-z)/.24))
    const deck=g.surface.levels(x,v)
      .filter(q=>q.id.startsWith('surface.hsreal-1113-west-floor.')&&q.y< -1.70)
      .reduce((h,q)=>Math.max(h,q.y),-Infinity)
    if(!Number.isFinite(deck))return [x,y,z]
    const seat=kind==='turf'?Math.min(y,deck-.037):kind==='curb'?deck-.193:deck+.005
    return [x,y+(seat-y)*w,z]
  }
  return {weight,lift}
}
