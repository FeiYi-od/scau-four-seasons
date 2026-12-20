// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {createResources,portableSHA256} from '../src/app/resources'
import {activeModels} from '../src/content/modelRefs'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {resources} from '../src/authoring/inventory'

const bytes=(data:Uint8Array)=>Uint8Array.from(data).buffer
const fp=(input:Uint8Array)=>({bytes:input.length,sha256:createHash('sha256').update(input).digest('hex')})
const path='models/test.deadbeef1234.gz'
const valid=gzipSync('finite body')
const invalid=Buffer.from(valid)
invalid[4]^=1
const table={[path]:fp(valid)}
const decode=(b:ArrayBuffer)=>new TextDecoder().decode(b)

test('bundle / portable integrity check agrees with the platform at block and padding boundaries',()=>{
  for(const length of [0,1,55,56,57,63,64,65,119,120,127,128,1024,600013]){
    const source=Uint8Array.from({length},(_,i)=>(i*31+7)%256)
    assert.equal(portableSHA256(bytes(source)),fp(source).sha256,String(length))
  }
})
test('bundle / a bad same-size payload forces one fresh fetch shared by concurrent consumers',async()=>{
  const cache:unknown[]=[]
  const resources=createResources(table,{request:async(url,opts)=>{
    assert.equal(url,'./'+path)
    cache.push(opts?.cache)
    return new Response(bytes(cache.length===1?invalid:valid))
  }})
  const a=resources.read(path),b=resources.read(path)
  assert.equal(a,b)
  assert.equal(decode(await a),'finite body')
  assert.deepEqual(cache,['default','reload'])
  await resources.read(path)
  assert.deepEqual(cache,['default','reload','default'])
})
test('bundle / rejected requests are released, retries are bounded and unlisted paths are never fetched',async()=>{
  let attempts=0
  const r=createResources(table,{request:async()=>{
    attempts++
    return new Response(bytes(attempts<=2?invalid:valid))
  }})
  await assert.rejects(r.read('models/missing.gz'),/未登记/)
  assert.equal(attempts,0)
  await assert.rejects(r.read(path),/校验失败.*已重试一次/)
  assert.equal(attempts,2)
  assert.equal(decode(await r.read(path)),'finite body')
  assert.equal(attempts,3)
  assert.throws(()=>r.declare(path,{...fp(valid),bytes:1}),/资源目录不一致/)
  assert.throws(()=>r.declare('../entry',fp(valid)),/资源目录不一致/)
})
test('bundle / atlas pages use their existing short digest, with no duplicate directory',async()=>{
  const ref=fp(valid),short=ref.sha256.slice(0,16)
  const key='campus/pages/'+short+'.gz'
  const r=createResources({},{request:async()=>new Response(bytes(valid))})
  r.declare(key,{bytes:ref.bytes,sha256:short})
  assert.equal(decode(await r.read(key)),'finite body')
  const damaged=createResources({},{request:async()=>new Response(bytes(invalid))})
  damaged.declare(key,{bytes:ref.bytes,sha256:short})
  await assert.rejects(damaged.read(key),/校验失败/)
})
test('bundle / offline data and binary nodes obey the same integrity contract, with no network fallback',async()=>{
  const map={id:'tiny',name:'小站 </script> & 车站'},text=JSON.stringify(map)
  const key='maps/tiny.json',files={...table,[key]:fp(new TextEncoder().encode(text))}
  let network=0
  const r=createResources(files,{packed:{[key]:map,[path]:'#part-1'},
    payload:id=>id==='part-1'?valid.toString('base64'):null,request:async()=>{network++;throw Error('not requested')}})
  assert.deepEqual(JSON.parse(decode(await r.read(key))),map)
  assert.equal(decode(await r.read(path)),'finite body')
  const bad=createResources(files,{packed:{[path]:invalid.toString('base64')},request:async()=>{network++;throw Error()}})
  await assert.rejects(bad.read(key),/单文件缺少资源/)
  await assert.rejects(bad.read(path),/校验失败/)
  assert.equal(network,0)
})
test('bundle / planning and runtime delivery count exactly the models referenced by active views',()=>{
  const d=compile(loadSources('workshop'),'workshop')
  const before=resources(d)
  d.models.spare={...Object.values(d.models)[0],path:'models/spare.glb.gz'}
  assert.ok(!activeModels(d).some(([key])=>key==='spare'))
  const skipped=resources(d)
  assert.equal(skipped.counts.modelTriangles,before.counts.modelTriangles)
  assert.equal(skipped.counts.assetBytes-skipped.counts.logicBytes,before.counts.assetBytes-before.counts.logicBytes)
  d.entities.push({id:'show.spare',name:'示例',p:[10,0,0],view:{kind:'node',asset:'spare',node:'part'}})
  assert.ok(activeModels(d).some(([key])=>key==='spare'))
  const shown=resources(d)
  assert.equal(shown.counts.assetBytes-shown.counts.logicBytes,
    skipped.counts.assetBytes-skipped.counts.logicBytes+d.models.spare.bytes)
})
