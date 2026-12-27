// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {registerSurface,surfaceFor,type Atlas} from '../src/content/surface'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {rimMargins,rimPanels} from '../src/adapters/mapGroundRims'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,surface=surfaceFor(def)!
const layer=surface.layers!.relief!,read=geometryReader(def)
function query(input:object){
  const q=read({schema:1,limit:40,...input})
  assert(q.available)
  return q
}
const pool={page:'2950f329a51f6197',chunk:15,fragment:5791,sourceFace:77}

test('Huashan pool / a pick on a draped donor resolves to its original host, not a new support',()=>{
  const triangle=[[-1433.895,-4.15,-127.1],[-1433.894,-4.15,-127.1],[-1433.79,-4.142,-128]]
  const point=[-1433.8596666666665,-4.147333333333333,-127.4]
  const parent=query({face:pool}).selected!
  assert.equal(parent.tile.child,undefined)
  assert.equal(parent.placement?.site,'huashan-pool')
  assert.deepEqual(parent.hosts,['district.hsroads.pool'])
  assert.deepEqual(parent.rimChildren,{first:1,count:2})
  const r=query({hit:{point,tile:{...pool,triangle}}}),child=r.selected!
  assert.equal(child.tile.child,1)
  assert.equal(child.rim?.donor,902)
  assert.equal(child.rim?.sha256,layer.file.sha256)
  assert.equal(child.rim?.stamp,layer.groundEdges!.rims!.get(pool.page,15)![6].find(c=>c[0]===902)![2])
  assert.deepEqual(child.placement,parent.placement)
  assert.deepEqual(child.hosts,parent.hosts)
  assert.deepEqual(child.triangle,parent.triangle)
  assert.deepEqual(child.rendered?.distanceToStructure,[0,0,0])
  assert.deepEqual(child.rendered?.distanceToSource,[.0017,.0022,.0086])
  assert.deepEqual(query({face:child.tile}).selected?.structural,child.structural)
  assert.deepEqual(query({point}).selected?.tile,child.tile)
  assert.equal(query({face:{...pool,triangle:parent.triangle}}).selected?.rim,undefined)
  assert.equal(r.layers.filter(f=>f.tile.page===pool.page&&f.rim?.donor===902).length,1)
  assert.deepEqual(r.levels.map(({id,y})=>({id,y})),surface.levels(point[0],point[2]))
  // A contributor can register the mother without registering every derivative.
  const tagged:Atlas={...atlas,fragments:{...atlas.fragments,[pool.page]:[[15,77,1,'test.registered-host']]}}
  const world={...def,atlas:tagged}
  registerSurface(world,surface)
  const host=geometryReader(world)({schema:1,face:child.tile})
  assert(host.available&&host.selected)
  assert.deepEqual(host.selected.hosts,['test.registered-host'])
  const entity=def.entities.find(e=>e.id==='district.hsroads.pool')!
  const shared={...def,entities:[...def.entities,{...entity,id:'test.second-instance'}]}
  registerSurface(shared,surface)
  const uncertain=geometryReader(shared)({schema:1,face:child.tile})
  assert(uncertain.available)
  assert.deepEqual(uncertain.selected?.hosts,[])
})

test('A vertical return belongs to walls, and an off-page strip to the visible column exactly once',()=>{
  const wall=query({point:[-1424.872,-3.912,-131.61933333333332]})
  assert.equal(wall.walls[0].rim?.donor,1116)
  assert.equal(wall.walls[0].tile.sourceFace,91)
  assert.equal(wall.walls[0].distance,0)
  assert(!wall.layers.some(f=>f.rim?.donor===1116&&f.tile.child===1))
  const page='6e41ed219c9175e2',x=-1066.288,z=-204.85266666666666
  const ref=atlas.pages.find(row=>row[11]===page)!
  assert(ref[6]-z>9)
  const column=query({xz:[x,z]})
  const hits=column.layers.filter(f=>f.tile.page===page&&f.tile.chunk===7&&f.tile.sourceFace===1&&f.tile.child===2)
  assert.equal(hits.length,1)
  const [hit]=hits
  assert(Math.abs(hit.y-.72783333333333)<1e-6)
  assert.equal(hit.roofCandidate,false)
  assert.equal(hit.rawY,undefined)
  assert.deepEqual(column.levels.map(({id,y})=>({id,y})),surface.levels(x,z))
  assert.equal(query({face:hit.tile}).selected?.rim?.index,1)
  assert(column.stats.compressedBytes<atlas.geometry.bytes/100)
})

test('Approaches and returns share a block without renumbering taps or exposing odd padding',()=>{
  const row={page:'fb7d6d8e144dfdd6',chunk:22}
  const paving=query({face:{...row,sourceFace:180,child:0}}).selected!
  assert.equal(paving.placement?.recipe,'src/seasons/places.py#landmarks')
  assert.equal(paving.rim,undefined)
  const face={...row,sourceFace:370}
  const last=query({face:{...face,child:51}}).selected!
  assert.equal(last.rim?.index,50)
  assert.deepEqual(last.rimChildren,{first:1,count:51})
  assert.throws(()=>query({face:{...face,child:52}}),/geometry-child-out-of-range/)
  assert.deepEqual(query({face:paving.tile}).selected,paving)
})

test('Every installed rim is in a valid WSP frame and can be indexed without its rendered page',()=>{
  const table=layer.spec.groundEdges
  assert(table&&!Array.isArray(table)&&table.rims?.length)
  const pages=new SpatialPages(atlas,'.'),margins=rimMargins(layer)!
  assert.equal(rimMargins(undefined),undefined)
  for(const [page,chunk,fragment,,,unit,commands]of table.rims){
    const ref=pages.locate({page,chunk,sourceFace:0})
    const block=pages.blocks(ref)[chunk]
    assert.equal(block.fragment,fragment)
    assert.equal(rimPanels(undefined,block),undefined)
    const groups=rimPanels(layer,block)!,extent=margins.get(page)!
    const seen=new Map<number,number>()
    for(const [donor,id,,v]of commands){
      let next=seen.get(id)??0
      for(let j=0;j<v.length;j+=9){
        const panel=groups.get(id)![next++]
        assert.equal(panel.source.donor,donor)
        assert.equal(panel.position,v)
        assert.equal(panel.offset,j)
        for(const k of [j,j+3,j+6]){
          const x=v[k]*unit/1e6,z=v[k+2]*unit/1e6
          assert(x>=extent[0]-1e-9&&x<=extent[2]+1e-9&&z>=extent[1]-1e-9&&z<=extent[3]+1e-9)
        }
      }
      seen.set(id,next)
    }
    assert.equal(groups.size,seen.size)
    for(const [id,n]of seen)assert.equal(groups.get(id)!.length,n)
  }
})
