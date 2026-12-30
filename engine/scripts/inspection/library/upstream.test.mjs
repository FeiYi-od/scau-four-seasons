// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {createHash} from 'node:crypto'
import {indexDistricts,previewJPEG} from './upstream.mjs'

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

test('districts / match a single GLB inside XZ or a complete ordered set, never the transport bytes alone',t=>{
  const root=mkdtempSync(join(tmpdir(),'wushan-signed-inputs-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const paths=[],hash=v=>createHash('sha256').update(v).digest('hex')
  function add(s,b){
    const path='src/districts/'+s
    mkdirSync(dirname(join(root,path)),{recursive:true})
    writeFileSync(join(root,path),b)
    paths.push(path)
    return path
  }
  add('regions.json','[{"id":"a","name":"华山"}]')
  const packed=Buffer.from('/Td6WFoAAATm1rRGAgAhARYAAAB0L+WjAQAvZ2xURgIAAAAwAAAAHAAAAEpTT057ImFzc2V0Ijp7InZlcnNpb24iOiIyLjAifX0gABUgK53xGsJbAAFIMIpA/z4ftvN9AQAAAAAEWVo=','base64')
  const archive=add('a/buildings/HS-001.glb.xz',packed)
  add('a/buildings/unreviewed.xz',packed)
  const glb='d52ea15ab28b6a8dbc5a7623dd23c044eaa0f6460322c22030cc6b976e365637'
  const entry=add('a/auditorium/main.py','frame')
  const room=add('a/auditorium/room.py','floor')
  const ordered=['main.py','room.py']
  add('a/auditorium/assembly-inputs.json',JSON.stringify({schema:1,entry:'main.py',ordered}))
  const combined=hash(JSON.stringify([['main.py',hash('frame')],['room.py',hash('floor')]]))
  function row(source,sha256,id){
    const model=hash(id)
    return {id,files:[{path:'public/models/'+id+'.glb.gz',sha256:model}],
      detail:{sourcePages:[{site:id,model,source,sha256}]}}
  }
  const book={rows:[row(archive,glb,'x'),row(entry,combined,'y')]}
  const links=()=>indexDistricts(root,paths,book).register.projects.flatMap(p=>p.matches)
  const result=indexDistricts(root,paths,book).register
  const item=result.projects.flatMap(p=>p.files).find(f=>f.path===archive)
  assert.equal(item.sha256,hash(packed))
  assert.equal(item.unpacked.sha256,glb)
  assert.deepEqual(links().map(m=>m.via),['sha256','sha256'])
  assert.deepEqual(links().find(m=>m.id==='y').inputs,[entry,room])
  book.rows[0].files[0].sha256=hash('changed')
  writeFileSync(join(root,room),'changed')
  assert.deepEqual(links().map(m=>m.via),['revision','revision'])
  paths.splice(paths.indexOf(room),1)
  assert.deepEqual(links().find(m=>m.id==='y').changed,[room])
})

test('districts / exported pieces only bind verified inputs to the installed model',t=>{
  const root=mkdtempSync(join(tmpdir(),'wushan-exports-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const hash=v=>createHash('sha256').update(v).digest('hex')
  const tracked=[]
  function file(path,body){
    mkdirSync(dirname(join(root,path)),{recursive:true})
    writeFileSync(join(root,path),body)
    tracked.push(path)
    return {path,sha256:hash(body)}
  }
  file('src/districts/regions.json','[{"id":"west","name":"西区"}]')
  const entry=file('src/districts/west/arch/build.py','source')
  const module=file('src/districts/west/arch/stone.py','stone')
  const exporter=file('tools/gamekit/export_arch.py','export')
  const part=file('game/roads/lake/arch.ply.gz','mesh')
  const model=hash('installed')
  const page={site:'west-arch',model,sha256:hash('composite'),projectExport:{
    revision:'a'.repeat(40),entry,modules:[module],exporter,parts:[part]}}
  const row={id:'model.arch',files:[{path:'public/models/arch.glb.gz',sha256:model}],detail:{sourcePages:[page]}}
  const scan=(files=tracked)=>indexDistricts(root,files,{version:'test',rows:[row]}).register.projects
    .find(p=>p.id==='project.west.arch').matches
  const [matched]=scan()
  assert.equal(matched.via,'export')
  assert.equal(matched.sourceHash,entry.sha256)
  assert.deepEqual(matched.parts,[part.path])
  assert.deepEqual(scan(tracked.toReversed()),[matched])
  for(const changed of [entry,module,exporter,part]){
    const [missing]=scan(tracked.filter(p=>p!==changed.path))
    if(changed===entry)assert.equal(missing,undefined)
    else assert.deepEqual(missing.changed,[changed.path])
  }
  row.files[0].sha256=hash('new model')
  assert.deepEqual(scan(),[])
  row.files[0].sha256=model
  writeFileSync(join(root,part.path),'another mesh')
  assert.equal(scan()[0].via,'revision')
  assert.deepEqual(scan()[0].changed,[part.path])
  writeFileSync(join(root,part.path),'mesh')
  const recipe=page.projectExport
  recipe.baseRevision='b'.repeat(40)
  assert.deepEqual(scan(),[],'A revision and a baseline must not be conflated')
  delete recipe.revision
  const extra=['tools/gamekit/huashan_bridge.py','tools/gamekit/huashan_landmarks.py',
    'engine/scripts/inspection/hs40/bridge.py'].map(p=>file(p,p))
  recipe.modules.push(...extra)
  const [bridge]=scan()
  assert.equal(bridge.via,'export')
  assert.equal(bridge.baseRevision,recipe.baseRevision)
  assert.ok(!('revision' in bridge))
  for(const {path} of extra)assert.deepEqual(scan(tracked.filter(p=>p!==path))[0].changed,[path])
  const unknown=file('engine/scripts/inspection/hs40/other.py','outside')
  recipe.modules.push(unknown)
  assert.deepEqual(scan()[0].changed,[unknown.path])
  recipe.modules.pop()
  recipe.baseRevision='invalid'
  assert.deepEqual(scan(),[])
  recipe.baseRevision='b'.repeat(40)
  page.projectExport.parts=[]
  assert.deepEqual(scan(),[])
})

test('covers / remove only Blender source paths without re-encoding or changing the source fingerprint',t=>{
  const segment=(tag,s)=>Buffer.concat([Buffer.from([255,tag,0,s.length+2]),Buffer.from(s)])
  const start=Buffer.from([255,216]),end=Buffer.from([255,218,0,3,1,23,255,0,254,17,255,217])
  const profile=segment(226,'ICC_PROFILE'),credit=segment(254,'Credit: Campus')
  const stamp=segment(254,'Blender:File:studio/source.blend')
  const raw=Buffer.concat([start,profile,stamp,credit,stamp,end])
  const clean=Buffer.concat([start,profile,credit,end])
  assert.deepEqual(previewJPEG(raw),clean)
  assert.equal(previewJPEG(clean),clean)
  assert.throws(()=>previewJPEG(raw.subarray(0,25)),/Malformed/)
  const root=mkdtempSync(join(tmpdir(),'wushan-preview-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const path='src/districts/history/jiaosan/west-v16.jpg',regions='src/districts/regions.json'
  mkdirSync(dirname(join(root,path)),{recursive:true})
  writeFileSync(join(root,path),raw)
  writeFileSync(join(root,regions),JSON.stringify([{id:'history',name:'历史建筑区'}]))
  const {register,images}=indexDistricts(root,[regions,path],{version:'example',rows:[]})
  const entry=register.projects.flatMap(p=>p.files).find(f=>f.path===path)
  assert.equal(entry.sha256,createHash('sha256').update(raw).digest('hex'))
  assert.equal(entry.preview.sha256,createHash('sha256').update(clean).digest('hex'))
  assert.deepEqual(Buffer.from(images[path].split(',')[1],'base64'),clean)
})
