// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Raycaster,Vector3,type Mesh} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {activityCrossings} from '../src/content/hs2ActivityWalk'
import {parcelWalk,parcelBend} from '../src/view/huashanParcelWalk'
import {compileAtlas} from '../src/content/compileAtlas'
import {onRoad} from '../src/content/huashanAvenue'
import {uphillDetail} from '../src/content/huashanParcelGrade'
import {drapeSpur,priorBed} from '../src/content/huashanSpurProfile'
import type {Vec} from '../src/content/schema'
import {spurPaving} from '../src/view/huashanSpurView'
import {Lot} from '../src/view/xiyuanWest'

const {surface:s}=compileAtlas('content/campus/atlas.json')
const axis=onRoad(s,'865860595.0')
function sample(u:number,v:number){
  const [a,,b]=axis.at(u,v)
  const x=a+Math.min(0,u)*.993989,z=b-Math.min(0,u)*.109418
  const bed=s.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))
  assert(bed,'missing paving at '+[u,v])
  const y=s.roadHeight(x,z)
  return {x,y,z,rise:y-bed.y}
}

test('North return / the shoulder climbs with the lane and stays clear of the loading bay',()=>{
  for(const [x,z,h] of [
    [-990.46,-290.34,.23015],[-985.51,-285.772,.8064],[-979.561,-285.984,1.36512]
  ])assert(Math.abs(s.roadHeight(x,z)-h)<.002,'landing moved at '+[x,z])
  for(const [id,x,z] of [
    ['huashan.bank',-988.61,-288.24],['huashan.apron',-981.35,-289.86],
    ['huashan.bend',-974.61,-303.45]
  ] as const){
    const y=s.west!.travelFoot(id,x,z)
    assert(y!==undefined&&Math.abs(y-s.roadHeight(x,z))<.012,'travel foot at '+id)
  }
  const offsets=[-2.63,-1.75,-.58,0,.58,1.16,1.75,2,2.3,2.5,2.63]
  let last=offsets.map(v=>sample(-3.25,v))
  for(let i=-64;i<=99;i++){
    const row=offsets.map(v=>sample(i/20,v))
    for(const [j,{x,y,z}] of row.entries()){
      const p=last[j],where=' at '+[i/20,offsets[j]]
      assert(Math.abs(y-p.y)<.24*Math.hypot(x-p.x,z-p.z),'steep toe'+where)
      if(j)assert(Math.abs(y-row[j-1].y)<.10*(offsets[j]-offsets[j-1]),'crossfall'+where)
    }
    last=row
  }
})

test('North return / both tyre tracks cross the curved incline and ease into the through road',()=>{
  for(const v of [-2.63,-1.75,-.58,0,.58,1.75,2.63]){
    let previous=sample(4.8,v)
    for(let j=97;j<=480;j++){
      const u=j/20,current=sample(u,v)
      const run=Math.hypot(current.x-previous.x,current.z-previous.z)
      const slope=Math.abs(current.y-current.rise-previous.y+previous.rise)/run
      assert(slope<(Math.abs(v)<1?.22:.26),'paving pitch at '+[u,v])
      assert(current.y>s.height(current.x,current.z)+.036,'buried tyre at '+[u,v])
      previous=current
    }
  }
  const lower=sample(5.94,2.25)
  const upper=s.roadHeight(-964.662,-299.097)
  assert(upper-lower.y<3.12,'excess rise from cushion to painted stripe')
})

test('North return / the buried road, asphalt and planter roots follow the installed grade',()=>{
  // At one survey corner check both old ground inks and a wall.
  // The building face sharing the coordinate keeps its own datum.
  const x=-966.5,z=-300.3,old=priorBed(s,x,z),h=s.height(x,z)
  assert(old-h>.2)
  const p=new Int16Array(9),ink=new Uint8Array([121,123,119,0,181,173,153,0,220,219,208,0])
  drapeSpur(s,p,ink,x,old,z,.0005)
  for(const k of [1,4])assert(Math.abs(old+p[k]*.0005-h)<.00026,'old road left above the cutting')
  assert.equal(p[7],0)
  const [a,b,c]=s.trees.subarray(6*8677,6*8677+3)
  assert(Math.abs(b-s.height(a,c)+.004)<.001,'soil root depth')
  const [u,v,w]=s.trees.subarray(6*604,6*604+3)
  assert(Math.abs(v-s.roadHeight(u,w)+.048)<.001,'planter depth')

  // Probe the former open taper and two overlap points at the crest.
  const xy=[[-979.728,-311.495],[-968.739,-300.925],[-967.002,-299.741],
    [-966.568,-299.334],[-967.581,-299.901],[-1025.789,-292.156],[-1019.956,-292.775]]
  const hit=xy.map(()=>-Infinity)
  class Shoulder extends Lot{
    override tri(a:Vec,b:Vec,c:Vec,_ink:number,k?:number){
      if(k!==5&&_ink!==0x454541&&_ink!==0x777771&&_ink!==0xe5e4d7&&_ink!==0xf1ede0)return
      const u=b[0]-a[0],v=b[2]-a[2],w=c[0]-a[0],t=c[2]-a[2],d=u*t-v*w
      if(Math.abs(d)<1e-9)return
      for(const [i,[x,z]]of xy.entries()){
        const m=((x-a[0])*t-(z-a[2])*w)/d,n=(u*(z-a[2])-v*(x-a[0]))/d
        if(m>=0&&n>=0&&m+n<=1)hit[i]=Math.max(hit[i],a[1]+m*(b[1]-a[1])+n*(c[1]-a[1]))
      }
    }
  }
  const square=new Shoulder(s.west!,[-1016,3,-291],62103)
  parcelWalk(square)
  spurPaving(square)
  parcelBend(new Shoulder(s.west!,[-985,6,-361],62129),()=>{})
  for(const [i,[x,z]]of xy.entries())
    assert(Math.abs(hit[i]-s.roadHeight(x,z))<.023,'road shoulder at '+[x,z])
})

test('Activity centre / the two stamped bands and asphalt ends follow the skew contact',async()=>{
  const file=gunzipSync(readFileSync('public/models/hsactivity.glb.gz'))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer,'')
  const road=scene.getObjectByName('hsactivity-road_mesh-0') as Mesh
  assert(road?.isMesh)
  const positions=road.geometry.getAttribute('position')
  let index=0
  while(index<positions.count&&Math.hypot(positions.getX(index)+922.575,positions.getZ(index)+262.266)>.002)index++
  assert(index<positions.count)
  const kerb=positions.getY(index)
  activityCrossings(scene,s.west!)
  scene.updateMatrixWorld(true)
  assert.equal(positions.getY(index),kerb,'outer return kerb')
  const cast=new Raycaster()
  for(const [x,z]of [
    [-923.431,-265.981],[-922.303,-266.463],[-920.954,-263.243],[-919.826,-263.725],
    [-912.86,-259.76],[-912.389,-260.113],[-913.131,-260.289],[-911.675,-261.482]
  ]){
    const y=s.roadHeight(x,z)
    cast.set(new Vector3(x,y+.24,z),new Vector3(0,-1,0))
    const [hit]=cast.intersectObject(road,false)
    assert(hit&&Math.abs(hit.point.y-y)<.023,'junction at '+[x,z])
  }
})

test('North return / both rubber ends taper before the painted edges',()=>{
  const {cushion}=uphillDetail(s)
  const tape:number[]=[]
  class Paint extends Lot{
    override tri(a:Vec,b:Vec,c:Vec,_ink:number,k?:number){
      if(k!==105)return
      for(const [x,,z] of [a,b,c]){
        const {s:u,t:v}=axis.project(x,z)
        if(Math.abs(u-6.142)<.24)tape.push(v)
      }
    }
  }
  spurPaving(new Paint(s.west!,[-981,0,-292],1))
  assert(Math.abs(sample(6.142,0).rise-.082)<.002)
  for(const sign of [-1,1]){
    const edge=cushion(-987.43,.34,-290.42+sign*2.582)
    assert(edge)
    const width=axis.project(edge[0],edge[2]).t*sign
    assert(Math.abs(width-2.25)<.01)
    const line=Math.min(...tape.map(t=>t*sign).filter(t=>t>0))
    assert(line>width+.025&&line<width+.12,'paint misses cushion tip')
    for(const du of [-.3,-.2,-.116,0,.116,.2,.3]){
      let previous=sample(6.142+du,sign*1.8).rise
      for(let j=181;j<=263;j++){
        const v=sign*j/100,{rise}=sample(6.142+du,v)
        assert(Math.abs(rise-previous)<.009,'rubber edge step at '+[du,v])
        if(Math.abs(v)>width+.01)assert(Math.abs(rise)<.003,'rubber on shoulder')
        previous=rise
      }
    }
  }
})
