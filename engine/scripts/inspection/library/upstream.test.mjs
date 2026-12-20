// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {createHash} from 'node:crypto'
import {indexDistricts} from './upstream.mjs'

test('districts / identity is based on the drawing and the tracked file, not a similar name',t=>{
  const root=mkdtempSync(join(tmpdir(),'wushan-sources-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const paths=[]
  function source(path,body){
    path='src/districts/'+path
    mkdirSync(dirname(join(root,path)),{recursive:true})
    writeFileSync(join(root,path),typeof body==='string'?body:JSON.stringify(body))
    paths.push(path)
    return path
  }
  source('regions.json',[{id:'a',name:'南区'},{id:'b',name:'北区'}])
  source('a/status.json',{sites:[{id:'first',name:'档案馆'},{id:'second',name:'借阅室'}]})
  source('b/remote/README.md','# 档案馆')
  const file=source('a/main.py','first revision')
  source('b/remote/main.py','first revision')
  source('a/.hidden.json','{}')
  source('a/private/note.json','{}')
  const outside=source('a/pending.py','not tracked')
  paths.pop()
  if(process.platform!=='win32'){
    const link='src/districts/a/link.py'
    symlinkSync(join(root,outside),join(root,link))
    paths.push(link)
  }
  const sha256=createHash('sha256').update('first revision').digest('hex')
  const row=(id,site,source)=>({id,detail:{sourcePages:[{site,source,sha256}]}})
  const runtime={version:'demo',rows:[row('model.first','first',file+' / part'),row('model.second','second','scene.blend')]}
  const result=indexDistricts(root,paths,runtime)
  assert.deepEqual(result.register,indexDistricts(root,paths.toReversed(),runtime).register)
  const find=(out,id)=>out.register.projects.find(p=>p.id===id)
  assert.equal(result.register.counts.files,5)
  assert.equal(find(result,'project.b.remote').matches.length,0)
  assert.deepEqual(find(result,'project.a').matches.map(m=>m.via),['sha256','site'])
  writeFileSync(join(root,file),'second revision')
  const next=indexDistricts(root,paths,runtime)
  assert.notEqual(result.register.fingerprint,next.register.fingerprint)
  assert.equal(find(next,'project.a').matches[0].via,'revision')
  assert.equal(find(next,'project.a').matches[0].sourceHash,sha256)
  assert(!find(next,'project.b.remote').matches.some(m=>m.id==='model.first'))
  assert.throws(()=>indexDistricts(root,[],runtime),/Missing tracked/)
})
