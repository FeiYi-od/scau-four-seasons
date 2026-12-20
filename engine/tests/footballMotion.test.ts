// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3} from 'three'
import {axes} from '../src/content/pitch'
import {fieldLens,fieldPan} from '../src/view/fieldLens'
import {stepBall,strikePose,windUp} from '../src/view/strikePose'
import {startRun} from '../src/systems/football/setPieces'
import {intercept} from '../src/systems/football/tactics'
import type {Footballer} from '../src/systems/football/state'
import type {Vec} from '../src/content/schema'

const runner:Footballer={id:'player',team:0,role:'forward',p:[0,0,0],yaw:0,v:[0,0,0]}
test('a rotated pitch preserves instep, a grounded plant and follow-through on either side',()=>{
  for(const side of [-1,1])for(const yaw of [0,1.2,-3.02]){
    const ball:Vec=[.14*side,.11,-1.35]
    const run=startRun(runner,ball,{kind:'shot',v:[0,5,-20]},42)
    const k=windUp(run,ball,run.target,yaw)
    const offset=axes([ball[0]-run.target[0],.11,ball[2]-run.target[2]],yaw)
    const pose=strikePose(k,k.at,yaw)!
    assert.equal(pose.right,side)
    assert.equal(strikePose(undefined,k.at-30,yaw,.75,axes(ball,yaw))!.right,side)
    assert(Math.abs(pose.contact[2]+.61)<.02)
    const boot=(tick:number,foot:number)=>{
      const pos=new Vector3(.1*foot,.26,.15)
      stepBall(strikePose(k,tick,yaw)!,foot,pos,.1,0,0)
      return pos
    }
    assert(boot(k.at-10,side).z>0,'backswing')
    assert(boot(k.at+11,side).z<boot(k.at,side).z-.18,'strike travels forward')
    assert(boot(k.at,side).x*side>0,'do not cross through the planted ankle')
    const toe=boot(k.at,side).add(new Vector3(0,0,-.19))
    const target=new Vector3(...axes(offset,-yaw))
    assert(toe.distanceTo(target)<.125,'boot touches the near hemisphere')
    for(let i=-6;i<=10;i++)assert(Math.abs(boot(k.at+i,-side).y-.1)<.002,'plant stays on turf')
    assert.equal(strikePose(k,k.at+60,yaw),undefined)
  }
})

test('a deflected high ball leads the receiver to the descending ball, with a fresh prediction after a rebound',()=>{
  const p:Vec=[0,3,0]
  const up=intercept(runner,{p,v:[4,7,0]},7)
  const down=intercept(runner,{p,v:[4,-7,0]},7)
  assert(up[0]>5&&down[0]<1.5,'a rising ball has longer to run')
  assert(intercept(runner,{p,v:[-4,7,0]},7)[0]<-5,'deflection reverses the chase')
  assert.deepEqual(intercept(runner,{p:[0,.11,0],v:[0,0,0]},7),[0,.11,0])
})

test('match lens widens for lateral passes, reserves more space on portrait and leaves eye-level untouched',()=>{
  const frame=(x:number,z:number,a:number,d=6)=>fieldLens(x,z,0,0,a,d)
  assert(frame(12,-2,.46).pull>frame(12,-2,1.8).pull)
  assert(frame(0,-9,1.8).pull>frame(0,9,1.8).pull)
  assert.equal(frame(-12,0,.46).side,-frame(12,0,.46).side)
  assert.deepEqual(frame(8,4,1,1.5),{side:0,depth:0,pull:0})
  assert(frame(190,-400,.46).pull<17)
})

test('long diagonals keep the runner in portrait even during rotation from landscape',()=>{
  for(const aspect of [360/900,393/852,430/932]){
    for(const side of [-1,1]){
      const frame=fieldLens(32*side,34,5*side,5,aspect,5.25)
      // A rotated screen can have a landscape boom during the first frames.
      for(const [arm,lead] of [[16,5.5],[(5.25+2.82+frame.pull)*1.13,frame.depth+.41]]){
        const pan=fieldPan(frame.side,arm,lead,aspect,1)
        assert.equal(Math.sign(pan),side)
        const halfWidth=(arm-lead)*Math.tan(75.5*Math.PI/360)*aspect
        assert(Math.abs(pan)+1<halfWidth*.91)
      }
    }
  }
  assert.equal(fieldPan(9.12,16,5.5,16/9,1),9.12)
  assert.equal(fieldPan(.22,8,1,393/852,1),.22)
  assert.equal(fieldLens(0,11,0,0,393/852,5.25).side,0)
})
