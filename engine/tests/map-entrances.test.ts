// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {treePoint,treeOrigins} from '../src/adapters/treeIdentity'
import {geometryReader} from '../src/adapters/mapGeometry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import type {Vec} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {traverse} from '../scripts/inspection/entries/replay'
import {skins} from '../scripts/inspection/entries/skins'

// Independent floor and orientation dimensions in landmarks.py #five.
// The upper entrance, rear and wings share the 1.20 m datum.
const world=compile(loadSources('campus'),'campus'),s=surfaceFor(world)!
const angle=4.150648*Math.PI/180,c=Math.cos(angle),r=Math.sin(angle)
function point(a:number,b:number,y=3.57):Vec{
  return [-913.69472+a*r+b*c,y,20.42507+a*c-b*r]
}
const prefix='surface.relief-steps-614119155.'
const stone=(ink:number):boolean=>ink===0xe0d8c800
const ochre=(ink:number)=>ink===0xd9b68600
const grass=(ink:number)=>[4,7,8,9].includes(ink&255)
const paving=(ink:number)=>[0xa49b8a00,0x9c8e7e00,0x978f8200,0x72675a00,0x6b635800].includes(ink)
function landing(x:number,z:number){
  const levels=s.levels(x,z),a=levels.filter(t=>t.id.startsWith(prefix))
  assert.equal(a.length,1,'one stair contact at '+[x,z])
  assert(!levels.some(l=>l.id.startsWith('surface.ground.')),'buried landing '+[x,z])
  return a[0]
}

test('Five / the released western approach, two side lanes and three secondary doors remain walkable both ways',async()=>{
  await ready()
  const w=new World(world,true)
  try{
    for(const [from,to] of [
      [[-953,.325,22],point(0,-2.64)],
      [[-940,0,8],point(-11,-11,2.851)],[[-940,0,34],point(11,-11,2.851)],
      [point(0,25),point(0,18.485)],
      [point(-53,0),point(-45,0)],[point(53,0),point(45,0)]
    ] as [Vec,Vec][]){
      from[1]=s.height(from[0],from[2])
      const path=traverse(w,from,to,true)
      const why=JSON.stringify({from,to,error:path.error,obstruction:path.blockedBy,end:path.landing?.p})
      assert.equal(path.stage,'complete',why)
      assert(path.landing&&path.landing.support?.startsWith(prefix),why)
      assert(Math.abs(path.landing.p[1]-to[1])<.045,why)
      assert(Math.abs(path.end.p[1]-from[1])<.045,why)
      assert.equal(path.air,0,why)
      assert(path.rise<.061&&path.peak<.085,why)
      const track=path.frames!.map(f=>f.support?.startsWith(prefix)??false)
      const a=track.indexOf(true),b=track.lastIndexOf(true)
      assert(a>0&&b>a&&b<track.length-1&&track.slice(a,b+1).every(Boolean),why)
    }
  }finally{w.dispose()}
})

test('Five / the mounted WSP has 37 rigid treads, no turf through the faces and no missing R24 bay',()=>{
  const skin=skins([-960,-29,-889,70],0,3.61)
  const check=(p:Vec,y:number,finish=stone)=>{
    const [x,,z]=p,h=skin(x,z,finish),soil=skin(x,z,grass)
    assert(Math.abs(h-y)<.0021,'stone at '+[x,z]+' was '+h+' expected '+y)
    assert(soil<h-.005,'lawn at '+[x,z]+' above '+h)
    assert(Math.abs(landing(x,z).y-y)<.014,'no foot contact with '+[x,z,h])
  }
  for(let i=0;i<6;i++){
    const b=-11.389-(i+.5)*2.82/6-.011
    for(let u=-18.3;u<18.31;u+=.1)check(point(u,b),2.37+.481*(1-i/6))
  }
  for(let i=0;i<7;i++)
    for(const u of [-6,-3,0,3,6])check(point(u,-6.41-(i+.5)*3.044/7-.011),3.57-.719*i/7,ochre)
  for(let i=0;i<8;i++){
    const y=3.57-i*.15
    for(const u of [-1.7,0,1.7]){
      check(point(2*u,18.29+(i+.5)*2.67/8+.011),y)
      for(const side of [-1,1])check(point(side*(44.77+(i+.5)*3.23/8+.011),u),y)
    }
  }
  check(point(0,-3.35),3.57)
  for(let j=-10;j<=10;j++)for(const b of [-11.32,-10.217,-9.11]){
    const [x,,z]=point(j*1.68,b)
    const h=skin(x,z,k=>k===0x8d8b8000)
    assert(Math.abs(h-2.855)<.0008,'missing or warped joint at '+[x,z,h])
    assert(Math.abs(h-skin(x,z,stone)-.004)<.001,'divider and stone compete at '+[x,z])
  }
  // Nine original columns crossed the drive. The remaining 25×13 stones
  // preserve the original 9 mm joints and meet the actual kerb.
  // Cross every column and row, including their fragment boundary.
  const mortar=(ink:number)=>ink===0x6b635800
  for(let i=9;i<33;i++){
    const x=-959+.875*(i+1)-.0045
    for(let j=0;j<13;j++)assert(Number.isFinite(skin(x,18.655+.645*j,mortar)),String([x,j]))
  }
  for(let j=0;j<12;j++){
    const z=18.9045+.645*j
    for(let i=9;i<34;i++)assert(Number.isFinite(skin(Math.min(-930.06,-958.58+.875*i),z,mortar)),String([i,z]))
  }
  for(let i=0;i<13;i++){
    const z=18.6+.645*i
    for(let x=-958.72;x< -952.82;x+=.214)
      assert.equal(skin(x,z,paving),-Infinity,'paver still inside drive at '+[x,z])
    for(let x=-950.8;x< -930;x+=.127){
      const h=skin(x,z,paving)
      assert(h>skin(x,z,grass)+.011,'grass over stone at '+[x,z])
      assert(Math.abs(h-landing(x,z).y)<.003,'floating paver at '+[x,z,h])
    }
  }
  for(let z=18.36;z<26.63;z+=.093){
    const toe=-913.69472+(-14.231+(z-20.42507)*r)/c
    for(let x=-929.999;x<toe-.002;x+=.047){
      const h=skin(x,z,paving)
      assert(h>=2.28&&h<2.39,'R24 paving stops short at '+[x,z,h])
      assert(h>skin(x,z,grass)+.005,'grass through the new paving '+[x,z,h])
    }
  }
})

test('Five / map.geometry recovers the baked corners and recipe without moving the raw source',()=>{
  const read=geometryReader(world),face={page:'e9b5a9f1b576b82d',chunk:10,sourceFace:646}
  const r=read({schema:1,face,limit:1})
  assert(r.available&&r.selected&&r.selected.structural)
  const {placement,structural,triangle}=r.selected
  assert.equal(placement?.status,'fitted')
  assert.equal(placement?.recipe,'src/campus/landmarks/landmarks.py#five')
  assert.equal(placement?.sha256,s.layers?.relief?.file.sha256)
  assert(triangle.some(v=>Math.abs(v[1]-2.851)>.005))
  for(const v of structural.triangle)assert(Math.abs(v[1]-2.851)<.0011,'wrong deck '+v)
  const q=read({schema:1,face:{...face,triangle:structural.triangle as [Vec,Vec,Vec]},limit:1})
  assert(q.available&&q.selected?.rendered)
  assert.deepEqual(q.selected.rendered.distanceToStructure,[0,0,0])
  assert.deepEqual(q.selected.triangle,triangle)
})

test('Five / queried paving, suppressed road stones and the archived side tape keep their addresses',()=>{
  const read=geometryReader(world),page='f349b1fac3bb2edf',chunk=1
  const face=(sourceFace:number)=>read({schema:1,face:{page,chunk,sourceFace},limit:1})
  const keep=face(1912),cut=face(701),recipe='src/campus/settle.py#tiled'
  assert(keep.available&&keep.selected?.structural)
  const {placement,structural,triangle}=keep.selected
  assert.equal(placement?.recipe,recipe)
  assert.equal(placement?.status,'fitted')
  assert.notDeepEqual(structural.triangle,triangle)
  const [x,h,z]=[0,1,2].map(k=>structural.triangle.reduce((a,p)=>a+p[k]/3,0))
  assert(Math.abs(h-landing(x,z).y)<.012,'wrong contact for retained paving '+[x,h,z])
  assert(cut.available&&cut.selected)
  assert.equal(cut.selected.placement?.status,'retired')
  assert.equal(cut.selected.placement?.recipe,recipe)
  const id='surface.wall-life.-30.0'
  assert.equal(s.layers?.relief?.entries?.retiredWalls.get(id)?.length,334)
  for(const pages of s.pages.values())assert(!pages.some(p=>p.key===id))
  for(const sourceFace of [0,333]){
    const view=read({schema:1,contact:{id,sourceFace},limit:1})
    assert(view.available&&view.contact?.retired)
    assert.equal(view.contact.activeFace,null)
    assert.equal(view.contact.sourceFace,sourceFace)
    assert.equal(view.contact.activeTriangle,null)
  }
})

test('earlier soil drapes stay bit-identical at seams and half-steps after a local rebake',()=>{
  const relief=s.layers!.relief!,edits=relief.entries!.heights,original=s.grid.slice()
  assert(edits.size>0)
  for(const [k,cm] of edits)original[k]-=cm
  const {step,x,z}=s.shape,cols=s.cols
  // The district owned these four cells before entries. Its ten signed
  // low corners did not yet have the half-metre Ruyuan shoulder.
  const legacy=[
    '091d4551ea6b53eff36208e2b5d6a81c9ca807aa195babe3b68be9c9dbd7bccb',
    '2ff5dfbcc9eedec005d1d247f923249af41e6e431076e6e3014cad13eb550267'
  ].includes(relief.file.sha256)
  const terrace=s.layers!.cuts!.sites.find(v=>v.site==='south-ruyuan')!
  const low=[[-885,-898],[-902,-909],[-915,-918],[-894,-895],[-858,-859]]
  const cells=new Map<number,number>()
  assert.equal(terrace.sha256,'f1c67fef1e7efea27f8ef4a04f5fd02d01fcb4a9fd4867bf33dfe79c995777b6')
  assert.deepEqual([x,z,step,cols],[-1600,-1152,2,1601])
  for(let row=0;row<low.length;row++){
    const start=1194944+row*cols
    if(row<4)cells.set(start,row)
    for(const k of [start,start+1]){
      assert.equal(terrace.grid.find(([id])=>id===k)![2],low[row][k-start])
      assert.equal(original[k],low[row][k-start])
      assert.equal(edits.has(k),!legacy)
    }
  }
  // A copied coarse grid still receives the mounted fine deltas. Build
  // these four reference cells from the original centimetres.
  // Every other cell must retain its earlier road detail bit-for-bit.
  function check(a:number,b:number){
    const px=(a-x)/step,pz=(b-z)/step,i=Math.floor(px),j=Math.floor(pz),k=j*cols+i
    let expected=s.height(a,b,original)
    const row=cells.get(k)
    if(row!==undefined){
      const u=px-i,v=pz-j,[nw,ne]=low[row],[sw,se]=low[row+1]
      const prior=(nw+(ne-nw)*u+(sw-nw)*v+Math.max(0,u+v-1)*(nw-ne-sw+se))*.01
      if(legacy)assert.equal(expected,prior)
      expected=prior
    }
    assert.equal(s.height(a,b,s.grid,edits),expected,`prior height at ${a},${b}`)
  }
  for(const k of edits.keys()){
    const a=x+(k%cols)*step,b=z+Math.floor(k/cols)*step
    for(const [dx,dz] of [[0,0],[.1,1],[-.9,-.5],[.125,-.0625],[1.5,.5],[.8,1.5]])check(a+dx,b+dz)
  }
  // Exercise the same interior, diagonal and boundary stations on the
  // older map too, where none of the ten corners is in edits.
  assert.equal(relief.spec.ruyuanEdge?.length,legacy?undefined:36)
  const grade=s.layers!.roadbed!.grade!
  const bands=[[14,9,5],[7,4,2],[4,3,1]]
  for(let j=0;j<=16;j++)for(let i=0;i<=4;i++){
    const a=-404+i*.5,b=340+j*.5
    check(a,b)
    const row=Math.min(3,Math.floor(j/4)),offset=grade.offset(1194944+row*cols,i/4,j/4-row)
    const signed=!legacy&&j>=4&&j<16&&i>0&&i<4?bands[row-1][i-1]:0
    assert.equal(offset,signed)
  }
})

test('Five / contact provenance, original tree addresses and a solid plinth are retained',()=>{
  const p=point(0,-3.1),hit=landing(p[0],p[2])
  const source=s.layers?.source(hit.id)
  assert(source&&'entrance' in source&&source.entrance)
  assert.equal(source.entrance.host,'campus.plot.614119155')
  assert.equal(source.entrance.source,'src/campus/landmarks/landmarks.py#five')
  for(const i of [662,15988,15989]){
    const row=treeOrigins(s).get(i)!
    assert.equal(row.owner,'campus.plot.614119155')
    const origin=treePoint(s,row.id)!
    assert.deepEqual(origin,treePoint(s,row.alias!))
    assert(Math.abs(s.height(origin[0],origin[2])-origin[1])<.001)
    assert(!s.levels(origin[0],origin[2]).some(l=>l.id.startsWith(prefix)))
  }
  const south=s.levels(-491.27,210)
  assert(south.some(q=>q.id.startsWith('surface.relief-steps-614119172.')))
  assert(!south.some(q=>q.id.startsWith('surface.ground.')),'inside the solid portico')
})
