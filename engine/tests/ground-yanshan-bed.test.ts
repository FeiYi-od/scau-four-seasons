// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {bedPanels} from '../src/content/pavingBed'
import type {FanBlock} from '../src/content/relief'
import {surfaceFor} from '../src/content/surface'
import marks from '../src/content/yanshanBed.json'
import {fitYanshanFootings,yanshanApron} from '../src/content/yanshanFootings'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {alignJoints} from '../src/view/joints'
import {pathRoots} from '../src/view/botany/pathRoots'

const world=compile(loadSources('campus'),'campus'),s=surfaceFor(world)!,layer=s.layers!.relief!
const installed=!!yanshanApron(layer)
const pages=new SpatialPages(world.atlas!,'.'),read=geometryReader(world)
const coarse='db327f2c07a2981a',fine='e05d06181054e78f',wall='surface.wall-ground.4.-19'
const row=s.pages.get(s.cell(136,-580.37))!.find(r=>r.key===wall)!
type Mark=[string,number,number,number,number,[number,number[]][]]

test('Yanshan 5 / retain each signed parent, planted corner and fine stair neighbour',()=>{
  let count=0,active=0,extra=0
  for(const [page,chunk,fragment,n,,groups]of marks as Mark[]){
    const block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    assert.equal(block.fragment,fragment)
    assert.equal(block.part[0],n)
    assert(block.ink instanceof Uint8Array)
    // Site fit paints the stone-to-grass transition on the raw WSP.
    const layers=s.layers!,p=block.position.slice(),ink=block.ink.slice()
    const [,x,y,z,q]=block.part
    layers.elevation?.adjust(page,fragment,p)
    layers.cuts?.render(page,chunk,fragment,p)
    layers.roadbed?.render(page,chunk,fragment,p)
    alignJoints(s.shape.joins,p,x,y,z,q)
    layers.fit?.render(page,chunk,fragment,p,ink)
    for(const [code,ids]of groups){
      const rgb=Math.floor(code/16777216)
      for(const id of ids){
        for(let i=0;i<3;i++){
          const at=id*12+i*4
          assert.deepEqual(Array.from(ink.slice(at,at+4)),[rgb>>>16,rgb>>>8&255,rgb&255,code>>>(16-i*8)&255])
        }
        count++
      }
    }
    const record=layer.fan(page,chunk),panels=approachPanels(layer,page,chunk)
    if(!installed){
      if(record)assert.equal(bedPanels(record,ink),undefined)
      continue
    }
    assert(record&&panels)
    const signed=bedPanels(record,ink)!
    assert.equal(panels.size,signed.size)
    for(const [id,panel] of panels){
      assert(signed.has(id))
      assert.equal(panel.placement.status,'fitted')
      assert.equal(panel.placement.recipe,'tools/terrain_survey/yanshan_bed.py#fit_bed')
      const [,old,patch]:FanBlock[7][number]=record[7].find(r=>r[0]===id)!
      assert.equal(patch.length%18,9)
      if(ink[id*12+3]===41){
        assert.deepEqual(patch.slice(0,9),old)
        assert.equal(panel.added,2)
      }
      if(panel.added)for(const child of [0,panel.added]){
        const selected=read({schema:1,face:{page,chunk,sourceFace:id,child}})
        assert(selected.available&&selected.selected)
        assert.equal(selected.selected.tile.child,child)
        assert.deepEqual(selected.selected.placement,panel.placement)
      }
      active++
      extra+=panel.added
    }
    const damaged=structuredClone(record)
    const anchor=groups[0][1][0]
    damaged[7].find(r=>r[0]===anchor)![2][1]++
    assert.throws(()=>bedPanels(damaged),/Stale paving bed/)
    const paint=ink.slice()
    paint[anchor*12+11]++
    assert.throws(()=>bedPanels(record,paint),/Changed paving bed weight/)
  }
  assert.equal(count,294)
  assert.deepEqual([active,extra],installed?[294,1238]:[0,0])
  if(installed){
    const sheet=approachPanels(layer,fine,13)!
    assert.deepEqual([...sheet.keys()].sort((a,b)=>a-b),[172,424,426])
    for(const tread of [134,135,414,415,427,428])assert(!sheet.has(tread))
  }
})

function height(x:number,z:number,original=false){
  let best=-Infinity
  for(const [page,chunk,ids]of [[coarse,3,[13,15,16,18,19,25,1919]],
    [coarse,11,[27,29,30,31,33,35]],[fine,13,[424,426]]] as [string,number,number[]][]){
    const {part:[,a,b,c,q]}=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    for(const [id,old,patch]of layer.fan(page,chunk)![7]){
      if(!ids.includes(id))continue
      const p=original?old:patch
      for(let i=0;i<p.length;i+=9){
        const u=p[i+3]-p[i],v=p[i+5]-p[i+2],w=p[i+6]-p[i],h=p[i+8]-p[i+2],det=u*h-v*w
        if(!det)continue
        const dx=(x-a)/q-p[i],dz=(z-c)/q-p[i+2],r=(h*dx-w*dz)/det,t=(u*dz-v*dx)/det
        if(r>=-1e-7&&t>=-1e-7&&r+t<=1.0000001)
          best=Math.max(best,b+q*(p[i+1]+(p[i+4]-p[i+1])*r+(p[i+7]-p[i+1])*t))
      }
    }
  }
  return best
}

test('Yanshan 5 / east apron follows the terrain and preserves the adjacent grass',()=>{
  const covered=pathRoots(s.layers)!
  assert.equal(covered(136.87,-580.803),installed)
  assert(!covered(136.87,-581.5)&&!covered(137.35,-580.80))
  if(!installed)return
  const x=136.87048,z=-580.80457
  assert(height(x,z,true)-s.height(x,z)>.65)
  for(const u of [132.94,133.14,133.3,134.21,135.4,x,137,139.25,140.6,144.25,145.1,149.75,152.3,154.1])
    for(const v of [-581.07,z,-580.58,-580.48,-579.72])
      assert(Math.abs(height(u,v)-s.height(u,v))<.008,'unsupported apron '+[u,v])
})

test('Yanshan 5 / lower only the three existing beam bases and reject a stale wall atomically',()=>{
  const old=s.triangles(row,true),now=s.triangles(row)
  assert.equal(now.length,373*9)
  const edits:number[]=[]
  for(let i=0;i<now.length;i++)if(old[i]!==now[i]){
    assert.equal(i%3,1)
    const face=Math.floor(i/9)
    assert(face>=255&&face<=278)
    assert(now[i]<old[i])
    edits.push(face)
  }
  assert.equal(edits.length,installed?36:0)
  if(!installed)return
  assert.equal(new Set(edits).size,24)
  const fake=Object.create(s)as typeof s,raw=old.slice(),changes=new Map<typeof row,Float32Array>()
  raw[9*255]+=.01
  fake.triangles=()=>raw
  assert.throws(()=>fitYanshanFootings(fake,changes),/Stale Yanshan footing corner/)
  assert.equal(changes.size,0)
  assert.deepEqual(s.triangles(row,true),old)
})

test('Yanshan 5 / a ball can no longer pass below the hanging plinth',async()=>{
  if(!installed)return
  await ready()
  const w=new World(world,true)
  try{
    const p=w.physics
    p.ensure([137,1.6,-581])
    for(const [x,y,r]of [[135.12,1.44,.025],[136.87,1.46,.115],[137.89,1.44,.115],[139.81,1.41,.115]]){
      const hit=p.cast([x,y,-580.86],[x,y,-580.34],r,['player'],true)
      assert.equal(hit?.id,wall,JSON.stringify({x,y,r,hit}))
    }
  }finally{w.dispose()}
})

test('Yanshan 5 / bound the grass opening to the gap between the original station edges and chord',()=>{
  const record=layer.fan(coarse,10)!
  const signed=approachPanels(layer,coarse,10)
  if(!installed){
    assert(!signed?.has(37))
    return
  }
  assert.deepEqual([...signed!.keys()],[37,47])
  const [,old,patch]=record[7].find(item=>item[0]===37)!
  assert.deepEqual(patch.slice(0,9),old)
  assert.equal(patch.length,23*9)
  // Both borders are unchanged. The chord still belongs to the three
  // previously refined children of 51, never to a duplicate road slab.
  const [,prior,chord]=record[7].find(item=>item[0]===51)!
  assert.equal(chord.length,27)
  assert.deepEqual(chord.slice(3,9),prior.slice(3,9))
  assert.deepEqual(patch.slice(9,15),[...chord.slice(6,9),...chord.slice(3,6)])
  let area2=0
  for(let i=9;i<patch.length;i+=9){
    const x=patch[i],z=patch[i+2]
    const normal=(patch[i+5]-z)*(patch[i+6]-x)-(patch[i+3]-x)*(patch[i+8]-z)
    assert(normal>0)
    area2+=normal
    for(let j=i;j<i+9;j+=3){
      const u=patch[j]+18100,v=8500-patch[j+2]
      // Inside both lip lines on the 2 mm WSP lattice. The vertical
      // return of face 42 closes the east end at z = -583.7.
      assert(u>=0&&34*v<=u&&272*v>=7*u&&v<=350)
    }
  }
  assert.equal(area2*2,1190000)
})

test('Yanshan 5 / two turf resolutions share the rear wall edge and retain the old sidewalk',()=>{
  if(!installed)return
  const edits=layer.fan(coarse,3)![7]
  const points=(index:number)=>edits.find(e=>e[0]===index)![2]
  const west=points(650)
  assert.equal(west.length,15*9)
  // The road-side pavement and six vertical returns remain in their
  // original picking slots. The lawn starts on the other side of the wall.
  assert.deepEqual(west.slice(0,9),[8000,-7620,16000,7700,-7588,16300,8000,-7595,16300])
  for(let j=3*9;j<9*9;j+=9){
    const [x,,z,u,,v,w,,r]=west.slice(j,j+9)
    assert((u-x)*(r-z)===(w-x)*(v-z))
    assert(Math.max(z,v,r)<=16483)
  }
  const edge=(faces:number[])=>{
    const y=new Map<number,number>()
    for(let i=0;i<faces.length;i+=3){
      const [x,h,z]=faces.slice(i,i+3)
      if(x!==8000||z<16670||z>17000)continue
      if(y.has(z))assert.equal(y.get(z),h)
      y.set(z,h)
    }
    return [...y].sort(([a],[b])=>a-b)
  }
  const shared=edge(west)
  assert.equal(shared.length,5)
  assert.deepEqual(shared,edge([...points(1781),...points(1786)]))
  const skin=skins([136,-585,141,-581],.25,1.25)
  for(let i=0;i<=70;i++)for(let j=0;j<=35;j++){
    const x=136.5+i*.05,z=-583.195+j*.02
    const lawn=skin(x,z,c=>c===0x99b76104)
    assert(Math.abs(lawn-s.height(x,z))<.012,'open retaining-wall rear or sunken turf '+[x,z,lawn])
  }
})
