// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {HZ,type Cmd} from '../src/kernel/protocol'
import {arenaScores} from '../src/view/arenaBoard'

await ready()
const campus=compile(loadSources(),'campus')
function run(w:World,cmd:Cmd,frames=1){
  const rejection=w.run(cmd,'agent').find(e=>e.type==='command.rejected')
  assert.equal(rejection,undefined,JSON.stringify({cmd,rejection}))
  w.advance(frames-1)
}

test('arena board / real hoop totals, activity clock, final shot and timeline replacement',()=>{
  const w=new World(campus),read=arenaScores(w)
  try{
    run(w,{type:'travel',id:'arena.point.court'},8)
    run(w,{type:'time',hour:23.999})
    assert.deepEqual(read(),{mode:'clock',left:0,right:0,main:'00:00',caption:'校园时间'})
    run(w,{type:'time',hour:16.4})
    run(w,{type:'action',id:'sport.sprint'})
    const saved=w.save()
    for(let i=0;i<5;i++){
      w.advance(46)
      const start=read()
      assert.equal(start.mode,'countdown')
      assert.equal(start.left,i)
      assert.equal(start.right,5)
      if(!i)assert.equal(start.main,'01:00')
      run(w,{type:'throw',charge:w.shot(.6,true)!.sweet},220)
      assert.equal(read().left,i+1)
    }
    assert.equal(read().mode,'completed')
    assert.equal(w.state.challenge,null)
    const ended=w.save()
    w.advance(HZ*3)
    assert.deepEqual(read(),{mode:'clock',left:0,right:5,main:'16:24',caption:'校园时间'})
    run(w,{type:'action',id:'sport.practice'},HZ*3+1)
    assert.deepEqual(read(),{mode:'practice',left:0,right:5,main:'00:03',caption:'练习用时'})
    w.load(saved)
    assert.equal(read().left,0)
    w.advance(59*HZ)
    assert.equal(read().main,'00:01')
    w.advance(HZ)
    assert.equal(read().mode,'expired')
    assert.equal(read().main,'00:00')
    w.load(ended)
    const restored=w.save()
    assert.equal(read().mode,'clock')
    assert.equal(read().right,5)
    assert.deepEqual(w.save(),restored)
  }finally{w.dispose()}
})

test('arena board / service changes, strokes, rallies and winner follow one real singles match',()=>{
  const w=new World(campus),read=arenaScores(w)
  try{
    run(w,{type:'badminton',op:'start',id:'arena.point.court'})
    assert.deepEqual(read(),{mode:'badminton',left:0,right:0,main:'第 1 回合',caption:'我方发球',server:'player'})
    run(w,{type:'swing',shot:'clear',aim:1})
    for(let i=0;i<350&&w.state.badminton!.rally<2;i++)w.step()
    assert.equal(read().caption,'我方发球 · 2 拍')
    assert.equal(read().main,'第 1 回合')
    for(let i=0;i<300&&w.state.badminton!.phase!=='point';i++)w.step()
    assert.deepEqual(read(),{mode:'badminton',left:0,right:1,main:'第 1 回合',caption:'下轮对方发球',server:'opponent'})
    w.advance(Math.round(HZ*1.42))
    assert.equal(read().main,'第 2 回合')
    assert.equal(read().caption,'对方发球')
    w.advance(1700)
    assert.equal(read().right,5)
    assert.equal(read().server,undefined)
    assert.equal(read().caption,'对方获胜')
    run(w,{type:'badminton',op:'end'})
    assert.equal(read().mode,'clock')
  }finally{w.dispose()}
})
