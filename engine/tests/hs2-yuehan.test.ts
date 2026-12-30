// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {build} from '../src/content/hs2East'
import type {Vec} from '../src/content/schema'
import {Lot} from '../src/view/xiyuanWest'

const {surface:s}=compileAtlas('content/campus/atlas.json')
const axis=(z:number)=>-596.3+(z+335.44)*(z< -335.44?.52/93.1:.23/40.27)
const deck=(x:number,z:number)=>s.levels(x,z).find(p=>p.id.startsWith('surface.hs2-east-bridge-deck.'))

test('Yuehan / exposed asphalt reaches both raised kerbs and tapers back to the bridge landing',()=>{
  // F0356–0368. Leave the old centre marks in place. Each kerb stays
  // within the existing asphalt. Retain both footways behind them.
  for(let z=-398;z<=-357;z++){
    const x=axis(z)
    for(const [edge,width] of [[-4.56,3.432],[4.63,2.52]]){
      const sign=Math.sign(edge),at=(d:number)=>x+edge+sign*d
      const road=s.roadHeight(at(-.025),z),kerb=s.roadHeight(at(.025),z)
      assert(Math.abs(road-s.roadHeight(x,z))<.031,'shoulder '+edge+' '+z)
      assert(kerb-road>.085&&kerb-road<.18,'kerb '+edge+' '+z)
      assert(Math.abs(s.roadHeight(at(width-.025),z)-kerb)<.003)
      assert(!deck(at(width+.025),z))
    }
  }
  const ends=new Set<number>(),sides=new Set<number>(),rims=new Set<number>()
  class Kerbs extends Lot{
    override tri(a:Vec,b:Vec,c:Vec,ink:number,kind?:number){
      if(ink!==0xc5c2b6||kind!==84)return
      for(const [x,y,z] of [a,b,c]){
        if(z< -411.65||z> -342.82)continue
        const d=x-axis(z),side=Math.sign(d)
        if(d>5||d>4.2&&Math.abs(z+342.83)<.001){
          // Only the thin stone returns on the planted side use
          // the same finish as the two road kerbs.
          if(z> -399&&z< -356){
            assert(Math.abs(d-5.751)<.001||Math.abs(d-5.829)<.001)
            rims.add(Math.round(d*1000))
          }
          continue
        }
        if(z> -399&&z< -356){
          const edge=side<0?-4.56:4.63
          assert(Math.abs(d-edge)<.194)
          if(Math.abs(d-edge)<.001)sides.add(side)
          assert(Math.abs(y-s.roadHeight(x+side*.005,z))<.003)
        }
        if(Math.abs(z+411.64)<.001||side>0&&Math.abs(z+342.83)<.001){
          assert(Math.abs(d)<3.858)
          ends.add(Math.round(z))
        }
      }
    }
  }
  build(s,(p,label)=>label.includes('石拱桥')?new Kerbs(s.west!,p,0):undefined)
  assert.equal(sides.size,2)
  assert.equal(ends.size,2)
  assert.equal(rims.size,2)
})

test('Yuehan / only the supported strip of the bank is dry, with a guard above the lake edge',()=>{
  const rows=[...new Set([...s.pages.values()].flat())].filter(p=>p.kind==='hs2-east-bridge-wall')
  const spans:[number,number][]=[]
  for(const row of rows){
    const p=s.triangles(row)
    for(let j=0;j<p.length;j+=9){
      const z=[p[j+2],p[j+5],p[j+8]]
      if(z.every((v,i)=>Math.abs(p[j+3*i]-axis(v)-7.081)<.001))
        spans.push([Math.min(...z),Math.max(...z)])
    }
  }
  for(let i=-3960;i<=-3600;i++){
    const z=i/10,x=axis(z)+7.15,inside=x-.01,outside=x+.01
    const walk=deck(inside,z)
    assert(walk&&!s.isWet(inside,z),'water on walk '+z)
    assert(Math.abs(walk.y-s.roadHeight(inside,z))<.002)
    assert(!deck(outside,z)&&s.isWet(outside,z),'dry beyond bank '+z)
    assert(spans.some(([a,b])=>a<=z&&z<=b),'open rail '+z)
  }
})

test('Yuehan / four retained soil beds support the collars and the exposed root flare',()=>{
  const stems=new Set([16390,16391,16392,16398])
  class Beds extends Lot{
    override tri(a:Vec,b:Vec,c:Vec,ink:number,kind?:number){
      if(ink!==0x675543||kind!==105||a[0]< -595)return
      for(const id of stems){
        const [x,y,z]=s.trees.subarray(id*6,id*6+3)
        const u=b[0]-a[0],v=b[2]-a[2],j=c[0]-a[0],k=c[2]-a[2]
        const det=u*k-v*j
        const h=((x-a[0])*k-(z-a[2])*j)/det,w=(u*(z-a[2])-v*(x-a[0]))/det
        if(h<0||w<0||h+w>1)continue
        assert(Math.abs(y-(a[1]+h*(b[1]-a[1])+w*(c[1]-a[1])))<.001)
        assert(Math.abs(y-deck(x,z)!.y)<.001)
        // The submerged grid cannot carry the two raised beds.
        if(id===16392||id===16398)assert(y-s.height(x,z)>.45)
        for(let i=0;i<16;i++){
          const a=i*Math.PI/8,u=x+.34*Math.cos(a),v=z+.34*Math.sin(a)
          const floor=deck(u,v)
          assert(floor&&!s.isWet(u,v)&&Math.abs(y-floor.y)<.04,'unsupported rim '+id)
        }
        stems.delete(id)
      }
    }
  }
  build(s,(p,label)=>label.includes('石拱桥')?new Beds(s.west!,p,0):undefined)
  assert.equal(stems.size,0)
})

test('Yuehan / both walks tie into the existing Ningyin rail ends without an invisible step',()=>{
  const arch='surface.relief-steps-693383709.'
  for(const d of [3.15,3.39,3.59]){
    let last=s.roadHeight(axis(-343)+d,-343)
    for(let i=-3429;i<=-3160;i++){
      const z=i/10,x=axis(z)+d,y=s.roadHeight(x,z)
      assert(Math.abs(y-last)<.012,'landing lip '+[z,d,last,y])
      if(z>=-337&&z<=-333.9)assert(s.levels(x,z).some(q=>q.id.startsWith(arch)))
      last=y
    }
  }
  let faces=0
  class Apron extends Lot{
    override tri(a:Vec,b:Vec,c:Vec,ink:number,kind?:number){
      if(ink!==0xd8ceba||kind!==88)return
      const x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3
      const hit=s.levels(x,z).find(q=>q.id.startsWith(arch))
      assert(hit&&Math.abs(hit.y-(a[1]+b[1]+c[1])/3)<.004)
      faces++
    }
  }
  build(s,(p,label)=>label.includes('石拱桥')?new Apron(s.west!,p,0):undefined)
  assert.equal(faces,14)
})

test('Yuehan / the crossing beyond the traffic island follows the hill between the palm walks',()=>{
  // F0440–0442. Measure each bar along the street, not in world Z.
  const z0=-160.02,axis=(z:number)=>-600.91+(z+168.46)*.60/25.74
  const bars=new Map<number,{lo:number;hi:number;near:number;far:number}>()
  class Paint extends Lot{
    override tri(a:Vec,b:Vec,c:Vec,ink:number,kind?:number){
      if(ink!==0xe8e8de||kind!==105||a[2]< -164||a[2]> -156)return
      const slot=Math.round((axis(a[2])-a[0])/.845+3.5)
      const bar=bars.get(slot)??{lo:Infinity,hi:-Infinity,near:Infinity,far:-Infinity}
      for(const [x,y,z] of [a,b,c]){
        const d=axis(z)-x,t=(z-z0)*.99973+(x-axis(z0))*.0233
        assert(Math.abs(d)<3.2,'paint reaches gutter')
        bar.lo=Math.min(bar.lo,d);bar.hi=Math.max(bar.hi,d)
        bar.near=Math.min(bar.near,t);bar.far=Math.max(bar.far,t)
        assert(Math.abs(y-s.roadHeight(x,z)-.008)<.001,'paint height')
      }
      const h=s.roadHeight((a[0]+b[0]+c[0])/3,(a[2]+b[2]+c[2])/3)
      const lift=(a[1]+b[1]+c[1])/3-h
      assert(lift>.002&&lift<.016,'paint fit '+lift)
      bars.set(slot,bar)
    }
  }
  build(s,(p,label)=>label.includes('路口花坛')?new Paint(s.west!,p,0):undefined)
  assert.equal(bars.size,8)
  // A palm used to block the extra half-metre beyond the far lip.
  // Check the whole width of both arrivals, not just the centreline.
  const sides=new Set<number>()
  for(let i=0;i<s.trees.length;i+=6){
    const x=s.trees[i],z=s.trees[i+2],d=x-axis(z)
    if(Math.abs(d)<3.7||Math.abs(d)>6.97||Math.abs(z-z0)>4)continue
    const along=(z-z0)*.99973+(x-axis(z0))*.0233
    assert(Math.abs(along)>2.5,'trunk in crossing '+i/6)
    sides.add(Math.sign(d))
  }
  assert.equal(sides.size,2)
  for(let i=0;i<8;i++){
    const {lo,hi,near,far}=bars.get(i)!
    assert(hi-lo>.30&&hi-lo<.37)
    assert(near> -2.1&&near< -1.9&&far>1.9&&far<2.1)
    assert(Math.abs((lo+hi)/2-.845*(i-3.5))<.01)
  }
  for(const z of [-161.7,z0,-158.3])for(const side of [-1,1]){
    const x=axis(z)
    const rise=s.roadHeight(x+side*3.76,z)-s.roadHeight(x+side*3.66,z)
    assert(rise>.08&&rise<.14,'crossing must meet the kerb')
  }
})
