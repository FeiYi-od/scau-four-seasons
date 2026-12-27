// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {encode} from '../scripts/inspection/ascent/encode'
import {ContactLayers} from '../src/content/contactLayers'
import {Roads} from '../src/content/roads'
import {SurfaceData} from '../src/content/surface'
import type {Vec} from '../src/content/schema'
import {RoadPlanner} from '../src/systems/roadPlanner'

function pack(header:object,...tail:Buffer[]){
  const h=Buffer.from(JSON.stringify(header)),bytes=Buffer.concat([Buffer.alloc(4),h,...tail])
  bytes.writeUInt32LE(h.length)
  return bytes
}

// An empty 16 m square. The cost table was generated before adding a wall
// with a lintel, walkable sill and gap. The wall straddles a page boundary.
function block(grade:number,axis=7.93,transpose=false){
  const road=new Roads(pack({schema:1,x:0,z:0,cols:17,rows:17,roads:[],crossings:[],viaduct:[]},
    Buffer.alloc(17*17+8,12)))
  const wall=(lo:number,hi:number,a:number,b:number)=>{
    const point=(y:number,t:number):Vec=>transpose?[t,y,axis]:[axis,y,t]
    const p=point(lo,a),q=point(hi,a),r=point(hi,b),s=point(lo,b)
    return [[p,q,r],[r,s,p]].map(triangle=>({kind:'wall',triangle}))
  }
  const {rows,parts}=encode('arcade',8,[...wall(-.4,.72,2,6),...wall(-.4,.72,10,14),
    ...wall(2.4,4,6,10),...wall(0,.18,6,10)])
  const sha='d'.repeat(64),ref={path:'campus/arcade.bin.gz',bytes:500,sha256:sha}
  const layers=new ContactLayers({contact:{...ref,path:'contact'},geometry:{...ref,path:'mesh'},layers:[ref],textures:[]},
    [pack({schema:1,name:'arcade',geometry:sha,contact:sha,supports:[],pages:rows},...parts)])
  const n=17*17,bytes=Buffer.alloc(2*n+Math.ceil(n/8)+32)
  for(let i=0;i<n;i+=17){bytes[i]=grade;bytes[n+i]=grade>>8}
  return new SurfaceData(pack({schema:1,x:0,z:0,width:16,height:16,tile:8,step:1,trees:0,pages:[]},bytes),
    road,undefined,undefined,layers)
}

test('roads / bypass a signed wall after export without closing the gate or rewriting the road grid',()=>{
  const data=block(0),g=data.roads!,planner=new RoadPlanner(data)
  const a:Vec=[3,0,4],b:Vec=[13,0,4],k=g.cell(8,4),gap=g.cell(8,8)
  assert(!planner.allowed(k)&&!planner.allowed(k,{riding:true}))
  assert(planner.allowed(gap)&&planner.allowed(gap,{riding:true}))
  assert(!planner.clear(a,b))
  assert(planner.clear([3,0,8],[13,0,8]))
  const route=planner.route(a,b)
  assert(route&&route.distance>10)
  for(let i=1;i<route.points.length;i++)assert(planner.clear(route.points[i-1],route.points[i]))
  assert.equal(g.cost[k],12)
  assert(!new RoadPlanner(data).allowed(k))
  // Same XZ, different elevation. The retaining face lies below this grade.
  const upper=new RoadPlanner(block(100))
  assert(upper.allowed(k)&&upper.allowed(gap))
  // Move onto the upper storey. Now the lintel itself crosses the path.
  const roof=new RoadPlanner(block(260))
  assert(roof.allowed(k)&&!roof.allowed(gap))
})

test('roads / a wall beside any outer edge cannot borrow a neighbour from another row',()=>{
  for(const flip of [false,true])for(const edge of [0,16])for(const warm of [false,true]){
    const axis=edge===0?1:15
    const s=block(0,axis,flip),g=s.roads!,p=new RoadPlanner(s)
    const at=(x:number,z:number):Vec=>flip?[z,0,x]:[x,0,z]
    if(warm)for(const [x,,z] of [at(axis,4),at(edge,8),at(16-edge,4)])p.allowed(g.cell(x,z))
    for(let i=0;i<2;i++){
      assert(!p.needsWallApproach(at(edge===0?-1:17,4)))
      assert(!p.needsWallApproach(at(Number.NaN,4)))
      assert(p.needsWallApproach(at(edge,4)))
      assert(!p.needsWallApproach(at(edge,8)))
      assert(!p.needsWallApproach(at(16-edge,4)))
    }
  }
})
