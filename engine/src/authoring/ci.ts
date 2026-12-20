// SPDX-License-Identifier: MIT
import {z} from 'zod'
import {compile,type Input} from '../content/compiler'
import type {Pack} from '../content/schema'
import {batchSchema} from './batch'
import {id} from './edits'
import {integrate,IntegrationFailure} from './integrate'
import {manifest,manifestSchema} from './inventory'

const baseline=z.strictObject({schema:z.literal(1),maps:z.record(id,manifestSchema)})
export const ciSchema=z.strictObject({
  schema:z.literal(1),baseline:baseline.optional(),allowRemoved:z.array(id).optional(),
  maps:z.record(id,batchSchema.omit({baseline:true})).optional()
})
function group(inputs:Input[]){
  const byMap=new Map<string,Input[]>()
  for(const row of inputs){
    const map=id.parse((row.data as Pack).map)
    if(!byMap.has(map))byMap.set(map,[])
    byMap.get(map)!.push(row)
  }
  return [...byMap.entries()].sort(([a],[b])=>a<b?-1:1)
}
export function repositoryManifest(inputs:Input[],root=process.cwd()){
  return {schema:1 as const,maps:Object.fromEntries(group(inputs).map(([map,rows])=>
    [map,manifest(compile(rows,map,{root}),rows)]))}
}
// A shared add-on can pass on its author's map and fail on a second one.
// Keep running the other maps and label every diagnostic with its host.
export function ci(inputs:Input[],input:unknown,root=process.cwd()){
  const config=ciSchema.parse(input),groups=group(inputs),present=new Set(groups.map(([map])=>map))
  const issues:Record<string,unknown>[]=[],maps:Record<string,unknown>=Object.create(null)
  if(!groups.length)issues.push({code:'no-maps',severity:'error'})
  for(const map of Object.keys(config.baseline?.maps??{})){
    if(!present.has(map)&&!config.allowRemoved?.includes(map))issues.push({map,code:'map-removed',severity:'error'})
  }
  for(const map of Object.keys(config.maps??{}))if(!present.has(map))issues.push({map,code:'unknown-map',severity:'error'})
  for(const [map,rows] of groups){
    const batch=config.maps?.[map]??{schema:1}
    const baseline=config.baseline?.maps[map]
    try{
      maps[map]=integrate(map,rows,{...batch,baseline},root)
    }catch(error){
      if(!(error instanceof IntegrationFailure))throw error
      issues.push(...error.issues.map(i=>({...i,map})))
      maps[map]=error.detail
    }
  }
  const result={schema:1,maps}
  if(issues.length)throw new IntegrationFailure(issues,result)
  return result
}
