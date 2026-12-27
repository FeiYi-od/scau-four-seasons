// SPDX-License-Identifier: MIT
import {simulationKey} from './compatibility'
import type {SourceAccess} from './reliefAccess'
import type {WorldDef} from './schema'

// A new self-contained district sits immediately before the terminal
// relief packet. Rebuild its exact predecessor for offline approval only.
// The live client gets no second terrain, pack loader or legacy building.
export type DistrictRevision={pack:string;asset:string;previousRelief:string}

export function priorDistrict(out:WorldDef,row:DistrictRevision,expected:string,source?:SourceAccess){
  const invalid=()=>Error('invalid-checkpoint-district')
  const atlas=out.atlas,files=atlas?.layers,layer=files?.at(-2),tail=files?.at(-1)
  if(!atlas||!files||!layer||tail?.path!=='campus/relief.bin.gz'||
    !row||!row.pack||typeof row.asset!=='string'||!/^[a-z0-9-]+$/.test(row.asset)||
    layer.path!=='campus/'+row.asset+'.bin.gz'||!out.models[row.asset]||
    !/^[0-9a-f]{64}$/.test(row.previousRelief)||tail.sha256===row.previousRelief)throw invalid()
  const owns=(e:{id:string})=>out.index[e.id]?.pack===row.pack
  // A site can add scenery, named arrivals, fixed seats and their approach
  // paths. A new game rule, moving body or vehicle needs its own migration.
  const site=out.entities.filter(owns),paths=out.paths.filter(owns)
  if(!site.some(e=>e.view?.kind==='model'&&e.view.asset===row.asset)||
     site.some(e=>e.ride||e.body&&e.body.mode!=='fixed')||
     !paths.length||paths.some(p=>!p.walkOnly||p.site!==row.asset||!site.some(e=>e.id===p.destination&&e.anchor?.travel)))
    throw invalid()
  const strip=(map:SourceAccess)=>({
    entities:map.entities.filter(e=>!owns(e)),paths:map.paths.filter(p=>!owns(p))
  })
  const file={...tail,sha256:row.previousRelief}
  const parent={...out,...strip(out),atlas:{...atlas,layers:[...files.slice(0,-2),file]},compatibility:expected}
  if(simulationKey(parent)!==expected)throw invalid()
  return {parent,file,source:source&&strip(source)}
}
