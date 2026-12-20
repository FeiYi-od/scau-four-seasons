// SPDX-License-Identifier: MIT
import type {World} from '../../kernel/world'
import type {MatchDefinition} from './state'

type Court=MatchDefinition['scrimmage']
export type LineKey=keyof NonNullable<Court['lines']>

/** A content pack may vary the line, never the score or a participant.
 * No user input, expression evaluator or HTML is substituted here. */
export function roundLine(w:World,g:Court,key:LineKey,fallback:string){
  const line=g.lines?.[key]
  if(!line)return fallback
  const name=(id?:string)=>id&&w.defs.get(id)?.name
  return line.replace(/\{(points|partner|reserve|guest|host|tags)\}/g,(_,token:string)=>{
    switch(token){
      case 'points':return String(g.points)
      case 'tags':return String(w.state.social?.result?.tags??0)
      case 'host':return name(g.host)??'记分员'
      case 'partner':return name(g.roster[0])??'搭档'
      case 'reserve':return name(g.extra?.roster[0])??'替补'
      default:return name(g.extra?.roster[1])??'对面队员'
    }
  })
}
