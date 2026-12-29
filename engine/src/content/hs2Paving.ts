// SPDX-License-Identifier: MIT
// In the WSP stream the fourth byte is a material, including at the
// kerb where adjacent triangles share positions but not the finish.
export type PavingSource='asphalt'|'walk'|'stripe'|'trail'
type Colour=[red:number,green:number,blue:number,kind:number]

// Select the owner at the triangle centroid. Leave authored edge
// profiles intact and keep all geometry fitting on the original vertices.
export function pavingFaces(p:Int16Array,ink:Uint8Array,ox:number,oz:number,q:number,
                            colour:(x:number,z:number,source:PavingSource,first:number)=>Colour|undefined){
  for(let i=0,j=0;i+8<p.length;i+=9,j+=12){
    const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2],kind=ink[j+3]
    const source=kind===5&&rgb===0x797b77?'asphalt':kind===0&&rgb===0xb5ad99?'walk':
      kind===0&&rgb===0xe2dfa9?'stripe':kind===0&&rgb===0xaa947a?'trail':undefined
    if(!source)continue
    let k=0
    for(;k<4;k++)if(ink[j+k]!==ink[j+k+4]||ink[j+k]!==ink[j+k+8])break
    if(k!==4)continue
    const c=colour(ox+(p[i]+p[i+3]+p[i+6])*q/3,oz+(p[i+2]+p[i+5]+p[i+8])*q/3,source,i)
    if(c)for(let a=j;a<j+12;a+=4)ink.set(c,a)
  }
}
