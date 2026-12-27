// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {campusMotionFiles,motionBytes} from '../src/web'
import {foleyPCM} from '../src/foley'
import {SoundLibrary} from '../../src/app/audio/library'
import type {AudioPack} from '../../src/content/audioBank'
import {gameAudio} from '../../scripts/audio/pack'
import {gunzipSync} from 'node:zlib'

const boot=['joints.wasm','motions.bin','apron.json','clearance.json.gz','fleet/index.json','car.glb']
const names=[...boot,'fleet/blue.glb','sources']
const paths=Object.fromEntries(names.map(k=>[k,'motion/'+k]))
test('The movement pack joins the loading meter once and releases each first-use buffer',async()=>{
  const reads:string[]=[]
  const read=async(path:string)=>{reads.push(path);return new ArrayBuffer(1)}
  const start=campusMotionFiles(paths,read,false)
  assert.deepEqual(start.paths,boot.map(k=>paths[k]))
  await start.prepare()
  assert.deepEqual(reads,start.paths)
  const warmed=await motionBytes('car.glb')
  assert.equal(reads.length,boot.length)
  await motionBytes('fleet/blue.glb')
  assert.equal(reads.at(-1),paths['fleet/blue.glb'])
  assert.notEqual(await motionBytes('car.glb'),warmed)
  await assert.rejects(motionBytes('toString'),/未登记/)
  assert(!reads.includes(paths.sources))
  assert.throws(()=>campusMotionFiles({},read,false),/未登记/)
  assert(!campusMotionFiles(paths,read,true).paths.includes(paths['car.glb']))
})

test('Motion and campus share all recorded takes, including a first input during loading',async()=>{
  const library=new SoundLibrary(),{banks}=gameAudio()
  let calls=0
  const ready=library.prepare({motion:'motion',field:'field',water:'water'},async key=>{
    calls++
    const bytes=banks.get(key as AudioPack)
    assert(bytes)
    return Uint8Array.from(gunzipSync(bytes)).buffer
  })
  const first=await library.recorded('pavement-0')
  assert(first)
  assert.deepEqual((await ready).failed,[])
  for(const name of foleyPCM)assert.equal((await library.recorded(name))?.id,name)
  assert.equal(await library.recorded('absent-0'),undefined)
  assert.equal(calls,3)
})
