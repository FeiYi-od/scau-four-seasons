// Node only. No path, replacement bytes or backup is accepted from a client.
import {randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {linkSync,lstatSync,mkdirSync,readFileSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {hash} from '../content/compiler'
import {EditError,ensure,isKey} from './rehearse'

export const digest=(value:unknown)=>hash(JSON.stringify(value,(_,v)=>
  v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v))
export const sourceHash=(text:string|null)=>text===null?null:hash(text)
const stat=(file:string)=>lstatSync(file,{throwIfNoEntry:false})
export function folder(root:string,...parts:string[]){
  let path=root
  for(const part of parts){
    path=join(path,part)
    const s=stat(path)
    ensure(!s||s.isDirectory(),'unsafe-directory',{part})
  }
  return path
}
export function packPath(root:string,pack:string){
  ensure(isKey(pack),'invalid-pack')
  return join(folder(root,'content','packs'),pack+'.json')
}
export function read(file:string){
  const s=stat(file)
  if(!s)return null
  ensure(s.isFile(),'unsafe-file')
  const bytes=readFileSync(file),text=bytes.toString('utf8')
  ensure(bytes.equals(Buffer.from(text)),'invalid-encoding')
  return text
}
// Publish a whole file in one operation. A new pack must never replace an
// unrelated file, even when another tool has created it during simulation.
export function replace(file:string,next:string|null,expected:string|null){
  const check=()=>ensure(sourceHash(read(file))===expected,'source-conflict')
  if(next===null){check();unlinkSync(file);return}
  const temp=file+'.'+randomUUID()+'.tmp'
  try{
    writeFileSync(temp,next,{flag:'wx',mode:stat(file)?.mode,flush:true})
    check()
    if(expected===null)linkSync(temp,file)
    else renameSync(temp,file)
  }finally{if(stat(temp))unlinkSync(temp)}
}
export function exclusive<T>(root:string,work:()=>T){
  const dir=folder(root,'local','authoring')
  mkdirSync(dir,{recursive:true})
  const file=join(dir,'write.lock')
  try{writeFileSync(file,JSON.stringify({pid:process.pid,at:new Date().toISOString()}),{flag:'wx'})}
  catch(error){
    if((error as NodeJS.ErrnoException).code==='EEXIST')throw new EditError('workspace-busy')
    throw error
  }
  try{return work()}finally{unlinkSync(file)}
}
