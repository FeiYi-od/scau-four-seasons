// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {compile} from '../src/content/compiler'
import {axis,half} from '../src/content/hs2Boulevard'
import {linkBoulevard} from '../src/content/hs2BoulevardLinks'
import {loadSources} from '../src/content/load'
import {Roads} from '../src/content/roads'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {RoadPlanner} from '../src/systems/roadPlanner'

const def=compile(loadSources('campus'),'campus')
const s=surfaceFor(def)!
const original=()=>new Roads(gunzipSync(readFileSync('public/campus/navigation.bin.gz')))

test('Huanghe West / update just the tapered riding strip and its coarse border costs',()=>{
  const g=original(),{cols,x,z}=g.meta
  const cost=Uint8Array.from(g.cost),portals=Uint8Array.from(g.portals)
  const survey=JSON.stringify(g.meta.roads)
  const planner=new RoadPlanner(s,def.entities)
  const input=Object.create(s,{roads:{value:g},levels:{value:()=>assert.fail('premature surface query')}})
  linkBoulevard(input)
  assert.equal(JSON.stringify(g.meta.roads),survey)
  let changed=0
  for(let u=-906;u<=-602;u++){
    const h=half(u)-.15,c=axis(u)
    for(let v=Math.ceil(c-h);v<=c+h;v++){
      const k=g.cell(u,v)
      if(cost[k]!==g.cost[k])changed++
      // The through lane and the intersecting path retain their costs.
      if(cost[k]!==10&&cost[k]!==17)cost[k]=12
      assert.equal(s.roads!.at(u,v),cost[k])
      assert(planner.allowed(k,{riding:true}))
      const y=s.roadHeight(u,v)
      assert(s.levels(u,v).some(q=>q.id.startsWith('surface.hs2-boulevard-deck-')&&Math.abs(q.y-y)<.01))
    }
  }
  assert(changed>0)
  assert.deepEqual(Uint8Array.from(g.cost),cost)

  // Independently scan full eight-metre borders in a surrounding window.
  // All entries outside this window must retain the signed values.
  const weight=(i:number)=>(cost[i]&63)||255
  for(let row=-160;row<=-120;row+=8)for(let col=-920;col<=-584;col+=8){
    const edge=2*((row-z)/8*((cols-1)/8)+(col-x)/8)
    let west=255,north=255
    for(let i=0;i<8;i++){
      const a=g.cell(col,row+i),b=g.cell(col+i,row)
      west=Math.min(west,Math.max(weight(a),weight(a-1)))
      north=Math.min(north,Math.max(weight(b),weight(b-cols)))
    }
    portals[edge]=west
    portals[edge+1]=north
  }
  assert.deepEqual(Uint8Array.from(g.portals),portals)
  linkBoulevard(input)
  assert.deepEqual(Uint8Array.from(g.cost),cost)
  assert.deepEqual(Uint8Array.from(g.portals),portals)
})

test('Huanghe West / retain water, bridge spans, unrelated barriers and changed surveys',()=>{
  const g=original(),z=-135
  for(const x of [-720,-719,-718])assert.equal(g.at(x,z),117)
  const blocked=g.cell(-716,z)
  g.cost[blocked]=64
  const input=Object.create(s,{roads:{value:g},isWet:{value:(x:number)=>x===-720}})
  g.bridge=x=>x===-719?'span':undefined
  g.nearDeck=x=>x===-718
  linkBoulevard(input)
  for(const x of [-720,-719,-718])assert.equal(g.at(x,z),117)
  assert.equal(g.cost[blocked],64)
  g.meta.roads.find(r=>r[0]==='613986266.0')![4][2][1]+=.5
  g.cost[g.cell(-721,z)]=36
  linkBoulevard(input)
  assert.equal(g.at(-721,z),36)
})

test('Huanghe West / both cycle lanes connect in both directions on loaded contact tiles',async()=>{
  await ready()
  const w=new World(def,true),planner=new RoadPlanner(s,def.entities)
  try{
    for(const side of [-1,1]){
      const point=(x:number):Vec=>{
        const z=axis(x)+side*(half(x)-.89)
        return [x,s.roadHeight(x,z),z]
      }
      const a=point(-906),b=point(-602)
      for(const [from,to] of [[a,b],[b,a]]){
        const route=planner.route(from,to,{riding:true,startRadius:.78,radius:.78})
        assert(route&&route.distance<311)
      }
      for(let x=-906;x< -602;x++){
        const l=point(x),r=point(x+1)
        if((x+906)%24===0)w.physics.refresh(l)
        w.physics.ensure(l)
        w.physics.ensure(r)
        const ground=w.physics.support(l,.28,.34)
        assert(ground&&Math.abs(ground.y-l[1])<.035)
        for(const [from,to] of [[l,r],[r,l]]){
          assert(planner.clear(from,to,{riding:true}))
          const trace=w.space.trace(from,to,'ride')
          assert.equal(trace.status,'clear',JSON.stringify(trace.reason))
          assert.equal(trace.evidence,'live')
        }
      }
    }
  }finally{w.dispose()}
})
