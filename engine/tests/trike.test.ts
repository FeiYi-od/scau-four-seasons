// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Quaternion,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {measureTrikeTyres} from '../src/adapters/tyres'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {Physics,ready} from '../src/kernel/physics'
import {DT,G,type TravelState,type Vehicle} from '../src/kernel/protocol'
import {cabinWheels,rollCorners,steeringTurn} from '../src/systems/cabin'
import {forkAxle,forkPoint,rollingArc,toVehicle} from '../src/systems/riding'
import {roadFit} from '../src/systems/suspension'
import {tyreSection} from '../src/systems/tyreSection'
import {mountCoach} from '../src/view/vehicle/coach'

await ready()
const models=compile(loadSources('campus'),'campus').entities.filter(e=>e.ride?.cabin?.trike)
assert(models.length>=2)
const zero:Vec=[0,0,0]
const close=(a:number,b:number,tol=1e-6)=>assert(Math.abs(a-b)<tol,a+' ≠ '+b)
const rest=():Vehicle=>({speed:0,yaw:0,steer:0,steerRate:0,pitch:0,roll:0,
  wheelTravel:0,frontTravel:0,odometer:0,support:1,lastBell:-90,side:1})
const box=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})

for(const e of models){
  const s=e.ride!,cab=s.cabin!,name=e.view!.asset!,trike=cab.trike!,track=cab.track
  test(name+' / exactly three footprints, no fictitious front corners or torsion on a bank',()=>{
    const points:Vec[]=[],bank=(x:number,z:number)=>x*.044-z*.036
    const mock={support:(p:Vec)=>{points.push(p);return {y:bank(p[0],p[2])}}} as Physics
    const fit=roadFit(mock,s,zero,zero,0,rest(),0,0,DT,0,true)
    assert(typeof fit!=='string')
    assert.deepEqual(points.map(([x,,z])=>[x,z]),[[0,s.frontHub![2]],[-track/2,s.rearHub![2]],[track/2,s.rearHub![2]]])
    assert(fit.roll>.043&&fit.pitch>.035)
    assert(fit.springs.every(v=>Math.abs(v)<1e-8))
    for(const p of points)close(fit.p[1]+toVehicle(p,0,fit.pitch,fit.roll)[1]-p[1],bank(p[0],p[2])+.003)
  })
  test(name+' / unsupported nose or either rear tyre falls alone, with a single free-fall rate at the front',()=>{
    for(const drop of [0,2,3]){
      const data:Pack={schema:1,map:'test',id:'test',title:'test',spawn:'test.start',entities:[
        {id:'test.start',name:'start',p:[4,0,4],anchor:{target:zero}},
        box('test.low',[0,-.23,0],[14,.22,14]),
        box('test.axle',[0,-.06,drop? -3:3],[12,.12,6]),
        ...drop?[box('test.side',[drop===2?3:-3,-.06,3],[6,.12,6])]:[]
      ]}
      const physics=new Physics(compile([{data,file:'test.json'}],'test'),[4,0,4])
      try{
        const p:Vec=[0,.003,0]
        let fit=roadFit(physics,s,p,p,0,rest(),0,0,DT,0)
        for(let tick=1;tick<=24;tick++){
          assert(typeof fit!=='string')
          if(tick<11){
            close(fit.axles!.falling![drop],-G*tick*DT)
            assert.equal(fit.axles!.air,drop?0:1)
            if(!drop)assert.equal(fit.axles!.falling![0],fit.axles!.falling![1])
          }
          for(const i of [0,2,3]){
            const [x,r,z]=i?[i===2?-track/2:track/2,...s.rearHub!.slice(1)]:s.frontHub!
            const hub=toVehicle([x,r+fit.springs[i],z],0,fit.pitch,fit.roll)
            const y=fit.p[1]+hub[1]-r-tyreSection(s,i,0,fit.pitch,fit.roll,0)!.lift
            if(i!==drop||tick>19)close(y,i===drop?-.117:.003,.008)
            assert(y>=-.121)
          }
          fit=roadFit(physics,s,fit.p,fit.p,0,{yaw:0,...fit},0,0,DT,0)
        }
        assert(typeof fit!=='string'&&!fit.axles)
      }finally{physics.dispose()}
    }
  })
  test(name+' / signed travel, reverse cancellation and full-lock steering about the raked fork',()=>{
    for(const angle of [-.618,-.35,0,.35,.618]){
      const v=rest();v.steer=angle
      const {curvature:k}=rollingArc(s,angle,0),distance=8
      const front=forkPoint(s,s.frontHub!,angle),axis=forkAxle(s,angle)
      close(new Vector3(...front).distanceTo(new Vector3(...s.frontHub!)),0)
      close(s.wheelbase*k*axis[0]+axis[2],0)
      for(let i=0;i<80;i++)rollCorners(s,v,distance/80,distance*k/80)
      const {FL,FR,RL,RR}=cabinWheels(s,v)
      assert.deepEqual(FL,FR)
      close(steeringTurn(s,v),angle)
      close(FL.travel,Math.hypot(distance,distance*k*s.wheelbase))
      close(RR.travel-RL.travel,distance*k*track)
      close(RR.travel+RL.travel,2*distance)
      for(let i=0;i<80;i++)rollCorners(s,v,-distance/80,-distance*k/80)
      assert(v.corners!.every(v=>Math.abs(v)<1e-8))
    }
  })
  test(name+' / measured treads, steering, suspension and dashboard match both meshes',async()=>{
    const meta=JSON.parse(readFileSync('content/vehicles/'+name+'.json','utf8'))
    assert.deepEqual(measureTrikeTyres(meta,name),trike)
    for(const key of [name,e.view!.detailAsset!]){
      const bytes=gunzipSync(readFileSync('public/models/'+key+'.glb.gz'))
      const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
      const coach=mountCoach(scene,e.id,s)
      const v=rest();v.springs=[.033,.033,-.018,.021];v.speed=4.5
      const state={tick:91,hour:10,actor:{riding:e.id,motion:{forward:1}},vehicles:{[e.id]:v}} as unknown as TravelState
      try{
        for(const angle of [-.61,-.28,0,.27,.61]){
          v.steer=angle
          rollCorners(s,v,.5,.5*rollingArc(s,angle,0).curvature)
          coach(state,new Vector3(...cab.eye))
          scene.updateMatrixWorld(true)
          for(const [i,role] of [[0,'FrontWheel'],[2,'wheelRL'],[3,'wheelRR']] as const){
            const wheel=scene.getObjectByName(role)!
            const hub=wheel.getWorldPosition(new Vector3())
            close(hub.x,i?(i===2?-track/2:track/2):0)
            close(hub.y,(i?s.rearHub!:s.frontHub!)[1]+v.springs[i])
            const contact=tyreSection(s,i,0,0,0,angle)!
            const axis=new Vector3(1,0,0).applyQuaternion(wheel.getWorldQuaternion(new Quaternion()))
            close(axis.distanceTo(new Vector3(...contact.axle)),0)
            close(contact.shape.halfHeight+contact.shape.borderRadius,(i?trike.rear[i-2]:trike.front).width*.5)
          }
          const screen=scene.getObjectByName('CoachDisplay')!
          assert.equal(screen.parent,scene.getObjectByName('Steering'))
          assert.equal(screen.userData.readout.speed,16)
        }
      }finally{coach.dispose()}
    }
  })
}
