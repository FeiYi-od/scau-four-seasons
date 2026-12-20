// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {families,tree} from '../src/view/botany/forms'

// Wood consists of tapered open tubes. At a cut tip allow the radius of a
// fine twig. Inside a bole, opposing rays must exit through the bark.
function supported(wood:T.BufferGeometry){
  const index=wood.index!,v=(i:number)=>new T.Vector3().fromBufferAttribute(wood.attributes.position,index.getX(i))
  const faces=Array.from({length:index.count/3},(_,i)=>new T.Triangle(v(i*3),v(i*3+1),v(i*3+2)))
  const q=new T.Vector3(),ray=new T.Ray()
  function exits(a:number){
    ray.direction.set(Math.cos(a),0,Math.sin(a))
    return faces.some(t=>ray.intersectTriangle(t.c,t.b,t.a,true,q)&&q.distanceToSquared(ray.origin)<.29**2)
  }
  return (root:T.Vector3)=>{
    ray.origin.copy(root)
    return faces.some(t=>t.closestPointToPoint(root,q).distanceToSquared(root)<.005**2)||
      [0,.6,1.2,1.8,2.4].some(a=>exits(a)&&exits(a+Math.PI))
  }
}

test('crowns / every spray grows from wood and retains its root, tip and atlas across detail levels',()=>{
  for(const compact of [false,true])for(const family of families){
    let closer:Set<string>|undefined
    for(const band of [0,1,2]){
      const {wood,leaves}=tree(family,band,compact),touches=supported(wood)
      const {position,uv,color}=leaves.attributes
      const centre=(i:number)=>new T.Vector3().fromBufferAttribute(position,i)
      const ids=new Set<string>()
      // Rows run across each vein. Elbow rows may be omitted in a distant
      // mesh, but the first opaque pixel and growing tip must stay in place.
      for(let i=1;i<position.count;i+=3){
        const root=centre(i),phase=color.getY(i),u=uv.getX(i),v=uv.getY(i)
        assert.equal(u%.25,.125)
        assert.ok(v%.5<.06)
        assert.ok(touches(root),family+' band '+band+' at '+root.toArray())
        while(i+3<position.count&&color.getY(i+3)===phase)i+=3
        assert.ok(uv.getY(i)%.5>.49)
        const id=[...root.toArray(),...centre(i).toArray(),phase,u,v].join(',')
        assert.ok(!ids.has(id))
        assert.ok(!closer||closer.has(id),family+' band '+band+' has an unrelated spray')
        ids.add(id)
      }
      assert.ok(ids.size>0&&(!closer||ids.size<closer.size))
      closer=ids
    }
  }
})

test('crowns / a change of tier removes only the exact triangles retired by the wind and depth shaders',()=>{
  for(const compact of [false,true])for(const family of families){
    const near=tree(family,0,compact).leaves
    for(const band of [1,2]){
      const next=tree(family,band,compact).leaves
      const {color}=near.attributes
      let vertex=0
      const indices=new Map<number,number>()
      for(let i=0;i<color.count;i++){
        const last=color.getZ(i)
        assert.ok(last===0||last===1||last===2)
        if(last<band)continue
        indices.set(i,vertex)
        for(const [key,a] of Object.entries(near.attributes)){
          const b=next.getAttribute(key)
          for(let j=0;j<a.itemSize;j++)assert.equal(a.getComponent(i,j),b.getComponent(vertex,j),family+' '+band+' '+key)
        }
        vertex++
      }
      assert.equal(vertex,next.attributes.position.count)
      // A partially retired triangle would interpolate the wrong fade.
      let index=0
      for(let i=0;i<near.index!.count;i+=3){
        const last=color.getZ(near.index!.getX(i))
        for(let j=i;j<i+3;j++){
          const source=near.index!.getX(j)
          assert.equal(color.getZ(source),last)
          if(last>=band)assert.equal(indices.get(source),next.index!.getX(index++))
        }
      }
      assert.equal(index,next.index!.count)
    }
  }
})
