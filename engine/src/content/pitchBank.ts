// SPDX-License-Identifier: MIT
// Permit the unusually deep, dry Liuyi contact revisions only together
// with all matched grass parents. Earlier maps do not contain this recipe.
import type {FanBlock} from './relief'
import type {EntryPlan} from './entrance'
import type {SurfaceData} from './surface'
import receipt from './pitchBank.json'

export const pitchBankSource='tools/terrain_survey/pitch_bank.py#fit'
const nodes=new Map(receipt.nodes.map(([k,prior,value])=>[k,[prior,value]]))
export function pitchBankNode(k:number,prior:number,value:number){
  const row=nodes.get(k)
  return !!row&&row[0]===prior&&row[1]===value
}

type Sheet=[string,number,number,number,number,number[],[number,number][]]
export function checkPitchBank(plan:EntryPlan,fans:FanBlock[]|undefined){
  if(!plan.recipes?.includes(pitchBankSource))return false
  const entries=new Map(plan.coarse.map(r=>[r[0],r]))
  for(const [k,old,value] of receipt.nodes){
    const row=entries.get(k)
    if(!row||row[1]!==old||row[2]!==value)throw Error('Incomplete pitch bank contact')
  }
  for(const [key,part,first,size,stamp,ids] of receipt.sheets as Sheet[]){
    const block=fans?.find(row=>row[0]===key&&row[1]===part)
    if(!block||block[2]!==first||block[3]!==size)throw Error('Missing pitch bank sheet')
    const edits=new Map(block[7].map(item=>[item[0],item]))
    let hash=2166136261
    for(const id of ids){
      const item=edits.get(id)
      if(!item||item[3]||!item[2].length)throw Error('Missing pitch bank surface')
      const [face,old,patch]=item
      hash=Math.imul(hash^face,16777619)
      hash=Math.imul(hash^patch.length,16777619)
      for(const list of [old,patch])for(const value of list)hash=Math.imul(hash^value,16777619)
    }
    if((hash>>>0)!==stamp)throw Error('Changed pitch bank surface')
  }
  return true
}

export function mountedPitchBank(s:SurfaceData,plan:EntryPlan){
  const bank=checkPitchBank(plan,s.layers?.relief?.spec.fans)
  if(bank&&(s.cols!==1601||s.shape.x!==-1600||s.shape.z!==-1152||s.shape.step!==2))
    throw Error('Different pitch bank frame')
  return bank
}
