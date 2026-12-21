// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {Soccer} from '../src/online/soccer'
import {RATE,type CourtInput,type RoomActor,type Say} from '../src/online/types'
import pack from '../content/packs/campus.football.json' with {type:'json'}
import {localPoint,type Field} from '../src/content/pitch'
import {plane} from '../src/kernel/math'

const field=pack.entities.find(e=>e.pitch) as unknown as Field
const input=(key?:CourtInput['key'],x=0,z=0,power=.65):CourtInput=>({op:'play',x,z,power,fast:true,key})
function start(together=false,count=2){
  const log:Parameters<Say>[]=[]
  const humans=Array.from({length:count},(_,i):RoomActor=>({id:'p'+i,name:i?'阿乙':'阿甲',p:[8,1,2],yaw:.5,speed:1,mode:'foot'}))
  const s=new Soccer(humans,together,(...e)=>log.push(e))
  return {s,log,humans}
}
function advance(s:Soccer,n:number){for(let i=0;i<n;i++)s.step()}
function until(s:Soccer,test:()=>boolean,limit=RATE*4){
  for(let i=0;i<limit&&!test();i++)s.step()
  assert.ok(test(),s.game.hint)
}

test('六一 · 同队和对阵各补齐五人，沿用真实场地、名单、球门朝向，主角存档不随开球移动',()=>{
  for(const [team,num] of [[false,2],[true,2],[false,1]] as const){
    const {s,humans}=start(team,num)
    assert.deepEqual(s.game.players,humans.map(h=>h.id))
    assert.equal(s.actors.length,10)
    assert.equal(new Set(s.actors.map(a=>a.id)).size,10)
    assert.equal(s.actors.filter(a=>a.team===1).length,5)
    assert.equal(s.actors.filter(a=>a.bot).length,10-num)
    if(num===2)assert.equal(s.actors[1].team,team?0:1)
    assert.deepEqual(humans[0].p,[8,1,2])
    assert.equal(humans[0].mode,'foot')
    assert.equal(s.game.owner,humans[0].id)
    assert.ok(plane(s.game.ball,field.p)<.001)
    for(const a of s.actors){
      const p=localPoint(field,a.p)
      assert.ok(a.team===0?p[2]>0:p[2]<0)
      assert.ok(a.team===0?Math.cos(a.yaw)>.99:Math.cos(a.yaw)<-.99)
      if(a.bot)assert.ok(pack.entities.some(e=>e.id===a.id&&e.name===a.name))
    }
  }
})

test('六一 · 单次移动指令超时减速，不接受冒充队友或非有限坐标',()=>{
  const {s}=start()
  advance(s,RATE)
  const p=s.actors[0].p
  s.play('unknown',input('primary'))
  s.play('liuyi.team.pan',input('power'))
  s.play('p0',input('power',NaN,Infinity))
  assert.equal(s.game.hits,0)
  s.play('p0',input(undefined,0,-1))
  advance(s,18)
  assert.ok(s.actors[0].p[2]<p[2]-.8)
  advance(s,30)
  assert.equal(s.actors[0].speed,0)
  assert.ok(plane(s.actors[0].p,p)<3)
})

test('六一 · 同队方向短传落到真人脚下，抢先按键不能在空中二次出球',()=>{
  const {s,log}=start(true)
  advance(s,51)
  s.play('p0',input('primary',1,0))
  assert.equal(s.game.owner,undefined)
  assert.ok(s.game.velocity[0]>5)
  s.play('p0',input('power'))
  s.play('p1',input('power'))
  assert.equal(s.game.hits,1)
  until(s,()=>s.game.owner==='p1')
  assert.ok(log.some(([kind,what])=>kind==='kick'&&what==='传球'))
})

test('六一 · NPC 接应短传并响应两米外真人的要球，来回都要有飞行时间',()=>{
  const {s,log}=start()
  advance(s,51)
  s.play('p0',input('primary'))
  advance(s,30)
  s.play('p0',input('primary'))
  until(s,()=>!!s.game.owner?.startsWith('liuyi.team.'))
  until(s,()=>s.game.hits===2)
  assert.equal(s.game.owner,undefined)
  until(s,()=>s.game.owner==='p0')
  assert.ok(log.some(([kind,,,who])=>kind==='line'&&who==='p0'))
  assert.ok(log.some(([kind,,,who])=>kind==='kick'&&who?.startsWith('liuyi.team.')))
})

test('六一 · 直塞和高传采用不同轨迹，射门可以被门将扑出',()=>{
  const heights:number[]=[]
  for(const key of ['through','short','power'] as const){
    const {s,log}=start()
    advance(s,51)
    s.play('p0',key==='power'?input(key,1,-1,.84):input(key))
    advance(s,18)
    heights.push(s.game.ball[1])
    if(key==='power'){
      until(s,()=>log.some(([,what])=>what==='扑救'))
      assert.deepEqual(s.game.score,[0,0])
    }
  }
  assert.ok(heights[1]>heights[0]+.5)
})

test('六一 · 抢断要实际贴近皮球，防守方可在触球前启动动作',()=>{
  const {s,log}=start()
  advance(s,45)
  s.play('p1',input('power'))
  assert.equal(s.game.owner,'p0')
  s.play('p0',input(undefined,0,-.17))
  for(let i=0;i<90&&s.game.owner==='p0';i++){
    if(i%4===0)s.play('p1',input(i===60?'power':undefined,0,1))
    s.step()
  }
  assert.equal(s.game.owner,'p1')
  assert.ok(log.some(([,what])=>what==='抢断'))
})

test('六一 · 真人带球打远角，整球过线仅计一次，失球队中圈重开',()=>{
  const {s,log}=start()
  for(let i=0;i<=380;i++){
    s.step()
    if(i>=45&&i%5===0&&i<380)s.play('p0',input(undefined,0,-1))
  }
  s.play('p0',input('power',1,-1,.84))
  until(s,()=>s.game.phase==='point')
  assert.deepEqual(s.game.score,[1,0])
  assert.equal(s.game.serve,1)
  assert.ok(localPoint(field,s.game.ball)[2]<-field.pitch.length/2)
  advance(s,2*RATE)
  assert.equal(s.game.phase,'ready')
  assert.equal(s.game.owner,'p1')
  assert.ok(plane(s.game.ball,field.p)<.001)
  advance(s,5*RATE)
  assert.equal(s.game.owner,'p1')
  assert.ok(plane(s.game.ball,field.p)<.001)
  assert.equal(log.filter(([k])=>k==='goal').length,1)
  assert.ok(log.some(([k,t])=>k==='whistle'&&t==='紫荆队开球'))
})

test('六一 · 开球后中路无人输入时后卫会主动上抢，跑完全局，终场冻结',()=>{
  const {s,log}=start(false,1)
  s.play('p0',input(undefined,0,-.2))
  until(s,()=>log.some(([,t])=>t==='抢断'),RATE*8)
  until(s,()=>s.game.phase==='over',RATE*240)
  assert.ok(s.game.time===0||s.game.score.some(n=>n===field.pitch.win))
  assert.ok(s.game.hits>3)
  assert.ok(log.some(([k,,,actor])=>k==='line'&&actor?.startsWith('liuyi.team.')))
  assert.ok(s.actors.every(a=>a.p.every(Number.isFinite)))
  const end=JSON.stringify([s.game,s.actors,log])
  s.play('p0',input('power'))
  advance(s,RATE)
  assert.equal(JSON.stringify([s.game,s.actors,log]),end)
})

test('六一 · 沿右路带球出界，判给对方边线球，发球后继续比赛',()=>{
  const {s,log}=start()
  advance(s,RATE)
  for(let i=0;i<6*RATE&&s.game.phase==='live';i++){
    if(i%5===0)s.play('p0',input(undefined,1,.4))
    s.step()
  }
  assert.ok(log.some(([k,t])=>k==='whistle'&&t==='紫荆队边线球'))
  assert.equal(s.game.serve,1)
  assert.equal(s.actors.find(a=>a.id===s.game.owner)?.team,1)
  assert.deepEqual(s.game.score,[0,0])
  until(s,()=>s.game.phase==='live')
})

test('六一 · 带球横穿对方边锋的跑道会被拦下，裁判不误判出界',()=>{
  const {s,log}=start()
  advance(s,RATE)
  for(let i=0;i<4*RATE&&s.game.owner==='p0';i++){
    if(i%5===0)s.play('p0',input(undefined,1,0))
    s.step()
  }
  assert.ok(log.some(([k,t,,actor])=>k==='kick'&&t==='抢断'&&actor?.startsWith('liuyi.team.')))
  assert.equal(s.game.phase,'live')
})

test('六一 · 一至六人按入场顺序填满两翼，门将和后卫留场，真人保留外观和独立输入',()=>{
  for(const together of [true,false])for(let n=1;n<=6;n++){
    const {humans}=start(together,n)
    humans.forEach((a,i)=>Object.assign(a,{hair:'hair'+i,dye:'#aabbcc',height:1.65+i*.02}))
    const s=new Soccer(humans,together,()=>{})
    const order=(together?[0,0,1,1,0,1]:[0,1,0,1,0,1]).slice(0,n)
    const real=s.actors.filter(a=>!a.bot)
    assert.deepEqual(s.game.players,humans.map(a=>a.id))
    assert.deepEqual(real.map(a=>a.team),order)
    assert.equal(new Set(s.actors.map(a=>a.id)).size,10)
    const slots=[0,0]
    for(const [i,a] of real.entries()){
      const x=localPoint(field,a.p)[0]
      const slot=slots[order[i]]++
      assert.ok(slot===0?Math.abs(x)<.001:slot===1?x>12:x< -12)
      for(const prop of ['hair','dye','height'] as const)assert.equal(a[prop],humans[i][prop])
      s.play(a.id,input(undefined,i%2===0?1:-1))
    }
    for(const team of [0,1]){
      assert.equal(s.actors.filter(a=>a.team===team).length,5)
      for(const e of pack.entities)if(e.footballer?.team===team&&['keeper','back'].includes(e.footballer.role))
        assert.ok(s.actors.some(a=>a.bot&&a.id===e.id))
    }
    advance(s,10)
    assert.ok(real.every(a=>a.speed>1))
  }
  for(const n of [0,7])assert.throws(()=>start(false,n),/一至六位/)
  const a=start().humans[0]
  assert.throws(()=>new Soccer([a,a],false,()=>{}))
})

test('六一 · 等待真人开球时保留倒计时，零输入、摇杆漂移和对方抢断均不能开球',()=>{
  for(const count of [1,2,6]){
    const {s,log}=start(false,count)
    for(let i=0;i<RATE*6;i++){
      if(i%5===0){
        s.play('p0',input(i%10?'call':undefined,.07,0))
        s.play('p1',input('power',0,1))
        s.play('p2',input(undefined,-1,-1))
      }
      s.step()
    }
    assert.equal(s.game.owner,'p0')
    assert.equal(s.game.time,field.pitch.seconds-5)
    assert.equal(s.game.hits,0)
    assert.equal(log.filter(e=>e[0]==='kick').length,0)
    assert.ok(plane(s.game.ball,field.p)<.001)
    assert.ok(s.actors.filter(a=>a.bot).every(a=>a.speed===0))
    assert.ok(s.actors.filter(a=>a.team===1).every(a=>plane(a.p,field.p)>=9.149))
    s.play('p0',input(undefined,1,0))
    advance(s,12)
    assert.ok(plane(s.game.ball,field.p)>.4)
    assert.ok(s.actors.some(a=>a.bot&&a.speed>.1))
  }
})

test('六一 · 六人可以直接开球，短传两翼，队友举手要球后可无方向回传',()=>{
  for(const together of [false,true]){
    const {s}=start(together,6)
    const wing=together?'p1':'p2'
    s.play('p0',input('primary',1))
    assert.equal(s.game.phase,'live')
    assert.equal(s.game.hits,1)
    until(s,()=>s.game.owner===wing)
    s.play('p4',input('primary'))
    s.play(wing,input('primary'))
    assert.equal(s.game.hits,2)
    assert.ok(s.game.velocity[0]<-10)
    until(s,()=>s.game.owner==='p4')
  }
})

test('六一 · 六人同时追球至终场，多人贴防、出界重排后不堆在同一落点',()=>{
  const {s,log}=start(false,6)
  const real=s.actors.filter(a=>!a.bot)
  let gap=Infinity
  for(let tick=0;tick<RATE*240&&s.game.phase!=='over';tick++){
    if(tick%6===0)for(const a of real){
      const dx=s.game.ball[0]-a.p[0],dz=s.game.ball[2]-a.p[2],d=Math.max(.01,Math.hypot(dx,dz))
      if(s.game.owner===a.id){
        const key=tick%120?undefined:tick%360?'power':'primary'
        s.play(a.id,input(key,Math.sin(tick*.02)*.37,a.team?1:-1))
      }else{
        const team=s.actors.find(b=>b.id===s.game.owner)?.team
        s.play(a.id,input(d<2&&team!==a.team?'power':undefined,dx/d,dz/d))
      }
    }
    s.step()
    for(let i=0;i<s.actors.length;i++)for(let j=i+1;j<s.actors.length;j++)
      gap=Math.min(gap,plane(s.actors[i].p,s.actors[j].p))
  }
  assert.equal(s.game.phase,'over')
  assert.ok(log.some(([,t])=>t==='抢断'))
  assert.ok(log.some(([,t])=>t.endsWith('边线球')))
  assert.ok(gap>.48,'最近两位球员相距 '+gap+' 米')
})

test('六一 · 开球人离场由同位置替补开球，连续换人后阵型和剩余真人顺序不变',()=>{
  for(const together of [true,false])for(const delay of [0,2*RATE]){
    const {s,log}=start(together,6)
    advance(s,delay)
    const order=s.actors.map(a=>a.team)
    const here=s.actors.map(a=>a.p)
    assert.equal(s.substitute('unknown'),false)
    assert.equal(s.substitute('liuyi.team.pan'),false)
    for(const i of [4,1,3,5,0]){
      const id='p'+i
      assert.equal(s.substitute(id),true)
      assert.equal(s.substitute(id),false)
      assert.equal(s.substitute(s.actors[i].id),false)
      assert.ok(s.actors[i].bot)
      assert.equal(s.actors.some(a=>a.id===id),false)
      assert.equal(s.game.players.includes(id),false)
      assert.equal(new Set(s.actors.map(a=>a.id)).size,10)
      assert.deepEqual(s.actors.map(a=>a.p),here)
      assert.deepEqual(s.actors.map(a=>a.team),order)
    }
    assert.deepEqual(s.game.players,['p2'])
    assert.equal(s.substitute('p2'),false)
    assert.equal(s.game.owner,s.actors[0].id)
    assert.equal(log.filter(([k,t])=>k==='line'&&t.includes('换人')).length,5)
    assert.equal(log.filter(([k])=>k==='whistle').length,1)
    until(s,()=>s.game.hits>0,RATE*6)
  }
})

test('六一 · 带球换人不改变球和身体的运动，退场玩家残留输入及冒用替补输入无效',()=>{
  const run=(spam:boolean)=>{
    const {s,log}=start(false,4)
    for(let k=0;k<70;k++){
      if(k%5===0)s.play('p0',input(undefined,.25,-1))
      s.step()
    }
    const old=s.actors[0],before=structuredClone(s.game)
    assert.ok(old.speed>5)
    assert.ok(s.substitute('p0'))
    const sub=s.actors[0]
    assert.ok(sub.bot)
    assert.deepEqual([sub.p,sub.speed,sub.yaw],[old.p,old.speed,old.yaw])
    assert.deepEqual(s.game,{...before,owner:sub.id,players:['p1','p2','p3'],hint:sub.name+' 控球'})
    for(let tick=0;tick<3*RATE;tick++){
      if(spam)for(const id of ['p0',sub.id])s.play(id,input('power',-1,1))
      s.step()
    }
    return [s.game,s.actors,log]
  }
  assert.deepEqual(run(true),run(false))
})

test('六一 · 传球途中换掉接球人，替补接到原来的球，按真人要球回做直塞',()=>{
  const {s,log}=start(false,6)
  s.play('p0',input('through',1))
  // Lead the winger into the passing lane before transferring control.
  for(let tick=0;tick<22;tick++){
    if(tick%4===0)s.play('p2',input(undefined,0,-1))
    s.step()
  }
  assert.equal(s.game.receiver,'p2')
  const {ball,velocity}=s.game
  assert.ok(s.substitute('p2'))
  assert.equal(s.game.receiver,'liuyi.team.yue')
  assert.deepEqual([s.game.ball,s.game.velocity],[ball,velocity])
  assert.equal(s.game.hits,1)
  s.play('p0',input('through'))
  until(s,()=>s.game.owner==='liuyi.team.yue',RATE)
  until(s,()=>s.game.receiver==='p0',RATE)
  assert.ok(log.some(([k,text,,who])=>k==='kick'&&text==='直塞'&&who==='liuyi.team.yue'))
  for(let i=0;i<2*RATE&&s.game.owner!=='p0';i++){
    if(i%5===0)s.play('p0',input(undefined,0,-1))
    s.step()
  }
  assert.equal(s.game.owner,'p0')
  assert.equal(s.game.receiver,undefined)
  assert.equal(s.game.hits,2)
})

test('六一 · 门将收下回传再交还给要球队友，后卫给两次传球让路',()=>{
  const {s}=start(false,6)
  for(let tick=0;tick<300;tick++){
    if(tick%5===0)s.play('p0',input(undefined,0,1))
    s.step()
  }
  s.play('p0',input('primary',-.4,1))
  assert.equal(s.game.receiver,'liuyi.team.pan')
  advance(s,45)
  s.play('p0',input('call'))
  until(s,()=>s.game.owner==='liuyi.team.pan')
  until(s,()=>s.game.receiver==='p0')
  until(s,()=>s.game.owner==='p0')
  assert.equal(s.game.hits,2)
})

test('六一 · 同队重复要球只保留最新一次，离场请求不会转给替补',()=>{
  for(const leave of [false,true]){
    const {s,log}=start(false,6)
    advance(s,RATE)
    for(const id of ['p2','p4'])for(let i=0;i<500;i++)s.play(id,input('call'))
    assert.equal(log.filter(([k])=>k==='line').length,1)
    if(leave)assert.ok(s.substitute('p4'))
    s.play('p0',input('primary'))
    assert.equal(s.game.receiver,leave?'p2':'p4')
    assert.equal(s.game.hits,1)
  }
})

test('六一 · 射门后离场仍计算原球路，失球队在庆祝期间换前锋后自动重开',()=>{
  const {s,log}=start(false,3)
  for(let i=0;i<=380;i++){
    s.step()
    if(i>=45&&i%5===0&&i<380)s.play('p0',input(undefined,0,-1))
  }
  s.play('p0',input('power',1,-1,.84))
  assert.ok(s.substitute('p0'))
  until(s,()=>s.game.phase==='point')
  assert.ok(s.substitute('p1'))
  const time=s.game.time
  advance(s,2*RATE)
  assert.equal(s.game.owner,'liuyi.team.qi')
  assert.equal(s.game.serve,1)
  assert.deepEqual(s.game.score,[1,0])
  assert.equal(s.game.time,time)
  assert.equal(log.filter(([k])=>k==='goal').length,1)
  until(s,()=>s.game.hits>1,RATE*6)
})
