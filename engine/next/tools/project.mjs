// SPDX-License-Identifier: MIT
// The project preview is entirely reproducible from the checked-out engine.
// Explicit allowlist: never publish workbench character meshes or raw captures.
import {readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {join} from 'node:path'
export async function stage(out,artifacts){
 collect((name,bytes)=>{
   const file=out+name
   mkdirSync(join(file,'..'),{recursive:true})
   writeFileSync(file,bytes)
   artifacts[name]={bytes:Buffer.byteLength(bytes),sha256:createHash('sha256').update(bytes).digest('hex')}
 })
}
// The development server and the public pack start from the same set of
// measured vehicles, motion clips, physical surfaces and credits.
export function collect(put){
 const web='local/v15/web/',models='local/v15/rebind/'
 function copy(from,to){
   for(const f of readdirSync(from,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
     if(f.isDirectory())copy(from+f.name+'/',to+f.name+'/')
     else if(f.isFile())put(to+f.name,readFileSync(from+f.name))
   }
 }
 for(const file of ['joints.wasm','motions.bin','motions.json'])put(file,readFileSync('next/data/'+file))
 for(const file of ['car.glb','car-binding.json','car-NOTICE.txt'])put(file,readFileSync(models+file))
 put('apron.json',readFileSync(web+'apron.json'))
 put('clearance.json.gz',gzipSync(readFileSync(web+'clearance.json'),{level:9}))
 copy(web+'fx/','fx/')
 copy(web+'licenses/','licenses/')
 copy('next/licenses/','licenses/')
 const fleet=models+'fleet/',index=[]
 for(const file of readdirSync(fleet).sort()){
   if(!file.endsWith('.json'))continue
   const m=JSON.parse(readFileSync(fleet+file))
   if(m.id+'.json'!==file||!m.wheels||!m.seats)continue
   for(const f of [file,m.id+'.glb'])put('fleet/'+f,readFileSync(fleet+f))
   index.push(m)
 }
 if(index.length!==28)throw Error('Incomplete vehicle set: '+index.length)
 copy(fleet+'licenses/','fleet/licenses/')
 put('fleet/index.json',JSON.stringify(index))
 put('movement.json',JSON.stringify({controller:'campus',schema:1}))
}
