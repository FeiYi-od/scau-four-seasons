// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Quaternion,Vector3} from 'three'
import {steps} from '../scripts/atelier/sources'
import {joints} from '../src/systems/clips'
import {locomotionPlayer,locomotions,stepLibrary,stepOptions,matchStepPhase,motionCatalogue} from '../src/systems/clips/locomotion'
import {createAvatar} from '../src/view/avatar'
import {anatomy} from '../src/view/avatar/identity'

const data=gunzipSync(readFileSync('public/models/player.bin.gz'))
function actor(){
  const body=createAvatar(Uint8Array.from(data).buffer)
  const motion=locomotionPlayer(steps,body.rig,anatomy)
  return {rig:body.rig,motion,dispose:body.dispose}
}
test('atelier motion / validated source, credit, correct available takes',()=>{
  const index=steps.map(s=>[s.id,...locomotions.filter(s.supports)])
  assert.deepEqual(index,[['hold','walk','run','pivot'],['ual','walk','run','crouch','pivot'],['style','walk','run','crouch']])
  for(const set of steps)for(const t of Object.values(set.entries)){
    assert.match(t.source.license,/^CC(0-1\.0|-BY-4\.0)$/)
    assert.ok(t.source.credit&&t.source.url.startsWith('https://'))
  }
  const row={id:'new',label:'test',clips:steps[0].entries}
  assert.throws(()=>stepLibrary([row,row]))
  assert.throws(()=>stepLibrary([{...row,clips:{turnR:row.clips.turnR}}]))
  assert.throws(()=>stepLibrary([{...row,clips:{walk:{}}}]))
})
test('atelier motion / subframe ground, knee direction, planted slide and flight',()=>{
  const {motion,rig,dispose}=actor()
  const original=JSON.stringify(steps)
  try{
    for(const set of steps)for(const key of locomotions.filter(set.supports)){
      const slips:number[]=[]
      let airborne=0,last:Vector3[]=[],bits=0
      for(let i=0;i<=480;i++){
        const s=motion.sample(set.id,key,i/480,4)
        const rot=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),s.yaw)
        for(const name of joints)assert(Math.abs(rig[name].quaternion.length()-1)<1e-5)
        const points=['L','R'].flatMap(side=>{
          const foot=side==='L'?rig.footL:rig.footR
          const shin=side==='L'?rig.shinL:rig.shinR
          const thigh=side==='L'?rig.thighL:rig.thighR
          assert(Math.abs(thigh.position.distanceTo(shin.position)-anatomy.thigh)<1e-6)
          assert(Math.abs(shin.position.distanceTo(foot.position)-anatomy.shin)<1e-6)
          return [.054,-.216].map(z=>new Vector3(0,-anatomy.ankle,z)
            .applyQuaternion(foot.quaternion).add(foot.position).applyQuaternion(rot)
            .add(new Vector3(s.x,0,s.z)))
        })
        const floor=Math.min(...points.map(p=>p.y))
        assert(floor>.0029,set.id+' '+key+' floor '+floor)
        if(key!=='run')assert(floor<.0031)
        if(floor>.015)airborne++
        for(let j=0;j<4;j++)if(bits&s.contact&(1<<j)){
          const p=points[j],q=last[j]
          if(Math.abs(p.y-q.y)<.5/120)
            slips.push(Math.hypot((p.x-q.x)*120,(p.z-q.z)*120-s.speed))
        }
        last=points;bits=s.contact
      }
      if(key==='run')assert(airborne>0)
      assert(slips.length>45)
      const median=slips.sort((a,b)=>a-b)[slips.length>>1]
      assert(median<(key==='walk'?.025:.11),set.id+' '+key+' '+median)
    }
    assert.equal(JSON.stringify(steps),original)
  }finally{dispose()}
})
test('atelier motion / both turn orders, root continuity and arbitrary seek',()=>{
  const {motion,rig,dispose}=actor()
  try{
    for(const {id} of steps.filter(p=>p.supports('pivot')))for(const side of [-1,1] as const){
      const sample=(phase:number)=>{
        const s=motion.sample(id,'pivot',phase,4,side)
        const q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),s.yaw)
        return joints.map(k=>rig[k].position.clone().applyQuaternion(q).add(new Vector3(s.x,0,s.z)))
      }
      for(const end of [.5,1]){
        const start=sample(end-1e-7),next=sample(end)
        for(const [i,p] of start.entries())assert(p.distanceTo(next[i])<.0001,id+' '+joints[i])
      }
      const a=sample(.325)
      sample(.912)
      const b=sample(.325)
      a.forEach((p,i)=>assert(p.distanceTo(b[i])<1e-8))
    }
    assert.throws(()=>motion.sample('hold','crouch',0,4))
    assert.throws(()=>motion.sample('style','pivot',0,4))
    assert.throws(()=>motion.sample('hold','walk',NaN,4))
    motion.sample('hold','walk',.12,4)
    const prev=rig.thorax.quaternion.clone()
    motion.beginBlend()
    motion.sample('ual','crouch',.63,4,-1,0)
    assert(prev.angleTo(rig.thorax.quaternion)<1e-6)
  }finally{dispose()}
})

test('atelier motion / stable crouch bindings, independent catalogue and phase continuity',()=>{
  const [shallow,deep]=stepOptions(steps,'crouch')
  const rows=motionCatalogue(steps).filter(row=>row.key==='crouch')
  assert.deepEqual(rows.map(r=>[r.action,r.source]),[['crouch.shallow','style'],['crouch.deep','ual']])
  const a=shallow.entries.crouch!,b=deep.entries.crouch!
  rows[0].assets[0].credit=''
  assert.ok(a.source.credit)
  const row={id:'vendor',label:'Custom',stance:'deep' as const,clips:{crouch:b}}
  assert.throws(()=>stepLibrary([row,{...row,id:'other'}]),/档位/)
  assert.throws(()=>stepLibrary([{...row,stance:undefined}]),/档位/)
  assert.equal(motionCatalogue(stepLibrary([row]))[0].action,'crouch.deep')
  for(const [from,to] of [[a,b],[b,a]]){
    const cycles=(clip:typeof a)=>Math.round(4/clip.duration)
    for(let frame=0;frame<240;frame++){
      const t=frame/240
      const phase=matchStepPhase(from,to,t,4)
      assert.ok(phase>=0&&phase<1)
      const difference=t*cycles(from)-phase*cycles(to)
      assert.ok(Math.abs(difference-Math.round(difference))<1e-8)
    }
  }
})
