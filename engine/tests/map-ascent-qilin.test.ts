// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {qilinCourses,qilinFlights,qilinSource} from '../scripts/inspection/ascent/qilin'

test('original WSP addresses retain stair width and all tread pairs on both buildings',()=>{
  const {meta}=compileAtlas('content/campus/atlas.json')
  const pages=new SpatialPages(meta,'.')
  let count=0
  for(const {ranges}of Object.values(qilinSource)){
    for(const [page,chunk,lo,hi,red,min,n]of ranges){
      const block=pages.blocks(pages.locate({page,chunk,sourceFace:lo}))[chunk]
      const {position:v,part:[length,,,,step],ink}=block
      assert.ok(hi<length)
      if(![193,196].includes(red)||min>=1)continue
      let faces=0
      for(let i=lo;i<=hi;i++){
        if(ink[12*i]!==red)continue
        const j=i*9
        const a=(v[j+5]-v[j+2])*(v[j+6]-v[j])-(v[j+3]-v[j])*(v[j+8]-v[j+2])
        const area=a*step*step/2
        if(area>=min&&area<=(red===193?.22:.345))faces++
      }
      assert.equal(faces,n)
      count+=faces
    }
  }
  assert.equal(count,2*(16*9+12*10))
})

test('unknown geometry is never guessed from the building number or a route',()=>{
  assert.throws(()=>qilinFlights((page,chunk,sourceFace,kind)=>({
    face:{page,chunk,sourceFace,kind,triangle:[[0,0,0],[1,0,0],[0,0,1]]},red:0
  })),/ascent-qilin-count/)
  const [dorm,room]=qilinCourses()
  assert.equal(dorm.id,'qn33')
  assert.equal(room.id,'a702')
  assert.equal(dorm.points.length,39)
  assert.equal(room.points.length,40)
  assert.ok(dorm.points.at(-1)![1]<19)
  assert.equal(room.points.at(-1)![1],14.184)
  assert.equal(dorm.points.filter(([,y])=>y>-8&&y<16.1).length,30)
  for(const course of [dorm,room]){
    assert.ok(course.points[0][1]<-8)
    assert.ok(course.points.every(v=>v.every(Number.isFinite)))
  }
})
