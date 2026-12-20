// SPDX-License-Identifier: MIT
import {createHash} from 'node:crypto'
import {existsSync,lstatSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import type {WorldDef} from '../../src/content/schema'
import {inspectCharacter} from '../../src/view/avatar/import'
import {digestId} from '../../src/systems/persona'

const digest=(data:Buffer)=>createHash('sha256').update(data).digest('hex')
const root='content/characters'
function checkFolder(){
  if(realpathSync(root)!==resolve(root))throw Error('角色目录不能指向工程外部')
}
function read(path:string){
  const stat=lstatSync(path)
  if(!stat.isFile()||stat.size>64*1024**2)throw Error('需要 64 MB 以内的单文件角色模型 · '+path)
  const data=readFileSync(path)
  inspectCharacter(Uint8Array.from(data).buffer)
  return data
}
/** The CLI never patches a map implicitly. One id may be used in several
 * maps and several authored appearances. A re-run verifies the old bytes. */
export function registerModel(source:string){
  const data=read(source),id=digest(data)
  mkdirSync(root,{recursive:true});checkFolder()
  const path=root+'/'+id+'.glb'
  if(existsSync(path)){
    if(!read(path).equals(data))throw Error('已存在的同名角色内容不一致 · '+path)
  }else writeFileSync(path,data,{flag:'wx'})
  return {id,path,bytes:data.length,appearance:{model:id}}
}

type Emit=(key:string,data:Buffer)=>string
export function shipCharacterFiles(def:Pick<WorldDef,'entities'>,emit:Emit,builtIn=false){
  const used=new Map<string,string>()
  for(const e of def.entities){
    const id=e.resident?.appearance?.model
    if(!id||id==='atelier'||used.has(id))continue
    if(builtIn)throw Error('--builtin-avatars 排除了角色 '+e.id+' 所需的外部模型')
    if(!digestId(id))throw Error('角色编号无效 · '+e.id)
    const file=root+'/'+id+'.glb'
    if(!existsSync(file))throw Error('角色 '+e.id+' 未找到对应模型 · '+file)
    checkFolder()
    const data=read(file)
    if(digest(data)!==id)throw Error('角色 '+e.id+' 的模型内容已改变 · '+file)
    const payload=gzipSync(data,{level:9})
    const key='models/actor-'+id.slice(0,16)+'.glb.'+digest(payload).slice(0,12)+'.gz'
    used.set(id,emit(key,payload))
  }
  return used.size?Object.fromEntries(used):undefined
}
