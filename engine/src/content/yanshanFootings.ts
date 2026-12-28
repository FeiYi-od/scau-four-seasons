// SPDX-License-Identifier: MIT
import {bedPanels} from './pavingBed'
import type {Relief} from './relief'
import type {ContactPage,SurfaceData} from './surface'

const page='db327f2c07a2981a',end='e05d06181054e78f'
const address='surface.wall-ground.4.-19'

// Only the graded apron is eligible. The west door threshold and the
// interleaved fine-band stair retain ordinary hardscape masking.
export function yanshanApron(relief?:Pick<Relief,'fan'>){
  const apron=relief?.fan(page,3)
  return apron&&bedPanels(apron)?.has(19)
}

// The beams in src/campus/terrain743/footings.py#walls have a 102 mm
// section. Use the existing contact-plane XZ and winding verbatim. The
// signed WSP returns provide the new base heights, in the 1 mm chunk.
export function fitYanshanFootings(s:SurfaceData,changes:Map<ContactPage,Float32Array>){
  const relief=s.layers?.relief
  if(!relief||!yanshanApron(relief))return
  const cap=relief.fan(end,13)
  if(!cap||!bedPanels(cap)?.has(172))throw Error('Incomplete Yanshan footing')
  const pages=s.pages.get(s.cell(136,-580.37))?.filter(p=>p.key===address)
  const row=pages?.[0]
  if(!row||pages?.length!==1||row.layer||row.kind!=='wall-ground'||row.support||changes.has(row))
    throw Error('Missing Yanshan wall')
  const data=s.triangles(row).slice()
  if(data.length!==373*9)throw Error('Stale Yanshan wall')
  // [x, bottom, back z, front z] in original world centimetres.
  const beams=[
    [[13393,150,-58029,-58040],[13598,150,-58029,-58039]],
    [[13596,164,-58029,-58039],[13801,160,-58028,-58039]],
    [[13799,160,-58028,-58039],[14004,155,-58028,-58038]]
  ]
  const edges=relief.fan(page,3)![7]
  for(const [i,ends] of beams.entries()){
    const face=edges.find(r=>r[0]===1859+4*i)!
    const y=(k:number)=>Math.round((8000+face[2][10+3*k])/10)
    const ring=[0,1,1,0].map((n,j)=>{
      const [x,old,b,f]=ends[n]
      return [x,old,j<2?b:f,y(n)]
    })
    let at=(255+8*i)*9
    function corner(n:number,upper=false){
      const [x,h,z,next]=ring[n%4]
      if(Math.round(data[at]*100)!==x||Math.round(data[at+1]*100)!==(upper?327:h)||Math.round(data[at+2]*100)!==z)
        throw Error('Stale Yanshan footing corner')
      if(!upper)data[at+1]=next*.01
      at+=3
    }
    for(let j=0;j<4;j++){
      corner(j);corner(j+1,true);corner(j+1)
      corner(j);corner(j,true);corner(j+1,true)
    }
  }
  changes.set(row,data)
}
