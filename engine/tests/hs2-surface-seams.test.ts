// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {build as east} from '../src/content/hs2East'
import {build as pool} from '../src/content/hs2Pool'
import {build as hall} from '../src/content/hs2Hall'
import {stadiumJunction,stadiumRoadX} from '../src/content/huashanStadium'
import type {Vec} from '../src/content/schema'
import {Lot} from '../src/view/xiyuanWest'
import {RoadPlanner} from '../src/systems/roadPlanner'

const {surface:s}=compileAtlas('content/campus/atlas.json')

// An intact ground contact alone doesn't prove there is any road in
// the frame. Drop a vertical ray through the emitted pavement triangles.
type Face=[Vec,Vec,Vec]
function covers(faces:Face[],x:number,z:number,y:number,tolerance:number){
  return faces.some(([a,b,c])=>{
    const u=b[0]-a[0],v=b[2]-a[2],w=c[0]-a[0],h=c[2]-a[2]
    const det=u*h-v*w
    if(Math.abs(det)<1e-9)return false
    const p=((x-a[0])*h-(z-a[2])*w)/det,q=((z-a[2])*u-(x-a[0])*v)/det
    return p>=-1e-7&&q>=-1e-7&&p+q<=1.0000001&&
      Math.abs(a[1]+p*(b[1]-a[1])+q*(c[1]-a[1])-y)<tolerance
  })
}

test('Pavement / the eight cuts at the lab and both mouths of the activity road',()=>{
  const faces:Face[]=[]
  class Paving extends Lot{
    override tri(a:Vec,b:Vec,c:Vec,_ink:number,kind?:number){
      if(kind===5||kind===107)faces.push([a,b,c])
    }
  }
  east(s,(p,label)=>label.includes('动科楼')?new Paving(s.west!,p,0):undefined)
  hall(s,(p,label)=>/八栋西山墙|活动中心北侧混凝土/.test(label)?new Paving(s.west!,p,0):undefined)
  for(const [x,z] of [
    [-899.26,-591.87],[-896.51,-588.60],[-892.09,-583.31],[-878.85,-567.57],
    [-873.9,-561.73],[-860.63,-545.97],[-856.84,-540.75],[-849.1,-532.11],
    [-1047.67,-240.81],[-1046.23,-242.47],[-915.44,-242.17],[-915.21,-238.1],[-915.1,-236.07]
  ]){
    const y=s.height(x,z)
    assert(covers(faces,x,z,y,.018),'open pavement at '+[x,z,y])
    assert(s.levels(x,z).some(t=>Math.abs(t.y-y)<.012),'no support at '+[x,z,y])
  }
})

test('Civil engineering / final drape row follows the road and No. 7 apron clears the lane',()=>{
  const west=s.west!
  for(const [x,z] of [[-1027.2,-172.5],[-1030.5,-172.6],[-1042.3,-172.5]]){
    assert(Math.abs(west.survey.height(x,z)+west.delta(x,z)-s.height(x,z))<.015,
      'verge over roadway at '+[x,z])
  }
  const x=-940.5,z=-153
  const hits=s.levels(x,z)
  assert(!hits.some(t=>t.id.startsWith('surface.buildings-hs030-apron.')))
  assert(hits.some(t=>Math.abs(t.y-s.roadHeight(x,z))<.012))
})

test('Stadium gate / both tyres, shoulder and turn use the visible concrete level',()=>{
  const faces:Face[]=[]
  stadiumJunction(s,(a,b,c,d)=>faces.push([a,b,c],[a,c,d]))
  for(const d of [-1.84,-.58,0,.58,1.84]){
    let last:number|undefined
    for(let j=0;j<=90;j++){
      const z=-342-.1*j,x=stadiumRoadX(z)+d,y=s.roadHeight(x,z)
      const hits=s.levels(x,z)
      const old=hits.find(t=>t.id.startsWith('surface.hs2-pool-track-course-'))
      const apron=hits.find(t=>t.id.startsWith('surface.huashan-stadium-verge.'))
      const label=' at '+[x,z,y]
      // The apron starts under the existing slab. Contacts within
      // a few mm of the buried ground can be coalesced there.
      if(!old||y>old.y+.002){
        assert(apron&&covers(faces,x,z,y,.002),'detached join'+label)
      }
      assert(Math.abs(y-Math.max(apron?.y??-Infinity,old?.y??-Infinity))<.002,'buried tyre'+label)
      if(last!==undefined)assert(Math.abs(y-last)<.012,'step'+label)
      last=y
    }
  }
})

test('Pool drive / lids, tiled side and planted edge define the two pours',()=>{
  const faces:Face[]=[],lids:Vec[]=[],grate:Vec[]=[]
  class Paving extends Lot{
    override tri(a:Vec,b:Vec,c:Vec,ink:number,kind?:number){
      if(kind===5&&(ink===0x96938c||ink===0x94918b))faces.push([a,b,c])
      if(ink===0x565753&&a[2]> -77&&a[2]< -74)lids.push(a)
      if(ink===0x3b3c39&&a[2]> -77&&a[2]< -74)grate.push(a,b,c)
    }
  }
  pool(s,(p,label)=>/双池东界|工程馆西墙|运动场南口/.test(label)?new Paving(s.west!,p,0):undefined)
  const span=(pts:Vec[])=>[Math.min(...pts.map(t=>t[0])),Math.max(...pts.map(t=>t[0]))]
  const [inner,outer]=span(lids),[lo,hi]=span(grate)
  assert(Math.abs(outer-inner-2.34)<.06&&Math.abs(outer-(hi+lo)/2-5.26)<.06,'F0794 drainage spacing')

  function section(z:number){
    const strip=faces.filter(f=>f.some(q=>q[2]>=z)&&f.some(q=>q[2]<=z))
    const xs:number[]=[]
    for(const face of strip)for(let j=0;j<3;j++){
      const a=face[j],b=face[(j+1)%3]
      if(a[2]===b[2])continue
      const t=(z-a[2])/(b[2]-a[2])
      if(t>=0&&t<=1)xs.push(a[0]+(b[0]-a[0])*t)
    }
    return {l:Math.min(...xs),r:Math.max(...xs),strip}
  }
  for(const [z,min,max] of [[-75.7,6.3,6.85],[-91,6.35,6.84],[-109,6.1,6.53],[-121,6.1,6.55],
    [-134,5.9,6.45],[-139,5.8,6.3],[-162,5.38,5.78],[-170,5.38,5.78],
    // The gate turns on the diagonal. These last spans are X projections.
    [-181,6.1,6.6],[-189,6.45,6.95],[-194,6.5,6.95]]){
    const {l,r}=section(z)
    assert(r-l>min&&r-l<max,'road width '+[z,r-l])
  }
  const previous:number[]=[]
  for(let i=0;i<=1315;i++){
    const z=-68.2-i*.1,{l,r,strip}=section(z),mid=(l+r)/2
    for(const [j,x] of [l+.03,l+.52,mid-.58,mid,mid+.58,r-.52,r-.03].entries()){
      const y=s.roadHeight(x,z)
      assert(y>s.height(x,z)+.008&&covers(strip,x,z,y,.004),'pool support '+[x,z,y])
      if(i)assert(Math.abs(y-previous[j])<.011,'pool step '+[x,z,y])
      previous[j]=y
    }
  }
  // Compare both sides of the tiled entrance observed in F0832–36.
  for(const z of [-191,-192,-193,-194,-195,-196,-197]){
    const x=-1365.002+(-z-190.655)*4.582/7.195
    const lip=s.levels(x-.06,z).find(t=>t.id.startsWith('surface.hs2-pool-0-deck.'))
    assert(lip&&Math.abs(lip.y-s.roadHeight(x+.24,z)-.115)<.025,'threshold at '+z)
  }
  for(const z of [-71.08,-105.28]){
    const {l}=section(z)
    const posts=s.pages.get(s.cell(l,z))!.filter(p=>p.kind==='hsreal-lamp')
    assert.equal(posts.length,1)
    const p=s.triangles(posts[0])
    for(let k=0;k<p.length;k+=3)assert(p[k]<l-.3,'lamp base in roadway at '+z)
  }
})

test('Pool gate and dormitory ranks / planned paths clear the bank and parked bikes both ways',()=>{
  const plan=new RoadPlanner(s)
  const point=(x:number,z:number):Vec=>[x,s.roadHeight(x,z),z]
  const routes=[
    [point(-1364.52,-68.92),point(-1352.51,-205.18)],
    [point(-1267.41,-219.21),point(-1077.71,-241.22)]
  ]
  for(const [j,[a,b]] of routes.entries())for(const [start,end] of [[a,b],[b,a]]){
    for(const mode of [{riding:true},{walkClearance:true}]){
      const path=plan.route(start,end,{...mode,radius:1.5,startRadius:1.5})
      assert(path&&path.distance<(j?215:146),'missing direct connection '+start)
      let checked=0
      for(let i=1;i<path.points.length;i++){
        const [x,,z]=path.points[i-1],[u,,v]=path.points[i]
        const steps=Math.ceil(Math.hypot(x-u,z-v)/.2)
        for(let k=0;k<=steps;k++){
          const px=x+(u-x)*k/steps,pz=z+(v-z)*k/steps
          if(j===0){
            if(pz< -199.5||pz> -181)continue
            assert(s.levels(px,pz).some(q=>q.id.startsWith('surface.hs2-pool-drive-deck')),
              'shortcut over the gate kerb '+[px,pz])
            checked++
            continue
          }
          // Check the actual contact triangles independently of the
          // planning mask, including the near end of every long chord.
          if(k%3)continue
          for(const row of s.pages.get(s.cell(px,pz))??[]){
            if(row.support||!/^hs2-outer-[345]-wall/.test(row.kind))continue
            const p=s.triangles(row)
            for(let t=0;t<p.length;t+=9){
              const dx=p[t+3]-p[t],dz=p[t+5]-p[t+2],l=dx*dx+dz*dz
              if(!l||Math.abs(px-p[t])>Math.abs(dx)+.5||Math.abs(pz-p[t+2])>Math.abs(dz)+.5)continue
              const f=Math.max(0,Math.min(1,((px-p[t])*dx+(pz-p[t+2])*dz)/l))
              assert(Math.hypot(px-p[t]-dx*f,pz-p[t+2]-dz*f)>.45,'parked bike '+[px,pz])
            }
            checked++
          }
        }
      }
      assert(checked>50,'too few probes '+start)
    }
  }
})
