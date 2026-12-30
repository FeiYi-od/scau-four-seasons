// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {geometryReader} from '../src/adapters/mapGeometry'
import {compile} from '../src/content/compiler'
import {GroundRims} from '../src/content/groundRims'
import {loadSources} from '../src/content/load'
import {restoredRoads} from '../src/content/roadRecovery'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const campus=compile(loadSources('campus'),'campus'),s=surfaceFor(campus)!
const entries=s.layers!.relief!.entries!,plan=entries.spec
const recipe='tools/terrain_survey/huijing_west.py#fit'
const key=(x:number,z:number)=>(z-s.shape.z)/2*s.cols+(x-s.shape.x)/2

test('Huijing west / both lanes, the narrow median and the outer stone edges have one dry level',()=>{
  for(const [x,z,old,y]of [
    [-212,576,-1016,-472],[-220,584,-971,-472],[-232,580,-933,-467],
    [-228,570,-483,-471],[-226,570,-514,-471],[-224,570,-526,-472],
    [-220,588,-489,-471],[-218,588,-513,-472],[-216,588,-540,-472]
  ]){
    assert.equal(Math.round(s.height(x,z)*100),y)
    assert.deepEqual(plan.coarse.find(r=>r[0]===key(x,z)),[key(x,z),old,y])
    assert(!s.isWet(x,z))
    const levels=s.levels(x,z)
    assert.equal(levels.length,1)
    assert(levels[0].id.startsWith('surface.ground.')&&Math.abs(levels[0].y-y/100)<.001)
  }
})

test('Huijing west / both halves of the deep lift are bound to the old WSP and grid',()=>{
  const slot=plan.recipes!.indexOf(recipe)
  assert(slot>=0&&entries.road(slot))
  const source=entries.at('954e7bfadafd651a',7)!
  const edit=source.edits.find(e=>e[0]===607)!
  assert.deepEqual(edit,[607,[121,123,119,5],[4300,-3195,24900,3000,-3036,21700,800,-3109,24000],[2280,2276,2277],slot])
  const invalid=structuredClone(source)
  invalid.edits.find(e=>e[0]===607)![3][0]++
  assert.throws(()=>restoredRoads(s,{...plan,blocks:plan.blocks.map(b=>b===source?invalid:b)}),/Changed road profile/)
  const absent=plan.coarse.filter(([k])=>k!==key(-232,580))
  assert.throws(()=>restoredRoads(s,{...plan,coarse:absent}),/Missing road grade/)
})

test('Huijing west / walk out over the two old transverse folds without jumping or recovery',async()=>{
  await ready()
  const w=new World(campus,true)
  try{
    for(const [ax,az,bx,bz]of [[-253,586.25,-245,585.49],[-207,573.3,-223,574.47]]){
      const start:Vec=[ax,s.height(ax,az)+.015,az],end:Vec=[bx,s.height(bx,bz),bz]
      w.physics.refresh(start)
      w.physics.ensure(start)
      const placed=w.run({type:'debug.pose',p:start,yaw:look(start,end),pitch:0},'debug')
      assert(!placed.some(e=>e.type==='command.rejected'))
      w.advance(30)
      const a=w.actor
      for(let tick=0;tick<480&&plane(a.p,end)>.25;tick++){
        w.request({type:'look',yaw:look(a.p,end),pitch:0},'agent')
        w.request({type:'move',forward:1,right:0,sprint:true},'agent')
        const events=w.step()
        assert(!events.some(e=>['actor.blocked','actor.travelled','actor.recovered','command.rejected'].includes(e.type)))
        assert(a.grounded&&Math.abs(a.p[1]-s.height(a.p[0],a.p[2]))<.045)
      }
      assert(plane(a.p,end)<=.25,'old transverse fold blocked a through lane')
      w.run({type:'move',forward:0,right:0},'agent')
    }
  }finally{w.dispose()}
})

test('Huijing west / the original turf fan reaches the stone chain on both detail bands',()=>{
  const relief=s.layers!.relief!,page='954e7bfadafd651a'
  const fan=relief.fan(page,7)!,patch=fan[7].find(r=>r[0]===422)![2]
  assert.equal(fan[4]+fan[5],entries.at(page,7)!.before)
  // Project the old sky ray (-232.700, 568.544) onto the assembled fan.
  // Coordinates are millimetres from the 954e/7 fragment origin.
  const x=-16700,z=17544,hits:number[]=[]
  for(let j=0;j<patch.length;j+=9){
    const [ax,ay,az,bx,by,bz,cx,cy,cz]=patch.slice(j,j+9)
    const d=(bz-az)*(cx-ax)-(bx-ax)*(cz-az)
    if(!d)continue
    assert(d>0)
    const u=((z-az)*(cx-ax)-(x-ax)*(cz-az))/d,v=((bz-az)*(x-ax)-(bx-ax)*(z-az))/d
    if(Math.min(u,v,1-u-v)>=0)hits.push(-7+.001*(ay+(by-ay)*u+(cy-ay)*v))
  }
  assert.equal(hits.length,1)
  assert(Math.abs(hits[0]-s.height(-232.7,568.544))<.012)
  const sides=relief.groundEdges!.get('68b8203cbdf21610',3)![7]
  const tips=new Map<number,number[]>()
  for(let c=-1,j=0;j<sides.length;j+=3){
    c+=sides[j]
    tips.set(c,sides.slice(j+1,j+3))
  }
  assert(!tips.has(3*24)&&!tips.has(3*27))
  assert.deepEqual(tips.get(3*25+2),[0,-4])
})

test('Huijing west / every recut follows an old asphalt edge and both children retain the donor',()=>{
  const page='954e7bfadafd651a',layer=s.layers!.relief!,read=geometryReader(campus)
  const pick=(chunk:number,sourceFace:number,child?:number)=>{
    const response=read({schema:1,face:{page,chunk,sourceFace,child},limit:1})
    assert(response.available&&response.selected)
    return response.selected
  }
  for(const [chunk,count,face,left,right]of [[2,10,1740,1742,1743],[8,22,884,880,881]]){
    const block=layer.groundEdges!.rims!.get(page,chunk)
    assert(block&&block[6].length===count)
    for(const [ordinal,donor,stamp,coords]of block[6]){
      assert.equal(ordinal,donor)
      assert.equal(coords.length,18)
      const source=pick(chunk,donor)
      assert.deepEqual(source.rimChildren,{first:1,count:2})
      for(const i of [1,2]){
        const child=pick(chunk,donor,i)
        assert.equal(child.rim?.recipe,'tools/terrain_survey/huijing_chords.py#panels')
        assert.equal(child.rim?.stamp,stamp)
        assert.equal(child.rim?.donor,donor)
      }
    }
    const a=pick(chunk,face,1).structural!.triangle,b=pick(chunk,face,2).structural!.triangle
    assert.deepEqual(a.slice(1),[b[0],b[2]])
    // Read the reverse edge from each neighbouring original, with its actual Y.
    for(const [id,edge]of [[left,b],[right,a]]as const){
      const adjacent=pick(chunk,id),tri=adjacent.structural?.triangle??adjacent.triangle
      assert(tri.some((p,j)=>p.join()===edge[1].join()&&tri[(j+1)%3].join()===edge[0].join()))
    }
    const stale=structuredClone(block)
    stale[6][0][3][1]++
    assert.throws(()=>new GroundRims([stale],campus.atlas!.pages),/Unverified Huijing/)
    const missing=structuredClone(block)
    missing[6].shift()
    assert.throws(()=>new GroundRims([missing],campus.atlas!.pages),/Unverified Huijing/)
  }
})

test('Huijing west / the north kerb has no daylight against either the asphalt or the fine stone strip',()=>{
  const page='954e7bfadafd651a',table=s.layers!.relief!.groundEdges!,read=geometryReader(campus)
  const block=table.rims!.get(page,7)!
  assert.deepEqual(block[6].map(([id,,,p])=>[id,p.length/9]),[[525,3],[526,4],[527,3]])
  function pick(sourceFace:number,child?:number){
    const result=read({schema:1,face:{page,chunk:7,sourceFace,child},limit:1})
    assert(result.available&&result.selected)
    return result.selected
  }
  for(const [parent,...roads]of [[525,898,896,895],[526,892,870,867,847],[527,829,807,804]]){
    assert.deepEqual(pick(parent).rimChildren,{first:1,count:roads.length})
    roads.forEach((id,i)=>{
      const stone=pick(parent,i+1),[a,b]=stone.structural!.triangle
      assert.equal(stone.rim?.recipe,'tools/terrain_survey/huijing_chords.py#panels')
      const asphalt=pick(id),tri=asphalt.structural?.triangle??asphalt.triangle
      assert(tri.some((v,j)=>v.join()===b.join()&&tri[(j+1)%3].join()===a.join()))
    })
  }
  const fine='68b8203cbdf21610'
  const commands=(a:number[],step:number)=>{
    const rows=new Map<number,number[]>()
    for(let i=0,corner=-1;i<a.length;i+=step){
      corner+=a[i]
      rows.set(corner,a.slice(i+1,i+step))
    }
    return rows
  }
  const returns=commands(table.get(page,7)![7],3)
  for(const [i,u,v]of [[519*3,-1,0],[520*3+2,0,-4],[528*3+2,0,-1]])
    assert.deepEqual(returns.get(i),[u,v])
  // Both detail bands must share the same stone edge, including every
  // incident fine face. A half-millimetre upright flashes at a low angle.
  for(const [chunk,up,down]of [
    [3,[72,75,81,85],[82,84]],
    [7,[66,73,74,77,79,80,99,103],[70,75,93,100,101,102,104]]
  ]as const){
    const edge=table.get(fine,chunk)!,welds=commands(edge[6],2),sides=commands(edge[7],3)
    for(const i of up)assert.deepEqual(welds.get(i),[1])
    for(const i of down)assert.deepEqual(welds.get(i),[-1])
    for(const key of (chunk===3?[84,85]:[68,70,72,77,93,95,99,101,102,103]))assert(!sides.has(key))
  }
  const stale=structuredClone(block)
  stale[6][1][3][7]++
  assert.throws(()=>new GroundRims([stale],campus.atlas!.pages),/Unverified Huijing/)
})
