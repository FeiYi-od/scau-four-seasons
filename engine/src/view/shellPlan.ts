// SPDX-License-Identifier: MIT
// Integer surface channel layout: panes 0..255, octahedral profiles
// 256..33023, background elevations 33792..64871, substrates >65280.
// Stream only corner codes for verified triangles. Source geometry,
// surface provenance, ray picking, and collision remain unchanged.
export const firstWall=33792
export const stride=840
export function wallCode(column:number,storey:number,levels:number){
  // 48 steps per storey on either side of the floor interval: no vertex
  // of the complete quad can be between finished floor and eaves.
  const lower=storey<0
  const y=lower?92+Math.round(storey*48):64+Math.round((storey-levels)*48)
  if(!Number.isInteger(column)||column<0||column>=37||!Number.isInteger(levels)||levels<1||levels>7||
    !Number.isInteger(y)||y<0||y>=120||lower!==(y<64))
    throw Error('Invalid background wall coordinate '+[column,storey,levels])
  return firstWall+column*stride+(levels-1)*120+y
}

export type ShellPlan={geometry:string;pages:Record<string,Record<string,number[]>>}
export function shellCorners(recipe:ShellPlan|undefined,page:string,chunk:number,ink:Uint8Array,
  prior:Uint8Array|Uint16Array|undefined){
  const row=recipe?.pages[page]?.[chunk]
  if(!row)return prior
  // F32 holds 16 integer and 8 fractional bits exactly here. The fraction
  // gives one stable phase per side. Other batches keep their U8/U16 data.
  const out=new Float32Array(ink.length/4)
  if(prior)out.set(prior)
  const sign=(f:number,i:number)=>{
    const p=f*3
    if(p+2>=out.length||ink[4*p+3]!==1||out[p]||out[p+1]||out[p+2])
      throw Error('Incompatible background surface '+page+'/'+chunk+'/'+f)
    const phase=row[i+1]/256
    out[p]=row[i+2]+phase;out[p+1]=row[i+3]+phase;out[p+2]=row[i+4]+phase
  }
  // Ground refinement appends split faces after all original ordinals.
  for(let i=0;i<row.length;i+=5)sign(row[i],i)
  return out
}
