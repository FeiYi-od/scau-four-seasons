// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {LandingPages} from '../src/view/landingPages'
import {FlightClock,FlightPath} from '../src/view/flightPath'

test('landing / ready pages transfer once, with bounded reads and no exposure of half a destination',async()=>{
  const starts:string[]=[]
  let peak=0,active=0
  const pages=new LandingPages(['a','b','a','c','d','e','f'],async id=>{
    starts.push(id)
    peak=Math.max(peak,++active)
    await Promise.resolve()
    active--
    return Uint8Array.of(id.charCodeAt(0)).buffer
  })
  assert.equal(pages.state,'loading')
  assert.equal(pages.take('a'),undefined)
  await pages.settled
  assert.equal(pages.state,'ready')
  assert.equal(peak,4)
  assert.deepEqual(starts,['a','b','c','d','e','f'])
  assert.deepEqual(new Uint8Array(pages.take('a')!),Uint8Array.of(97))
  assert.equal(pages.take('a'),undefined)
  pages.release()
  assert.equal(pages.take('b'),undefined)
})

test('landing / failed, late and superseded downloads never leak pages into another trip',async()=>{
  let now=0,finish!:()=>void,abort!:AbortSignal
  const old=new LandingPages(['floor'],async(_,signal)=>{
    abort=signal
    await new Promise<void>(resolve=>{finish=resolve})
    return new ArrayBuffer(100)
  },()=>now)
  now=2600
  assert.equal(old.state,'loading')
  now=12000
  assert.equal(old.state,'failed')
  assert.ok(abort.aborted)
  const fresh=new LandingPages(['floor'],async()=>new ArrayBuffer(12))
  finish()
  await Promise.all([old.settled,fresh.settled])
  assert.equal(old.take('floor'),undefined)
  assert.equal(fresh.take('floor')?.byteLength,12)
  const broken=new LandingPages(['ok','404'],async id=>{
    if(id==='404')throw Error('offline')
    return new ArrayBuffer(32)
  })
  await broken.settled
  assert.equal(broken.state,'failed')
  assert.equal(broken.take('ok'),undefined)
})

test('landing / crossing, waiting and skipping never issue travel before the floor arrives',()=>{
  for(const skip of [false,true]){
    const t=new FlightClock(new FlightPath({p:[-1121,-3,-413],yaw:0,pitch:0},{p:[814,-11,-286],yaw:1,pitch:0},1.6))
    t.skip=skip
    for(let i=0;i<480;i++){
      const s=t.advance(1/60,false,false)
      assert.ok(!s.submit&&!s.end)
    }
    assert.equal(t.phase,'wait')
    assert.equal(t.advance(1/60,false,true).submit,true)
    for(let i=0;i<120;i++)assert.equal(t.advance(1/60,true,true).submit,false)
    assert.equal(t.advance(1/60,true,true).end,true)
  }
})
