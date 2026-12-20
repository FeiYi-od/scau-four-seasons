// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Ray,Scene,SkinnedMesh,Vector3} from 'three'
import {DT,HZ} from '../src/kernel/protocol'
import {createAvatar} from '../src/view/avatar'
import {ParticipantView,type Participant} from '../src/view/participants'

// At each finger vertex, measure the lateral gap to the outermost trouser
// triangle at the same height and depth. A negative gap is a penetration.
function clearance(skin:SkinnedMesh,side:number){
  const {position,sleeve}=skin.geometry.attributes,index=skin.geometry.index!
  const ray=new Ray(new Vector3(),new Vector3(-side,0,0)),hit=new Vector3()
  const fingers:Vector3[]=[],leg:Vector3[]=[]
  for(let i=0;i<position.count;i++){
    const y=position.getY(i),x=side*position.getX(i)
    if(y>.895||y<.57||x<.03)continue
    const p=new Vector3()
    if(sleeve.getX(i)>.79&&x>.22)fingers.push(p)
    else if(sleeve.getX(i)<.2)leg[i]=p
    else continue
    skin.applyBoneTransform(i,p.fromBufferAttribute(position,i))
  }
  let gap=Infinity
  for(let i=0;i<index.count;i+=3){
    const a=leg[index.getX(i)],b=leg[index.getX(i+1)],c=leg[index.getX(i+2)]
    if(!a||!b||!c)continue
    const y0=Math.min(a.y,b.y,c.y),y1=Math.max(a.y,b.y,c.y)
    const z0=Math.min(a.z,b.z,c.z),z1=Math.max(a.z,b.z,c.z)
    for(const p of fingers){
      if(p.y<y0||p.y>y1||p.z<z0||p.z>z1)continue
      ray.origin.set(side,p.y,p.z)
      if(ray.intersectTriangle(a,b,c,false,hit))gap=Math.min(gap,side*(p.x-hit.x))
    }
  }
  return gap
}

test('dialogue / both hands clear the shorts between phrases and on release to a side listener',()=>{
  const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
  const player=createAvatar(data),scene=new Scene(),view=new ParticipantView(scene,player,false)
  const person:Participant={id:'town.yang',face:'yang',outfit:'court',team:'none',p:[0,0,0],
    velocity:[0,0,0],yaw:0,pitch:0,observing:true,gesture:'speak'}
  try{
    for(const side of [1,-1]){
      const ticks=side>0?[79,81,83,121,123,125,127,129,131,133,248,249,250]:[209,211,213,215]
      const yaw=-1.5*side
      for(let tick=0;tick<=ticks[ticks.length-1];tick++){
        view.update([-2*Math.sin(yaw),0,-2*Math.cos(yaw)],tick,DT,[{...person,wave:(100+tick)/HZ}])
        if(!ticks.includes(tick))continue
        scene.updateMatrixWorld(true)
        const gap=clearance(scene.getObjectByName('participant-skin') as SkinnedMesh,side)
        assert.ok(Number.isFinite(gap)&&gap>.003,'gap '+gap+' at '+tick+' on side '+side)
      }
    }
  }finally{view.dispose();player.dispose()}
})
