// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile,CompileError} from '../src/content/compiler'
import {PackSchema,type Entity,type Vec} from '../src/content/schema'
import {envelope,insideLathe,latheMesh,validProfile,type Rotational} from '../src/content/lathe'
import {editable,restriction} from '../src/authoring/edits'
import {space} from '../src/authoring/diagnose'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {delta,dot} from '../src/kernel/math'
import {prop} from '../src/view/props'
import {Mesh} from 'three'
await ready()

const bowl:Rotational={mode:'fixed',shape:'lathe',sides:16,surface:'stone',
  profile:[[-.5,.28],[-.33,.28],[.26,.67],[.5,.72],[.5,.61],[.17,.53],[.08,.38]]}
const urn:Entity={id:'yard.urn',name:'花缸',p:[0,.5,-3],body:bowl,view:{kind:'lathe'}}
function definition(...props:Entity[]){
  return compile([{file:'yard.json',data:{schema:1,id:'yard',map:'yard',title:'制陶场',spawn:'yard.at',entities:[
    {id:'yard.at',name:'开始',p:[0,.012,0],anchor:{target:[0,.5,-4]}},
    {id:'yard.pad',name:'地坪',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[32,.2,32]}},...props
  ]}}],'yard')
}
test('lathe / reject crossed, backtracking and degenerate meridians at the author boundary',()=>{
  const entity=PackSchema.shape.entities.element
  assert(entity.safeParse(urn).success&&editable(urn)&&validProfile(bowl.profile))
  for(const profile of [
    [[0,1]],[[0,1],[0,2]],[[0,1],[1,1],[.25,1]],[[0,.2],[1,1],[.5,.8],[.7,.2]],
    [[0,.3],[.5,0],[1,.3]],[[0,0],[1,0]],[[0,1],[.1,1],[.10001,1]]
  ])assert(!entity.safeParse({...urn,body:{...bowl,profile}}).success,JSON.stringify(profile))
  for(const change of [{mode:'dynamic'},{mode:'kinematic'},{sides:7},{sides:64.1}])
    assert(!entity.safeParse({...urn,body:{...bowl,...change}}).success)
  const wrong:Entity={...urn,view:{kind:'box'}}
  assert.equal(restriction(wrong),'shape-mismatch')
  assert.throws(()=>definition(wrong),e=>e instanceof CompileError&&e.issues.some(q=>q.code==='lathe-view'))
})
test('lathe / shared mesh is a closed, outward wound two-manifold, including both axis poles',()=>{
  for(const body of [bowl,{...bowl,profile:[[0,0],[.6,.7],[1,0]]} as Rotational]){
    const {vertices,indices}=latheMesh(body)
    const v=(i:number)=>Array.from(vertices.slice(i*3,i*3+3)) as Vec
    const cross=([a,b,c]:Vec,[d,e,f]:Vec):Vec=>[b*f-c*e,c*d-a*f,a*e-b*d]
    const edges=new Map<string,number>()
    let volume=0
    for(let i=0;i<indices.length;i+=3){
      const [a,b,c]=Array.from(indices.slice(i,i+3)),x=v(a),y=v(b),z=v(c)
      assert(Math.hypot(...cross(delta(y,x),delta(z,x)))>1e-6)
      volume+=dot(x,cross(y,z))/6
      for(const [j,k] of [[a,b],[b,c],[c,a]])edges.set(j+'-'+k,(edges.get(j+'-'+k)??0)+1)
    }
    assert(volume>0)
    for(const [key,n] of edges){
      assert.equal(n,1);assert.equal(edges.get(key.split('-').reverse().join('-')),1)
    }
    const mesh=prop({...urn,body}).children[0]
    assert(mesh instanceof Mesh)
    assert.deepEqual(mesh.geometry.getAttribute('position').array,vertices)
    assert.deepEqual(mesh.geometry.getIndex()?.array,indices)
  }
})
test('lathe / open lip, foot clearance and soil are shared by Rapier, picking and editing',()=>{
  const w=new World(definition(urn)),p=w.physics
  try{
    assert.equal(space(w,urn).floor?.id,'yard.pad')
    assert.deepEqual(envelope(bowl),[1.44,1,1.44])
    assert.equal(p.support([0,1.1,-3],.01,1)?.id,urn.id)
    assert(Math.abs(p.support([0,1.1,-3],.01,1)!.y-.58)<.002)
    assert(Math.abs(p.support([.66,1.1,-3],.01,1)!.y-1)<.002)
    assert(!p.box([.54,.11,-3],[.19,.14,.17],[]))
    assert.equal(p.box([.63,.81,-3],[.17,.12,.17],[]),urn.id)
    assert(insideLathe(bowl,[0,0,0])&&insideLathe(bowl,[.645,.4,0]))
    assert(!insideLathe(bowl,[0,.4,0])&&!insideLathe(bowl,[.61,-.4,0]))
  }finally{w.dispose()}
})
test('lathe / detect both surface intersections and completely buried objects without filling the recess',()=>{
  const box=(p:Vec):Entity=>({id:'yard.cube',name:'方块',p,body:{shape:'box',mode:'fixed',size:[.1,.1,.1]},view:{kind:'box'}})
  for(const item of [box([0,.42,-3]),box([.575,.75,-3])]){
    const w=new World(definition(urn,item))
    try{
      for(const e of [urn,item])assert.throws(()=>space(w,e),/space-conflict/)
    }finally{w.dispose()}
  }
  const item=box([0,.63,-3]),w=new World(definition(urn,item))
  try{
    assert.equal(space(w,urn).floor?.id,'yard.pad')
    assert.equal(space(w,item).floor?.id,urn.id)
  }finally{w.dispose()}
})
