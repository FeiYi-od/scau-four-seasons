// SPDX-License-Identifier: MIT
import {rackEntities} from './fixtures/rack'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Mesh,Scene,SkinnedMesh,Vector3,type Object3D} from 'three'
import kit from '../content/packs/campus.kit.json'
import people from '../content/packs/campus.people.json'
import {Wardrobe} from '../src/app/wardrobe'
import {compile} from '../src/content/compiler'
import type {Entity} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {DT,HZ} from '../src/kernel/protocol'
import {palmSockets} from '../src/systems/palmSockets'
import {teamAt} from '../src/systems/community/squads'
import {carryPose} from '../src/systems/toolPose'
import {Cast,Dressing} from '../src/view/art/cast'
import {pigment,readCage} from '../src/view/atelier/cage'
import {Neighbours} from '../src/view/community'
import {createAvatar} from '../src/view/avatar'
import {palmOffset} from '../src/view/avatar/palms'
import {ParticipantView,warmParticipantShadows,type Participant} from '../src/view/participants'
import {ResidentView} from '../src/view/residents'
import {rows,specimen} from './fixtures/cast'

const bytes=(name:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+name+'.bin.gz'))).buffer
const body=bytes('player'),cage=readCage(bytes('atelier')),near=[0,0,-2] as const
const qiao:Participant={id:'town.qiao',face:'qiao',outfit:'trail',appearance:{look:'qiao',height:166,build:.94},
  p:[0,0,0],team:'none',yaw:0,pitch:0,velocity:[0,0,0]}
const lin:Participant={...qiao,id:'town.lin',face:'lin',outfit:'varsity',appearance:{look:'lin',height:179}}
const bone=(root:Object3D,name:string)=>root.getObjectByName(name) as SkinnedMesh
const face=(root:Object3D)=>bone(root,'atelier-face')
function checkHeight(root:Object3D,cm:number){
  // A larger head must consume part of the requested total stature. Verify
  // the anatomical crown in metres, not the old nominal root scale.
  const points=face(root).geometry.getAttribute('position')
  let y=0
  for(let i=0;i<points.count;i++)y=Math.max(y,points.getY(i))
  assert.ok(Math.abs(y*root.scale.y-cm*.01)<.0005,'bare crown in bind pose')
}
const visible=(root:Object3D,name:string)=>!!root.getObjectByName(name)?.visible

test('portrait / one shared cut, independent full skins, clocks and a live edit at a paused tick',()=>{
  const scene=new Scene(),player=createAvatar(body)
  player.firstPerson(true)
  const hero=player.rig.hip.parent as SkinnedMesh,range=hero.geometry.drawRange.count
  const view=new ResidentView(scene,player,false,[qiao,lin,{...qiao,id:'old',appearance:undefined}],cage)
  const person={p:[0,0,0],v:[0,0,0],yaw:0,headYaw:.63} as const
  try{
    view.update(near,0,DT)
    const a=scene.getObjectByName('resident:'+qiao.id)!,b=scene.getObjectByName('resident:'+lin.id)!
    const skin=bone(a,'resident-skin'),other=bone(b,'resident-skin')
    const legacy=bone(scene.getObjectByName('resident:old')!,'resident-skin')
    assert.equal(skin.geometry,other.geometry)
    assert.equal(legacy.geometry.index,skin.geometry.index)
    assert.equal(legacy.geometry.drawRange.count,legacy.geometry.index!.count)
    assert.ok(skin.geometry.drawRange.count<legacy.geometry.drawRange.count)
    assert.equal(hero.geometry.drawRange.count,range)
    assert.equal(face(a).skeleton,skin.skeleton)
    assert.notEqual(face(a).skeleton,face(b).skeleton)
    assert.equal(face(legacy.parent!),undefined)
    assert.ok(visible(a,'sprig-collar')&&visible(b,'relay-collar'))
    assert.ok(!visible(a,'reading-glasses')&&!visible(b,'team-cap'))
    const first=face(a),second=face(b)
    let firstBlinked=false,secondBlinked=false,spoke=false
    const span=23*HZ // One complete eyelid cycle, including the half blink.
    for(let tick=1;tick<span;tick++){
      view.update(near,tick,DT,tick<2*HZ?qiao.id:undefined,undefined,1)
      const [left,jaw,smile]=first.morphTargetInfluences!,[right]=second.morphTargetInfluences!
      firstBlinked||=left>.8&&right===0
      secondBlinked||=right>.8&&left===0
      spoke||=jaw>.5&&smile>.3
    }
    assert.ok(firstBlinked&&secondBlinked&&spoke)
    assert.equal(first.morphTargetInfluences![1],0)
    assert.equal(face(a),first)
    let disposed=0
    first.geometry.addEventListener('dispose',()=>disposed++)
    const edit=()=>view.update(near,span-1,0,undefined,{[qiao.id]:{
      ...person,p:[0,0,0],v:[0,0,0],appearance:{height:184,dye:'plum'}}})
    edit()
    const newer=face(a)
    assert.notEqual(newer,first)
    assert.equal(disposed,1)
    checkHeight(a,184)
    edit()
    assert.equal(face(a),newer)
    assert.equal(face(b),second)
    view.update(near,span-1,0)
    checkHeight(a,166)
    assert.ok(visible(a,'sprig-collar'))
  }finally{view.dispose();player.dispose()}
})

test('portrait / a dressed runner survives warm-up, changes team kit and returns to an uncut base body',()=>{
  const scene=new Scene(),player=createAvatar(body)
  const view=new ParticipantView(scene,player,true,cage,undefined,rackEntities)
  const r={...lin,face:'a'}
  try{
    let prepared:SkinnedMesh|undefined
    view.warm([r],(stage,map)=>{
      prepared=face(stage)
      const hair=stage.getObjectByName('atelier-hair')
      assert(hair instanceof Mesh)
      warmParticipantShadows(stage,map,scene,pass=>{
        assert.ok(pass.children.some(o=>o instanceof SkinnedMesh&&o.geometry===prepared!.geometry))
        assert.ok(pass.children.some(o=>o instanceof Mesh&&!(o instanceof SkinnedMesh)&&o.geometry===hair.geometry))
      })
    })
    assert.ok(prepared)
    assert.equal(scene.children.length,0)
    // A bystander should not evict the warm head when the pool has room.
    view.update(near,0,DT,[{...qiao,id:'bystander'}])
    view.update(near,0,DT,[r])
    const root=scene.getObjectByName('participant:'+r.id)!
    assert.equal(face(root),prepared)
    assert.ok(!visible(root,'team-cap'))
    view.update(near,1,DT,[{...r,camo:true}])
    view.update([0,0,-20],2,DT,[{...r,team:'amber',toy:'kit.wave'}])
    assert.equal(face(root),prepared)
    assert.equal(prepared.castShadow,false)
    view.update(near,3,DT,[])
    view.update(near,4,DT,[r])
    assert.equal(face(root),prepared)
    // Switching back to a legacy slot must restore the complete mesh.
    view.update(near,5,DT,[{...r,appearance:undefined}])
    assert.equal(face(root),undefined)
    const skin=bone(root,'participant-skin')
    assert.equal(skin.geometry.drawRange.count,skin.geometry.index!.count)
    view.update(near,6,DT,[r])
    assert.ok(face(root))
    assert.ok(skin.visible&&!Array.isArray(skin.material)&&skin.material.visible)
    assert.equal(root.getObjectByName('outer'),undefined)
  }finally{view.dispose();player.dispose()}
})

test('portrait / physical cases and palm pads stay aligned on tall and short rigs at both detail levels',()=>{
  const scene=new Scene(),player=createAvatar(body)
  const view=new ParticipantView(scene,player,false,cage,undefined,rackEntities)
  const e=kit.entities.find(r=>r.id==='kit.wave') as Entity
  if(e.body?.shape!=='box')throw Error('missing case')
  const sockets=palmSockets('blaster',e.body.size,e.grip!.sockets)
  let tick=0
  try{
    for(const [height,build] of [[152,.87],[194,1.12]])for(const d of [2,20,2]){
      const row:Participant={...lin,toy:'kit.wave',team:'jade',fire:0,focus:1,crouch:.2,pitch:.15,
        appearance:{look:'lin',height,build}}
      view.update([0,0,-d],tick++,DT,[row])
      scene.updateMatrixWorld(true)
      const root=scene.getObjectByName('participant:'+row.id)!,item=root.getObjectByName('participant:kit.wave')!
      const real=carryPose(e,'right',false,row.pitch,0,1,0)
      real.p[1]=(real.p[1]-.35*row.crouch!)*height/176
      assert.ok(item.getWorldPosition(new Vector3()).distanceTo(new Vector3(...real.p))<1e-6)
      assert.ok(item.getWorldScale(new Vector3()).distanceTo(new Vector3(1,1,1))<1e-6)
      for(const s of [-1,1]){
        const socket=s<0?sockets.left!:sockets.right!,hand=root.getObjectByName(s<0?'handL':'handR')!
        const palm=palmOffset(socket.radius??.019,s,socket.shape,new Vector3()).applyMatrix4(hand.matrixWorld)
        const target=new Vector3(...socket.p).applyMatrix4(item.matrixWorld)
        assert.ok(palm.distanceTo(target)<.001,`${height} cm, ${d} m, hand ${s}: ${palm.distanceTo(target)}`)
      }
    }
  }finally{view.dispose();player.dispose()}
})

test('portrait / world command updates both display paths, keeps outfits and releases the shared atlas once',async()=>{
  await ready()
  const def=compile([{file:'walk',data:{
    schema:1,id:'walk',map:'walk',title:'见面',spawn:'walk.start',entities:[
      {id:'walk.start',name:'门口',p:[0,.012,2],anchor:{target:[0,1,0]}},
      {id:'walk.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[20,.2,20]}},
      ...[qiao,lin].map(({face,outfit,appearance},i)=>({id:'walk.'+face,name:'同学'+i,p:[2*i-1,.014,0],
        resident:{outfit,face,appearance,lines:['你好。'],voice:null,...(i?{camo:true}:{})}}))
    ]
  }}],'walk')
  const w=new World(def),player=createAvatar(body),scene=new Scene()
  const view=new Neighbours(w,scene,player,false,cage)
  let retired=0
  const ink=pigment(cage)
  ink?.addEventListener('dispose',()=>retired++)
  try{
    view.update(w.state,DT)
    const a=scene.getObjectByName('resident:walk.qiao')!,b=scene.getObjectByName('participant:walk.lin')!
    for(const [id,root,other,cm] of [['walk.qiao',a,b,166],['walk.lin',b,a,179]] as const){
      const untouched=face(other)
      for(const appearance of [{look:'jun',height:187,dye:'haze'},null] as const){
        const old=face(root),p=root.position.clone()
        const facts=w.run({type:'portrait',id,appearance})
        assert.ok(facts.some(e=>e.type==='portrait.changed'))
        view.update(w.state,DT)
        assert.notEqual(face(root),old)
        assert.equal(face(other),untouched)
        checkHeight(root,appearance?.height??cm)
        assert.ok(root.position.distanceTo(p)<.01)
        assert.ok(visible(a,'sprig-collar')&&visible(b,'relay-collar'))
        assert.equal(pigment(cage),ink)
      }
    }
  }finally{view.dispose();player.dispose();w.dispose()}
  assert.equal(retired,ink?1:0)
  assert.equal(scene.children.length,0)
})

test('portrait / player imports stay separate from two unconfigured residents and a live portrait',async()=>{
  const scene=new Scene(),player=createAvatar(body)
  let done!:()=>void,reads=0
  const wait=new Promise<void>(resolve=>{done=resolve})
  const cast=new Cast(rows,async()=>{reads++;await wait;return new ArrayBuffer(1)},4,async()=>specimen('a').model)
  const legacy={...lin,face:'a'}
  const fallback=new ResidentView(scene,player,false,[{...qiao,face:'b'},{...lin,id:'second',face:'a'}])
  const wardrobe=new Dressing(player.mountModel,cast)
  const view=new ParticipantView(scene,player,false,cage,undefined,rackEntities)
  try{
    fallback.update(near,0,DT)
    const old=scene.getObjectByName('resident:'+qiao.id)!
    assert.equal(face(old),undefined)
    assert.ok(visible(old,'reading-glasses'))
    const second=scene.getObjectByName('resident:second')!
    assert.ok(visible(second,'team-cap'))
    const one=bone(old,'resident-skin'),two=bone(second,'resident-skin')
    assert.equal(one.geometry.drawRange.count,one.geometry.index!.count)
    assert.notEqual(one.skeleton,two.skeleton)
    assert.notEqual(one.material,two.material)
    assert.equal(reads,0)
    const selected=wardrobe.select(rows[0].clothes[0].asset)
    view.update(near,0,DT,[{...legacy,appearance:undefined}])
    assert.equal(reads,1)
    view.update(near,1,DT,[legacy])
    const root=scene.getObjectByName('participant:'+lin.id)!,head=face(root)
    done()
    assert(await selected)
    await cast.settle()
    assert.ok(player.root.getObjectByName('outer'))
    assert.equal(cast.inspect().loaded.length,1)
    assert.equal(reads,1)
    assert.ok(head)
    assert.equal(face(root),head)
    assert.ok(!visible(root,'team-cap'))
    assert.equal(root.getObjectByName('outer'),undefined)
  }finally{done();wardrobe.stop();fallback.dispose();view.dispose();player.dispose()}
})

test('portrait / the five field slots retain their own rig and shoes through an approach, a pause and a rematch',()=>{
  const scene=new Scene(),player=createAvatar(body)
  const view=new ParticipantView(scene,player,true,cage,undefined,rackEntities)
  const event=people.actions.find(a=>a.id==='town.round')!.scrimmage!
  const field:Participant[]=[...event.roster,...event.extra!.roster].map((id,i)=>{
    const {face,outfit,kit}=people.entities.find(e=>e.id===id)!.resident!
    return {...qiao,id,face,team:teamAt(i+1),outfit:outfit as Participant['outfit'],toy:kit as Participant['toy'],
      appearance:{look:i%2?'lin':'qiao',height:152+i*10,build:.88+.06*i}}
  })
  const prepared=new Set<Object3D>(),feet=field.map(()=>0),point=new Vector3()
  try{
    view.warm(field,stage=>stage.traverse(o=>{if(o.name==='atelier-face')prepared.add(o)}))
    assert.equal(prepared.size,5)
    const sample=(tick:number)=>view.update(near,tick,DT,field.map((row,i)=>({...row,
      p:[(i-2)*.73,0,1.5*(1-tick/HZ)],velocity:[0,0,-1.5]})))
    sample(0)
    const roots=field.map(r=>scene.getObjectByName('participant:'+r.id)!)
    const skins=roots.map(r=>bone(r,'participant-skin'))
    const base=skins[0].geometry.getAttribute('position'),indices:number[]=[]
    for(let i=0;i<base.count;i++)if(base.getY(i)<.04)indices.push(i)
    const heads=roots.map(face)
    assert.equal(new Set(heads.map(h=>h.skeleton)).size,5)
    for(const h of heads)assert.ok(prepared.has(h))
    for(let tick=1;tick<=90;tick++){
      sample(tick)
      scene.updateMatrixWorld(true)
      for(const [i,skin] of skins.entries()){
        let low=Infinity
        for(const j of indices){
          skin.applyBoneTransform(j,point.fromBufferAttribute(base,j)).applyMatrix4(skin.matrixWorld)
          low=Math.min(low,point.y)
        }
        assert.ok(low>-.006,field[i].id+' through floor '+low)
        if(low<.015)feet[i]++
      }
    }
    feet.forEach((n,i)=>assert.ok(n>76,field[i].id+' contacts '+n))
    const still=heads.map(o=>o.morphTargetInfluences!.slice())
    sample(90)
    assert.deepEqual(heads.map(o=>o.morphTargetInfluences),still)
    view.update(near,91,DT,[])
    assert.equal(scene.children.length,0)
    sample(92)
    roots.forEach((root,i)=>{
      assert.equal(root.parent,scene)
      assert.equal(face(root),heads[i])
      assert.ok(!visible(root,'reading-glasses')&&!visible(root,'team-cap')&&!visible(root,'court-band'))
    })
  }finally{view.dispose();player.dispose()}
})

test('wardrobe / the same save keeps its custom body ID and reel with or without the optional catalogue',async t=>{
  await ready()
  const def=compile([{file:'load',data:{
    schema:1,id:'load',map:'load',title:'换装',spawn:'load.entry',entities:[
      {id:'load.entry',name:'入口',p:[0,.012,1],anchor:{target:[0,1,0]}},
      {id:'load.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[10,.2,10]}}
    ]
  }}],'load')
  const w=new World(def),player=createAvatar(body)
  t.after(()=>{player.dispose();w.dispose()})
  const asset=rows[0].clothes[0].asset,localId=rows[1].clothes[0].asset
  w.run({type:'appearance',model:'custom',asset,outfit:'court',reel:true})
  const saved=structuredClone(w.save())
  const missing=new Wardrobe(player,body),local=specimen('b')
  missing.load=async id=>{
    if(id!==localId)throw Error('model omitted')
    return local.model
  }
  const next=()=>new Promise<void>(ok=>setImmediate(ok))
  // No previous local body may remain visible in place of the restored one.
  w.run({type:'appearance',model:'custom',asset:localId})
  missing.sync(w.state.appearance)
  await next()
  assert.equal(missing.inspect().active,localId)
  assert.ok(player.root.getObjectByName('outer'))
  w.load(saved)
  missing.sync(w.state.appearance)
  await next()
  assert.equal(local.state.retired,1)
  assert.equal(player.root.getObjectByName('outer'),undefined)
  assert.equal(missing.inspect().active,null)
  assert.match(missing.inspect().warning,/内置学生/)
  assert.deepEqual(w.state.appearance,{model:'custom',asset,outfit:'court',reel:true})
  assert.deepEqual(w.save().state.appearance,saved.state.appearance)
  const cast=new Cast(rows,async()=>new ArrayBuffer(1),8,async()=>specimen('a').model)
  const complete=new Wardrobe(player,body,cast)
  complete.sync(w.state.appearance)
  await cast.settle()
  await next()
  assert.equal(complete.inspect().active,asset)
  assert.equal(complete.inspect().warning,'')
  assert.equal(cast.inspect().loaded.length,1)
  assert.ok(player.root.getObjectByName('outer'))
  assert.deepEqual(w.state.appearance,saved.state.appearance)
})
