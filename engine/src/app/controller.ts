// SPDX-License-Identifier: MIT
/** Pick the controller once, before loading models or creating materials.
 * Manual capture normally replays the original command stream. It can
 * still explicitly request the fitted controller for a motion recording. */
export function campusController(compiled:boolean,map:string,params:URLSearchParams){
  if(!compiled||map!=='campus')return false
  const requested=params.get('movement')
  return requested!=='0'&&(!params.has('capture')||requested==='1')
}

/** Preserve the original south-courtyard shortcut for authors and old
 * links. Never replace a spawn selected by the map, postcard or invite. */
export function courtyardLink(params:URLSearchParams,route:string,fragment:string){
  return params.get('movement')==='1'&&!route&&!fragment&&!params.has('season')&&
    !params.has('open')&&!params.has('character')
}
