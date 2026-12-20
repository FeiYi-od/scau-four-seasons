// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Mesh,SkinnedMesh,Vector3} from 'three'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {checkCommand} from '../src/kernel/protocol'
import {outfits} from '../src/systems/persona'
import {makeHuman} from '../src/view/avatar/human'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer

test('wardrobe / the agent can inspect and restore every cut without changing equipment or pose',async()=>{
  await ready()
  const map=compile([{file:'studio.json',data:{schema:1,id:'stage',map:'fitting',title:'Studio',spawn:'stage.start',entities:[
    {id:'stage.start',name:'Start',p:[2,0,4],anchor:{target:[1,1,0],travel:true}},
    {id:'stage.pad',name:'Floor',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[14,.2,14]}}
  ]}}],'fitting')
  const w=new World(map),copy=new World(map),control=new World(map)
  try{
    w.advance(30)
    w.run({type:'appearance',reel:true},'agent')
    // run() includes a physics step. Even a stationary capsule settles
    // on its support, so compare identical elapsed ticks in a bare world.
    control.advance(w.state.tick)
    assert.deepEqual(w.describeActor().outfits,[...outfits])
    for(const outfit of [...outfits.slice(1),outfits[0]]){
      const facts=w.run({type:'appearance',outfit},'agent')
      assert(facts.some(x=>x.type==='appearance.changed'&&x.origin==='agent'))
      assert.equal(w.describeActor().appearance.outfit,outfit)
      assert.equal(w.describeActor().appearance.model,'human')
      assert(w.describeActor().appearance.reel)
      control.advance(1)
      assert.deepEqual(w.actor.p,control.actor.p)
      copy.resume(w.save())
      assert.deepEqual(copy.describeActor().appearance,w.describeActor().appearance)
    }
    assert.equal(checkCommand({type:'appearance',outfit:'expired'}),'invalid-outfit')
  }finally{copy.dispose();w.dispose();control.dispose()}
})

test('wardrobe / clothing, headgear, arms and an imported body have exclusive attachments',()=>{
  const p=makeHuman(data)
  const mesh=(name:string)=>p.root.getObjectByName(name) as Mesh|undefined
  const active=(name:string)=>!!mesh(name)?.visible&&mesh(name)!.geometry.drawRange.count>0
  const bone=p.rig.sleeveR
  const outlet=bone.getObjectByName('line-outlet')!
  const scratch=new Vector3()
  try{
    for(const model of ['human','kite','custom'] as const)for(const style of outfits){
      for(const line of [false,true])for(const near of [false,true])for(const hood of [false,true]){
        const human=model==='human',kite=model==='kite',reel=kite||line
        p.rig.helmet.visible=false
        p.setOutfit(style);p.setMask(hood);p.firstPerson(near)
        p.setLine(line);p.setModel(model)
        assert.equal(active('silk-knit'),human&&hood&&!near)
        assert.equal(active('silk-yarn'),human&&hood&&!near)
        assert.equal(active('silk-eyes'),human&&hood&&!near)
        assert.equal(active('silk-neck'),human&&hood&&!near)
        assert.equal(active('shell'),kite&&!near)
        assert.equal(active('field-pack'),human&&style==='expedition')
        assert.equal(active('team-cap'),human&&style==='varsity'&&!hood&&!near)
        assert.equal(active('court-band'),human&&style==='court'&&!hood&&!near)
        assert.equal(active('tension-rig'),human&&style==='weave')
        assert.equal(active('tension-right'),human&&style==='weave'&&!reel)
        assert.equal(active('tension-left'),human&&style==='weave'&&!reel)
        assert.equal(active('knit-right'),human&&style==='varsity'&&!reel)
        assert.equal(active('knit-left'),human&&style==='varsity'&&!reel)
        assert.equal(active('oxford-collar'),human&&style==='scholar'&&!hood&&!near)
        assert.equal(active('oxford-cuffs'),human&&style==='scholar'&&!reel)
        assert.equal(active('camp-collar'),human&&style==='kapok'&&!hood&&!near)
        assert.equal(active('canvas-sling'),human&&style==='kapok'&&!near)
        assert.equal(active('fleece-hood'),human&&style==='mist'&&!hood&&!near)
        assert.equal(active('fleece-cuffs'),human&&style==='mist'&&!reel)
        assert.equal(active('sprig-collar'),human&&style==='sprig'&&!hood&&!near)
        assert.equal(active('relay-collar'),human&&style==='relay'&&!hood&&!near)
        assert.equal(active('wrist-launcher'),reel)
        assert.equal(active('wrist-launcher-left'),reel)
        assert.equal(outlet.parent,bone)
        assert(outlet.getWorldPosition(scratch).distanceTo(bone.localToWorld(new Vector3(.059,-.23,-.006)))<1e-6)
      }
    }
    p.setModel('human');p.setMask(false);p.setOutfit('varsity')
    p.rig.helmet.visible=true;p.rig.helmet.userData.inHand=false;p.firstPerson(false)
    assert(!active('team-cap'))
    p.rig.helmet.userData.inHand=true;p.firstPerson(false)
    assert(active('team-cap'))
    assert.equal(p.root.getObjectsByProperty('name','silk-knit').length,1)
  }finally{p.dispose()}
})

test('daywear / two reusable fabric pieces, with both cuffs following their own wrists',()=>{
  const p=makeHuman(data)
  const installed=new Map<string,Mesh>()
  let released=0
  try{
    const skin=(p.root.getObjectByName('player-skin') as SkinnedMesh).skeleton
    for(const [style,top,detail] of [
      ['scholar','oxford-collar','oxford-cuffs'],
      ['kapok','camp-collar','canvas-sling'],
      ['mist','fleece-hood','fleece-cuffs']
    ] as const){
      assert(!p.root.getObjectByName(top)&&!p.root.getObjectByName(detail))
      p.setOutfit(style)
      let faces=0
      for(const name of [top,detail]){
        const part=p.root.getObjectByName(name) as Mesh
        assert(part.visible&&part.castShadow&&part.receiveShadow)
        faces+=part.geometry.index!.count/3
        assert(part.geometry.attributes.position.array.every(Number.isFinite))
        installed.set(name,part)
        part.geometry.addEventListener('dispose',()=>released++)
      }
      assert(faces>0&&faces<=2200)
      if(style!=='kapok'){
        const pair=installed.get(detail) as SkinnedMesh
        assert.equal(pair.skeleton,skin)
        const {position,skinWeight:w,skinIndex:j}=pair.geometry.attributes
        const sides=new Set()
        for(let i=0;i<position.count;i++){
          const side=position.getX(i)<0?'L':'R'
          assert.equal(skin.bones[j.getX(i)],p.rig[side==='L'?'wristL':'wristR'])
          assert(w.getX(i)>.5&&Math.abs(w.getX(i)+w.getY(i)-1)<1e-6)
          if(w.getY(i)>.01)sides.add(side)
        }
        assert.equal(sides.size,2)
      }
      p.setOutfit('home');p.setOutfit(style)
      for(const name of [top,detail])assert.equal(p.root.getObjectByName(name),installed.get(name))
    }
  }finally{p.dispose()}
  assert.equal(released,6)
})

test('daywear / open collars share one fitting each and leave the throat clear',()=>{
  const p=makeHuman(data)
  try{
    for(const style of ['sprig','relay'] as const){
      p.setOutfit(style)
      const item=p.root.getObjectByName(style+'-collar') as Mesh
      assert.equal(item.parent,p.rig.thorax)
      assert(!Array.isArray(item.material))
      const {position}=item.geometry.attributes
      assert(position.array.every(Number.isFinite))
      assert(item.geometry.index!.count/3<=1800)
      let left=0,right=0,brooch=0
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
        if(z<-.063&&y>.199){
          assert(Math.abs(x)>.015)
          if(x<0)left++
          else right++
        }
        if(x<-.06&&y<.19&&z<-.122)brooch++
      }
      assert(left>10&&right>10)
      assert.equal(brooch>0,style==='sprig')
      p.setOutfit('weave');p.setOutfit(style)
      assert.equal(p.root.getObjectByName(style+'-collar'),item)
    }
  }finally{p.dispose()}
})

test('wardrobe / the cloth follows the jaw, bends under the chin and the eye pieces close on the wearer’s blink',()=>{
  const p=makeHuman(data)
  const mesh=(name:string)=>p.root.getObjectByName(name) as Mesh
  const body=mesh('player-skin')
  const active=(name:string)=>mesh(name).visible&&mesh(name).geometry.drawRange.count>0
  p.firstPerson(false)
  const full=body.geometry.drawRange.count
  let released=0
  try{
    p.setOutfit('weave');p.setMask(true)
    const face=mesh('silk-knit'),eyes=mesh('silk-eyes'),neck=mesh('silk-neck') as SkinnedMesh
    const masked=body.geometry.drawRange.count
    assert(masked<full)
    assert.equal(face.parent,p.rig.head)
    const {position}=face.geometry.attributes
    function profile(y:number){
      let tip=0
      for(let i=0;i<position.count;i++){
        if(Math.abs(position.getY(i)-y)<.003&&Math.abs(position.getX(i))<.004)
          tip=Math.max(tip,-position.getZ(i))
      }
      return tip
    }
    assert(profile(.043)>.117)
    assert(profile(.043)>profile(-.012)+.007)
    assert(profile(.043)>profile(.095)+.005)
    const w=neck.geometry.attributes.skinWeight
    let blended=0
    for(let i=0;i<w.count;i++){
      assert(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-6)
      if(w.getY(i)>.18)blended++
    }
    assert(blended>60)
    for(const openness of [0,.35,.92,1,.41,0]){
      p.setEyes(.12,-.04,openness)
      assert.equal(eyes.morphTargetInfluences![0],openness)
    }
    const open=eyes.geometry.attributes.position,closed=eyes.geometry.morphAttributes.position![0]
    let motion=0
    for(let i=0;i<open.count;i++)motion=Math.max(motion,Math.abs(open.getY(i)-closed.getY(i)))
    assert(motion>.022&&motion<.05)
    for(const style of ['visor','silk','visor','silk'] as const){
      p.setMask(true,style)
      p.firstPerson(true)
      assert(body.geometry.drawRange.count<masked)
      for(const id of ['silk-hood','silk-shield','silk-knit','silk-yarn','silk-eyes','silk-neck'])
        assert(!active(id),id)
      p.firstPerson(false)
      assert.equal(body.geometry.drawRange.count,masked)
      assert.equal(active('silk-shield'),style==='visor')
      assert.equal(active('silk-knit'),style==='silk')
      assert(active('silk-neck'))
    }
    p.setMask(false)
    assert.equal(body.geometry.drawRange.count,full)
    assert.equal(mesh('silk-knit'),face)
    for(const obj of [eyes,face,neck])obj.geometry.addEventListener('dispose',()=>released++)
  }finally{p.dispose()}
  assert.equal(released,3)
})
