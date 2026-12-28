// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {roadWindows,routes,stations} from '../scripts/inspection/sitefit/roadWindows'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {Roads} from '../src/content/roads'
import {surfaceFor,SurfaceData} from '../src/content/surface'
import {RoadPlanner} from '../src/systems/roadPlanner'

test('short trips follow road stations, preserve the final bend and overlap by at least half',()=>{
  const run=stations([[1,1],[1,1],[1,46],[65,46]])
  assert.equal(run.length,109)
  assert.deepEqual(run.at(50),[6,46])
  assert.deepEqual(run.at(run.length),[65,46])
  assert.equal(run.windows[0][0],0)
  assert.equal(run.windows.at(-1)![1],109)
  for(const [i,[a,b]] of run.windows.entries()){
    assert(Math.abs(b-a-48)<1e-10)
    if(i)assert(run.windows[i-1][1]-a>=24-1e-10)
  }
})

test('separate a forced detour from an endpoint on a lawn or the wrong storey',()=>{
  const pack=(head:object,data:Buffer)=>{
    const h=Buffer.from(JSON.stringify(head)),b=Buffer.concat([Buffer.alloc(4),h,data])
    b.writeUInt32LE(h.length)
    return b
  }
  const n=65*65,shape={schema:1,x:0,z:0}
  const g=new Roads(pack({...shape,cols:65,rows:65,districts:[['yard','Yard',32,32]],
    roads:[['1.0','',4,'service',[[20,32],[44,32]]]],crossings:[],viaduct:[]},Buffer.alloc(n+128,12)))
  const s=new SurfaceData(pack({...shape,width:64,height:64,tile:8,step:1,trees:0,pages:[]},
    Buffer.alloc(2*n+Math.ceil(n/8)+512)),g)
  const run=()=>roadWindows(new RoadPlanner(s),0).windows[0]
  assert.equal(run().walk.kind,'local')
  assert.equal(routes(new RoadPlanner(s),g.meta.roads[0],[20,4,32],[44,0,32],24,false).kind,'no-pair')
  for(let j=3;j<=61;j++)g.cost[g.cell(32,j)]=128
  const q=run()
  assert.equal(q.walk.kind,'detour')
  assert.equal(q.car?.kind,'detour')
  assert.equal(q.firstBlocked?.rawCost,128)
  for(let i=18;i<=22;i++)for(let j=30;j<=34;j++)g.cost[g.cell(i,j)]=36
  assert.equal(run().walk.kind,'no-pair')
})

test('survey both Yuquan abutments on live road cells, keep stairs out and cars off footways',()=>{
  const d=compile(loadSources('campus'),'campus'),p=new RoadPlanner(surfaceFor(d)!,d.entities)
  const ways=p.roads.meta.roads
  const yu=roadWindows(p,ways.findIndex(w=>w[0]==='205495144.0'))
  assert.equal(yu.source.bridge,'campus.landmark.yuquan-bridge')
  const q=yu.windows.find(w=>w.m[0]===-4)!
  assert(q&&q.car&&q.m[1]>yu.source.length)
  for(const r of [q.walk,q.car]){
    assert(r.forward&&r.reverse)
    for(const pin of r.pins){
      assert(pin)
      const cost=p.roads.at(pin[0],pin[2])&63
      assert(cost>0&&cost<36)
    }
  }
  const foot=roadWindows(p,ways.findIndex(w=>w[0]==='693383709.0'))
  assert(foot.windows.length&&foot.windows.every(w=>!w.car))
  const steps=roadWindows(p,ways.findIndex(w=>w[3]==='steps'))
  assert.equal(steps.source.skip,'steps')
  assert.deepEqual(steps.windows,[])
})
