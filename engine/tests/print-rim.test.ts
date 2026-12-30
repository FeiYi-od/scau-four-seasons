// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {registerSurface,surfaceFor} from '../src/content/surface'
import {GroundRims,type RimBlock} from '../src/content/groundRims'
import {finishRims} from '../src/view/grounds/groundRims'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {rimPanels} from '../src/adapters/mapGroundRims'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,surface=surfaceFor(def)!
const page='30f61ee5cc8d8ed8',chunk=11,fragment=15566
const pages=new SpatialPages(atlas,'.'),block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
const legacy:RimBlock=[page,chunk,fragment,944,954,4000,[[236,236,2927010536,[
  5000,215,-4300,7500,335,-4275,6250,264,-4300,7500,335,-4275,10000,198,-4250,8750,333,-4275,
  5000,215,-4300,10000,198,-4250,7500,335,-4275]]]]

// Replay against the real spatial archive, including before a new package
// has been sealed. Never mutate the shared surface or the archived block.
const a=[5000,215,-4300],b=[6325,241,-4250],c=[10000,198,-4250]
const d=[9100,265,-4250],e=[8175,302,-4250],f=[7250,264,-4250]
const l=[6250,264,-4300],m=[7500,335,-4275],r=[8750,333,-4275]
const w=[5425,312,-4250],v=[4500,291,-4250],u=[3575,332,-4250]
const t=[2650,354,-4250],bend=[3825,259,-4275]
const run:RimBlock=[page,chunk,fragment,944,954,4000,[
  [179,179,3320182900,[7325,302,-4325,8675,511,-4700,8675,527,-4700,
    7325,302,-4325,8675,527,-4700,7325,323,-4325]],
  [229,229,992051620,[a,w,b,a,v,w,a,bend,v,bend,u,v,bend,t,u].flat()],
  [236,236,2587205224,[a,b,l,b,f,l,f,m,l,f,e,m,e,r,m,e,d,r,d,c,r].flat()],
]]
const layers=surface.layers!,base=layers.relief!,edges=base.groundEdges!,installed=edges.rims!.get(page,chunk)
function using<T extends object>(base:T,fields:Partial<T>):T{return Object.assign(Object.create(base),fields)}
const world={...def},ready=installed&&installed[6].length!==1
const layer=ready?base:using(base,{groundEdges:using(edges,{rims:new GroundRims([run],atlas.pages)})})
registerSurface(world,using(surface,{layers:using(layers,{relief:layer})}))
const read=geometryReader(world)

test('Print centre / only the two signed turf chords retire, never the deck or an old packet',()=>{
  if(installed)assert.deepEqual(installed,ready?run:legacy)
  const p=new Int16Array(954*9),ink=new Uint8Array(954*12),prior=new Uint32Array(5)
  p.set([7325,302,-4325,8675,318,-4300,8675,511,-4700],179*9)
  p.set([5000,215,-4300,2650,354,-4250,6325,241,-4250],229*9)
  p.set([5000,215,-4300,6325,241,-4250,10000,198,-4250],236*9)
  for(const i of [179,229,236])ink.set(Array(3).fill([153,183,97,4]).flat(),12*i)
  const bake=(r:RimBlock)=>finishRims(r,fragment,block.part,p,ink,prior)
  const old=bake(legacy)
  assert.deepEqual(old.position.slice(0,p.length),p)
  assert.equal(old.extra,4)
  const now=bake(run)
  assert.equal(now.extra,16)
  assert.deepEqual(Array.from(now.parents.slice(5)),[179,229,229,229,236,236,236,236])
  const expected=p.slice()
  for(const i of [229,236])for(const d of [3,6])expected.copyWithin(9*i+d,9*i,9*i+3)
  assert.deepEqual(now.position.slice(0,p.length),expected)
  assert.deepEqual(now.ink.slice(0,ink.length),ink)
  const bad=(edit:(r:RimBlock)=>void)=>{
    const b=structuredClone(run)
    edit(b)
    assert.throws(()=>new GroundRims([b],atlas.pages),/coarse rim|Invalid rim command/)
    assert.throws(()=>bake(b),/coarse rim|Stale ground opening/)
  }
  const alternate=atlas.pages.find(p=>p[0]===0&&p[11]!==page&&p[3]>=fragment+944)
  assert(alternate)
  bad(b=>b[0]=alternate[11])
  bad(b=>b[1]++)
  bad(b=>b[2]++)
  bad(b=>b[6].pop())
  for(let i=0;i<3;i++){
    bad(b=>b[6][i][0]=b[6][i][1]=b[6][i][0]+1)
    bad(b=>b[6][i][2]++)
    bad(b=>b[6][i][3][7]++)
  }
  p[229*9+1]++
  assert.throws(()=>bake(run),/Stale ground opening/)
})

test('Print centre / all fourteen children resolve to their WSP parents without a ghost section',()=>{
  const query=(input:object)=>{
    const result=read({schema:1,limit:40,...input})
    assert(result.available)
    return result
  }
  const groups=rimPanels(layer,block)!
  assert.equal(groups.size,3)
  for(const [sourceFace,count]of [[179,2],[229,5],[236,7]]){
    const face={page,chunk,fragment,sourceFace},parent=query({face}).selected!
    assert.deepEqual(parent.rimChildren,{first:1,count})
    const children=groups.get(sourceFace)!
    assert.equal(children.length,count)
    for(const [j,r]of children.entries()){
      assert.equal(r.replacement,sourceFace!==179)
      const triangle=[0,3,6].map(d=>[0,1,2].map(k=>block.part[1+k]+r.position[r.offset+d+k]*block.part[4]))
      const point=[0,1,2].map(k=>triangle.reduce((s,v)=>s+v[k]/3,0))
      const result=query({hit:{point,tile:{...face,triangle}}}),child=result.selected!
      assert.equal(child.tile.child,1+j)
      assert.equal(child.rim?.donor,sourceFace)
      assert.equal(child.rim?.sha256,layer.file.sha256)
      assert.equal(child.rim?.recipe,'tools/terrain_survey/print_rim.py#panels')
      assert.deepEqual(child.triangle,parent.triangle)
      assert.deepEqual(child.rendered?.distanceToStructure,[0,0,0])
      assert.deepEqual(query({face:child.tile}).selected?.structural,child.structural)
      assert.deepEqual(query({point}).selected?.tile,child.tile)
      if(sourceFace!==179){
        const same=result.layers.filter(f=>f.tile.page===page&&f.tile.chunk===chunk&&f.tile.sourceFace===sourceFace)
        assert.deepEqual(same.map(q=>q.tile.child),[j+1])
      }
      assert.deepEqual(result.levels.map(({id,y})=>({id,y})),surface.levels(point[0],point[2]))
    }
    assert.throws(()=>query({face:{...face,child:count+1}}),/geometry-child-out-of-range/)
  }
})
