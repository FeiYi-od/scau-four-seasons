// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {roadParcels,roadSurfaces} from '../src/view/roads'
import {RoadOverlay} from '../src/view/roadOverlay'
import {alignJoints} from '../src/view/joints'

test('a road seam rejects an overlapping or stale authoring pass before moving a corner',()=>{
  const f:[number,number,number,number,number,number]=[1,0,0,0,.002,0]
  const road=(ties:number[][])=>new RoadOverlay('a',{geometry:'a',chunks:[
    {page:'key',chunk:0,frame:f.slice(0,5),marks:[],covers:[],ties}
  ]})
  assert.throws(()=>road([[1,0,2],[1,0,3]]),/Invalid road seam/)
  assert.throws(()=>road([[9,0,3]]),/Invalid road seam/)
  assert.throws(()=>road([[0,0,32768]]),/Invalid road seam/)
  const points=new Int16Array(9)
  assert.throws(()=>road([[0,0,1],[8,3,2]]).stitch('key',0,f,points),/Stale road seam/)
  assert.deepEqual(points,new Int16Array(9))
})

test('Xinghu / both dry approaches share paving and turf, even while the incoming models are loading',()=>{
  const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,s=surfaceFor(def)!
  const pages=new SpatialPages(atlas,'.'),overlay=roadSurfaces(atlas,false)
  const missing=roadSurfaces({...atlas,layers:atlas.layers!.filter(r=>r.path!=='campus/hsreal.bin.gz')},false)
  const pairs={
    'xinghu-north':{
      rim:[[-1229.6,-377.6],[-1224.2,-379.9],[-1235.8,-374.8]],
      join:[[-1224.2,-379.6],[-1222.3,-375]]
    },
    'xinghu-south':{
      rim:[[-1216.8,-327.7],[-1212.4,-328.3],[-1221.2,-326]],
      join:[[-1228.8,-324.2],[-1223.9,-331.4],[-1223.1,-330.6]]
    }
  }
  for(const [name,{rim,join}] of Object.entries(pairs))for(const keep of [false,true]){
    const {page,chunk}=roadParcels.find(r=>r.id===name)!.chunks[0]
    const block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    const {part,fragment}=block,[count,x,y,z,q]=part,position=block.position.slice(),ink=block.ink.slice()
    assert(ink instanceof Uint8Array)
    s.layers?.elevation?.adjust(page,fragment,position)
    s.layers?.cuts?.render(page,chunk,fragment,position,keep)
    s.layers?.roadbed?.render(page,chunk,fragment,position)
    alignJoints(s.shape.joins,position,x,y,z,q)
    s.layers?.fit?.render(page,chunk,fragment,position,ink)
    const baseline=position.slice()
    missing.stitch(page,chunk,part,position)
    assert.deepEqual(position,baseline)
    overlay.stitch(page,chunk,part,position)
    assert.equal(overlay.reserve(page),0)
    assert.equal(position.length,count*9)
    for(const [a,b] of [...rim,...join]){
      const heights=new Set<number>(),colours=new Set<number>()
      let uses=0
      for(let i=0;i<position.length;i+=3){
        if(Math.abs(x+position[i]*q-a)>.0001||Math.abs(z+position[i+2]*q-b)>.0001)continue
        heights.add(y+position[i+1]*q)
        colours.add(ink[4*i/3])
        uses++
      }
      const id=[name,a,b].join(' ')
      assert(uses>=3,id)
      assert.equal(heights.size,1,id+' height')
      assert(Math.abs([...heights][0]-s.height(a,b))<.058,id+' grade')
      assert(colours.has(181),id+' missing stone')
      if(rim.some(([x,z])=>x===a&&z===b))assert(colours.has(153),id+' missing grass')
      assert(!s.isWet(a,b),id+' submerged')
    }
  }
})
