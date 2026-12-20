// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {compile,hash} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {dist,look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import type {Cmd} from '../src/kernel/protocol'
import {driver} from '../scripts/qa/path-driver'
import pins from '../scripts/inspection/gates/pins.json'

await ready()
const def=compile(loadSources('campus'),'campus')
const east='district.huijinggate',west='district.westgate'
function gate(w:World,owner:string){
  const [x,z,deg]=owner===east?[955.423,699.962,-1.3274056219030599]:[-1258.885,-664.865,-150.35673204252282]
  const c=Math.cos(deg*Math.PI/180),s=Math.sin(deg*Math.PI/180)
  return (u:number,v:number,h?:number):Vec=>{
    const a=x+c*u-s*v,b=z-s*u-c*v
    return [a,h??w.physics.stream!.data.height(a,b),b]
  }
}

test('Gates / original characters, archive receipts, compact instancing and plaza identity',()=>{
  function page(site:string,asset:string){
    const raw=readFileSync('public/models/'+asset+'.glb.gz')
    const data=JSON.parse(gunzipSync(readFileSync('content/authoring/districts/'+site+'.json.gz')).toString())
    assert.equal(hash(raw),data.glbSHA256)
    const blob=gunzipSync(raw)
    const gl=JSON.parse(blob.subarray(20,20+blob.readUInt32LE(12)).toString())
    assert(gl.nodes.length<=16&&!gl.images?.some((i:{uri?:string})=>i.uri))
    // PR 32 raised the east core from 58,016 to 136,444 triangles.
    // Keep the batched data under ten bytes per triangle including the plaza.
    assert(raw.length<(asset==='huijinggate'?1632330:3000000))
    if(asset==='huijinggate'){
      const {pivots,pose}=data.access
      assert.equal(Object.keys(pivots).length,53)
      assert.deepEqual(Object.keys(pose).filter(k=>!pose[k]).sort(),['boothE','boothW'])
      assert.equal(new Set(data.objects.map((o:{id:string})=>o.id)).size,data.objects.length)
      const mapped=new Set(data.objects.map((o:{joint?:string})=>o.joint).filter(Boolean))
      assert.deepEqual(mapped,new Set(Object.keys(pivots)))
      assert.equal(gl.nodes.length,9)
    }
    const rows=data.objects as {name:string;source:string;mesh:string;sha256:string;triangles:number;draw:{instance?:number}[]}[]
    assert(rows.every(s=>/^[a-f0-9]{64}$/.test(s.sha256)))
    return rows
  }
  const a=page('taishan-huijinggate','huijinggate'),b=page('huashan-westgate','westgate')
  const before=a.filter(o=>o.source.startsWith('taishan-huijinggate.blend'))
  assert(before.some(o=>o.name.includes('三叠片景墙碑')))
  assert(before.some(o=>o.name.includes('东门广场回纹拼花地砖')))
  assert(!before.some(o=>/门房|闸机|雨棚|道闸/.test(o.name)))
  for(const [objects,source,faces]of [[a,'East-Gate-Core.glb',136444],[b,'West-Gate-Core.glb',202936]]as const){
    const sum=objects.filter(o=>o.sha256===pins.exports[source]).reduce((n,o)=>n+o.triangles,0)
    assert.equal(sum,faces)
  }
  const text=(prefix:string)=>b.filter(o=>o.mesh.startsWith(prefix)).map(o=>o.mesh.split('.').at(-1)).join('')
  assert.equal(text('School.'),'华南农业大学')
  assert.equal(text('Gate.'),'西门')
  assert.equal(b.filter(o=>o.draw[0].instance!==undefined).length,480)
})

test('Gates / booth and barriers block, two narrow passages and the old plaza stay open',()=>{
  const w=new World(def,true)
  try{
    const g=w.physics,p=gate(w,east)
    const ray=(from:Vec,to:Vec)=>{g.ensure(from);return g.cast(from,to,.01,['player'])?.id}
    for(const [x,from,to,h]of [[9,-5,0,-6.5],[1.68,-1,.6,-6.94],[10.51,-8.85,-7.93,-6.58],[6.16,-2,1,-6.85]])
      assert.match(ray(p(x,from,h),p(x,to,h))??'',/^surface\.taishan-entry-shell\./)
    for(const x of [-.3,2.92,3.2])assert(!ray(p(x,-1.08,-6.58),p(x,2,-6.58)),'upright vehicle arm')
    for(const y of [-5.06,-6.62])assert(!ray(p(9.2,y,-6.87),p(11.7,y,-6.87)),'open bicycle lane')
    assert(!ray(p(14,-3,-7),p(14,6,-7)),'old east wing')
    assert(g.support(p(14,2),.1,.1)?.id.startsWith('surface.taishan-entry-floor.'))
    for(const [u,v,V]of [[5.56,-8,6],[6.72,-8,6],[13.9,-7,8]]){
      const start=p(u,v),end=p(u,V)
      // Shared visits require the actual finished plaza level above the terrain.
      for(const point of [start,end]){
        g.ensure(point)
        const surface=g.support(point,.21,.23)
        assert(surface)
        point[1]=surface.y
      }
      assert(w.run({type:'visit',p:start,yaw:look(start,end)}).some(e=>e.type==='actor.travelled'))
      w.advance(20)
      driver(w,'',(cmd,n)=>{
        w.request(cmd,'agent')
        for(let i=0;i<n;i++){
          for(const e of w.step())assert(!['actor.recovered','actor.travelled','command.rejected'].includes(e.type))
          assert(w.actor.grounded)
        }
      }).walk([start,end])
      assert(plane(w.actor.p,end)<.14)
    }
    const q=gate(w,west)
    for(const [x,from,to,h]of [[-6.6,-2,2,0],[8.6,-3,1,-1.2],[13.8,1,6,.1]])
      assert.match(ray(q(x,from,h),q(x,to,h))??'',/^surface\.gates-west-shell\./)
    assert(!ray(q(13.858,1,.1),q(13.858,6,.1)),'true opening in brick screen')
  }finally{w.dispose()}
})

test('Gates / all six travel anchors connect, with a continuous journey along the west spur',()=>{
  const w=new World(def,true)
  try{
    for(const owner of [east,west]){
      const p=gate(w,owner)
      for(const stop of ['entry','square','inside']){
        const id=owner+'.'+stop,goal=w.position(id)
        const route=w.space.navigation.toPoint(goal,p(0,65),'walk')
        assert(route.reachable&&!route.approach&&dist(goal,route.points.at(-1)!)<.09,id)
        assert(w.run({type:'travel',id}).some(e=>e.type==='actor.travelled'))
        w.advance(24)
        assert(w.actor.grounded&&dist(goal,w.actor.p)<.04,id)
        assert(w.run({type:'summon',id:'fleet.blue'}).some(e=>e.type==='vehicle.summoned'),id)
        w.advance(12)
      }
    }
  }finally{w.dispose()}
})

test('Gates / summon and drive through the actual open lane in both districts',()=>{
  const id='fleet.street.teaching-hatch'
  for(const owner of [east,west]){
    const w=new World(def,true),p=gate(w,owner)
    try{
      w.run({type:'travel',id:owner+'.entry'});w.advance(24)
      w.run({type:'summon',id});w.advance(6)
      w.run({type:'ride',id});w.advance(w.actor.transition!.duration+2)
      assert.equal(w.actor.riding,id)
      const pass=(cmd:Cmd,n:number)=>{
        w.request(cmd,'agent')
        for(let i=0;i<n;i++)for(const e of w.step())
          assert(!['vehicle.impact','actor.recovered','actor.travelled','command.rejected'].includes(e.type),e.type)
      }
      const path=owner===east?[p(-.3,-5),p(-.4,.9),p(-.222,5),p(0,14)]:[p(0,-4),p(0,5),p(0,38)]
      driver(w,id,pass).rideTo([w.position(id),...path])
      assert.equal(w.actor.riding,id)
      assert(plane(w.actor.p,path.at(-1)!)<.5)
    }finally{w.dispose()}
  }
})
