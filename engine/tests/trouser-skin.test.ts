// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {SkinnedMesh,Vector3} from 'three'
import {createAvatar} from '../src/view/avatar'
import {anatomy} from '../src/view/avatar/identity'
import {parts} from '../src/view/avatar/model'
import {loadGarment} from '../scripts/inspection/fitting-room/model'

const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer

for(const id of ['player','cen','lin','qiao']){
  test('trousers / '+id+' keeps the knee rounded, the inner rows ordered and UV seams closed',async t=>{
    const avatar=createAvatar(bytes),rig=avatar.rig
    t.after(()=>avatar.dispose())
    const model=id==='player'?undefined:await loadGarment(id)
    t.after(()=>model?.dispose?.())
    model?.update?.(rig)
    const skin=model?model.root.getObjectByName('lower'):rig.hip.parent
    assert(skin instanceof SkinnedMesh)
    // A 100-degree running bend with the bisector pointing down. Isolate
    // cloth deformation from stride blending, IK and the ground solver.
    const angle=50*Math.PI/180
    rig.hip.position.y=anatomy.hip
    for(const side of ['L','R'] as const){
      const thigh=rig[`thigh${side}`],knee=rig[`knee${side}`],shin=rig[`shin${side}`]
      thigh.position.set(side==='L'?-.089:.089,anatomy.hip,0)
      thigh.rotation.x=angle
      knee.position.set(0,-anatomy.thigh,0).applyQuaternion(thigh.quaternion).add(thigh.position)
      shin.position.copy(knee.position)
      shin.rotation.x=-angle
    }
    avatar.root.updateMatrixWorld(true)
    ;(skin.onBeforeRender as ()=>void)()
    const {position:p,skinWeight:w}=skin.geometry.attributes,tri=skin.geometry.index!
    const rest=new Map<number,Vector3>(),live=new Map<number,Vector3>(),seams=new Map<string,Vector3>()
    let front=0,checked=0,duplicates=0
    for(let i=0;i<p.count;i++){
      if(p.getY(i)<.32||p.getY(i)>.68)continue
      const side=p.getX(i)<0?'L':'R'
      const local=new Vector3().fromBufferAttribute(p,i)
      const key=local.toArray().join(',')
      local.applyMatrix4(skin.skeleton.boneInverses[parts.indexOf(`knee${side}`)])
      const point=skin.getVertexPosition(i,new Vector3()).sub(rig[`knee${side}`].position)
      assert(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-6)
      const other=seams.get(key)
      if(other){duplicates++;assert(other.distanceTo(point)<1e-6)}
      else seams.set(key,point)
      if(Math.abs(local.y)<.01&&local.z<-.06)front=Math.max(front,-point.z)
      if(Math.abs(local.y)<.112&&local.z>.04){rest.set(i,local);live.set(i,point)}
    }
    for(let i=0;i<tri.count;i++){
      const a=tri.getX(i),b=tri.getX(i%3===2?i-2:i+1)
      const u=rest.get(a),v=rest.get(b)
      if(!u||!v)continue
      // Only compare edges running along the leg, away from the side seam.
      const dy=v.y-u.y
      if(Math.abs(dy)<.004||Math.abs(v.z-u.z)>.2*Math.abs(dy))continue
      checked++
      assert((live.get(b)!.y-live.get(a)!.y)/dy>0,'inverted knee fold')
    }
    assert(checked>100&&front>.06&&duplicates>0,`edges ${checked}, radius ${front}, seams ${duplicates}`)
  })
}
