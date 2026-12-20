// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Euler,Quaternion,Vector3} from 'three'
import {buildStreet} from '../scripts/campus/street'
import {bindSlats,type Slats} from '../src/content/slats'
import type {FixtureFace} from '../src/content/fixtures'
import {parts} from '../src/authoring/parts'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {forward,right,vadd} from '../src/kernel/math'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'

const target={id:'test.host',name:'bench',x:0,z:0,yaw:0}
const pattern:Slats={width:1.8,count:5,pitch:.1,strip:.08,back:.3,heels:.44,seats:[{id:'left',x:-.3,row:3}]}
function slab(z:number,h:number,depth:number,height=0):FixtureFace[]{
  const verts=(x:number,t:number):[number,number,number]=>[x,h+x*.072+t*height,z+t*depth]
  const a=verts(-.9,0),b=verts(.9,0),c=verts(.9,1),d=verts(-.9,1)
  return [{points:[a,b,c],source:'a'},{points:[a,c,d],source:'b'}]
}
const boards=[...[-.2,-.1,0,.1,.2].flatMap(z=>slab(z-.04,.46,.08)),...slab(.22,.56,.04,.3)]
test('slats / rotated frame follows the graded top, requires a continuous plank, a backrest and footing',()=>{
  const bind=(faces:FixtureFace[],ground=0)=>bindSlats(target,pattern,faces,()=>ground)
  const a=bind(boards)
  assert.deepEqual(a,bind(boards.slice().reverse()))
  assert.equal(a.slope,.072)
  assert.equal(a.seat.seat!.slots[0].height,.4384)
  assert.deepEqual(a.pieces,['a','b'])
  assert.throws(()=>bind(boards.slice(2)),/incomplete-slats/)
  assert.throws(()=>bind(boards.slice(0,-2)),/missing-back/)
  assert.throws(()=>bind([...boards,...boards]),/ambiguous-slats/)
  assert.throws(()=>bind(boards,.35),/buried/)
  assert.throws(()=>bind(boards,-Infinity),/no-floor/)
  assert.throws(()=>bindSlats(target,pattern,boards,x=>x<-.3?.1:0),/uneven-footing/)
})

test('street / reproduce all original boards and exclusions from the versioned render pages',()=>{
  const {pack,parts,audit}=buildStreet()
  assert.deepEqual(pack,JSON.parse(readFileSync('content/campus/street.pack.json','utf8')))
  assert.deepEqual(parts,JSON.parse(readFileSync('content/campus/street.parts.json','utf8')))
  assert.equal(audit.length,14)
  assert.equal(audit.reduce((a,e)=>a+e.slots,0),26)
  assert.deepEqual(audit.filter(e=>!e.slots).map(e=>e.id),['street.apron.2'])
  assert(pack.entities.every(e=>!e.view))
})

await ready()
test('street / live Agent parts, physics roll and actual foot heights agree, including elevated kerbs',()=>{
  const sources=loadSources('campus'),def=compile(sources,'campus'),w=new World(def)
  try{
    const query=parts(w,sources,{schema:1,pack:'campus.street',kind:'seat'})
    assert.equal(query.total,14)
    assert.equal(query.states.registered,13)
    assert.equal(query.slotCount,26)
    assert.equal(query.reasons['slats.missing-surface'],1)
    assert.equal(query.items.find(p=>p.status==='gap')?.obstacle,'surface.shell.2.15')
    const bin=parts(w,sources,{schema:1,id:'street.apron.1.recycle'}).items[0]
    assert.equal(bin.status,'passive')
    assert.equal(bin.render?.pieces?.length,2)
    const surface=surfaceFor(def)!
    for(const {host,slots,id} of query.items){
      if(!host)continue
      const e=w.defs.get(host.id)!,rotation=new Euler(...(e.body!.rotation??[0,e.yaw??0,0]))
      if(e.body!.rotation)assert(new Quaternion(...host.rotation!).angleTo(new Quaternion().setFromEuler(rotation))<1e-6)
      for(const [j,k] of slots!.entries()){
        const slot=e.seat!.slots[j],expected=new Vector3(...slot.at).applyEuler(rotation).add(new Vector3(...e.p))
        expected.y-=slot.height
        assert(expected.distanceTo(new Vector3(...k.p!))<.000001,k.id)
        for(const side of [-1,1]){
          const [x,y,z]=vadd(vadd(k.p!,forward(k.yaw!),.437-side*.018),right(k.yaw!),side*.134)
          const levels=surface.levels(x,z).map(q=>q.y)
          if(id.startsWith('street.apron.')){
            const slab=w.defs.get('arena.floor')!
            assert(slab.body?.shape==='box')
            levels.push(slab.p[1]+slab.body.size[1]/2)
          }
          assert(levels.some(h=>Math.abs(h-y)<.025),k.id+' feet '+y+' floor '+levels)
          if(id.startsWith('street.hall.'))assert(Math.abs(y-surface.height(x,z)-.165)<.018,k.id)
        }
      }
    }
  }finally{w.dispose()}
})
