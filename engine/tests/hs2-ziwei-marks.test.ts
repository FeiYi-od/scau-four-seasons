// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Mesh} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {freshRoads} from '../src/content/compileAtlas'
import {onRoad} from '../src/content/huashanAvenue'
import {build as court,contact,meshes,tree} from '../src/content/hs2East'
import {build as music} from '../src/content/hs2Music'
import type {ContactPage,SurfaceData} from '../src/content/surface'
import type {Point,WestGrade} from '../src/content/xiyuanWest'
import {Lot} from '../src/view/xiyuanWest'

// Exercise both lots together. The first cover once had a second set of
// lids in the adjacent lot, at a different height and with different seams.
const height=(x:number,z:number)=>2.27-.032*(x+696.379)+.003*(z+445.74)
const surface={height} as SurfaceData
const faces:{ink:number,music:boolean,u:number[],t:number[]}[]=[]
for(const build of [court,music]){
  const lots:Lot[]=[]
  build(surface,(origin,name)=>{
    if(!/玻璃中庭|音乐楼/.test(name))return
    const m=new Lot({surface} as WestGrade,origin,1)
    lots.push(m)
    return m
  })
  assert.equal(lots.length,1)
  // Read the 2 mm grid used by the renderer, including the distant bars
  // near the edge of the music lot's signed coordinate range.
  const {data,spec}=lots[0].finish('test','test')
  const raw=Buffer.from(data)
  for(let i=0;i<22*spec.faces;i+=22){
    const p=(j:number,k:number)=>spec.origin[k]+raw.readInt16LE(i+j+2*k)/500
    const u:number[]=[],t:number[]=[],h:number[]=[]
    for(const j of [0,6,12]){
      const x=p(j,0),z=p(j,2)
      u.push((x+696.379)*.956613117+(z+445.74)*.291361192)
      t.push((z+465.62)*.956613117-(x+761.65)*.291361192)
      h.push(p(j,1)-height(x,z))
    }
    if(Math.abs(u[0])>17||Math.abs(t[0])>3.58||Math.abs(h[0])>.08)continue
    assert(h.every(y=>y>.006&&y<.024),'inlay sunk into the lane or proud of the driving surface')
    assert((t[1]-t[0])*(u[2]-u[0])>(t[2]-t[0])*(u[1]-u[0]),'inverted face')
    faces.push({ink:raw.readUIntBE(i+18,3),music:build===music,u,t})
  }
}

test('Ziwei West / f0309–0315 the two covers follow the joint and the right kerb',()=>{
  const near=faces.filter(q=>Math.abs(q.u[0])<.7)
  assert(near.every(q=>!q.music),'two lots draw the same cover')
  assert.equal(near.filter(q=>q.ink===0x656761).length,2*11)
  const d=near.flatMap(q=>q.t)
  assert(Math.abs(Math.min(...d)-.895)<.025)
  assert(Math.abs(3.612-Math.max(...d)-.067)<.025)
  const far=faces.filter(q=>q.ink===0x807f77)
  assert.equal(far.length,2*9)
  const u=far.flatMap(q=>q.u),t=far.flatMap(q=>q.t)
  assert(Math.abs(Math.max(...u)-Math.min(...u)-1.9)<.04)
  assert(Math.abs((Math.min(...t)+Math.max(...t))/2-1.92)<.025)
})

test('Ziwei West / f0303–0315 bars alternate lanes and leave the last cover line clear',()=>{
  const bars=faces.filter(q=>q.ink===0xb3a476)
  function cuts(t:number){
    const centres=new Set<number>()
    for(const q of bars)if(Math.min(...q.t)<t&&Math.max(...q.t)>t)
      centres.add(Math.round((Math.min(...q.u)+Math.max(...q.u))*5)/10)
    return [...centres].sort((a,b)=>a-b)
  }
  assert.deepEqual(cuts(-1.8),[1.4,2.4,3.3])
  assert.deepEqual(cuts(1.9),[-16.3,-15.2,-14.1])
  assert.deepEqual(cuts(.8),[...cuts(1.9),14.3,15.4,16.4])
  assert.deepEqual(cuts(2.8),cuts(.8))
})

// Measure both kerbs on the approach tangent. A width sampled only
// normal to the navigation polyline can miss a reversal of both kerbs.
test('Ziwei West / f0248–0259 widening at the ridge clears the through and side roads',async()=>{
  const roads=freshRoads(JSON.parse(readFileSync('content/campus/atlas.json','utf8')))
  const s={height,roadHeight:height,roads,trees:new Float32Array()} as SurfaceData
  const main=onRoad(s,'613986261.0'),branch=onRoad(s,'852603748.0')
  const u=([x,,z]:Point)=>(x+901.65)*.638736456+(z+600.31)*.76942559
  const t=([x,,z]:Point)=>(z+600.31)*.638736456-(x+901.65)*.76942559
  const left:[Point,Point][]=[],right:[Point,Point][]=[],wall:[Point,Point][]=[]
  const decks=new Set<string>()
  const ridge:string[]=[],yellow=new Set<number>()
  court(s,(origin,name)=>{
    if(!name.includes('转弯与树池'))return
    const m=new Lot({surface:s} as WestGrade,origin,0)
    m.quad=(a,b,_c,_d,ink)=>{
      if(ink===0xaaa291)left.push([a,b])
      if(ink===0xb3a995)right.push([a,b])
      if(ink===0xbcb69f)wall.push([a,b])
    }
    m.tri=(a,b,c,ink)=>{
      if(ink!==0xd7b760&&ink!==0x4c4d49)return
      ridge.push([...a,...b,...c].join())
      if(ink===0xd7b760){
        const crest=[a,b,c].filter(([x,y,z])=>Math.abs(y-height(x,z)-.056)<.0001)
        if(crest.length===2)yellow.add(Math.round((t(crest[0])+t(crest[1]))*50))
      }
    }
    return m
  },(id,p,up)=>{
    if(!id.startsWith('hs2-east-bend-'))return
    for(let i=0;i<p.length;i+=9){
      if(up)decks.add(p.slice(i,i+9).join())
      else for(let j=i;j<i+9;j+=3)assert(branch.project(p[j],p[j+2]).d>2.5)
    }
  })
  function cut(bank:[Point,Point][],s:number){
    const [a,b]=bank.find(([a,b])=>u(a)<=s&&u(b)>=s)!
    return t(a)+(t(b)-t(a))*(s-u(a))/(u(b)-u(a))
  }
  const widths=[96,110,118,129,134,140].map(s=>cut(right,s)-cut(left,s))
  assert(Math.abs(widths[0]-7.25)<.03)
  assert(widths[0]<widths[1]&&widths[1]<widths[2]&&widths[2]<widths[3])
  assert(widths.slice(3).every(w=>w>9.7&&w<10.4))
  for(const s of [110,116,120,126,132]){
    const walk=cut(left,s)-cut(wall,s)
    assert(walk>2.16&&walk<2.27,'unexpected wall setback at '+s)
  }
  for(const [a,b] of [...left,...right])for(let j=0;j<=10;j++)
    assert(main.project(a[0]+(b[0]-a[0])*j/10,a[2]+(b[2]-a[2])*j/10).d>=3.6)
  assert.equal(ridge.length,240)
  assert(ridge.every(face=>decks.has(face)))
  assert.equal(yellow.size,10)

  // Check the four original tree identities and the complete pole,
  // including the lamp contact that used to stand in the new lane.
  function behindKerb(p:Point){
    const gap=t(p)-cut(right,u(p))
    assert(gap>.45&&gap<2.4,'outside the bed at '+p)
  }
  for(const [x,z] of [[-831.2,-506.5],[-825.6,-499.9],[-820.2,-493.3],[-807,-479.6]]){
    const [a,b]=tree(x,z)!
    behindKerb([a,0,b])
  }
  const socket=Float32Array.of(-814.84,4.42,-490.2,-814.58,4.42,-489.94)
  contact({key:'surface.hsreal-lamp.-26.-16',length:12} as ContactPage,socket)
  const x=(socket[0]+socket[3])/2,z=(socket[2]+socket[5])/2
  behindKerb([x,0,z])
  const bytes=gunzipSync(readFileSync('public/models/hsanimal.glb.gz'))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
  meshes(scene,{surface:s} as WestGrade)
  const lamp=scene.getObjectByName('hsanimal-lamp-0')
  assert(lamp instanceof Mesh)
  const p=lamp.geometry.getAttribute('position')
  for(let i=720;i<1080;i++)if(p.getY(i)<9)
    assert(Math.hypot(p.getX(i)-x,p.getZ(i)-z)<.32,'detached lamp at '+i)
})
