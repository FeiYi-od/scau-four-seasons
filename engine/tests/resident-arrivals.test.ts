// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Scene,Group,Mesh,type Object3D} from 'three'
import football from '../content/packs/campus.football.json'
import type {World} from '../src/kernel/world'
import {PitchView} from '../src/view/pitch'
import {basePortrait,type Portrait} from '../src/content/portrait'
import {DT,HZ} from '../src/kernel/protocol'
import {readCage} from '../src/view/atelier/cage'
import {coiffure} from '../src/view/atelier/hair'
import {fitNeck,type NeckRing} from '../src/view/atelier/join'
import {ShapeQueue} from '../src/view/atelier/shapeQueue'
import {packHead,type HeadParts} from '../src/view/atelier/shapesWire'
import {faceSurface,proportion} from '../src/view/atelier/surface'
import {createAvatar} from '../src/view/avatar'
import {ParticipantView,type Participant} from '../src/view/participants'
import {PortraitRack,ResidentArrivals} from '../src/view/residentPortrait'
import {ResidentView} from '../src/view/residents'

const read=(name:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+name+'.bin.gz'))).buffer
const body=read('player'),cage=readCage(read('atelier'))
const who=basePortrait('jun')

test('arrivals / prepare one ball, contact shadow and net without changing visibility or reparenting',()=>{
  const scene=new Scene(),ball=new Group(),requests:Object3D[]=[]
  const field=football.entities.find(e=>e.pitch)!
  const world=(n:number)=>({football:{fields:Array.from({length:n},()=>({field}))}} as unknown as World)
  const resolve=(id:string)=>{assert.equal(id,'liuyi.ball');return ball}
  new PitchView(world(0),scene).prepare(o=>requests.push(o),resolve)
  assert.equal(requests.length,0)
  const view=new PitchView(world(2),scene)
  ball.visible=false;scene.add(ball)
  view.prepare(o=>requests.push(o),resolve)
  assert.equal(requests.length,3)
  assert.strictEqual(requests[0],ball)
  assert(requests[1] instanceof Mesh&&requests[1].geometry.type==='CircleGeometry')
  assert.strictEqual(requests[1].parent?.parent,scene)
  assert.equal(requests[2].type,'LineSegments')
  assert.strictEqual(requests[2].parent,requests[1].parent)
  assert.strictEqual(ball.parent,scene)
  assert(!ball.visible)
})

test('arrivals / one bounded queue, no early actors or changes of identity on a turn, edit or rewind',t=>{
  const jobs:{look:string;cancelled:boolean}[]=[]
  t.mock.method(ShapeQueue.prototype,'request',(p:Portrait)=>{
    const job={look:p.look,cancelled:false}
    jobs.push(job)
    return {done:false,cancel:()=>{job.cancelled=true}}
  })
  const queue=new ResidentArrivals(),rack=new PortraitRack(cage,false,undefined,queue)
  t.after(()=>{queue.dispose();rack.dispose()})
  const one=basePortrait('ning'),two=basePortrait('qiao')
  function scan(tick:number,x:number,overlay?:Partial<Portrait>){
    queue.begin(tick)
    queue.consider(rack,'distant',basePortrait('lin'),undefined,88**2,50)
    queue.consider(rack,'further',two,undefined,69**2,50)
    queue.consider(rack,'nearby',one,overlay,x**2,50)
    queue.consider(rack,'close',who,undefined,53**2,50)
    queue.end()
  }
  scan(0,65);scan(1,65);scan(25,70)
  assert.deepEqual(jobs.map(j=>j.look),['jun','ning'],'no churn on an almost equal distance')
  scan(50,76)
  assert(jobs[1].cancelled&&!jobs[0].cancelled)
  scan(80,58,{look:'lin'})
  assert.equal(jobs.at(-1)?.look,'lin')
  assert(jobs[2].cancelled)
  assert.equal(queue.take(rack,'close',who),undefined,'do not delay the first visible frame')
  assert(jobs[0].cancelled)
  scan(5,62)
  assert(jobs[3].cancelled)
  queue.dispose();scan(100,62)
  assert.equal(jobs.length,6)
  assert(jobs.every(j=>j.cancelled))
})

test('arrivals / an edit after completion rejects the old mesh, and a missing worker keeps the immediate path',t=>{
  const queue=new ResidentArrivals(),rack=new PortraitRack(cage,true)
  t.after(()=>{queue.dispose();rack.dispose()})
  let cancelled=0
  const request=t.mock.method(ShapeQueue.prototype,'request',()=>({done:true,parts:{},cancel(){cancelled++}}))
  const scan=(tick:number)=>{
    queue.begin(tick)
    queue.consider(rack,'jun',who,undefined,42**2,32)
    queue.end()
  }
  scan(0)
  assert.equal(queue.take(rack,'jun',{...who,style:'part'}),undefined)
  assert.equal(cancelled,1)
  request.mock.restore()
  const missing=t.mock.method(ShapeQueue.prototype,'request',()=>undefined)
  scan(25);scan(67)
  assert.equal(missing.mock.callCount(),1)
  assert.equal(queue.take(rack,'jun',who),undefined)
})

test('arrivals / a long stop retires the worker, not the prepared head, and a new approach can restart it',t=>{
  const queue=new ResidentArrivals(),rack=new PortraitRack(cage,true)
  t.after(()=>{queue.dispose();rack.dispose()})
  const head={} as HeadParts
  const requests=t.mock.method(ShapeQueue.prototype,'request',()=>({done:true,parts:head,cancel(){}}))
  const retired=t.mock.method(ShapeQueue.prototype,'dispose')
  function approach(tick:number,id:string){
    queue.begin(tick)
    queue.consider(rack,id,who,undefined,49**2,32)
    queue.end()
  }
  approach(1,'jun')
  approach(HZ*14,'jun')
  assert.equal(retired.mock.callCount(),1)
  assert.equal(requests.mock.callCount(),1)
  assert.strictEqual(queue.take(rack,'jun',who),head)
  approach(HZ*15,'neighbour')
  assert.equal(requests.mock.callCount(),2)
  assert.notEqual(requests.mock.calls[0].this,requests.mock.calls[1].this)
})

test('arrivals / a team call only prepares missing faces, stays invisible, and releases the whole list on cancellation',t=>{
  const queue=new ResidentArrivals(),scene=new Scene(),player=createAvatar(body)
  const view=new ParticipantView(scene,player,true,cage,undefined,undefined,queue)
  t.after(()=>{queue.dispose();view.dispose();player.dispose()})
  const scheduled:number[]=[]
  let stopped=0
  t.mock.method(ShapeQueue.prototype,'request',(shape:Portrait)=>{
    scheduled.push(shape.height)
    return {done:false,cancel(){stopped++}}
  })
  const players=Array.from({length:13},(_,i)=>({id:'team.'+i,appearance:{...who,height:171+i},outfit:'court',team:'jade'} as const))
  view.warm([players[0]],()=>{})
  const invite=(tick:number)=>{
    queue.begin(tick)
    view.assemble(players,false)
    queue.end()
  }
  invite(1);invite(HZ)
  assert.deepEqual(scheduled,players.slice(1,10).map(r=>r.appearance.height))
  assert.equal(scene.children.length,0)
  queue.begin(2*HZ);queue.end()
  assert.equal(stopped,9)
  assert.equal(scene.children.length,0)
  // A new invitation gets the new look. It cannot revive stale work.
  players[1]={...players[1],appearance:{...players[1].appearance,height:191}}
  invite(3*HZ)
  assert.equal(scheduled[9],191)
  queue.dispose()
  assert.equal(stopped,18)
})

test('arrivals / only one finished team member binds per confirmed frame and nobody appears until the match starts',t=>{
  const queue=new ResidentArrivals(),scene=new Scene(),player=createAvatar(body)
  const view=new ParticipantView(scene,player,true,cage,undefined,undefined,queue)
  t.after(()=>{queue.dispose();view.dispose();player.dispose()})
  const prepared:HeadParts[]=[]
  t.mock.method(ShapeQueue.prototype,'request',(p:Portrait,fine:boolean)=>{
    const parts={face:faceSurface(cage,p),hair:coiffure(p,fine,cage)}
    prepared.push(parts)
    return {done:true,parts,cancel(){}}
  })
  const bindings=t.mock.method(queue,'take')
  const rows:Participant[]=['jun','ning'].map((id,i)=>({id,p:[i,0,0],yaw:0,pitch:0,velocity:[0,0,0],
    appearance:basePortrait(i?'ning':'jun'),team:'jade',outfit:'court',sport:{keeper:!i,number:i+1,low:0,lunge:0,celebrate:false}}))
  queue.begin(0);view.assemble(rows,false);queue.end()
  view.assemble(rows,false)
  assert.equal(prepared.length,2)
  assert.equal(bindings.mock.callCount(),0)
  for(let frame=1;frame<=2;frame++){
    queue.begin(frame);view.assemble(rows,true);queue.end()
    assert.equal(bindings.mock.callCount(),frame)
    assert.equal(scene.children.length,0)
  }
  view.update([0,0,-2],HZ,DT,rows)
  assert.equal(bindings.mock.callCount(),2)
  for(const [i,r] of rows.entries()){
    const hair=scene.getObjectByName('participant:'+r.id)?.getObjectByName('atelier-hair') as Mesh
    assert(hair.geometry===prepared[i].hair,'no second fit on the first visible frame')
  }
})

test('arrivals / travel to a second venue reuses parked bodies, without evicting a visible bystander or a teammate',t=>{
  const queue=new ResidentArrivals(),scene=new Scene(),player=createAvatar(body)
  const view=new ParticipantView(scene,player,true,cage,undefined,undefined,queue)
  t.after(()=>{queue.dispose();view.dispose();player.dispose()})
  t.mock.method(ShapeQueue.prototype,'request',(p:Portrait,fine:boolean)=>{
    const parts={face:faceSurface(cage,p),hair:coiffure(p,fine,cage)}
    return {done:true,parts,cancel(){}}
  })
  const row=(id:string):Participant=>({id,p:[0,0,0],yaw:0,pitch:0,velocity:[0,0,0],
    outfit:'court',team:'amber',sport:{keeper:false,number:2,low:0,lunge:0,celebrate:false}})
  const old=Array.from({length:9},(_,i)=>row('old.'+i))
  view.update([0,0,0],1,DT,old)
  const guest=scene.getObjectByName('participant:old.0')
  assert(guest&&scene.children.length===9)
  const pan={...row('pan'),appearance:who}
  const other={...row('teammate'),appearance:basePortrait('qiao')}
  queue.begin(HZ)
  view.approach(pan.id,pan.appearance,71,63)
  queue.end()
  assert.equal(scene.children.length,9)
  const take=t.mock.method(queue,'take')
  view.assemble([pan,other],true)
  assert.equal(take.mock.callCount(),0,'do not reassign a visible actor even if every slot is occupied')
  view.update([0,0,0],HZ,DT,[old[0]])
  queue.begin(HZ*2)
  view.assemble([pan,other],true)
  queue.end()
  view.assemble([pan,other],true)
  assert.equal(take.mock.callCount(),2)
  assert.equal(scene.children.length,1)
  view.update([0,0,0],HZ*3,DT,[pan,other,old[0]])
  assert.equal(take.mock.callCount(),2,'no second fitting when the team appears')
  assert.strictEqual(scene.getObjectByName('participant:old.0'),guest)
})

test('arrivals / passers-by and standing residents keep the original face, eyelids, neck weights and hair in both tiers',t=>{
  const prepared:HeadParts[]=[]
  t.mock.method(ShapeQueue.prototype,'request',(p:Portrait,fine:boolean,ring?:NeckRing)=>{
    const {ratio,vertical,lift}=proportion(p)
    const face=faceSurface(cage,p)
    const parts={face:ring?fitNeck(face,cage,ring,ratio,vertical,lift):face,hair:coiffure(p,fine,cage)}
    prepared.push(parts)
    return {done:true,parts,cancel(){}}
  })
  const player=createAvatar(body)
  t.after(()=>player.dispose())
  const row:Participant={id:'jun',p:[0,0,0],yaw:0,pitch:0,velocity:[0,0,0],team:'none',outfit:'court',
    appearance:{look:'jun'},overlay:{height:181,style:'crop'}}
  for(const compact of [false,true])for(const fixed of [false,true]){
    function arrival(early:boolean){
      const queue=early?new ResidentArrivals():undefined
      const scene=new Scene()
      const walkers=new ParticipantView(scene,player,compact,cage,undefined,undefined,queue)
      const local=new ResidentView(scene,player,compact,[{id:row.id,p:row.p,yaw:0,outfit:row.outfit,appearance:{look:'ning'}}],cage,undefined,queue)
      const update=(tick:number,d:number)=>{
        queue?.begin(tick)
        if(fixed)local.update([0,0,d],tick,DT)
        else walkers.update([0,0,d],tick,DT,[row])
        queue?.end()
      }
      try{
        if(!fixed)walkers.collar()
        const start=prepared.length
        update(0,104);assert.equal(prepared.length,start)
        update(HZ,compact?43:63)
        assert.equal(scene.children.length,0)
        assert.equal(prepared.length,start+Number(early))
        update(2*HZ,2)
        const mesh=(name:string)=>(scene.getObjectByName('atelier-'+name) as Mesh).geometry
        const face=mesh('face'),hair=mesh('hair')
        if(early)assert(hair===prepared.at(-1)!.hair,'consume the exact prepared haircut')
        assert(face.hasAttribute('skinIndex')&&face.morphAttributes.normal?.length)
        update(3*HZ,104);update(4*HZ,compact?43:63);update(5*HZ,2)
        assert(mesh('hair')===hair,'reuse the head after leaving and returning')
        assert.equal(prepared.length,start+Number(early))
        return packHead({face,hair}).transfer.map(b=>createHash('sha256').update(new Uint8Array(b)).digest('hex'))
      }finally{queue?.dispose();walkers.dispose();local.dispose()}
    }
    assert.deepEqual(arrival(true),arrival(false))
  }
})
