// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {forward,look,plane,vadd} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {seatReach} from '../src/systems/transfer'
import {bendReserve,trackBed} from '../src/view/botany/trackBed'
import {driver} from '../scripts/qa/path-driver'
import {Rays,type Observation} from '../scripts/qa/support-pages'

await ready()
const campus=compile(loadSources('campus'),'campus'),surface=surfaceFor(campus)!
const angle=Math.atan2(-.563,202.762),c=Math.cos(angle),s=Math.sin(angle)
const point=(x:number,n:number,h:number):Vec=>[-234.2+c*x-s*n,-3.03+h,-626.657-s*x-c*n]
function ground(x:number,n:number){
  const p=point(x,n,0)
  p[1]=surface.height(p[0],p[2])
  return p
}

test('Liuyi / centre heights and millimetre joints survive packed contact pages',()=>{
  const terrace=(x:number,n:number)=>{
    const [u,,v]=point(x,n,0)
    return surface.levels(u,v).filter(f=>f.id.startsWith('surface.liuyi-liuyi-floor.'))
  }
  for(const [x,start,end] of [[-1.4,42.4,46.8],[-1.4,-47.4,-44.2],[1.812,-36,36]]){
    const length=Math.round((end-start)*1000)
    for(let j=0;j<length;j++){
      const n=start+j*.001
      if(!terrace(x,n).length)assert.fail('Uncovered joint at '+[x,n])
    }
  }
  const step=(n:number,h:number)=>assert(terrace(-1.4,n).some(f=>Math.abs(f.y+3.03-h)<.006),String([n,h]))
  for(let i=.5;i<10;i++)step(42.4+i*.44,2.38-i*.238)
  for(let i=.5;i<5;i++){
    step(-44.2-i*.24,2.38-i*.24)
    step(-46.2-i*.24,1.18-i*.236)
  }
  step(-45.8,1.18)
})

test('Liuyi / original stations, both stairways, four aisles and southeast doorway remain walkable',()=>{
  const w=new World(campus,true)
  try{
    const old:Vec=[-240.85,-2.899,-706.3]
    w.physics.ensure(old)
    assert(!surface.levels(old[0],old[2]).some(f=>f.id.includes('liuyistore')))
    assert(w.physics.canStand(old))
    for(const [id,target] of [['district.liuyi.arrival',point(-6.8,11,.174)],
                             ['district.liuyistore.arrival',point(-2.2,-49.2,-.047)]] as [string,Vec][]){
      const route=w.space.route({id},'walk')
      assert(route.reachable&&!route.approach,id)
      assert(w.run({type:'travel',id}).some(e=>e.type==='actor.travelled'))
      w.advance(24)
      assert(w.actor.grounded&&plane(w.actor.p,target)<.01&&Math.abs(w.actor.p[1]-target[1])<.01,id)
    }
    for(const [n,h] of [[44.6,1.72],[-45.8,1.73],[42.8,.75]]){
      const q=point(-1.4,n,h)
      w.physics.ensure(q)
      for(const sign of [-1,1]){
        const hit=w.physics.cast(q,point(-1.4+sign*1.1,n,h),.04,['player'])
        if(n===42.8)assert(!hit,'North stair hollow is filled')
        else assert(hit?.id.startsWith('surface.liuyi-liuyi-wall.'),'Missing stair rail')
      }
    }
    const paths=[
      [ground(-1.4,47.7),point(-1.4,41.62,2.38)],
      [ground(-1.4,-48.25),point(-1.4,-43.5,2.38)],
      [ground(-3.9,39.2),point(-1.05,39.2,.06)],
      [ground(-2.2,-49.2),ground(.95,-50.2),point(.95,-51.3,.04)],
      [point(-1.4,41.62,2.38),point(1.86,41.4,2.38),point(1.86,32.17,2.38)],
      [point(-1.4,-43.5,2.38),point(1.86,-42.6,2.38),point(1.86,-32.17,2.38)],
      ...[-25,-7,11,29].map(n=>[ground(-4.12,n),point(1.81,n,2.38)])
    ]
    for(const line of paths)for(const path of [line,[...line].reverse()]){
      const p=vadd(path[0],[0,.065,0]),end=path.at(-1)!
      assert(w.run({type:'visit',p,yaw:look(p,path[1])}).some(e=>e.type==='actor.travelled'))
      w.advance(18)
      driver(w,'',(cmd,ticks)=>{
        if(cmd.type==='move')cmd.sprint=false
        w.request(cmd,'agent')
        for(let i=0;i<ticks;i++){
          const events=w.step()
          assert(w.actor.grounded)
          for(const e of events)if(['actor.blocked','actor.travelled','actor.jumped','actor.recovered','command.rejected'].includes(e.type))
            assert.fail(e.type+' at '+w.actor.p)
        }
      }).walk(path)
      assert(plane(end,w.actor.p)<.136&&Math.abs(end[1]-w.actor.p[1])<.04,JSON.stringify(path))
    }
  }finally{w.dispose()}
})

test('Liuyi / the five rows retain all 460 slot IDs and can sit and stand beside the long jump pit',()=>{
  const w=new World(campus,true)
  try{
    const keys=[...w.seats.byKey.keys()].filter(k=>k.startsWith('district.liuyi.row'))
    assert.equal(keys.length,460)
    for(let row=1;row<=5;row++)for(const [i,n] of [14,23,23,23,9].entries()){
      const prefix='district.liuyi.row'+row+'.bay'+(i+1)+'.s'
      for(let k=1;k<=n;k++)assert(w.seats.byKey.has(prefix+k))
      // transfers.test exercises every seat's landing. Drive the full
      // transition on both sides of the narrow apron and on each row.
      if(row===1&&i===3||i===4){
        const id=prefix+(i===3?5:9),seat=w.seats.resolve(id)!
        w.physics.ensure(seat.p)
        const p=vadd(seat.p,forward(seat.yaw),seatReach(w.physics,seat))
        p[1]=w.physics.support(p,.5,.7)!.y+.014
        assert(w.run({type:'visit',p,yaw:look(p,seat.p)}).some(e=>e.type==='actor.travelled'))
        w.advance(15)
        w.run({type:'sit',id})
        w.advance((w.actor.transition?.duration??0)+8)
        assert.equal(w.actor.seated?.slot,id)
        w.run({type:'stand'})
        w.advance((w.actor.transition?.duration??0)+8)
        assert(w.actor.grounded&&!w.actor.seated&&!w.actor.transition,id)
      }
    }
  }finally{w.dispose()}
})

test('Liuyi / both bank fragments meet under the southeast slab without moving the crest',()=>{
  const atlas=campus.atlas!,pages=new SpatialPages(atlas,'.'),page='c78090533f3e60dc'
  const blocks=pages.blocks(pages.locate({page,chunk:10,sourceFace:35}))
  let extra=0
  for(const chunk of [7,10]){
    const {position,ink,part}=blocks[chunk]
    assert(ink instanceof Uint8Array)
    const fitted=trackBed(page,chunk,part,{position:position.slice(),ink,added:0})
    extra+=fitted.added
    assert.deepEqual(Array.from(fitted.parents!),chunk===7?[81]:[27,35,36,38,39,43,81])
    const [,x,y,z,h]=part,p=fitted.position
    const vertices=new Set<string>()
    for(let i=0;i<p.length;i+=3)vertices.add([x+p[i]*h,y+p[i+1]*h,z+p[i+2]*h].map(t=>Math.round(t*1000)).join(','))
    assert(vertices.has('-231750,-3008,-576200'))
    if(chunk===10)assert(vertices.has('-229600,-1616,-567500'))
  }
  assert.equal(extra,bendReserve(page))
  const taps:Observation[]=[]
  for(let i=0;i<=32;i++)for(let j=0;j<=72;j++){
    const x=-1.55+3.05*i/32,n=-3.15+7.05*j/72
    const p:Vec=[-233.402+c*x-s*n,-2.99,-571.855-s*x-c*n]
    taps.push({p,tick:taps.length,part:'feet',faces:[]})
  }
  new Rays(campus,taps,false).read()
  for(const {p,faces} of taps){
    const grass=faces.filter(f=>f.kind===4)
    assert(grass.length&&grass.every(f=>f.y<=p[1]-.018),String(p))
    assert(surface.height(p[0],p[2])<=p[1]-.018,String(p))
  }
})
