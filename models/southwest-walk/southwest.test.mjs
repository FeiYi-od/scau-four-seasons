// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {loadBlueWhale} from './blueWhale.mjs'
import {planAssets,planPath} from './planAssets.mjs'
import {siteGzip} from '../../engine/scripts/siteGzip.mjs'
import {createHash} from 'node:crypto'
import {planWidth} from './campusPlan.mjs'
import {freeToUse} from './index.mjs'
import {motion,gateX,gateZ,clearance,halfGap} from './gate.mjs'
import {pavement,onPaving,width,outer} from './footway.mjs'
import {parkingHeight} from './courtyard.mjs'

test('a standard campus build never requests uninstalled parking assets',async()=>{
  let reads=0
  const loaded=await loadBlueWhale(null,null,{'models/player.bin.gz':{}},()=>{reads++})
  assert.equal(loaded,undefined)
  assert.equal(reads,0)
})
test('the printed map respects the mobile and software texture budget',()=>{
  const view={renderer:{capabilities:{maxTextureSize:8192}}}
  assert.equal(planWidth(view,false),4096)
  assert.equal(planWidth(view,true),8192)
  for(const flag of ['compact','fast','software'])assert.equal(planWidth({...view,[flag]:true},true),2048)
  view.renderer.capabilities.maxTextureSize=1024
  assert.equal(planWidth(view,true),1024)
})
test('the web sign path carries the packed content fingerprint before .gz',()=>{
  const raw=Buffer.from(JSON.stringify(planAssets()))
  const packed=siteGzip(raw,{level:9})
  const hash=createHash('sha256').update(packed).digest('hex')
  assert.match(planPath(hash),/^campus\/southwest-plan\.json\.[a-f0-9]{12}\.gz$/)
  assert.equal(planPath(hash).split('.').at(-2),hash.slice(0,12))
})
test('the gate leaves the primary action to passengers, items, vehicles and conversations',()=>{
  const no=()=>undefined, actor={}
  const host={actor,state:{},parcelPrompt:no,focus:no,panelFocus:no,seatChoice:no,hailable:no,
    rhythm:{focus:no},society:{errands:{target:no,greeting:no},touch:no}}
  assert(freeToUse(host,no))
  for(const name of ['riding','seated','held','loading','righting','transition','device','stumble'])
    assert(!freeToUse({...host,actor:{[name]:true}},no),name)
  for(const name of ['focus','panelFocus','seatChoice','parcelPrompt','hailable'])
    assert(!freeToUse({...host,[name]:()=>true},no),name)
  assert(!freeToUse({...host,movement:{handsBusy:()=>true}},no))
  assert(!freeToUse({...host,state:{social:{reply:{}}}},no))
  assert(!freeToUse(host,()=>true))
})
test('all 11 printed index columns have unique, separated keys',()=>{
  const keys=planAssets().rows
  assert.equal(keys.length,164)
  assert.equal(new Set(keys.map(p=>p.title)).size,164)
  assert.ok(keys.some(p=>p.title==='西南门'))
  assert.ok(keys.some(p=>p.title==='乙组膳堂'))
  keys.forEach(({a,b},i)=>{
    assert.ok(a>=448&&a<=2010&&b>130&&b<742)
    for(const q of keys.slice(i+1))assert.ok(Math.hypot(q.a-a,q.b-b)>=14.2)
  })
})
test('parking stall, landing and wheel channel exclude grass while the verge remains live',()=>{
  for(const [x,z] of [[-538.6,331.2],[-539.6,344.9],[-537.37,347.85],[-534.25,348.73]]){
    assert.ok(onPaving(x,z,.182))
  }
  assert.ok(!onPaving(-536.3,333,.182))
})
function advance(door,ticks,people=[]){
  for(let i=0;i<ticks;i++)door.step(1/90,people)
  return door.state()
}
test('both leaves meet in the middle, then swing into the courtyard',()=>{
  const door=motion()
  assert.equal(door.state().fraction,0)
  for(let side of [-1,1])assert.ok(clearance(side,0,gateX,gateZ)<.02)
  door.toggle()
  assert.ok(advance(door,84).angle>.76)
  const {angle,fraction}=advance(door,84)
  assert.equal(fraction,1)
  for(let side of [-1,1]){
    assert.ok(clearance(side,angle,gateX,gateZ+1)>halfGap-.1)
    assert.ok(clearance(side,angle,gateX-side*halfGap,gateZ+1)<.05)
  }
  door.toggle()
  assert.equal(advance(door,180).fraction,0)
})
test('leave the opening clear when a pedestrian is in the closing sweep',()=>{
  for(const side of [-1,1]){
    const door=motion()
    door.toggle()
    advance(door,200)
    door.toggle()
    const person=[gateX+side*.75,gateZ+.75,.37]
    const held=advance(door,200,[person])
    assert.ok(held.waiting&&held.fraction>0)
    assert.ok(clearance(side,held.angle,person[0],person[1])>.46)
    assert.equal(advance(door,180).fraction,0)
  }
})
test('a second press reverses motion without snapping',()=>{
  const door=motion()
  door.toggle()
  const before=advance(door,50)
  door.toggle()
  assert.equal(door.state().angle,before.angle)
  assert.ok(advance(door,1).angle<before.angle)
  assert.equal(advance(door,55).angle,0)
})
test('grass exclusion follows actual bends of the south gate paving',()=>{
  for(let z=402.6;z<494.4;z+=.14){
    const x=pavement(z,width(z))[0],end=pavement(z,outer(z))[0]
    assert.ok(onPaving((x+end)/2,z,.182))
    assert.ok(!onPaving(x-.22,z,.182))
    assert.ok(!onPaving(end+.22,z,.182))
  }
})
test('the push channel is continuous and the steps descend to the east',()=>{
  const ground=x=>-.22*(x+539.8)
  let last=parkingHeight(ground,-537.38,347.85)
  for(let j=0;j<6;j++){
    const height=parkingHeight(ground,-537.38+(j+.5)*.58,347.85)
    assert.ok(last>height&&last-height<.24)
    const slope=parkingHeight(ground,-537.38+(j+.5)*.58,348.85)
    assert.ok(slope>height&&slope<last)
    last=height
  }
  assert.equal(parkingHeight(ground,-530,347.85),undefined)
})
