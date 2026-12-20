// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,mkdtempSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {test} from 'node:test'

type Asset={id:string,file:string,kind:string,sha256:string,bytes:number,refs:{source:string,pack?:string}[]}
type Index={schema:number,assets:Asset[],duplicates:{sha256:string,files:string[]}[],totals:{bytes:number}}
const moduleUrl=new URL('../scripts/art/inventory.mjs',import.meta.url)
const {inventory}:{inventory:(root:string)=>Promise<Index>}=await import(moduleUrl.href)

test('art inventory fingerprints file bytes, preserves path IDs and skips private inputs',async t=>{
  const root=mkdtempSync(resolve('.art-inventory-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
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
  symlinkSync(join(root,'unrelated'),join(root,'public','ignored'))
  symlinkSync(join(root,c),join(root,'public','alias.webp'))
  symlinkSync(join(root,c),join(root,'content','packs','other.json'))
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
  assert.equal(byFile.get('src/app/arrival/court.webp')?.refs[0].source,'scripts/arrival.mjs')
})
