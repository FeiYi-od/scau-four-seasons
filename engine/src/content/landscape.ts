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

// Source identities belong to survey/bake data. Share a dry wearing course
// in sRGB only at draw time, without changing the original triangle keys.
export const streets=kit.streets
const {asphalt,walk}=streets
function pigment(value:string){
  if(!/^[0-9a-f]{6}$/.test(value))throw Error('Invalid street swatch')
  return Number.parseInt(value,16)
}
const rgb=(p:number)=>[p>>16,p>>8&255,p&255]
export const streetAsphalt=[asphalt.survey,...asphalt.aliases].map(pigment)
export const streetSlabs=[walk.concrete,walk.pavers,walk.trail,walk.light].map(pigment)
if(asphalt.kind!==5||asphalt.deck!==7||walk.kind!==0||
    new Set(streetAsphalt).size!==streetAsphalt.length)throw Error('Invalid street material slots')
export const streetTone=rgb(pigment(asphalt.tone)).map(c=>c/255)
export const streetInk=[...rgb(streetAsphalt[0]),asphalt.kind]

function pathInk(id:string){
  const path=finishes.find(r=>r.id===id)!
  const colour=Number.parseInt(path.tone!,16)
  return [colour>>16,colour>>8&255,colour&255,path.kind!]
}
export const pathStone=pathInk('path.stone')
// Slot 0 retains the original measured ground. Slot 1 is the existing
// WSP service asphalt. Paved bands share the same catalogue as entries.
// Slot 4 restores the adjacent WSP turf on steep retired paving.
export const roadCoats=[null,streetInk,pathInk('path.edge'),pathStone,[153,183,97,4]] as const
