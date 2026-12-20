// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Raycaster,SkinnedMesh,Vector3} from 'three'
import {basePortrait,looks} from '../src/content/portrait'
import {playerHeight} from '../src/systems/playerPortrait'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {readCage} from '../src/view/atelier/cage'
import {frameRig} from '../src/view/atelier/frameRig'
import {neckline} from '../src/view/atelier/join'
import {bindHead} from '../src/view/atelier/model'
import {proportion} from '../src/view/atelier/surface'
import {torso} from '../src/view/atelier/torso'

const bytes=(name:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+name+'.bin.gz'))).buffer
const player=bytes('player'),cage=readCage(bytes('atelier'))
const idle:AvatarFrame={action:'free',dt:1/60,time:1.39,speed:0,strafe:0,vertical:0,grounded:true,
  charge:0,release:0,steer:0,pitch:0,looking:0,carry:null,ride:null,held:null}

function profile(skin:SkinnedMesh,head:SkinnedMesh,label:string){
  // Measure the posed surfaces in world metres, including the workshop's
  // nonuniform root scale and the playable body's moving collar.
  const point=(mesh:SkinnedMesh,i:number)=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld)
  const rim=neckline(skin.geometry).indices.map((index,j)=>{
    const a=point(skin,index),b=point(head,cage.tag.length+j)
    assert.ok(a.distanceTo(b)<1e-6,label+' split at collar edge '+j)
    return a
  })
  const xs=rim.map(v=>v.x),x=(Math.min(...xs)+Math.max(...xs))/2
  // Intersect the welded loop with the median plane. Forward is -Z.
  const crossings=rim.flatMap((v,i)=>{
    const w=rim[(i+1)%rim.length]
    if((v.x<x)===(w.x<x))return []
    return [v.clone().lerp(w,(x-v.x)/(w.x-v.x))]
  })
  assert.ok(crossings.length>=2,label+' missing neck section')
  const front=crossings.sort((a,b)=>a.z-b.z)[0]
  const ray=new Raycaster(new Vector3(),new Vector3(0,0,1))
  function z(mm:number){
    ray.ray.origin.set(x,front.y+mm*.001,front.z-.15)
    const hit=ray.intersectObjects([skin,head],false)[0]
    assert.ok(hit,label+' open profile at '+mm+' mm')
    return hit.point.z
  }
  // A forward ridge can hide behind continuous vertex normals. Compare
  // the silhouette with its local chord from the shirt to below the jaw.
  const lower=z(-26),upper=z(14)
  for(const mm of [0,-5,5]){
    const line=lower+(upper-lower)*(mm+26)/40
    const depth=mm===0?front.z:z(mm)
    const ridge=1000*(line-depth)
    assert.ok(ridge<2.5,label+' throat protrudes '+ridge.toFixed(2)+' mm at offset '+mm+' mm')
  }
}

for(const scene of ['workshop','player'])test('atelier / '+scene+' keeps a smooth throat across portrait changes',t=>{
  const body=createAvatar(player.slice(0)),skin=body.rig.hip.parent as SkinnedMesh
  const desk=scene==='workshop'?{cut:torso(skin.geometry),frame:frameRig(skin)}:undefined
  t.after(()=>{
    desk?.frame.dispose()
    desk?.cut.fit(skin)
    desk?.cut.dispose()
    body.dispose()
  })
  for(const look of [...looks,looks[0]]){
    const p=basePortrait(look)
    const attire=p.bodyFrame>.5?'relay':'sprig'
    body.setOutfit(attire)
    let model:ReturnType<typeof bindHead>|undefined
    if(desk){
      body.root.scale.set(p.build,proportion(p).bodyY,p.build)
      desk.cut.fit(skin,p)
      desk.frame.fit(p.bodyFrame,0,p)
      model=bindHead(cage,p,body.rig,skin,true,true)
    }else body.setPortrait(cage,{...p,attire,height:playerHeight})
    try{
      for(let i=0;i<15;i++)body.update(idle)
      if(desk){
        desk.frame.pose(0,0)
        body.rig.head.quaternion.identity()
        model?.pose(0,0,0,0,.123,idle.time)
      }
      body.root.updateMatrixWorld(true)
      skin.skeleton.update()
      const head=body.root.getObjectByName('atelier-face')
      assert.ok(head instanceof SkinnedMesh)
      profile(skin,head,scene+' '+look)
    }finally{model?.dispose()}
  }
})
