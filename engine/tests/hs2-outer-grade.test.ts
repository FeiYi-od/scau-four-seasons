// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {onRoad} from '../src/content/huashanAvenue'

const {surface}=compileAtlas('content/campus/atlas.json')
const four=onRoad(surface,'613986271.0'),five=onRoad(surface,'852603770.0')
const split=four.project(-1275.06,-213.98).s
function street(m:number,d:number){
  const [x,,z]=m<=split?four.at(m,d):five.at(m-split,d)
  return surface.roadHeight(x,z)
}

test('Huashan / No. 4 keeps climbing through the fork, without a dip beside the office',()=>{
  // W10K, F1240–1254 in reverse. The first three runs climb less
  // than 3% in the camera solution. Preserve the fixed lower entry
  // and upper bridge levels without piling the rise into this bend.
  for(const d of [-.58,0,.58]){
    for(const [a,b,min,max] of [
      [44,52,.015,.052],[52,61,.015,.048],[61,70,.015,.048],
      [78.3,89.5,.023,.037],[89.5,100.1,.023,.037]
    ]){
      const slope=(street(b,d)-street(a,d))/(b-a)
      assert(slope>=min&&slope<=max,'unexpected slope '+[a,b,d,slope])
    }
    for(let i=401;i<=550;i++){
      const y=street(i/10,d),dy=y-street((i-1)/10,d)
      assert(dy>=0&&dy<.009,'office cut reaches lane '+[i/10,d,dy])
      assert(Math.abs(street(i/10,.58)-street(i/10,-.58))<1.16*.015,'crossfall at '+i/10)
    }
  }
})

test('Huashan / engineering branch is seated on both sides of the junction',()=>{
  const road=onRoad(surface,'693294861.0')
  for(const d of [-.58,0,.58]){
    let last=street(split,d)
    for(let i=0;i<=510;i++){
      const [x,base,z]=road.at(i/10,d),y=surface.roadHeight(x,z)
      assert(Number.isFinite(y)&&y>=base-.003,'missing paving '+[i,d,y])
      if(i)assert(Math.abs(y-last)<.015,'step at fork '+[i,d,y-last])
      assert(surface.levels(x,z).some(p=>Math.abs(p.y-y)<.003),'lost road contact '+[i,d])
      last=y
    }
  }
})

test('Huashan / No. 5 walk reaches the upper stone tread across the lowered bank',()=>{
  const road=onRoad(surface,'865860588.0')
  for(const d of [-.58,0,.58]){
    let last=-Infinity
    for(let i=47;i<=98;i++){
      const [x,,z]=road.at(i/10,d),y=surface.roadHeight(x,z)
      assert(y>=last-.001&&y<=last+.009||i===47,'ledge at stair apron '+[i,d,y])
      assert(surface.levels(x,z).some(p=>Math.abs(p.y-y)<.003),'missing apron '+[i,d])
      last=y
    }
    assert(Math.abs(last-1.82)<.003,'missed top tread '+d)
  }
})
