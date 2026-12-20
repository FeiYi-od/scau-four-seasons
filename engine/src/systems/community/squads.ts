// SPDX-License-Identifier: MIT
import type {MatchDefinition,Relief,Team} from './state'

type Court=MatchDefinition['scrimmage']
// Do not renumber legacy members. The host can call in one pair of
// additional volunteers for a round without replacing the first three.
export const teamAt=(i:number):Team=>i<2||i===4?'jade':'amber'
export const players=(g:Court,extra=false):readonly string[]=>
  extra&&g.extra?[...g.roster,...g.extra.roster]:g.roster
export function lineup(g:Court,extra=false,relief?:Relief){
  const ids=players(g,extra)
  return relief?ids.map(id=>id===relief.out?relief.in:id):ids
}
export const stations=(g:Court,extra=false):readonly number[]=>
  extra&&g.extra?[...g.spawns,...g.extra.spawns]:g.spawns
