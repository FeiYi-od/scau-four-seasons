// SPDX-License-Identifier: MIT
// Publish only outputs of this exact build. Copy, verify, then switch the
// entry last. Previous content-addressed files can still serve open tabs.
import {readFileSync,copyFileSync,renameSync,existsSync,mkdirSync,statSync,openSync,readSync,closeSync,unlinkSync} from 'node:fs'
import {resolve,dirname,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash,randomUUID} from 'node:crypto'
const only=process.argv.find(arg=>arg.startsWith('--map='))?.slice(6)
if(only&&!/^[a-z][a-z0-9_.-]{0,63}$/i.test(only))throw Error('Invalid map id')
const sub=only?'worlds/'+only+'/':''
const base=fileURLToPath(new URL('../dist/'+sub,import.meta.url))
const dest=fileURLToPath(new URL('../local/preview/'+sub,import.meta.url))
const {schema,dev,script,artifacts}=JSON.parse(readFileSync(base+'meta.json','utf8'))
if(schema!==1||dev||!artifacts?.[script]||!artifacts['index.html']||!artifacts['五山引擎.html'])
  throw Error('Run a production build before staging')
const chunk=Buffer.allocUnsafe(512*1024)
function matches(path,ref){
  if(!existsSync(path)||statSync(path).size!==ref.bytes)return false
  const hash=createHash('sha256'),fd=openSync(path,'r')
  try{
    for(;;){
      const n=readSync(fd,chunk,0,chunk.length,null)
      if(!n)break
      hash.update(chunk.subarray(0,n))
    }
  }finally{closeSync(fd)}
  return hash.digest('hex')===ref.sha256
}
const rank=name=>name==='index.html'?2:name==='index.html.gz'?1:0
const names=Object.keys(artifacts).sort((a,b)=>rank(a)-rank(b))
const suffix='.'+randomUUID()+'.part',pending=[]
try{
  for(const name of names){
    const path=resolve(base,name),next=resolve(dest,name),ref=artifacts[name]
    if(!path.startsWith(resolve(base)+sep)||!next.startsWith(resolve(dest)+sep))throw Error('Invalid preview path')
    if(!matches(path,ref))throw Error('Damaged build output '+name)
    if(matches(next,ref))continue
    mkdirSync(dirname(next),{recursive:true})
    const temp=next+suffix
    pending.push({temp,next})
    copyFileSync(path,temp)
    if(!matches(temp,ref))throw Error('Build changed while staging '+name)
  }
  for(const {temp,next} of pending)renameSync(temp,next)
}finally{for(const {temp} of pending)if(existsSync(temp))unlinkSync(temp)}
console.log('Staged',pending.length,'of',names.length,'files for',script)
