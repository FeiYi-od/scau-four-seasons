// SPDX-License-Identifier: MIT
// The pack, worker and (when present) room server are built from one survey.
// Node tests populate the same record before constructing the simulation.
export const terrain=typeof __COMMAND_TERRAIN__==='undefined'?{}:__COMMAND_TERRAIN__
export function hostStamp(def){
 const a=def?.atlas
 if(!def?.version||!a?.contact?.sha256||!a.geometry?.sha256||!a.navigation?.sha256)
  throw Error('缺少校园地形版本，请重新加载校园')
 return [def.version,a.geometry,a.contact,a.navigation,a.cover,a.finishes,...a.layers??[]]
  .map(x=>typeof x==='string'?x:x?.sha256??'').join('/')
}
export function checkTerrain(def,record=terrain){
 if(!record.revision||record.host!==hostStamp(def))
  throw Error('校园与兵棋地图版本不一致，请返回应用空间更新五山兵棋')
 return record.revision
}
export function slotId(key,record=terrain){
 return record.gameplay?key+'@'+record.gameplay:key
}
