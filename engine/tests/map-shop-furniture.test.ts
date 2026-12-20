// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Euler,InstancedMesh,Matrix4,Mesh,Quaternion,Triangle,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile} from '../src/content/compiler'
import {insideLathe,latheMesh} from '../src/content/lathe'
import {loadSources} from '../src/content/load'
import type {Entity,Vec} from '../src/content/schema'
import {mapComponents} from '../src/adapters/mapComponents'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {right,forward,vadd} from '../src/kernel/math'

const campus=compile(loadSources('campus'),'campus')
function source(role:string,query?:string){
  const page=mapComponents(campus,{schema:1,site:'TS-025',role,query,limit:100})
  assert.ok(page.available)
  return page.items.filter(o=>o.source.contacts?.length)
}

function contactGap(e:Entity){
  const b=e.body!
  const q=new Quaternion().setFromEuler(new Euler(...(b.rotation??[0,e.yaw??0,0] as Vec))).invert()
  const p=new Vector3(...e.p)
  if(b.shape==='lathe'){
    const {vertices,indices}=latheMesh(b)
    const faces:Triangle[]=[]
    for(let i=0;i<indices.length;i+=3){
      const point=(j:number)=>new Vector3().fromArray(vertices,3*indices[i+j])
      faces.push(new Triangle(point(0),point(1),point(2)))
    }
    const nearest=new Vector3()
    return (point:Vector3)=>{
      const v=point.clone().sub(p).applyQuaternion(q)
      if(insideLathe(b,[v.x,v.y,v.z]))return 0
      let d=Infinity
      for(const face of faces)d=Math.min(d,v.distanceToSquared(face.closestPointToPoint(v,nearest)))
      return Math.sqrt(d)
    }
  }
  assert.ok(b.shape==='box')
  const half=new Vector3(...b.size).multiplyScalar(.5)
  return (point:Vector3)=>{
    const v=point.clone().sub(p).applyQuaternion(q)
    return Math.hypot(Math.max(0,Math.abs(v.x)-half.x),Math.max(0,Math.abs(v.y)-half.y),Math.max(0,Math.abs(v.z)-half.z))
  }
}

test('TS13 / signed GLB café components retain source spans and measured contact coverage',async()=>{
  const raw=gunzipSync(readFileSync('public/'+campus.models.ts13.path))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'')
  scene.updateMatrixWorld()
  const groups=[
    {rows:source('table'),count:8,bodies:15,max:.0121,minimum:650},
    {rows:source('umbrella'),count:2,bodies:8,max:.0161,minimum:350},
    {rows:source('seat','高脚座'),count:11,bodies:14,max:.009,minimum:900},
    {rows:source('window'),count:2,bodies:25,max:.024,minimum:1250},
    {rows:source('fixture','吧台透明隔片'),count:14,bodies:1,max:.021,minimum:110}
  ]
  const entities=new Map(campus.entities.map(e=>[e.id,e]))
  const instance=new Matrix4()
  for(const {rows,count,bodies,max,minimum} of groups){
    assert.equal(rows.length,count)
    for(const o of rows){
      const contacts=o.source.contacts!
      assert.equal(new Set(contacts).size,bodies)
      const gap=contacts.map(id=>contactGap(entities.get(id)!))
      const nearest=gap.map(()=>Infinity)
      let tested=0
      for(const d of o.source.draw!){
        const node=scene.getObjectByName(d.node)
        assert.ok(node instanceof Mesh)
        const pos=node.geometry.getAttribute('position'),index=node.geometry.getIndex()!
        const vertices=new Set<number>()
        instance.identity()
        if(d.instance!==undefined){
          assert.ok(node instanceof InstancedMesh)
          node.getMatrixAt(d.instance,instance)
        }
        const start=(d.firstFace??0)*3
        for(let i=start;i<start+(d.faces===undefined?index.count:3*d.faces);i++)vertices.add(index.getX(i))
        for(const v of vertices){
          const point=new Vector3().fromBufferAttribute(pos,v).applyMatrix4(instance).applyMatrix4(node.matrixWorld)
          const distances=gap.map((g,i)=>{
            const d=g(point)
            nearest[i]=Math.min(nearest[i],d)
            return d
          })
          // Cloth is intentionally flexible. The test fences the rigid body
          // below it, including the foot, mast and crank. Keep small hardware
          // (clamps, screw heads) within the original visible tolerances.
          if(o.role==='umbrella'&&point.y-o.bounds[0][1]>=1.93)continue
          assert.ok(Math.min(...distances)<max,o.id+' at '+point.toArray()+' / '+Math.min(...distances))
          tested++
        }
      }
      assert.ok(tested>minimum)
      for(const [i,d] of nearest.entries())assert.ok(d<.003,contacts[i]+' separated from source by '+d)
    }
  }
})

test('TS13 / open knee bays, raised feet and solid splayed legs, rails, screens and umbrella masts',async()=>{
  await ready()
  const w=new World(campus)
  try{
    const p=w.physics
    for(const o of [...source('table'),...source('umbrella')]){
      const id=o.source.contacts![0],host=w.defs.get(id)!,yaw=host.yaw!
      const floor:Vec=[host.p[0],o.bounds[0][1],host.p[2]]
      const local=(x:number,h:number,z:number)=>vadd(vadd(vadd(floor,right(yaw),x),forward(yaw),-z),[0,h,0])
      const hit=(a:Vec,b:Vec,r=.01)=>p.cast(a,b,r,['player'],true)?.id
      p.ensure(floor)
      if(o.role==='table'){
        assert.equal(hit(local(-.28,.39,.16),local(.28,.39,.16),.10),undefined)
        assert.equal(hit(local(.22,1.04,.16),local(.22,.44,.16)),id)
        assert.equal(hit(local(.22,.49,.27),local(.22,.73,.27)),id+'.rail1')
        assert.equal(hit(local(.22,1.04,.16),local(.22,1.04,-.16)),id+'.screenX')
        assert.equal(hit(local(.22,1.04,.16),local(-.22,1.04,.16)),id+'.screenZ')
        for(const i of [0,1,2,3]){
          const x=i<2?-1:1,z=i%2?1:-1
          const leg=id+'.leg'+i
          assert.equal(hit(local(x*.44,.16,z*.34),local(x*.69,.16,z*.34)),leg)
          assert.equal(hit(local(x*.44,.59,z*.284),local(x*.69,.59,z*.284)),leg+'.top')
        }
      }else{
        assert.equal(hit(local(.21,.26,0),local(.21,-.02,0)),id)
        assert.equal(hit(local(.21,.34,-.23),local(.21,.34,.23),.045),undefined)
        assert.equal(hit(local(.21,.34,0),local(-.21,.34,0)),id+'.mast')
      }
    }
  }finally{w.dispose()}
})

test('TS13 / stool anchors retain the authored height, open legs and actual footrests',async()=>{
  await ready()
  const w=new World(campus)
  try{
    const p=w.physics
    for(const o of source('seat','高脚座')){
      const id=o.source.previewHost!,seat=w.seats.resolve(id+'.seat')!
      p.ensure(seat.p)
      const local=(x:number,h:number,z:number)=>vadd(vadd(vadd(seat.p,right(seat.yaw),x),forward(seat.yaw),-z),[0,h,0])
      assert.ok(Math.abs(seat.p[1]-o.bounds[0][1])<.0001)
      const top=p.support(local(0,.8,0),.01,.15)
      assert.equal(top?.id,id)
      assert.ok(Math.abs(top!.y-seat.p[1]-.739)<.001)
      assert.equal(p.cast(local(0,.45,-.21),local(0,.45,.21),.04)?.id,undefined)
      assert.equal(p.cast(local(0,.241,-.08),local(0,.241,-.25),.008)?.id,id+'.front')
      assert.equal(p.cast(local(0,.95,0),local(0,.95,.24),.02)?.id,id+'.back1')
    }
    for(let i=0;i<8;i++){
      const id='ts13.bar.bay'+i,bar=w.defs.get(id)!
      p.ensure(bar.p)
      assert.equal(p.support(bar.p,.12,.12)?.id,id)
      for(const post of ['.post0','.post1']){
        const at=w.defs.get(id+post)!.p
        assert.equal(p.cast(vadd(at,[.12,0,0]),vadd(at,[-.12,0,0]),.01)?.id,id+post)
      }
    }
  }finally{w.dispose()}
})
