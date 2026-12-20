import test from 'node:test'
import assert from 'node:assert/strict'
import {rotatedSheet,planePoint} from '../src/app/display'
test('rotated viewport swaps only screen coordinates, units and viewport conditions',()=>{
  assert.deepEqual(planePoint(33,12,390,true),{x:12,y:357})
  assert.deepEqual(planePoint(14,-6,0,true),{x:-6,y:-14})
  assert.deepEqual(planePoint(33,12,390,false),{x:33,y:12})
  const css='@media (max-height: 500px) and (orientation:landscape){main{width:52vw;height:80dvh;padding:env(safe-area-inset-top)}}'
  assert.equal(rotatedSheet(css),'@media (max-width: 500px) and (orientation:portrait){main{width:52vh;height:80dvw;padding:env(safe-area-inset-right)}}')
  assert.equal(rotatedSheet('@media(max-aspect-ratio:4/5){.x{width:4vmin}}'),'@media(min-aspect-ratio:5/4){.x{width:4vmin}}')
})
