// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {avenueFrame,roadPoint} from '../src/content/huashanAvenue'
import {avenueWorks} from '../src/content/huashanMain'
import {gradeFurnishings,Lot} from '../src/view/xiyuanWest'
import type {Vec} from '../src/content/schema'

const s=surfaceFor(compile(loadSources('campus'),'campus'))!

test('Huashan Road / the rubber strip supports both lanes without a second road skin',()=>{
  const colours=new Set<number>()
  let samples=0
  class Crossing extends Lot{
    override tri(a:Vec,b:Vec,c:Vec,ink:number,kind?:number){
      if(kind!==105||ink!==0xd6ac4f&&ink!==0x484743)return
      const x=(a[0]+b[0]+c[0])/3,y=(a[1]+b[1]+c[1])/3,z=(a[2]+b[2]+c[2])/3
      const deck=s.levels(x,z).filter(p=>p.id.startsWith('surface.hs-avenue-bank-'))
      assert.equal(deck.length,1)
      assert(Math.abs(deck[0].y-y)<.001&&Math.abs(s.roadHeight(x,z)-y)<.001,String([x,y,z]))
      colours.add(ink)
      samples++
    }
  }
  avenueWorks(new Crossing(s.west!,[-1133,2,-483],24126))
  assert.equal(colours.size,2)
  assert(samples>=46)
  for(const t of [-1.72,-.58,0,.58,2,3.8,5.6]){
    const height=(u:number)=>{
      const [x,,z]=roadPoint(s,u,t)
      return s.roadHeight(x,z)
    }
    const crest=height(125.826)-(height(125.15)+height(126.5))*.5
    assert(crest>.018&&crest<.031,'rubber strip '+[t,crest])
    for(let i=0;i<=180;i++){
      const u=124.85+i/100
      assert(Math.abs(height(u)-height(u+.01))<.0015,'abrupt edge '+[u,t])
    }
  }
})

test('Huashan Road / the old court crossing stays below the joined asphalt',async()=>{
  const bytes=gunzipSync(readFileSync('public/models/hsnorth.glb.gz'))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
  gradeFurnishings(scene,s.west!)
  const mesh=scene.getObjectByName('hsnorth-court-mesh')
  assert(mesh instanceof Mesh)
  const p=mesh.geometry.getAttribute('position'),ink=mesh.geometry.getAttribute('color')
  const bars=new Set<number>()
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),[u,t]=avenueFrame(x,z)
    if(u<131.8||u>135||Math.round(ink.getX(i)*255)!==194||Math.abs(t-1.6)>4)continue
    assert(p.getY(i)<s.roadHeight(x,z)-.025,'old paint at '+[u,t])
    bars.add(Math.round((t+2.28)/.74-.25))
  }
  assert.equal(bars.size,11)
  // Follow the edge of the old crossing along the tan paving. The gap
  // used to expose the terrain between the skew slab and the sidewalk.
  for(let i=0;i<=62;i++){
    const [x,,z]=roadPoint(s,134.05+i*.1,-2.13)
    const deck=s.levels(x,z).find(p=>p.id.startsWith('surface.hs-avenue-junction.'))
    assert(deck&&Math.abs(deck.y-s.roadHeight(x,z))<.001)
    assert(deck.y-s.height(x,z)>.097&&deck.y-s.height(x,z)<.147)
  }
})
