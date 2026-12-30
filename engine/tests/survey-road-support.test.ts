// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {treePoint} from '../src/adapters/treeIdentity'
import {gradeHit,roadSupport} from '../scripts/inspection/sitefit/roadSupport'
import claims from '../scripts/inspection/library/terrain-owners.json'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {compileAtlas} from '../src/content/compileAtlas'
import {checkCourtBeds} from '../src/content/courtBeds'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'

test('survey / preserve a grade replacement over its buried slab, not other levels',()=>{
  const slab={id:'surface.ground.0.0',y:0},roof={id:'surface.architecture-roof-1.0.0',y:6}
  const fill={id:'surface.garden-ridge.0.0',y:2},gallery={id:'surface.floor.0.0',y:3}
  assert.equal(gradeHit([],0),undefined)
  assert.equal(gradeHit([roof,slab,gallery],0),slab)
  assert.equal(gradeHit([slab,fill,roof],0),fill)
  assert.equal(gradeHit([slab,{...fill,y:-2}],0),slab)
  assert.equal(gradeHit([gallery,fill,roof],3),gallery)
})

test('survey / installed paths, span, shore and garage hole require distinct evidence',()=>{
  const s=surfaceFor(compile(loadSources('campus'),'campus'))!
  for(const [x,z] of [[107.661,441.464],[86.235,440]]){
    const ridge=roadSupport(s,x,z)
    assert.match(ridge.id!,/^surface\.garden-ridge\./)
    assert.ok(ridge.y-ridge.bed>.75)
  }
  const bridge=roadSupport(s,433.35,485.57)
  assert.match(bridge.id!,/deck|bridge/)
  assert.ok(bridge.y-bridge.bed>6.9)
  assert.equal(bridge.water,false)
  // The short over-water path must leave the water live at both sides.
  const site=roadSupport(s,-355.34,344.2)
  assert.equal(site.water,false)
  assert.equal(site.id,'surface.relief-walk-deck.-12.10')
  assert.equal(site.y,site.bed)
  assert.ok(Math.abs(site.y-s.height(-355.34,344.2)-.058)<.001)
  for(const z of [342,343,346,347])assert.equal(roadSupport(s,-355.5,z).water,true)
  // Pin the model edge and both finishes independently of the 2m bed.
  for(const [x,y,material,rise]of [[-841.2,-7.187,'apron',.456],[-840.9,-7.429,'bank',.422],[-840.2,-8.233,'bank',.08]] as const){
    const contact=roadSupport(s,x,169)
    assert.equal(contact.id,'surface.relief-'+material+'.-27.5')
    assert.ok(Math.abs(y-contact.y)<.002&&Math.abs(contact.y-contact.bed-rise)<.002)
    assert.equal(s.levels(x,169).length,1)
  }
  assert.equal(roadSupport(s,163.5,501.27).id,undefined)
})

test('survey / removing the optional packet restores the original hydrography and signed heights',()=>{
  const temp=mkdtempSync(join(tmpdir(),'wushan-grade-'))
  try{
    const file='content/campus/atlas.json',source=JSON.parse(readFileSync(file,'utf8'))
    assert.equal(source.layers.pop().path,'campus/relief.bin.gz')
    const before=join(temp,'atlas.json')
    writeFileSync(before,JSON.stringify(source))
    const base=compileAtlas(before).surface,installed=compileAtlas(file).surface
    assert(base.west&&installed.west)
    // Relief owns the signed survey. The local streets, courts and tree
    // beds are installed afterwards, whether or not relief is present.
    const a=base.west.survey,b=installed.west.survey
    assert(a.layers?.viaduct&&b.layers?.viaduct)
    assert.deepEqual(a.layers.viaduct,b.layers.viaduct)
    // A replacement bridge can leave the base contact, WSP and navigation
    // digests unchanged. A borrowed packet must not mount on the older bank.
    const swapped=JSON.parse(readFileSync(file,'utf8'))
    const index=swapped.layers.findIndex((r:{path:string})=>r.path==='campus/zijing.bin.gz')
    assert.ok(index>=0)
    // Moving the relief before a parent is also a wrong bake, even
    // when the set and relative order of all other files are identical.
    const late=join(temp,'late-bridge.json')
    const packet=swapped.layers.pop()
    swapped.layers.splice(index,0,packet)
    writeFileSync(late,JSON.stringify(swapped))
    assert.throws(()=>compileAtlas(late),/Relief must be the final layer/)
    swapped.layers.splice(index,1)
    swapped.layers.push(packet)
    swapped.layers.splice(index,1)
    const oldBridge=join(temp,'old-bridge.json')
    writeFileSync(oldBridge,JSON.stringify(swapped))
    assert.throws(()=>compileAtlas(oldBridge),/Rebake relief for changed sources/)
    assert.equal(a.layers?.relief,undefined)
    assert.deepEqual(a.wet,b.wet)
    assert.deepEqual(base.wet,a.wet)
    assert.deepEqual(installed.wet,b.wet)
    assert.equal(roadSupport(a,-355.34,344.2).water,true)
    assert.equal(roadSupport(a,163.5,501.27).id,undefined)
    assert.equal(a.trees.length,b.trees.length)
    const reserved=b.layers?.relief?.spec.reservedRows
    // The original 92 protected roots and every later district's plants
    // must survive independently. A global total can hide conflicting edits.
    const expected=new Set<number>(),byOwner:Record<string,number>={}
    for(const {owner,bounds:[x0,z0,x1,z1],treeRows} of claims){
      const rows=new Set(treeRows)
      for(let i=0;i<a.trees.length;i+=6){
        const x=a.trees[i],z=a.trees[i+2]
        if(x>=x0&&x<=x1&&z>=z0&&z<=z1)rows.add(i/6)
      }
      for(const row of rows)expected.add(row)
      byOwner[owner]=rows.size
    }
    assert.deepEqual(byOwner,{tsexpress:16,huijinggate:76,northfield:28,eastapproach:230,hsdepot:9,'arena.garage':0})
    assert.ok(reserved&&reserved.length===359)
    assert.deepEqual(reserved,[...expected].sort((x,y)=>x-y))
    for(const index of a.saplings.keys())assert.ok(expected.has(a.shape.trees+index))
    // One east-approach tree stands at X=556.47, beyond the model's 557 m edge.
    assert.ok(reserved.includes(16627))
    // Tree 12192 stands outside its original depot parcel after the
    // walk was built. Track ownership by source row, then check the
    // relocated roots against the actual supports on both installations.
    const depot=new Map([[8677,[-976.33,-288.21]],[8678,[-948.6,-314]],[12192,[-1030.569,-321.92]]])
    for(const k of reserved){
      const i=k*6
      assert.deepEqual(a.trees.slice(i,i+6),b.trees.slice(i,i+6))
      assert.deepEqual(base.trees.slice(i,i+6),installed.trees.slice(i,i+6))
      const point=depot.get(k)
      if(!point){
        assert.deepEqual(a.trees.slice(i,i+6),base.trees.slice(i,i+6))
        continue
      }
      for(const live of [base,installed]){
        const [x,y,z]=live.trees.subarray(i,i+3)
        assert.ok(Math.hypot(x-point[0],z-point[1])<.001,'depot root '+k)
        assert.ok(live.forest.get(live.cell(x,z))?.includes(i))
        const bed=k===12192?live.levels(x,z).find(hit=>hit.id.startsWith('surface.huashan-east-walk.'))!.y+.114:live.height(x,z)
        assert.ok(Math.abs(y-bed)<.0051,'depot support '+k)
      }
      depot.delete(k)
    }
    assert.equal(depot.size,0)
    for(const id of [3492,7504,7592,15335,15336,15337,15338])assert.ok(reserved.includes(id))
    const layer=b.layers!.relief!,street=layer.spec.street!
    // The west resurvey moved 30 vertices from the optional street
    // revision into the site itself. Reassemble the complete 149-row
    // table from the earlier relief (b0d486cb), then check both current
    // installations at each of those same grid addresses, in centimetres.
    // Columns are grid index, old before/after, new survey and live grade.
    const resurveyed=street.sha256==='e6612b9fbc4f98edae6354d5a8369c80a104109ee8a633a960e5a18412485779'
    const baked=resurveyed?[
      [610225,-163,-190,-196,-187],[610226,-23,-45,-211,-200],[611826,-187,-191,-189,-186],
      [611827,-98,-193,-211,-204],[611828,125,41,-208,-208],[613428,-207,-200,-211,-205],
      [613429,-172,-207,-201,-200],[613430,-122,-207,-203,-203],[613431,-72,-206,-202,-202],
      [613432,-21,-104,-199,-199],[613433,29,-1,-196,-196],[615029,-215,-206,-219,-198],
      [615030,-172,-214,-226,-199],[615031,-122,-221,-232,-201],[615032,-72,-207,-242,-219],
      [615033,-21,-104,-213,-212],[615034,29,-1,-196,-196],[616631,-194,-220,-236,-198],
      [616632,-164,-226,-250,-199],[616633,-132,-230,-264,-200],[616634,-96,-145,-219,-209],
      [616635,-46,-33,-219,-219],[618234,-252,-234,-246,-198],[618235,-252,-238,-246,-200],
      [618236,-238,-239,-221,-211],[619838,-243,-245,-228,-215],[621440,-229,-233,-235,-203],
      [623042,-228,-231,-240,-190],[624644,-233,-235,-245,-189],[629448,-302,-293,-306,-197]
    ]:[]
    const original=[...street.coarse,...baked.map(row=>row.slice(0,3))].sort((a,b)=>a[0]-b[0])
    assert.equal(original.length,149)
    assert.equal(createHash('sha256').update(JSON.stringify(original)).digest('hex'),
      '7da7bb645f35b0f396dd7818627078c07050f4115ecd48d7951bd21c3050aaec')
    const ways=new Map(street.coarse.map(([k,x,y])=>[k,[x,y]]))
    assert.equal(ways.size+baked.length,149)
    assert.equal(baked.length,resurveyed?30:0)
    for(const [k,,,survey,live] of baked){
      assert(!ways.has(k))
      assert.equal(a.wet[k>>3]&(1<<(k&7)),0)
      assert.deepEqual([a.grid[k],b.grid[k],base.grid[k],installed.grid[k]],[survey,survey,live,live])
    }
    const beds=layer.spec.terraces!
    assert.equal(beds.geometry,source.geometry.sha256)
    assert.equal(beds.fine.length,3880)
    const courts=new Map(beds.coarse.map(([k,x,y])=>[k,[x,y]]))
    assert.equal(courts.size,694)
    assert.throws(()=>checkCourtBeds(b,{...beds,coarse:[[0,1,2]]}),/outside measured/)
    assert.throws(()=>checkCourtBeds(b,{...beds,fine:[[beds.fine[0][0],1,2]]}),/Unbound court/)
    // Use the authored painted rectangles, not the bounding boxes of the grass
    // beneath them. Include the downhill corners of both western playing areas.
    const layout=JSON.parse(readFileSync('../tools/terrain_survey/course_beds.json','utf8'))
    let pitches=0
    for(const {pitches:outlines,cm} of layout.areas)for(const [sw,nw,ne,se] of outlines){
      pitches++
      for(let j=0;j<=30;j++)for(let k=0;k<=24;k++){
        const u=j/30,v=k/24
        const sample=(i:number)=>((sw[i]*(1-u)+nw[i]*u)*(1-v)+(se[i]*(1-u)+ne[i]*u)*v)*.001
        const x=sample(0),z=sample(1),level=b.height(x,z)
        assert.ok(Math.abs(level-cm*.01)<=.0051,'pitch '+[x,z])
        assert.ok(Math.abs(level-a.height(x,z)-layer.at(x,z,'terraces'))<.00001)
        assert.ok(!b.isWet(x,z))
        assert.equal(base.height(x,z),a.height(x,z))
        assert.equal(installed.height(x,z),level)
        assert.ok(!installed.isWet(x,z))
      }
    }
    assert.equal(pitches,6)
    assert.equal(layer.at(-1100,-379,'terraces'),0)
    const bank=new Map([[629440,[-220,-577]],[629441,[-248,-495]],[629442,[-276,-421]]])
    const replanted=new Map(layer.spec.transplants!.map(r=>[r.tree,r]))
    assert.deepEqual([...replanted.keys()],resurveyed?[8533]:[8533,15976])
    if(resurveyed){
      // The west palm was relocated once in hslane. Both of its previous
      // road addresses must still resolve without a second transplant.
      const i=15976*6
      for(const surface of [a,b,base,installed]){
        const p=[...surface.trees.slice(i,i+3)]
        assert.deepEqual([p[0],p[2]].map(v=>Math.round(100*v)),[-109878,-37782])
        assert.ok(surface.forest.get(surface.cell(p[0],p[2]))?.includes(i))
        assert.ok(Math.abs(surface.height(p[0],p[2])-p[1])<=.0051)
        for(const id of ['ground.tree.-11033.-3800','ground.tree.-11021.-3812'])
          assert.deepEqual(treePoint(surface,id),p)
      }
      assert.deepEqual(base.trees.slice(i,i+6),installed.trees.slice(i,i+6))
      assert.ok(Math.abs(a.trees[i+1]-b.trees[i+1])>.00001)
    }
    // Replay the entrance amendments separately. A local edit can also
    // restore a measured node to the original value. Counting only the net
    // changes would miss it and overcount the newly authored supports.
    const entry=layer.spec.entries
    const survey=b.grid.slice()
    for(const [i,old,next] of entry?.coarse??[]){
      assert.equal(b.grid[i],next)
      assert.equal(a.wet[i>>3]&(1<<(i&7)),0)
      assert(!bank.has(i)&&!ways.has(i)&&!courts.has(i))
      assert.equal(layer.entries?.heights.get(i),next-old)
      survey[i]=old
    }
    // Four dry samples also lie on the Huanghe West verge. Its 11–23 m
    // transition blends the survey into the road profile before rounding
    // to centimetres. Pin both surveys and both finished heights, including
    // the middle sample where the full centimetre survives. The finished
    // values come from the -906 to -879 m station chord and the -768 m
    // station, with the 4.95 m half-width and the 1.2% rise beyond it.
    const verge=new Map([
      [821669,[-74,-73,-59,-59]],[821670,[-83,-82,-63,-62]],
      [821671,[-93,-92,-65,-65]],[828133,[83,82,126,126]]
    ])
    const changes=Buffer.alloc(2*survey.length)
    let moved=0,roots=0
    for(let i=0;i<survey.length;i++){
      if(a.grid[i]===survey[i]){
        if(base.grid[i]+(b.grid[i]-survey[i])!==installed.grid[i])assert.fail('unexpected grade change at '+i)
        continue
      }
      assert.equal(a.wet[i>>3]&(1<<(i&7)),0)
      const signed=bank.get(i)??ways.get(i)??courts.get(i)
      if(signed){
        assert.deepEqual([a.grid[i],survey[i]],signed)
        // At the lake a local road can replace a signed coarse sample.
        // Check the composed height against each survey's own offset.
        const x=a.shape.x+i%a.cols*a.shape.step,z=a.shape.z+Math.floor(i/a.cols)*a.shape.step
        assert.equal(base.grid[i],signed[0]+Math.round(100*base.west.delta(x,z)))
        assert.equal(installed.grid[i],signed[1]+(b.grid[i]-survey[i])+Math.round(100*installed.west.delta(x,z)))
        bank.delete(i);ways.delete(i);courts.delete(i)
      }else{
        const delta=survey[i]-a.grid[i]
        assert.ok(Math.abs(delta)<=300)
        const profile=verge.get(i)
        if(profile){
          const [bare,relief,off,on]=profile
          assert.deepEqual([a.grid[i],survey[i],b.grid[i]],[bare,relief,relief])
          assert.deepEqual([base.grid[i],installed.grid[i]],[off,on])
          const x=a.shape.x+i%a.cols*a.shape.step,z=a.shape.z+Math.floor(i/a.cols)*a.shape.step
          assert.equal(Math.round(100*base.west.delta(x,z)),off-bare)
          assert.equal(Math.round(100*installed.west.delta(x,z)),on-relief)
          verge.delete(i)
        }else assert.equal(base.grid[i]-installed.grid[i],a.grid[i]-b.grid[i])
        changes.writeInt16LE(delta,2*i)
        moved++
      }
    }
    // Generated from the accepted pre-entry grid, independent of the
    // candidate's receipt. One wrong node must fail even if totals match.
    assert.equal(createHash('sha256').update(changes).digest('hex'),
      '8412a6848bcd10c750c271da3ea363396f514b9e1cbff8a7586dcbc77feab109')
    assert.equal(bank.size,0)
    assert.equal(ways.size,0)
    assert.equal(courts.size,0)
    assert.equal(verge.size,0)
    assert.equal(moved,59638)
    const local=new Map(entry?.trees.map(r=>[r.tree,r]))
    if(entry)assert.deepEqual([...local.keys()].sort((u,v)=>u-v),[662,3077,10675,15988,15989,16060])
    for(let i=0;i<b.trees.length;i+=6){
      const [x,y,z]=a.trees.subarray(i,i+3)
      const plant=replanted.get(i/6)??local.get(i/6)
      const baseline=Math.fround(y+layer.at(x,z)-layer.at(x,z,'entries'))
      if(!replanted.has(i/6)&&i!==4490*6&&Math.abs(baseline-y)>=.00001)roots++
      if(plant){
        assert.deepEqual([x,y,z].map(n=>Math.round(100*n)),plant.before)
        const [u,h,v]=b.trees.subarray(i,i+3)
        assert.deepEqual([u,v].map(n=>Math.round(100*n)),plant.target)
        if(i===10675*6){
          const seat=local.get(10675)!.planter
          assert.deepEqual(seat?.address,['928831d579b90848',15,14163,2105])
          assert.equal(seat?.y,-1766)
          assert.equal(h,Math.fround(-1.766))
        }else assert.ok(Math.abs(b.height(u,v)-h)<.0001)
        if(local.has(i/6))assert(!replanted.has(i/6))
        local.delete(i/6)
        replanted.delete(i/6)
        continue
      }
      if(i===5573*6){
        // The sixth riser of the market now occupies the old root.
        assert(Math.hypot(x+348.3,z-65.3)<.024)
        const [u,h,v]=b.trees.subarray(i,i+3)
        assert(Math.hypot(u+357.78,v-73.4)<.001&&Math.abs(b.height(u,v)-h)<.0001)
        assert.deepEqual(b.trees.slice(i+3,i+6),a.trees.slice(i+3,i+6))
        continue
      }
      assert.ok(Math.abs(y+layer.at(x,z)-b.trees[i+1])<.00001)
      if(i===4490*6)assert.ok(Math.abs(b.trees[i+1]+4.4745)<.001)
      assert.deepEqual([x,z],[b.trees[i],b.trees[i+2]])
      const change=b.height(x,z)-a.height(x,z)
      assert.ok(Math.abs(y+change-b.trees[i+1])<.0001)
    }
    assert.equal(local.size,0)
    assert.equal(replanted.size,0)
    // The 1,260 other roots still follow the survey. The west palm
    // now follows it too, in place of its former second transplant.
    // No.17 moved one tree from level ground to the surveyed court edge.
    // Count its measured delta separately from the pre-existing roots.
    const tree=12760,k=6*tree
    const move=b.layers!.cuts!.sites.find(row=>row.asset==='ls017')!.trees!.find(t=>t[0]===tree)!
    assert.deepEqual(move,[tree,-61020,41,5740,-61670,33,6040])
    assert.deepEqual([...a.trees.slice(k,k+3)].map(v=>Math.round(100*v)),move.slice(4))
    assert.equal(layer.at(move[1]/100,move[3]/100),0)
    const dz=layer.at(move[4]/100,move[6]/100)
    assert(Math.abs(dz-.0175)<1e-6)
    assert(Math.abs(b.trees[k+1]-a.trees[k+1]-dz)<.00001)
    // The five-site packet moves existing trees, so compare the inherited
    // count at the old locations. Only the south lane tree 13379 crosses
    // onto the survey. Check its measured correction, not just the count.
    const arrivals=b.layers!.cuts!.sites.filter(row=>['heishan90','heyuan77','piaoxiang73'].includes(row.asset))
      .flatMap(row=>row.trees??[])
    assert.deepEqual(arrivals.map(t=>t[0]).sort((u,v)=>u-v),
      [3819,7380,7466,7880,7881,9600,11389,13379,15694,15695])
    let addedRoots=0
    for(const relocation of arrivals){
      const [id,x,,z]=relocation,offset=id*6
      const [u,h,v]=a.trees.subarray(offset,offset+3)
      assert.deepEqual([u,h,v].map(n=>Math.round(n*100)),relocation.slice(4))
      assert.equal(layer.at(x/100,z/100)-layer.at(x/100,z/100,'entries'),0)
      const rise=layer.at(u,v)-layer.at(u,v,'entries')
      if(id===13379){
        assert.deepEqual(relocation,[13379,-25740,-466,48670,-25129,-473,49269])
        assert(Math.abs(rise-.00345)<1e-6)
        addedRoots++
      }else assert.equal(rise,0)
      assert(Math.abs(b.trees[offset+1]-h-rise)<.00001)
    }
    assert.equal(roots-1-addedRoots,1260+(resurveyed?1:0))
    assert.equal(a.roads?.meta.roads.length,637)
    assert.deepEqual(a.roads?.meta.roads,b.roads?.meta.roads)
    // The permanent west flight at Seven keeps its two landings when
    // the optional walking grid is absent.
    assert.equal(base.roads?.walk,undefined)
    assert(installed.roads?.walk)
    const spur=base.roads?.meta.roads.find(r=>r[0]==='hs.link.d07.2')?.[4]
    assert(spur)
    assert.deepEqual(spur[7],[-1089.0584,-256.6467])
    assert.deepEqual(spur[10],[-1095.1291,-259.5483])
    for(const s of [base,installed]){
      assert(Math.abs(s.roadHeight(...spur[7])-.637)<.001)
      assert(Math.abs(s.roadHeight(...spur[10])-2.67)<.001)
    }
  }finally{rmSync(temp,{recursive:true,force:true})}
})
