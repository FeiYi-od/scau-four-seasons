// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {SkinnedMesh,Vector3} from 'three'
import {createAvatar} from '../src/view/avatar'
import {wardrobe} from '../src/view/avatar/wardrobe'
import {socialGestures} from '../src/view/avatar/socialGestures'
import {cadence} from '../src/systems/stride'
import {footSpeed} from '../src/systems/pace'
import cast from '../art/catalog.json'

import {loadGarment as load} from '../scripts/inspection/fitting-room/model'

function nearBelt(mesh:SkinnedMesh){
  const p=mesh.geometry.attributes.position
  const points=new Map<number,Vector3>(),lookup=new Map<string,number>()
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<=.682||p.getY(i)>=1.061||Math.abs(p.getX(i))>=.203)continue
    const point=new Vector3().fromBufferAttribute(p,i)
    points.set(i,point);lookup.set(point.toArray().join(','),i)
    const weights=mesh.geometry.attributes.skinWeight
    const sum=weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)
    assert(Math.abs(1-sum)<1e-6)
  }
  const tri=mesh.geometry.index!
  const edges:{a:number;b:number;len:number}[]=[]
  for(let i=0;i<tri.count;i+=3){
    const a=tri.getX(i),b=tri.getX(i+1)
    if(!points.has(a)||!points.has(b)||!points.has(tri.getX(i+2)))continue
    const len=points.get(a)!.distanceTo(points.get(b)!)
    if(len>.0004)edges.push({a,b,len})
  }
  assert(edges.length>500)
  function measure(){
    const live=new Map<number,Vector3>()
    for(const i of points.keys())live.set(i,mesh.getVertexPosition(i,new Vector3()))
    const error=edges.map(({a,b,len})=>Math.abs(live.get(a)!.distanceTo(live.get(b)!)-len))
    error.sort((a,b)=>a-b)
    return {live,error:error[Math.floor(.99*(error.length-1))]}
  }
  return {lookup,measure}
}

const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
for(const entry of cast.characters.filter(p=>['cen','lin','qiao'].includes(p.id)))for(const locomotion of [false,true]){
  test('garment / '+entry.id+' keeps a continuous moving hem through greeting, stride and deep crouch'+(locomotion?' with clips':''),async()=>{
    const actor=createAvatar(bytes),motion=socialGestures(actor.rig)
    const base=await load(entry.id),suit=wardrobe(base)
    actor.mountModel(suit);actor.setModel('custom')
    const trousers=nearBelt(base.root.getObjectByName('lower') as SkinnedMesh)
    const options=[base]
    for(const item of entry.outer){
      const jacket=await load(item.id)
      suit.attach(jacket);options.push(jacket)
    }
    const checkEye=(model:typeof base,name:string,hidden=false)=>{
      const g=(model.root.getObjectByName(name) as SkinnedMesh).geometry
      assert.equal(g.drawRange.start,0)
      assert.equal(Math.min(g.drawRange.count,g.index!.count),hidden?0:g.index!.count,entry.id+' '+name)
    }
    suit.firstPerson?.(true)
    for(const m of [...options,base]){
      assert(suit.wear(m.appearance!.outfit))
      checkEye(base,'head',true)
      for(const part of ['lower','handL','handR'])checkEye(base,part)
      checkEye(m,'outer')
    }
    suit.firstPerson?.(false)
    checkEye(base,'head')
    for(const model of options){
      const id=model.appearance!.outfit
      assert(suit.wear(id))
      const coat=nearBelt(model.root.getObjectByName('outer') as SkinnedMesh)
      const seam=[...trousers.lookup.keys()].filter(k=>coat.lookup.has(k))
      assert(seam.length>100,id+' has too few matching seam points')
      for(const [motionId,t,angle] of [[1,1.49,0],[2,1.44,0],[3,2.58,0],[4,.59,0],[5,1.5,0],
        [6,1.22,0],[6,.68,Math.PI],[6,.72,Math.PI/2],[6,.95,-Math.PI/2],[6,1.14,2.02]]){
        const walking=motionId===4||motionId===6,low=motionId>=5
        const speed=walking?low?footSpeed(false,1):1.55:0
        const rate=cadence(speed,Math.sin(angle),low?1:0)
        for(let i=26;i>=0;i--){
          const time=t-i/60
          actor.update({locomotion,dt:1/60,time:motionId*8+time+1,speed:speed*Math.cos(angle),strafe:speed*Math.sin(angle),grounded:true,vertical:0,
            action:'free',stridePhase:walking?time*rate%1:0,crouch:low?1:0,pitch:0,looking:.06,
            charge:0,steer:0,release:0,held:null,carry:null,ride:null,ground:{height:()=>0,rise:0}})
          motion(motionId===1?'invite':motionId===2?'guide':motionId===3?'speak':undefined,time)
        }
        actor.root.updateMatrixWorld(true)
        const jacket=coat.measure(),pants=trousers.measure()
        for(const key of seam){
          const a=jacket.live.get(coat.lookup.get(key)!)!,b=pants.live.get(trousers.lookup.get(key)!)!
          assert(a.distanceTo(b)<1e-6,id+' hem separated')
        }
        assert(jacket.error<(low?.018:.009),id+' '+motionId+' '+angle+' jacket edge error '+jacket.error)
        assert(pants.error<(low?.038:walking?.022:.006),id+' '+motionId+' '+angle+' trouser edge error '+pants.error)
      }
    }
    suit.dispose?.()
  })
}
