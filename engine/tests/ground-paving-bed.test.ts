// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {skins} from '../scripts/inspection/entries/skins'
import {alignJoints} from '../src/view/joints'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {bedPanels,edgeWeights} from '../src/content/pavingBed'
import {courseDetail,groundCourses} from '../src/view/grounds/lanes'
import beds from '../src/content/adminBed.json'
import courses from '../src/content/adminCourses.json'

const world=compile(loadSources('campus'),'campus'),surface=surfaceFor(world)!,layers=surface.layers!,layer=layers.relief!
const pages=new SpatialPages(world.atlas!,'.')

test('Forecourt / the two 65 m drives, the cross street and both 32-section curves survive detail culling',()=>{
  const active=groundCourses(layer.spec.entries)
  assert.equal(groundCourses(),courseDetail)
  let triangles=0,count=0
  const levels=new Set<number>()
  for(const [page,rows] of Object.entries(courses)){
    const ref=pages.locate({page,chunk:rows[0][0],sourceFace:0})
    const blocks=pages.blocks(ref)
    const visible=active(page,ref.level)
    assert.deepEqual(visible,rows.map(r=>r[0]))
    assert.equal(active(page,0),undefined)
    for(const [chunk,tier,fragment,n]of rows){
      const {part,fragment:start}=blocks[chunk]
      assert.equal(start,fragment)
      assert.equal(ref.level,tier)
      assert.equal(part[0],n)
      assert.equal(part[5],0)
      triangles+=n
      count++
      levels.add(tier)
    }
  }
  assert.deepEqual([...levels].sort(),[1,2])
  assert.equal(count,34)
  assert.equal(triangles,19178)
})

type Panel=[string,number,number,number,number,[number,number[]][]]
test('Forecourt / the fitted bed keeps the signed ordinal, masked corners and addressable child geometry',()=>{
  const read=geometryReader(world)
  let faces=0,extra=0,mixed=0,seen=false,east=0
  for(const [page,chunk,start,size,,groups] of beds as Panel[]){
    const live=layer.fan(page,chunk)!
    assert(live&&live[2]===start&&live[3]===size)
    const block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    assert(block.ink instanceof Uint8Array)
    // The edge weights are assigned by the prior site-fit layer, after
    // the base elevation and seam adjustments. Raw WSP ink has no mask.
    const p=block.position.slice(),ink=block.ink.slice()
    const [,x,y,z,step]=block.part
    layers.elevation?.adjust(page,start,p)
    layers.cuts?.render(page,chunk,start,p)
    layers.roadbed?.render(page,chunk,start,p)
    alignJoints(surface.shape.joins,p,x,y,z,step)
    layers.fit?.render(page,chunk,start,p,ink)
    const items=bedPanels(live,ink)!,panels=approachPanels(layer,page,chunk)!
    assert(items&&panels)
    const rows=new Map(live[7].map(row=>[row[0],row]))
    for(const [,ids] of groups)for(const id of ids){
      const swatch=items.get(id)!
      if(swatch[3]!==swatch[7]||swatch[7]!==swatch[11])mixed++
      const panel=panels.get(id)!
      assert.equal(panel.placement.status,'lowered')
      assert.deepEqual(Array.from(panel.position),rows.get(id)![2])
      assert.equal(panel.added%2,0)
      if(panel.added&&!seen){
        const changed=structuredClone(live)
        changed[7].find(r=>r[0]===id)![2][1]++
        assert.throws(()=>bedPanels(changed),/Stale paving bed/)
        const damaged=ink.slice()
        damaged[id*12+11]++
        assert.throws(()=>bedPanels(live,damaged),/Changed paving bed weight/)
        for(const child of [0,panel.added]){
          const tile={page,chunk,sourceFace:id,child}
          const result=read({schema:1,face:tile})
          assert(result.available&&result.selected?.structural)
          const hit=result.selected
          assert.equal(hit.tile.sourceFace,id)
          assert.equal(hit.tile.child,child)
          assert.deepEqual(hit.placement,panel.placement)
        }
        seen=true
      }
      // Two exposed facets of the old east ramp bed each receive six
      // children. Keep the original drive budget as a separate invariant.
      if(page==='fb7d6d8e144dfdd6'&&chunk===16&&id===123&&items.has(213)){
        assert.equal(panel.added,12+12)
        east=12
      }
      extra+=panel.added
      faces++
    }
  }
  assert(seen)
  assert.equal(faces,1793)
  assert.equal(extra-east,1832)
  assert(mixed>=11)
})

test('Planted border / the cut edge interpolates on the source plane, independent of depth',()=>{
  const p=[0,0,0,0,1,6,6,2,0],patch=[2,1,2,0,-69,6,2,-69,2]
  const ink=Uint8Array.of(174,170,153,100,174,170,153,103,174,170,153,100)
  const out=ink.slice()
  edgeWeights(p,patch,0,ink,0,out,0)
  assert.deepEqual([out[3],out[7],out[11]],[101,103,101])
  ink[11]=4
  assert.throws(()=>edgeWeights(p,patch,0,ink,0,out,0),/Invalid planted edge/)
})

test('Forecourt / the two lattices share both lips of each concrete cut under the asphalt',()=>{
  const west='c10edcb156120466',east='fb7d6d8e144dfdd6'
  const near='bb47686de87be47c',far='2f0117155162c7ae'
  const height=skins([-539,220,-445,225],-2,-1,true)
  type Address=[string,number,number]
  // Compare exact world half-millimetres, including all four end heights.
  function edges([page,chunk,sourceFace]:Address){
    const [,x,y,z,step]=pages.blocks(pages.locate({page,chunk,sourceFace}))[chunk].part
    const pos=approachPanels(layer,page,chunk)!.get(sourceFace)!.position
    const p=Array.from(pos,(v,i)=>Math.round(2000*([x,y,z][i%3]+step*v)))
    const result=new Set<string>()
    for(let i=0;i<p.length;i+=9){
      const [ax,,az,bx,,bz,cx,,cz]=p.slice(i,i+9)
      if((bz-az)*(cx-ax)-(bx-ax)*(cz-az)<=0)continue
      for(let k=0;k<3;k++){
        const a=i+3*k,b=i+3*((k+1)%3)
        result.add([p.slice(a,a+3),p.slice(b,b+3)].sort().join('/'))
      }
    }
    return result
  }
  function seam(left:Address,right:Address,upper:number[],outer:number[],inner:number[],x:number,z:number){
    const lower=[upper[0],upper[1]-140,upper[2]]
    const a=edges(left),b=edges(right)
    assert.deepEqual([...a].filter(edge=>b.has(edge)).sort(),
      [[upper,outer],[lower,inner]].map(run=>run.sort().join('/')).sort())
    const stone=height(x,z,c=>c===0xb5ad9900)
    assert(Number.isFinite(stone)&&Math.abs(stone-surface.height(x,z))<.05)
    const asphalt=height(upper[0]/2000,upper[2]/2000,c=>c===0x72757505)
    assert(asphalt-upper[1]/2000>.004,'concrete pierces drive at '+upper)
  }
  seam([west,20,111],[near,36,4],[-1051510,-3358,445048],[-1044800,-3358,445200],[-1053600,-3498,445000],-524.067634,222.562100)
  seam([west,11,408],[near,21,21],[-1064722,-3372,446046],[-1071400,-3392,445600],[-1062400,-3504,446200],-534.051356,222.910000)
  seam([east,16,318],[far,54,4],[-900686,-3400,444942],[-898000,-3414,444800],[-909400,-3498,445400],-449.664778,222.435021)
})
