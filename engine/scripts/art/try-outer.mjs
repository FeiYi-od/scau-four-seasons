// SPDX-License-Identifier: MIT
// Build a *local* review of one new garment. Nothing is installed in public/
// until a contributor selects the staged files. No remote jobs or account.
import {parseArgs} from 'node:util'
import {basename,dirname,join,resolve} from 'node:path'
import {readFileSync,writeFileSync,statSync,mkdirSync,existsSync,mkdtempSync,rmSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {gunzipSync,gzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {compileCast,modelPath} from './cast.mjs'
import {unpack,profile} from './texture-profile.mjs'

const {positionals,values}=parseArgs({allowPositionals:true,
  options:{name:{type:'string'},color:{type:'string'},profile:{type:'string'}}})
const [file,folder]=positionals
assert(file&&folder&&positionals.length===2&&values.name&&values.color,
  'npm run art:try -- NEW.glb EMPTY_DIR --name 新衣名 --color "#416065" [--profile lite]')
assert(!existsSync(folder),'Use a fresh review directory')
assert(statSync(file).size<=64*1024**2,'Input exceeds 64 MiB')
const input=readFileSync(file)
const m=unpack(input).doc.asset.extras.wushan
assert(m.fit==='campus-a1'&&m.part==='outer'&&basename(file)===m.outfit+'.glb','Expected one named outer layer')
const catalogue=JSON.parse(readFileSync('art/catalog.json','utf8'))
const row=catalogue.characters.find(a=>a.id===m.actor)
assert(row,'Actor is not in the directory')
assert(!catalogue.characters.some(a=>a.id===m.outfit||[a.id+'-home',...a.outer.map(o=>o.id)].includes(m.outfit)),
  'Keep the existing outfit. Choose a new ID for this cut.')
const item={id:m.outfit,name:values.name,color:values.color}
row.outer.push(item)
const selected={schema:1,characters:[row]}
const read=id=>gunzipSync(readFileSync(join('public',modelPath(id))),{maxOutputLength:64*1024**2})
const collect=payload=>compileCast(selected,id=>({bytes:id===item.id?payload:read(id),path:id}))[0]
const before=collect(input)
const {output,images}=values.profile?await profile(input,values.profile):{output:input}
const after=collect(output)
assert.deepEqual(before,after,'Changing the texture budget changed the identity')
const dest=resolve(folder)
mkdirSync(dirname(dest),{recursive:true})
mkdirSync(dest)
const scratch=mkdtempSync(join(dest,'draft-'))
const invoke=(...args)=>execFileSync(process.execPath,args,{stdio:'inherit'})
const write=(name,data)=>{
  const path=join(dest,name)
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,data,{flag:'wx'})
}
const sha=b=>createHash('sha256').update(b).digest('hex')
try{
  const spec=join(scratch,'catalog.json'),draft=join(scratch,'draft.html'),thumbs=join(scratch,'photos')
  writeFileSync(spec,JSON.stringify(selected))
  for(const o of [row,...row.outer])writeFileSync(join(scratch,o.id+'.glb'),o===item?output:read(o.id))
  const room='scripts/inspection/fitting-room/build.mjs'
  invoke(room,scratch,'--draft',draft,spec)
  invoke('scripts/art/thumbnails.mjs',draft,thumbs)
  invoke(room,scratch,thumbs,join(dest,'preview.html'),spec)
  const zipped=gzipSync(output,{level:9})
  write('public/'+modelPath(item.id),zipped)
  write('art/portraits/'+item.id+'.jpg',readFileSync(join(thumbs,item.id+'.jpg')))
  const report={schema:1,actor:row.id,entry:item,head:m.identity.head,master:m.master,
    seamEdges:m.seamEdges,asset:after.clothes.at(-1).asset,source:sha(input),editedFrom:m.editedFrom,
    profile:values.profile??'original',model:sha(output),packed:sha(zipped),images}
  write('review.json',JSON.stringify(report,null,2)+'\n')
  write('art/edits/'+item.id+'.json',JSON.stringify({schema:1,id:item.id,subject:row.id,
    source:report.source,editedFrom:report.editedFrom,master:m.master,outer:m.identity.outer,
    profile:report.profile,model:report.model,packed:report.packed},null,2)+'\n')
  console.log(JSON.stringify({actor:row.id,outfit:item.id,seams:m.seamEdges,preview:join(dest,'preview.html')}))
}finally{
  rmSync(scratch,{recursive:true,force:true})
}
