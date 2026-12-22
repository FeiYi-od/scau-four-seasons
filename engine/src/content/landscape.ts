// SPDX-License-Identifier: MIT
// Stable slot order is part of the signed site and forest data formats.
import kit from './landscape-kit.json'
const trees=['broad','banyan','flower','cypress','palm'] as const
export type Family=typeof trees[number]
export const families=kit.trees.map((r,i)=>{
  if(r.family!==trees[i])throw Error('Landscape tree slot changed')
  return trees[i]
})
const byCode:number[]=[]
for(const [index,row] of kit.trees.entries())
  for(const code of row.codes)byCode[code]=index
export const family=(code:number)=>byCode[code]??2

export const covers=kit.groundcover
export const finishes=kit.finishes
// Use the same metre pitch in the WSP shader, GLB inserts and path junctions.
// Emit literals only, never concatenate an author-supplied shader string.
function metric(x:number){
  if(!(x>=.001&&x<256&&Number.isFinite(x)))throw Error('Invalid landscape pitch')
  return x.toFixed(6)
}
function tile(id:string){
  const record=finishes.find(f=>f.id===id)!
  const [x,y]=record.pitch,repeat=record.repeat
  return {pitch:metric(x),vec:'vec2('+metric(x)+','+metric(y)+')',
          span:repeat?metric(x*repeat[0]):undefined}
}
export const paving={
  plaza:tile('floor.plaza'),tile:tile('floor.porcelain'),stone:tile('floor.granite'),
  slab:tile('path.stone'),clay:tile('path.clay'),edge:tile('path.edge')
}

function pathInk(id:string){
  const path=finishes.find(r=>r.id===id)!
  const colour=Number.parseInt(path.tone!,16)
  return [colour>>16,colour>>8&255,colour&255,path.kind!]
}
export const pathStone=pathInk('path.stone')
// Slot 0 retains the original measured ground. Slot 1 is the existing
// WSP service asphalt. Paved bands share the same catalogue as entries.
// Slot 4 restores the adjacent WSP turf on steep retired paving.
export const roadCoats=[null,[121,123,119,5],pathInk('path.edge'),pathStone,[153,183,97,4]] as const
