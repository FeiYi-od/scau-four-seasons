// SPDX-License-Identifier: MIT
import type {Match,Rule} from './schema'

// A named producer is a real dependency even when the emitted subject is
// a player or a prop. Check the stable part of the envelope at link time.
export function publishes(rule:Rule,on:Match){
  if(on.origin&&on.origin!=='rule'||on.where?.rule!==undefined&&on.where.rule!==rule.id)return false
  const address=(subject:string,target?:string)=>
    (!on.subject||on.subject===subject)&&(!on.target||on.target===target)
  return rule.do.some(op=>{
    switch(op.op){
      case 'signal':return op.type===on.type&&address(op.subject??rule.id,op.target)
      case 'notice':return on.type==='ui.notice'&&address(rule.id)
      case 'gate':return on.type==='gate.requested'&&address(op.entity,rule.id)
      case 'measure':case 'increment':case 'flag':return on.type==='state.changed'&&address(rule.id)&&
        (on.where?.key===undefined||on.where.key===op.key)
      default:return false
    }
  })
}

// Keep the existing hard error for an unguarded signal echo. Timed or
// explicitly bounded designs can instead be checked by the author's trial.
export function unconditionalSignal(r:Rule){
  return r.on.type.startsWith('custom.')&&!r.cooldown&&!r.delay&&!r.when&&r.on.where?.depth===undefined
}
