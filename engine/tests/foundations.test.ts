// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {compileAtlas} from '../src/content/compileAtlas'
import {registerSurface} from '../src/content/surface'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {alignJoints} from '../src/view/joints'
import type {Vec} from '../src/content/schema'
import {driver} from '../scripts/qa/path-driver'

for(const fitted of [false,true])test(fitted?
  'Xiyuan / cross the rebuilt plaza lip into the lakeside gradient without a jump or a hidden floor':
  'Xiyuan / a parcel without the grading replacement keeps its original retaining wall',async()=>{
  await ready()
  const d=compile(loadSources('campus'),'campus')
  if(!fitted){
    // The original vertical cut is still a supported configuration.
    const dir=mkdtempSync(join(tmpdir(),'wushan-original-plaza-'))
    try{
      const path=join(dir,'atlas.json')
      const atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
      atlas.layers=atlas.layers.filter((r:{path:string})=>r.path!=='campus/sitefit.bin.gz')
      writeFileSync(path,JSON.stringify(atlas))
      // Removing sitefit also invalidates its derived terrain bake.
      // Assert the stale stack is rejected, then exercise the real,
      // ungraded plaza exactly as it appeared without either layer.
      if(atlas.layers.at(-1)?.path==='campus/relief.bin.gz'){
        assert.throws(()=>compileAtlas(path),/Rebake relief for changed sources/)
        atlas.layers.pop()
        writeFileSync(path,JSON.stringify(atlas))
      }
      const {meta,surface}=compileAtlas(path)
      d.atlas={...d.atlas!,layers:meta.layers}
      registerSurface(d,surface)
    }finally{rmSync(dir,{recursive:true})}
  }
  const w=new World(d)
  try{
    w.run({type:'travel',id:'campus.xy.fan'})
    w.advance(35)
    const a=w.actor,base=a.p[1],start=a.p[2]
    let wall=false,last=base,crest=base,checkedSlope=false
    const step=()=>{
      for(const e of w.step()){
        if(e.type==='actor.blocked'&&e.target?.startsWith('surface.retaining.'))wall=true
        assert.notEqual(e.type,'actor.recovered')
        if(fitted)assert(!['actor.blocked','actor.travelled','command.rejected'].includes(e.type),e.target)
      }
      if(fitted){
        assert.ok(Math.abs(a.p[1]-last)<.052,'abrupt height change at the join')
        assert.ok(a.grounded,'lost the graded road')
        // The curved sole is supported at the uphill contact even when
        // the vertical distance below its centre exceeds two skins.
        if(!checkedSlope&&a.p[1]-last>.012&&!w.physics.support(a.p,.006,.024)&&w.physics.onIncline(a.p)){
          checkedSlope=true
          const [x,y,z]=a.p
          assert.equal(w.physics.onIncline([x,y+.08,z]),false,'slope must not carry an airborne player')
          assert.equal(w.physics.onIncline([x,y+1,z]),false,'no support above a real drop')
        }
        last=a.p[1]
        crest=Math.max(crest,last)
      }
      assert.ok(a.p[1]>=base-.06,'fell beneath the slab')
    }
    if(fitted){
      // The old straight heading now runs into a planted bed. Walk the
      // surviving east gap, then the published uphill lane past parked cars.
      const surface=w.physics.stream!.data
      const lane=surface.roads!.meta.roads.find(row=>row[0]==='613986273.0')![4]
      const approach=[[-1118.1,-412.52],[-1118.1,-406.3],...lane.slice(7,32)]
      const path:Vec[]=[[...a.p]]
      for(const [x,z] of approach){
        const floor=surface.levels(x,z).filter(s=>s.y<3.9&&s.y> -4.1).sort((a,b)=>b.y-a.y)[0]
        assert(floor,'no walkable surface on surveyed road')
        path.push([x,floor.y,z])
      }
      driver(w,'',(cmd,ticks)=>{
        w.request(cmd,'agent')
        for(let i=0;i<ticks;i++)step()
      }).walk(path)
      assert.ok(a.p[0]>path[0][0]+32&&crest-base>3.5&&!wall)
      assert.ok(checkedSlope,'exercise uphill capsule contact')
    }else{
      w.request({type:'look',yaw:177*Math.PI/180,pitch:-.085})
      w.request({type:'move',forward:1,right:0,sprint:true})
      for(let i=0;i<386;i++)step()
      assert.ok(a.p[2]>start+3&&a.grounded&&wall)
    }
    // The new return road has 10 cm of pavement above the terrain.
    // It must support the player, and the subgrade must not admit another.
    const floors=w.physics.stream!.data.levels(a.p[0],a.p[2]).filter(q=>Math.abs(q.y-a.p[1])<.24)
    if(fitted){
      const road=floors.find(q=>q.id.startsWith('surface.huashan-return-'))
      const base=floors.find(q=>q.id.startsWith('surface.ground.'))
      assert(road&&base&&road.y-base.y>.09&&road.y-base.y<.12)
      assert.equal(w.physics.support(a.p,.16,.34)?.id,road.id)
      assert(!w.physics.canStand([a.p[0],base.y+.012,a.p[2]]))
    }else assert.equal(floors.length,1)
  }finally{w.dispose()}
})

test('the connection edits only shared vertices of the stair skirt in each LOD',()=>{
  const p=new Int16Array([30,50,-360,23,12,31,30,52,-360,30,50,-360])
  alignJoints([[-1.94,2.1,-3.72,1.9]],p,-2,2,-3,.002)
  assert.deepEqual([...p],[30,-50,-360,23,12,31,30,52,-360,30,-50,-360])
})
