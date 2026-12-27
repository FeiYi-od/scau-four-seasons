// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {heading} from '../scripts/inspection/sitefit/openingWitness'
import {closedEdges,matchingAxes} from '../scripts/inspection/sitefit/roadJointSurvey'

test('Side survey / only reverse, entire, nested edges nominate axes, including a crossing',()=>{
  // E and W ends of the confirmed ascending seam. Values in half mm.
  const a=[1566600,-3738,962600],b=[1561400,-3470,960600]
  const c=[1561400,-3472,960600],d=[1566600,-3736,962600]
  assert.deepEqual(matchingAxes([a,b],[c,d],.001),[0,1])
  assert.deepEqual(matchingAxes([a,b],[c,a],.001),[1])
  assert.deepEqual(matchingAxes([a,b],[d,c],.001),[])
  assert.deepEqual(matchingAxes([a,b],[c,d],.0005),[])
  assert.deepEqual(matchingAxes([a,b],[c,d],.002),[])
  assert.deepEqual(matchingAxes([a,b],[b,a],.001),[])
  assert.deepEqual(matchingAxes([a,b],[c,[d[0],d[1],d[2]-1]],.001),[])
  assert.deepEqual(matchingAxes([a,b],[c,[d[0],d[1]+1,d[2]]],.001),[])
})

test('Side survey / mounted neighbour must be the sole opposite and match both heights',()=>{
  const key='1,1/2,2',opposite='2,2/1,1'
  const pairs=new Map([[key,['1,3,1/2,6,2']]])
  assert.equal(closedEdges(new Map()),false)
  assert.equal(closedEdges(pairs),false)
  pairs.set(opposite,['2,6,2/1,4,1'])
  assert.equal(closedEdges(pairs),false)
  pairs.set(opposite,['2,6,2/1,3,1'])
  assert.equal(closedEdges(pairs),true)
  pairs.get(key)!.push('1,3,1/2,6,2')
  assert.equal(closedEdges(pairs),false)
  assert.equal(closedEdges(new Map([['1,1/1,1',['1,3,1/1,3,1']]])),false)
})

test('Opening parking / use the nearest local segment of a bent way, never the endpoint chord',()=>{
  assert.equal(heading([[0,0],[0,0]],0,0),undefined)
  assert.equal(heading([[0,0],[0,0],[6,0],[6,8]],2,.4),-Math.PI/2)
  assert.equal(heading([[0,0],[0,0],[6,0],[6,8]],6.2,7),-Math.PI)
})
