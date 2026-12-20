// SPDX-License-Identifier: MIT
// Copy only the independent interiors and their proof, never the campus or
// the creator's raw .blend files. Mount only in a new, isolated directory.
import assert from 'node:assert/strict'
import {copyFileSync,cpSync,existsSync,mkdirSync,readFileSync,symlinkSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {compile,hash} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Atlas} from '../../../src/content/surface'
const [mode,folder,target]=process.argv.slice(2)
assert.ok((mode==='pack'||mode==='mount')&&folder&&target,'bundle.ts pack|mount input new-output')
const src=resolve(folder),dst=resolve(target)
const cut='campus/interiors.bin.gz'
const packs=['eastlab','ts13']
if(existsSync(join(src,'content/packs/ts13sign.json')))packs.push('ts13sign')
const names=packs.flatMap(id=>['content/packs/'+id+'.json','public/models/'+id+'.glb.gz'])
names.push('public/'+cut,'source.json')
const atlas='content/campus/atlas.json'
const read=(root:string,key:string)=>JSON.parse(readFileSync(join(root,key),'utf8'))
const save=(key:string,data:unknown)=>writeFileSync(join(dst,key),JSON.stringify(data,null,2)+'\n')
const signatures=Object.fromEntries(names.map(key=>[key,hash(readFileSync(join(src,key)))]))
const old:Atlas=read(mode==='pack'?src:'.',atlas)
const background={source:old.source,geometry:old.geometry.sha256,contact:old.contact.sha256}
const layer={path:cut,sha256:signatures['public/'+cut],bytes:readFileSync(join(src,'public',cut)).length}
const plan={schema:1,...background,layer,signatures}
if(mode==='mount')assert.deepEqual(read(src,'manifest.json'),plan,'Source files or parent map changed')
else assert.deepEqual(old.layers?.find(f=>f.path===cut),layer,'Missing or stale study')
mkdirSync(dst)
if(mode==='mount'){
  for(const dir of ['content','public'])cpSync(dir,join(dst,dir),{recursive:true})
  for(const dir of ['src','scripts','node_modules'])symlinkSync(resolve(dir),join(dst,dir))
  assert.ok(!old.layers?.some(r=>r.path===cut),'Interiors already mounted')
}
for(const key of names){
  const to=join(dst,key)
  assert.ok(!existsSync(to),'Refusing to overwrite '+key)
  mkdirSync(dirname(to),{recursive:true})
  copyFileSync(join(src,key),to)
  assert.equal(hash(readFileSync(to)),signatures[key])
}
if(mode==='pack'){
  save('manifest.json',plan)
  copyFileSync('content/campus/CREDITS.md',join(dst,'CREDITS.md'))
  copyFileSync('scripts/inspection/eastlab/README.md',join(dst,'README.md'))
}else{
  save(atlas,{...old,layers:[...old.layers??[],layer]})
  process.chdir(dst)
  const def=compile(loadSources('campus'),'campus')
  save('evidence.json',{version:def.version,...background,layers:def.atlas?.layers})
  console.log('Verified campus',def.version)
}
