// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import type {Mesh} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {build,contacts,drape,grade,meshes,tree} from '../src/content/hs2Pool'
import {fieldDrive} from '../src/content/huashanAthletics'
import {sportsLanding} from '../src/content/huashanSports'
import type {SurfaceData} from '../src/content/surface'
import type {WestGrade} from '../src/content/xiyuanWest'

const surface={height:(x:number,z:number)=>grade(x,z,x<=-1369?sportsLanding:-3.69)} as SurfaceData

test('Pool / the two basins, changing room, western stand and lane reels survive the wall cut',async()=>{
  const loader=new GLTFLoader()
  const glb=gunzipSync(readFileSync('public/models/hspool.glb.gz'))
  const {scene}=await loader.parseAsync(Uint8Array.from(glb).buffer,'')
  const part=(i:number)=>(scene.getObjectByName('hspool-921932536-'+i) as Mesh).geometry
  const [a,b,c]=[0,1,2].map(part),original=c.index!.array.slice()
  assert.equal(a.index!.count+b.index!.count+c.index!.count,72122*3)
  const first=a.index,second=b.index
  meshes(scene,{surface} as WestGrade)
  assert.equal(a.index,first)
  assert.equal(b.index,second)
  const rebuilt=c.index!
  assert.equal(rebuilt.count,original.length-12324*3)
  for(let j=0;j<rebuilt.count;j++)
    assert.equal(rebuilt.getX(j),original[j<3148*3?j:j+12324*3])
  meshes(scene,{surface} as WestGrade)
  assert.equal(c.index,rebuilt)
})

test('Track / the old bank ends outside both wheel tracks of 865860585.0',()=>{
  let checked=0
  fieldDrive((_,z)=>-3.69+.035*(z+240),undefined,(_,p,support)=>{
    if(!support)return
    for(let i=0;i<p.length;i+=3){
      const x=p[i],z=p[i+2]
      if(z< -267.37||z> -239.6)continue
      const center=z>=-254?-1339.84-.41*(z+230):z>=-259?-1330-.4*(z+254):-1328-.552*(z+259)
      const slope=z>=-254?.41:z>=-259?.4:.552
      assert((center-x)/Math.hypot(1,slope)>=3.25/2,'bank intrudes at '+x+','+z)
      checked++
    }
  })
  assert(checked>500)
})

test('Pool / the tiled corner stays unfolded and the registered walk passes through the open doors',()=>{
  let deck=0,edges=0
  build(surface,()=>undefined,(id,p,support)=>{
    assert(p.every(Number.isFinite))
    if(support){
      for(let i=0;i<p.length;i+=9){
        const [x,,z,a,,b,u,,v]=p.slice(i,i+9)
        assert((b-z)*(u-x)-(a-x)*(v-z)>1e-6,'folded support in '+id)
        deck++
      }
    }else{
      // Both leaves and handrails sit to the side of hs.path.pool.
      for(let i=0;i<p.length;i+=3){
        const x=p[i],z=p[i+2]
        if(x< -1370||x> -1360||z< -204||z> -197)continue
        const walk=-201-(x+1360)*2.6/14
        assert(Math.abs(z-walk)>1.16,'obstructed aisle in '+id)
        edges++
      }
    }
  })
  assert(deck>100&&edges>10)
  assert.equal(grade(-1400,-152,sportsLanding),sportsLanding)
  assert.equal(grade(-1384,-289.8,sportsLanding),sportsLanding)
  assert.equal(grade(-1324,-275.2,-4.88),-4.88)
})

test('Pool / the old engineering kerb and its collision retire together, leaving the road untouched',()=>{
  // Scene 47e72438f3984a44, chunk 9, plus the signed wall-ground page.
  // The second kerb at X -1363.30 crosses the new running surface.
  // Check its foot and crown, plus unmodified road and adjacent kerb.
  const p=Int16Array.from([4015,-5735,-3985,3350,-5900,-3985,
    3350,-5900,-3985,3350,-5900,-3985,3160,-5900,-3985])
  const ink=Uint8Array.from([126,119,106,41,126,119,106,41,
    153,149,138,40,121,123,119,10,126,119,106,41])
  drape(surface,p,ink,-1370,12,-113,.002,0)
  const wall=Float32Array.from([-1361.97,.53,-120.97,-1361.67,.53,-120.98,-1361.67,-.2,-120.98])
  contacts({key:'surface.wall-ground.-43.-4',kind:'wall-ground',x:-1376,z:-128,length:1,offset:0},wall)
  assert(Math.abs(wall[1]-(12+.002*p[1]))<.002)
  assert(wall[1]<-.45)
  const buried=Math.round((surface.height(-1363.30,-120.97)-.056-12)/.002)
  assert.equal(p[4],buried)
  assert.equal(p[7],buried)
  assert.equal(p[10],-5900)
  assert.equal(p[13],-5900)
})

test('Pool / courtyard trees clear the service road, its paint and both gate mouths',()=>{
  for(const [x,z] of [[-1339.4,-108.7],[-1346.4,-177],[-1347.6,-110.4],[-1390.9,-108.5]]){
    const row=tree(x,z)
    assert(row)
    const [u,v]=row
    assert(v< -110&&v> -128)
    const mid=-1365.42+.32*(v+129.78)/24.78
    assert(Math.abs(u-mid)>4.65/2+.58)
  }
})

test('Pool / the angular tiled bed leaves the signed width on both sides of the bend',()=>{
  // Centreline knots of 865860586.0 and 865860596.0. Inspect the long
  // chords too, since a straight chord can cut across a mitred turn.
  const lanes=[
    {radius:2.325,knots:[[-1364.8,-181.3],[-1365.65,-162],[-1365.42,-129.78],[-1365.1,-105]]},
    {radius:2.375,knots:[[-1353.31,-202.07],[-1358.3,-196.3],[-1362.7,-189.7],[-1364.8,-181.3]]}
  ]
  let samples=0
  build(surface,()=>undefined,(id,p)=>{
    if(id!=='hs2-pool-0-wall')return
    for(let j=0;j<p.length;j+=9){
      const [x,,z,u,,v]=p.slice(j,j+6)
      const n=Math.ceil(Math.hypot(x-u,z-v)/.1)
      for(let i=0;i<n;i++){
        const q=x+(u-x)*i/n,r=z+(v-z)*i/n
        for(const {radius,knots} of lanes)for(let k=1;k<knots.length;k++){
          const [a,b]=knots[k-1],dx=knots[k][0]-a,dz=knots[k][1]-b
          const t=Math.max(0,Math.min(1,((q-a)*dx+(r-b)*dz)/(dx*dx+dz*dz)))
          assert(Math.hypot(q-a-dx*t,r-b-dz*t)>=radius,'pool frontage encroaches at '+q+','+r)
        }
        samples++
      }
    }
  })
  assert(samples>1000)
})

test('Track / old straight kerbs merge into the paving only inside the two curved returns',async()=>{
  const glb=gunzipSync(readFileSync('public/models/hsporch.glb.gz'))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(glb).buffer,'')
  const geometry=(scene.getObjectByName('hsporch-road_mesh-0') as Mesh).geometry
  const p=geometry.getAttribute('position'),c=geometry.getAttribute('color'),old=c.clone()
  const height=(_:number,z:number)=>-2.85-Math.max(0,-211-z)*.036
  meshes(scene,{surface:{height}} as WestGrade)
  let merged=0,original=0
  for(let i=0;i<p.count;i++){
    if(Math.round(255*old.getX(i))!==106)continue
    const x=p.getX(i),z=p.getZ(i),dy=p.getY(i)-height(x,z)
    if(x> -1354&&x< -1341&&z< -204.5&&z> -228&&dy>-.4){
      assert(dy<.05,'old kerb still exposed at '+x+','+z)
      assert(c.getX(i)<.25)
      merged++
    }
    if(x> -1346.7&&x< -1340&&z> -204.05&&z< -203.1){
      assert.equal(c.getX(i),old.getX(i),'road to the east of the curve has changed')
      original++
    }
  }
  assert(merged>120&&original>12)
})
