// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {SkinnedMesh,Vector3} from 'three'
import {createAvatar} from '../src/view/avatar'
import {DT} from '../src/kernel/protocol'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer

test('both eye patches share all edges, turn rigidly with the skull and fit one opaque skin',()=>{
  const player=createAvatar(data)
  try{
    const mesh=player.root.getObjectByName('player-skin') as SkinnedMesh
    const g=mesh.geometry,ix=g.index!,{position:p,normal:n}=g.attributes
    assert(!Array.isArray(mesh.material)&&!mesh.material.transparent&&g.groups.length===0)
    assert(ix.count/3<=20000)
    const head=mesh.skeleton.bones.indexOf(player.rig.head)
    const eyes:number[][]=[[],[]],weld=new Map<string,number>(),edge=new Map<number,number>()
    const ids=new Int32Array(p.count),patch=new Set<number>()
    const point=(i:number)=>new Vector3().fromBufferAttribute(p,i)
    // UV islands can duplicate positions. Count the incident triangles
    // by spatial edge so that a missing split cannot hide on an atlas seam.
    for(let i=0;i<p.count;i++){
      const q=point(i)
      const key=q.toArray().map(x=>Math.round(1e6*x)).join('/')
      ids[i]=weld.get(key)??i;weld.set(key,ids[i])
      const dx=Math.abs(q.x)-.0332,dy=q.y-1.6291-.039*dx
      if(q.z>-.055||Math.abs(dx)>.021||Math.abs(dy)>.012)continue
      patch.add(ids[i])
      if(Math.abs(dx)>.006||Math.abs(dy)>.0041)continue
      assert.equal(g.attributes.skinIndex.getX(i),head)
      assert.equal(g.attributes.skinWeight.getX(i),1)
      // The old sloping face sheared the pupil in a three-quarter view.
      assert(Math.abs(n.getY(i))<.48)
      eyes[q.x<0?0:1].push(i)
    }
    for(let i=0;i<ix.count;i+=3){
      const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2)
      if(!patch.has(ids[a])&&!patch.has(ids[b])&&!patch.has(ids[c]))continue
      assert(point(b).sub(point(a)).cross(point(c).sub(point(a))).z<0)
      for(const [x,y] of [[a,b],[b,c],[c,a]]){
        if(!patch.has(ids[x])&&!patch.has(ids[y]))continue
        const key=Math.min(ids[x],ids[y])*65536+Math.max(ids[x],ids[y])
        edge.set(key,(edge.get(key)??0)+1)
      }
    }
    for(const count of edge.values())assert.equal(count,2)
    for(const group of eyes)assert(group.length>=9)
    const indices=eyes.flat()
    for(const sign of [-1,1]){
      player.update({dt:DT,time:2.41,speed:0,strafe:0,grounded:true,vertical:0,action:'free',pitch:.42,
        charge:0,release:0,steer:0,carry:null,held:null,ride:null,looking:sign*.91})
      player.root.updateMatrixWorld(true)
      const local=player.rig.head.matrixWorld.clone().invert()
      for(const i of indices){
        const posed=mesh.applyBoneTransform(i,point(i)).applyMatrix4(local)
        const atRest=point(i).applyMatrix4(mesh.skeleton.boneInverses[head])
        assert(posed.distanceTo(atRest)<1e-5)
      }
    }
  }finally{player.dispose()}
})
