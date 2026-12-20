// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {anchors,eyeGap,eyes,framing,outline,silhouette,type Guides} from '../scripts/inspection/atelier/measure'

const guide:Guides={centres:[382,339,948,1814],pixelsPerMm:2.22,crown:[394,15],nape:[1827,621],
  eye:[[382,339],[393.1,334.56],[404.2,339]],lid:[[382,339],[393.1,341.22],[404.2,339]],
  jaw:[[12038,483,345,1130]],profile:[[5296,905,550],[294,836,405],[787,983,560]]}

test('atelier / orthographic projection fixes the source origins, side sign and rear handedness',()=>{
  for(const [centres,scale] of [
    [[412,329,954,1796],2.17],[[397,310,965,1800],2.11],[[382,339,948,1814],2.22],[[370,310,962,1802],2.07]
  ] as const){
    const g:Guides={...guide,centres:[...centres],pixelsPerMm:scale}
    const [x,y,z,b]=centres
    assert.deepEqual(framing(g,0).project([10,-20,25]),[x+10*scale,y+20*scale])
    assert.deepEqual(framing(g,90).project([10,-20,25]),[z-724-25*scale,y+20*scale])
    assert.deepEqual(framing(g,180).project([10,-20,25]),[b-1448-10*scale,y+20*scale])
    assert.equal(framing(g,35).project([0,0,-74])[0],362)
  }
  assert.throws(()=>framing({...guide,pixelsPerMm:0},0),/标尺/)
})

test('atelier / use baked indices, preserve errors and keep collar deformation out of profile statistics',()=>{
  const mapping={5296:1,294:2,12038:3,787:4}
  const vertex=(i:number):[number,number,number]=>{
    const [,x,y,z]=[[],[0,0,556,905],[0,0,405,836],[0,486,345,1130],[0,0,590,983]][i]
    return [(x-382)/2.22,(339-y)/2.22,(948-z)/2.22]
  }
  const a=anchors(guide,mapping,vertex)
  assert.equal(a.chinY,6)
  assert.equal(a.groups.profile.mean,3)
  assert.equal(a.groups.neck.mean,30)
  assert.equal(a.groups.jaw.mean,3)
  assert.equal(a.span-a.spanTarget,6)
  assert.throws(()=>anchors(guide,{},vertex),/烘焙编号/)
})

test('atelier / both lid loops share corners, distinguish residual opening from overlap',()=>{
  const tag=Uint8Array.from([10,13,10,10,10,13,10,10])
  const point=(level:number)=>(i:number):[number,number,number]=>[
    [10,5,5,1e-6][i%4]*(i<4?1:-1),[0,-1,level,0][i%4],0]
  const open=eyes(guide,tag,point(2))
  assert.equal(open.opening,3)
  assert.equal(open.error.max,0)
  assert.equal(eyeGap(tag,point(-1),1).opening,0)
  assert.equal(eyeGap(tag,point(-1.25),-1).overlap,.25)
})

test('atelier / separate overhanging collars from head width and count unmatched silhouette rows',()=>{
  const pixels=new Uint8ClampedArray(8*8*4)
  for(const x of [0,2,3,4,5,7])pixels[4*(8+x)+3]=255
  assert.deepEqual(outline(pixels,false,8)[1],[2,5])
  const plate=new Uint8ClampedArray(16*16*4).fill(210)
  for(const x of [5,6,7,8])plate[4*(16*12+x)]=44
  assert.deepEqual(outline(plate,true,16)[12],[5,8])
  const a=Array(724).fill(null),b=a.slice(),head=a.slice()
  a[90]=[220,440];a[98]=[180,490]
  b[90]=[230,450];b[536]=[0,723]
  head[90]=[230,450]
  const s=silhouette(guide,a,b,head)
  assert.equal(s.width,221)
  assert.equal(s.target,311)
  assert.equal(s.upper.error?.mean,10)
  assert.equal(s.upper.missing,1)
  assert.equal(s.middle.extra,1)
})
