// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {paneOutlines,reconcilePane} from '../scripts/inspection/map-geometry-pane-pairs'
import type {Vec} from '../src/content/schema'

const windowPart='campus.plot.1.window'
const host={id:'campus.plot.1',key:'1',base:2,shape:[[[[0,0],[5,0],[5,2],[0,2]]] as [number,number][][]]}
const neighbour={id:'campus.plot.2',key:'2',base:4,shape:[[[[2.99,-5],[3.5,-5],[3.5,5],[2.99,5]]] as [number,number][][]]}
const plots=[neighbour,host],bases=new Map([['1',0],['2',0]])
function half(index:number,p:Vec[],heights:number[],part?:string){
  return {tile:{page:'page'+index,chunk:index,sourceFace:1},ordinal:1,paint:6,originY:index,step:.001,
    heights,part,p,source:{tag:'walls',frame:3,face:index,before:p}}
}
const a=half(0,[[1,1,.1],[3,1,.1],[3,2,.1]],[3,3,4],windowPart)
const b=half(1,[[1,1,.1],[3,2,.1],[1,2,.1]],[5,6,6],'campus.plot.2.window')
test('unaltered half signs its companion across chunks, even next to a perpendicular wall',()=>{
  const before=structuredClone([a,b])
  const result=reconcilePane(a,b,plots,bases)!
  assert.equal(result.part,windowPart)
  assert.deepEqual(result.change.active,[4000,5000,5000])
  assert.deepEqual(result.change.y,[2000,3000,3000])
  assert.equal(result.maxGap,0)
  assert.equal(result.proof.overlap,1)
  assert.deepEqual(reconcilePane(b,a,plots,bases),result)
  assert.deepEqual(reconcilePane(a,{...b,part:undefined},plots,bases)?.change.world,[3,4,4])
  assert.deepEqual([a,b],before)
})
test('parallel alternatives, disconnected signs and invalid source pairs stay unresolved',()=>{
  const parallel={...neighbour,shape:host.shape}
  assert.equal(paneOutlines(a,b,[host,parallel],bases).length,2)
  assert.equal(reconcilePane(a,b,[host,parallel],bases),undefined)
  assert.equal(reconcilePane(a,b,[neighbour],bases),undefined)
  assert.equal(reconcilePane(a,{...b,paint:70},plots,bases),undefined)
  assert.equal(reconcilePane({...a,heights:[3,3,4.01]},b,plots,bases),undefined)
  assert.equal(reconcilePane({...a,part:undefined},b,plots,bases),undefined)
  assert.equal(reconcilePane(a,{...b,part:windowPart},plots,bases),undefined)
  assert.equal(reconcilePane(a,{...b,originY:-100},plots,bases),undefined)
  assert.equal(reconcilePane(a,{...b,source:a.source},plots,bases),undefined)
  assert.equal(reconcilePane(a,{...b,source:{...b.source,tag:'urban'}},plots,bases),undefined)
})
