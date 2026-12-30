// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {lstatSync,mkdirSync,mkdtempSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join,resolve} from 'node:path'
import {test} from 'node:test'

type Asset={id:string,file:string,kind:string,sha256:string,bytes:number,refs:{source:string,pack?:string}[]}
type Index={schema:number,assets:Asset[],duplicates:{sha256:string,files:string[]}[],totals:{bytes:number}}
const moduleUrl=new URL('../scripts/art/inventory.mjs',import.meta.url)
const {inventory}:{inventory:(root:string)=>Promise<Index>}=await import(moduleUrl.href)

test('art inventory fingerprints file bytes, preserves path IDs and skips private inputs',async t=>{
  const root=mkdtempSync(join(tmpdir(),'wushan-art-inventory-'))
  const junctions:string[]=[]
  t.after(()=>{
    for(const path of junctions)unlinkSync(path)
    rmSync(root,{recursive:true,force:true})
  })
  const write=(file:string,data:string)=>{
    mkdirSync(dirname(join(root,file)),{recursive:true})
    writeFileSync(join(root,file),data)
  }
  const a='content/audio/wind.wav',b='public/campus/sky.webp.gz',c='src/app/arrival/day.webp'
  write(c,'day')
  write(a,'same')
  write(b,'same')
  write('content/audio/index.json',JSON.stringify({clips:[{id:'wind',bank:'field',group:'air'}]}))
  write('public/local/hide.webp','hidden')
  write('public/secret.png','hidden')
  write('public/campus/unregistered.wsp','hidden')
  write('public/.cache/skip.webp','hidden')
  write('content/packs/credentials.json','must never parse')
  write('content/campus/atlas.json',JSON.stringify({textures:[{path:'campus/sky.webp.gz'}]}))
  write('unrelated/skip.webp','hidden')
  try{
    symlinkSync(join(root,'unrelated'),join(root,'public','ignored'),'dir')
    symlinkSync(join(root,c),join(root,'public','alias.webp'))
    symlinkSync(join(root,c),join(root,'content','packs','other.json'))
  }catch(error){
    if(process.platform!=='win32'||(error as NodeJS.ErrnoException).code!=='EPERM')throw error
    // A non-elevated Windows account can still create real directory
    // junctions. Test both recursive discovery and a named manifest
    // behind a link. Reading that manifest must fail the test.
    write('unrelated/arena.json','must never parse')
    for(const name of ['public/unlisted','content/venues']){
      const path=join(root,name)
      symlinkSync(join(root,'unrelated'),path,'junction')
      junctions.push(path)
      assert(lstatSync(path).isSymbolicLink())
    }
  }
  const report=await inventory(root)
  assert.deepEqual(report,await inventory(root))
  assert.deepEqual(report,JSON.parse(JSON.stringify(report)))
  assert.equal(report.schema,1)
  assert.deepEqual(report.assets.map(x=>x.file),[a,b,c])
  assert.deepEqual(report.assets.map(x=>x.kind),['audio','texture','arrival'])
  assert.equal(report.assets[0].refs[0].source,'content/audio/index.json')
  assert.equal(report.assets[1].refs[0].pack,'campus.world')
  assert.equal(report.totals.bytes,11)
  assert.equal(new Set(report.assets.map(x=>x.id)).size,3)
  const sha256=createHash('sha256').update('same').digest('hex')
  assert.deepEqual(report.duplicates,[{sha256,files:[a,b]}])
  write(a,'new')
  const changed=await inventory(root)
  assert.equal(changed.assets[0].id,report.assets[0].id)
  assert.notEqual(changed.assets[0].sha256,sha256)
  assert.deepEqual(changed.duplicates,[])
  await assert.rejects(inventory('.'),/absolute/)
})

test('shipped map volumes, fleet and character have production references',async()=>{
  const {assets}=await inventory(resolve('.'))
  const byFile=new Map(assets.map(asset=>[asset.file,asset]))
  assert.equal(byFile.get('public/campus/scene.000.wsp')?.refs[0].pack,'campus.world')
  assert.equal(byFile.get('public/models/so7.glb.gz')?.kind,'vehicle')
  assert.equal(byFile.get('public/models/player.bin.gz')?.kind,'character')
  assert.equal(byFile.get('public/campus/art/qilin37.json.gz')?.refs[0].pack,'campus.art')
  assert.equal(byFile.get('public/campus/overflight.bin.gz')?.refs[0].pack,'campus.flight')
  assert.ok([...byFile].some(([file,row])=>file.startsWith('public/campus/flight/')&&row.refs[0].pack==='campus.flight'))
  assert.equal(byFile.get('src/app/arrival/court.webp')?.refs[0].source,'scripts/arrival.mjs')
})

test('authoring surveys must have the same site and revision as a published drawing',async t=>{
  const {mapDocuments,inventory}=await import('../scripts/art/inventory.mjs')
  const root=mkdtempSync(join(tmpdir(),'wushan-art-source-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const sha256='a'.repeat(64),record={id:'terrace',sha256,asset:'porch'}
  const save=(name:string,sites:object[])=>{
    const folder=join(root,'content/authoring',name)
    mkdirSync(folder,{recursive:true})
    writeFileSync(join(folder,'index.json'),JSON.stringify({schema:1,sites}))
    writeFileSync(join(folder,'terrace.json.gz'),name)
  }
  save('districts',[record])
  save('blender',[{id:'terrace',sha256}])
  assert.equal((await inventory(root)).assets.length,0)
  assert.equal((await inventory(root,{withSources:true})).assets.length,2)
  assert.deepEqual(mapDocuments(root).map(d=>[d.asset,d.role]),[['porch','drawing'],['porch','survey']])
  save('blender',[{id:'terrace',sha256:'c'.repeat(64)}])
  const revised=mapDocuments(root)[1]
  assert.equal(revised.role,'revision')
  assert.equal(revised.asset,undefined)
  save('blender',[{id:'other',sha256}])
  assert.equal(mapDocuments(root)[1].role,'unassigned')
  save('blender',[record,record])
  assert.throws(()=>mapDocuments(root),/district-site/)
  save('blender',[{id:'../outside'}])
  assert.throws(()=>mapDocuments(root),/district-site/)
})
