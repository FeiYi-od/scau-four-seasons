// SPDX-License-Identifier: MIT
// Only the public HTTP build uses this pack. The client loads articulated
// models on demand. Source models and PCM already live in the campus.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {zipSync} from 'fflate'
import {collect} from './project.mjs'
import {siteGzip} from '../../scripts/siteGzip.mjs'

const sha=data=>createHash('sha256').update(data).digest('hex')
const essential=['joints.wasm','apron.json','motions.bin','clearance.json.gz','fleet/index.json','car.glb']
const pathFor=(key,digest)=>'motion/'+key.replace(/\.gz$/,'').replaceAll('/','-')+'.'+digest.slice(0,12)+(key==='sources'?'.zip':'.gz')
export function webPack(manifest,emit){
  const table={},sources={},originals=[],files=manifest.files
  function add(key,data){
    assert(!Object.hasOwn(table,key),key)
    const path=pathFor(key,sha(data))
    files[path]=emit(path,data)
    table[key]=path
  }
  const clips=new Map(JSON.parse(readFileSync('content/audio/index.json')).clips.map(c=>[c.id,c]))
  collect((name,data)=>{
    if(name.startsWith('fx/')){
      const sample=clips.get(name.slice(3,-4))
      assert(sample&&manifest.audio[sample.bank]&&sample.sha256===sha(data),'Missing campus sample '+name)
    }else if(name.startsWith('licenses/')||name.startsWith('fleet/licenses/')){
      assert(!name.split('/').some(p=>!p||p.startsWith('.')||p.includes('\\')),name)
      if(name.endsWith('.glb.gz')){
        const digest=sha(data)
        const path=Object.keys(files).find(f=>f.startsWith('models/')&&files[f].sha256===digest)
        assert(path,'Unpublished source model '+name)
        originals.push([name,path,digest])
      }else{
        assert(!data.includes(0)&&!/(?:\/Users\/|\/private\/tmp\/)/.test(data.toString()),name)
        sources[name]=data
      }
    }else if(essential.includes(name)||/^fleet\/[A-Za-z0-9_.-]+\.glb$/.test(name)){
      if(name==='motions.bin')add(name,data)
      else add(name,siteGzip(name==='clearance.json.gz'?gunzipSync(data):data,{level:9}))
    }else if(name.endsWith('.json')||name==='car-NOTICE.txt'){
      sources[name]=Buffer.from(data)
    }else throw Error('Unexpected movement asset '+name)
  })
  // Keep the editable recipes, measurements and full licence texts. Exact
  // copies of source GLBs are already served by this very same release.
  const links=originals.map(([name,path,digest])=>name+'\t'+path+'\t'+digest).join('\n')+'\n'
  sources['originals.tsv']=Buffer.from(links)
  sources['README.txt']=Buffer.from('游历五山 · 动作与驾驶\nhttps://github.com/KevinYoung-Kw/scau-wushan/tree/main/engine/next\n'+
    'originals.tsv 依次列出源件在本目录的路径、官网相对路径、原件 SHA-256。路径以 play.html 所在目录为准。\n'+
    '各车型的可编辑源件、改编说明和许可见 fleet/licenses。关节、动作与声音的出处见 licenses。\n'+
    'To restore the editable sources, copy each file from column 2 (relative to play.html) to column 1 in this tree. Verify SHA-256 in column 3.\n')
  add('sources',Buffer.from(zipSync(sources,{level:6,mtime:new Date(2000,0,1)})))
  manifest.movement=table
  return ['游历五山 · 动作与驾驶 / Movement and vehicle source materials',
    'https://github.com/KevinYoung-Kw/scau-wushan/tree/main/engine/next',
    '可编辑源件、改编记录与许可 / Source, changes and licences: ./'+table.sources,
    '原始网格 / Corresponding source meshes (relative to play.html):',links].join('\n')
}

export function siteMovement(manifest,check){
  const files=new Set(),table=manifest.movement
  assert(table?.['fleet/index.json'],'Missing movement pack. Use npm run build:site:compact')
  const catalog=JSON.parse(gunzipSync(check(table['fleet/index.json'])))
  assert.equal(catalog.length,28)
  const keys=[...essential,'sources',...catalog.map(entry=>{
    assert(/^[A-Za-z][A-Za-z0-9_.-]*$/.test(entry.id))
    return 'fleet/'+entry.id+'.glb'
  })]
  assert.equal(new Set(keys).size,keys.length)
  assert.deepEqual(Object.keys(table).sort(),keys.sort())
  for(const key of keys){
    const name=table[key],ref=manifest.files[name]
    assert(ref&&name===pathFor(key,ref.sha256),'Invalid movement path '+key)
    const data=check(name)
    if(key==='sources')assert.equal(data.toString('ascii',0,2),'PK')
    else{
      const raw=gunzipSync(data)
      if(key.endsWith('.glb')){
        assert.equal(raw.toString('ascii',0,4),'glTF')
        assert.equal(raw.readUInt32LE(8),raw.length)
      }else if(key==='joints.wasm')assert(WebAssembly.validate(raw))
      else JSON.parse(raw)
    }
    files.add(name)
  }
  return files
}
