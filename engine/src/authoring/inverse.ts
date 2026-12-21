// SPDX-License-Identifier: MIT
// Selective undo is a new review. Reconstruct the publication locally;
// clients supply a receipt, never replacement bytes or a filesystem path.
import {PackSchema,type Entity,type Pack} from '../content/schema'
import {editPack,fingerprints,formatPack,proposal,type Proposal} from './edits'
import {ensure} from './contract'
import {sourceHash} from './storage'

type Original={tx:Proposal;before:string|null;afterHash:string|null}
type Section='entities'|'paths'|'apps'|'rules'|'actions'|'milestones'
type Row={id:string}

/** Restore removed rows near surviving neighbours. Do not reshuffle the
 * rows added by later authors or change the dispatch order of other rules. */
function restore(section:Section,before:Row[],rows:Row[],targets:Set<string>,edits:unknown[],structural:Set<string>){
  const old=new Set(before.map(r=>r.id))
  for(let i=rows.length-1;i>=0;i--){
    const {id}=rows[i]
    if(targets.has(id)&&!old.has(id)){
      edits.push({op:'remove',section,id})
      rows.splice(i,1)
    }
  }
  for(let i=before.length-1;i>=0;i--){
    const value=before[i]
    if(!targets.has(value.id))continue
    const at=rows.findIndex(r=>r.id===value.id)
    if(at>=0){
      const resident=section==='entities'&&(value as Entity).resident
      if(resident&&!structural.has(value.id))edits.push({op:'portrait',id:value.id,appearance:resident.appearance??null,replace:true})
      else edits.push({op:'replace',section,value})
      rows[at]=value
      continue
    }
    edits.push({op:'add',section,value})
    const right=before.slice(i+1).find(r=>rows.some(v=>v.id===r.id))
    const left=right?undefined:before.slice(0,i).reverse().find(r=>rows.some(v=>v.id===r.id))
    const where=right?rows.findIndex(r=>r.id===right.id):left?1+rows.findIndex(r=>r.id===left.id):0
    rows.splice(where,0,value)
  }
}

export function inversePatch(original:Original,source:string|null){
  const {before,tx,afterHash}=original
  const old=before===null?undefined:PackSchema.parse(JSON.parse(before))
  const published=editPack(old,tx)
  ensure(sourceHash(formatPack(before,published.result,published.touched))===afterHash,'journal-mismatch')
  ensure(source!==null,'target-conflict',{pack:tx.pack,conflicts:['pack']})
  const current=PackSchema.parse(JSON.parse(source))
  // editPack appends newly set properties. Parsing both sides into the
  // schema's field order avoids treating that ordering as a new author.
  const expected=fingerprints(PackSchema.parse(published.result),tx),actual=fingerprints(current,tx)
  const keys=Object.keys(expected),conflicts=keys.filter(k=>actual[k]!==expected[k])
  ensure(!conflicts.length,'target-conflict',{pack:tx.pack,conflicts})
  const edits:unknown[]=[],targets=new Map<Section,Set<string>>()
  for(const k of keys){
    if(k==='pack')continue
    const [section,id]=k.split('/') as [Section,string]
    const ids=targets.get(section)??new Set<string>()
    ids.add(id);targets.set(section,ids)
  }
  const structural=new Set(tx.edits.filter(e=>e.op!=='portrait').map(e=>'value' in e?e.value.id:e.id))
  const result:Pack=structuredClone(current)
  for(const [section,ids] of targets){
    const rows:Row[]=result[section]??(result[section]=[])
    restore(section,old?.[section]??[],rows,ids,edits,structural)
  }
  PackSchema.parse(result)
  // With no other edit in this file, restore the exact prior bytes or
  // remove a pack created by this receipt. Otherwise keep its later rows.
  const exact=sourceHash(source)===afterHash
  const text=exact?before:formatPack(source,result,published.touched)
  return {edits:proposal.shape.edits.parse(edits),text,touched:published.touched,exact}
}
