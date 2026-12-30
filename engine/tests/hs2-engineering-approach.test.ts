// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {approachZ,approachShift} from '../src/content/hs2Engineering'
import {build as teaching} from '../src/content/hs2Teaching'
import {Lot} from '../src/view/xiyuanWest'

const {surface:s}=compileAtlas('content/campus/atlas.json')

// The edge stripe in f0666–0687 points the same way on both sides
// of the two former survey corners. Check the actual walk footprints
// independently of the centreline used by the terrain correction.
test('Teaching 2 to Engineering / one tangent between the two easements',()=>{
  const centre=(x:number)=>-181.60-(x+1188)*.13127
  for(let x=-1184;x>=-1204;x-=.25){
    const z=centre(x)
    assert(Math.abs(approachZ(x)-z)<.005,'tangent at '+x)
    if(x>=-1194){
      const walk=(d:number,id:string)=>s.levels(x,z+d).some(q=>q.id.startsWith('surface.hs2-'+id))
      assert(walk(-4,'canopy-west-deck')&&walk(4.2,'teach-two-deck'),'missing footway at '+x)
      assert(!walk(-3.52,'canopy-west-deck')&&!walk(3.54,'teach-two-deck'),'walk in traffic at '+x)
    }
  }
  let prior=0
  for(let x=-1173;x>=-1217;x-=.25){
    const direction=Math.atan((approachZ(x-.125)-approachZ(x+.125))*4)
    if(x< -1173)assert(Math.abs(direction-prior)<.0042,'abrupt turn at '+x)
    prior=direction
  }
  for(const [x,z] of [[-1174,-182.69],[-1216,-177.12],[-1180.295,-175.253],[-1186.16,-174.194]]){
    assert.equal(approachShift(x,z),0,'moved end or building at '+[x,z])
  }
  for(const [x,z]of [[-1197.578,-176.343],[-1206.43,-174.87]]){
    assert(z-approachZ(x)>3.89,'fixed lamp in carriageway at '+x)
  }
})

test('Teaching 2 / three transverse warnings and their asphalt patch stay in the lane',()=>{
  let warnings=0,panels=0
  class Approach extends Lot{
    override tri(...args:Parameters<Lot['tri']>){
      const [a,b,c,colour]=args
      const panel=colour===0x747775&&a[0]< -1186
      if(!panel&&colour!==0xd8b969)return
      if(panel)panels++
      else warnings++
      for(const [x,y,z]of [a,b,c]){
        const offset=Math.abs(z-approachZ(x)),lift=y-s.roadHeight(x,z)
        assert(offset<(panel?3.85:3.1),'painted strip or panel out of bounds at '+[x,z])
        assert(Math.abs(lift-(panel?-.003:.012))<.003,'loose strip at '+[x,z])
      }
    }
  }
  teaching(s,(pivot,label)=>label.includes('教二北面')?new Approach(s.west!,pivot,172):undefined)
  assert.equal(warnings,72)
  assert.equal(panels,64)
})

test('Engineering approach / no false shoulder dip or short pitch spike before the island',()=>{
  for(const d of [-3.45,-1.72,0,1.72,3.45]){
    let previous=0,low=Infinity,lowX=0,backtrack=0
    for(let x=-1176;x>=-1248;x-=.25){
      const z=approachZ(x)+d,h=s.roadHeight(x,z)
      assert(Number.isFinite(h),'missing support at '+[x,z])
      assert(Math.abs(h-s.roadHeight(x,approachZ(x)))<.006,'crossfall at '+[x,z])
      if(x< -1176){
        const delta=h-previous
        assert(Math.abs(delta)<.0144,'quarter-metre step at '+[x,z])
        backtrack+=Math.max(0,x>=-1212?delta:-delta)
      }
      if(h<low){low=h;lowX=x}
      previous=h
    }
    assert(Math.abs(lowX+1212)<.51&&backtrack<.003,'secondary dip at '+[d,lowX,backtrack])
    assert(Math.abs(previous-3.448)<.006,'island join at '+d)
  }
})

test('Engineering approach / the old street wall, new kerb and lamp bases clear both lanes',()=>{
  let checks=0
  const seen=new Set<string>()
  for(let x=-1176;x>=-1216;x-=4){
    for(const row of s.pages.get(s.cell(x,approachZ(x)))??[]){
      if(seen.has(row.key)||!/^surface\.(wall-streets|hs2-canopy-west-wall|wall-urban_near|hsreal-lamp)\./.test(row.key))continue
      seen.add(row.key)
      const p=s.triangles(row)
      for(let i=0;i<p.length;i+=3){
        const u=p[i],y=p[i+1],v=p[i+2]
        if(u< -1216||u> -1174)continue
        const c=approachZ(u),h=s.roadHeight(u,c)
        if(y<h+.045||y>h+1.68||Math.abs(v-c)>6)continue
        const dz=(approachZ(u+.1)-approachZ(u-.1))*5
        assert(Math.abs(v-c)/Math.hypot(1,dz)>3.66,row.key+' in lane at '+[u,v])
        checks++
      }
    }
  }
  assert(checks>50,'no roadside barriers sampled')
})

test('Engineering approach / gutter runs into the island apron without a step',()=>{
  for(const d of [3.80,3.88,4.04]){
    let prev=0
    for(let x=-1242;x>=-1245;x-=.05){
      const y=s.roadHeight(x,approachZ(x)+d)
      if(prev)assert(Math.abs(y-prev)<.012,'gutter step at '+[x,d])
      prev=y
    }
  }
})
