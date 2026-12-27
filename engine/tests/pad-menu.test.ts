// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {confirmPad,padRow} from '../src/ui/padMenu'

const row=(top:number,count:number,width=300,rail=false)=>Array.from({length:count},(_,i)=>({
  x:(i+.5)*width/count,top,bottom:top+38,rail
}))

test('a sticky tab rail stays first even when a scrolled grid lies behind it',()=>{
  const cells=[...row(0,3,300,true),...row(-150,3),...row(-104,3),...row(-14,3),...row(32,3)]
  assert.equal(padRow(cells,0,true),3)
  assert.equal(padRow(cells,1,true),4)
  assert.equal(padRow(cells,5,false),2)
  assert.equal(padRow(cells,1,false),-1)
  assert.equal(padRow(cells,12,false),9)
  assert.equal(padRow(cells,11,true),14)
  assert.equal(padRow(cells,13,true),-1)
})
test('vertical motion retains the column across group headings, missing slots and narrower rows',()=>{
  const cells=[...row(14,3),...row(109,3).slice(0,2),...row(180,3)]
  const column=cells[2].x
  assert.equal(padRow(cells,2,true,column),4)
  assert.equal(padRow(cells,4,true,column),7)
  assert.equal(padRow(cells,4,false,column),2)
  const weather=[...row(0,4),...row(51,3),...row(146,4)]
  assert.equal(padRow(weather,3,true),6)
  assert.equal(padRow(weather,6,true,weather[3].x),10)
})
test('launcher / every install count keeps the dock aligned across a partial final row',()=>{
  for(let count=11;count<=16;count++){
    const grid=Array.from({length:count},(_,i)=>row(Math.floor(i/4)*64,4)[i%4])
    const cells=[...grid,...row(Math.ceil(count/4)*64+12,4)]
    for(let col=0;col<4;col++){
      let at=col
      for(let i=0;i<Math.ceil(count/4);i++)at=padRow(cells,at,true,cells[col].x)
      assert.equal(at,count+col)
      for(let i=0;i<Math.ceil(count/4);i++)at=padRow(cells,at,false,cells[col].x)
      assert.equal(at,col)
    }
  }
})
test('the two-column shop can include a secondary option inside a tall card',()=>{
  const cells=[{x:75,top:0,bottom:100},{x:75,top:100,bottom:136},
    {x:225,top:0,bottom:136},...row(155,2)]
  assert.equal(padRow(cells,0,true),1)
  assert.equal(padRow(cells,1,true),3)
  assert.equal(padRow(cells,2,true),4)
  assert.equal(padRow(cells,3,false),1)
  assert.equal(padRow(cells,4,false),2)
})
test('an offscreen or covered control is revealed before A can activate it',()=>{
  const caption={},overlay={},calls:string[]=[]
  let hit:unknown=null
  const button={
    getBoundingClientRect:()=>({left:40,top:90,width:80,height:32}),
    ownerDocument:{elementFromPoint:(x:number,y:number)=>{assert.deepEqual([x,y],[80,106]);return hit}},
    contains:(node:unknown)=>node===caption,
    click:()=>calls.push('click'),scrollIntoView:()=>calls.push('reveal')
  } as unknown as HTMLButtonElement
  confirmPad(button)
  hit=overlay;confirmPad(button)
  hit=caption;confirmPad(button)
  assert.deepEqual(calls,['reveal','reveal','click'])
})
