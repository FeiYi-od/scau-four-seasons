// SPDX-License-Identifier: MIT
import {digestId,initialPersona,outfits,wearing,type Persona} from './persona'

export function nextSkin(current:string,local:readonly {id:string}[],reverse=false){
  const ids=['atelier',...new Set(local.map(r=>r.id).filter(digestId))]
  const i=ids.indexOf(current)
  if(i<0)return 'atelier'
  return ids[(i+(reverse?-1:1)+ids.length)%ids.length]
}

/** A shortcut changes only the costume. Keep gear, contacts and the
 * return costume intact, even when several local skins share one rig. */
export class SkinCycle{
  private home?:Persona
  step(current:Persona=initialPersona,local:readonly {id:string}[],reverse=false):Persona{
    if(current.model!=='custom')this.home={...current}
    const key=nextSkin(current.asset??'atelier',local,reverse)
    if(key!=='atelier')return wearing(current,{model:'custom',asset:key,reel:current.reel})
    if(current.model==='custom'){
      const previous=this.home?.outfit===current.outfit?this.home:wearing(current,{model:'human'})
      return {...previous,reel:current.reel}
    }
    const i=outfits.indexOf(current.outfit)
    return wearing(current,{model:'human',reel:current.reel,outfit:outfits[(i+(reverse?-1:1)+outfits.length)%outfits.length]})
  }
}
