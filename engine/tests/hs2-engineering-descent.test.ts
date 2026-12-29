// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Mesh,Raycaster,ShaderMaterial,Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import roads from '../content/packs/campus.hsroads.json'
import commons from '../src/adapters/commonsDecks.json'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {groundProjection} from '../src/adapters/mapGroundProjection'
import streets from '../src/adapters/streetDecks.json'
import {compileAtlas} from '../src/content/compileAtlas'
import {priorEngineeringSole} from '../src/content/hs2Engineering'
import {onRoad} from '../src/content/huashanAvenue'
import {streetInk} from '../src/content/landscape'
import {gradeParts} from '../src/view/grounds/gradedParts'
import {connectStreets} from '../src/view/streetDecks'
import {gradeFurnishings} from '../src/view/xiyuanWest'

const {surface:s,meta}=compileAtlas('content/campus/atlas.json')

// W06G camera centres in travel order, using distance in the plan.
// The lens turns towards the upper gallery before the steep descent.
const stops=[
  [-1262.928,-127.796],[-1271.196,-118.412],[-1277.394,-109.511],
  [-1281.689,-103.604],[-1283.675,-95.356],[-1284.856,-92.118],
  [-1286.807,-87.984],[-1287.924,-83.222],[-1288.836,-79.190],
  [-1290.285,-74.578],[-1292.739,-69.889],[-1294.487,-67.789],[-1298.692,-64.367]
]
test('Engineering / F0713–0749 most of the descent follows the long gallery',()=>{
  const surface=stops.map(([x,z])=>{
    const y=s.roadHeight(x,z)
    assert(s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-engineering-road-')&&Math.abs(q.y-y)<.005))
    return y
  })
  const grade=(a:number,b:number)=>{
    let length=0
    for(let i=a+1;i<=b;i++)length+=Math.hypot(stops[i][0]-stops[i-1][0],stops[i][1]-stops[i-1][1])
    return (surface[b]-surface[a])/length
  }
  assert(grade(0,6)>-.021&&grade(0,6)<-.004,'slope before the stone')
  assert(Math.abs(grade(1,6))<.018,'stair frontage too steep')
  assert(grade(6,12)<-.058&&grade(6,12)>-.103,'missing descent at the fork')
  assert(grade(7,10)<-.078&&grade(7,10)>-.13,'F0740–0746 by the stone')
  assert(Math.abs(grade(11,12))<.02,'level out at the farm turn')
  assert(Math.abs(surface[0]-surface[12]-2.506)<.04,'either approach moved')
})

test('Engineering / both tyre tracks roll down each branch without a step',()=>{
  for(const [id,start,end] of [
    ['693341415.0',58,97.3],['865860591.0',0,16.1],['865860592.0',0,24.3]
  ] as const){
    const road=onRoad(s,id)
    for(const offset of [-.9,-.58,0,.58,.9]){
      const sample=(t:number)=>{
        const [x,,z]=road.at(t,offset)
        return s.roadHeight(x,z)
      }
      let previous=sample(start)
      for(let t=start+.1;t<=end;t+=.1){
        const y=sample(t)
        assert(Math.abs(y-previous)<.021,'lip on '+[id,t,offset])
        if(t>=start+1)assert(Math.abs(y-sample(t-1))<.125,'steep metre on '+[id,t,offset])
        previous=y
      }
    }
  }
})

test('Engineering / the lower steps meet the apron beneath the two fixed landings',()=>{
  const deck=(x:number,z:number)=>{
    const q=s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-engineering-deck-')&&q.y<5.7)
    assert(q,'uncovered stair or apron at '+[x,z])
    assert(q.y>s.height(x,z),'buried stair at '+[x,z])
    return q.y
  }
  assert(Math.abs(deck(-1302,-109)-5.61)<.001)
  assert(Math.abs(deck(-1292,-109)-3.86)<.001)
  assert(Math.abs(deck(-1298,-88)-3.86)<.001)
  const courses=new Set<number>()
  let previous=deck(-1298,-88)
  for(let i=1;i<=235;i++){
    const x=-1298+.04*i,y=deck(x,-88)
    assert(y<=previous+.005&&y>=previous-.137,'riser at '+x)
    if(previous-y>.11)courses.add(Math.round(previous*1000))
    previous=y
  }
  assert.equal(courses.size,12)
  assert(Math.abs(previous-s.roadHeight(-1287.85,-88))<.07,'apron to lane')
})

test('Engineering / only a changed and identifiable former support can recover a sole',()=>{
  for(const [x,z,old] of [
    [-1286.81,-87.86,.822679],[-1281.69,-103.5,1.754391],[-1289.37,-76.98,.512700],
    [-1292.89,-69.84,.417682],[-1290.65,-89.56,1.143221],[-1280.73,-69.5,.312300]
  ]){
    const h=priorEngineeringSole(s,x,z)
    assert(h!==undefined&&Math.abs(h-old)<.005,'old foot at '+[x,z])
    assert(s.levels(x,z).some(q=>q.y-h>.025))
  }
  // Unchanged tread, landings, lamp verge, side verge and the two approach roads.
  for(const [x,z] of [
    [-1294.81,-94.32],[-1297.37,-89.22],[-1302,-109],[-1281.37,-96.36],
    [-1276.89,-69.5],[-1271.196,-118.412],[-1298.692,-64.367]
  ])assert.equal(priorEngineeringSole(s,x,z),undefined)
})

test('Engineering / both edges of the 4 m lane reach the farm road apron',()=>{
  const road=onRoad(s,'865860592.0')
  for(const d of [-1.79,1.79]){
    let prev:number|undefined
    for(let i=58;i<=177;i++){
      const [x,,z]=road.at(i*.1,d),y=s.roadHeight(x,z)
      const slab=s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-engineering-road-')&&Math.abs(q.y-y)<.005)
      assert(slab,'missed farm turn edge at '+[i,d])
      if(prev!==undefined)assert(Math.abs(y-prev)<.02,'edge step at '+[i,d])
      prev=y
    }
  }
})

test('Engineering / F0740 all four crossing bars clear the streamed asphalt at the island',async()=>{
  const file=readFileSync('public/'+roads.models.hsengineering),sha=createHash('sha256').update(file).digest('hex')
  const loader=new GLTFLoader().register(()=>({name:'no_images',loadTexture:async()=>new Texture()}))
  const {scene}=await loader.parseAsync(Uint8Array.from(gunzipSync(file)).buffer,'')
  gradeParts(scene,'hsengineering',sha,s.layers!.relief!.spec.graded??[])
  assert(connectStreets(scene,'hsengineering',sha,commons,streets,new ShaderMaterial())>0)
  gradeFurnishings(scene,s.west!)
  scene.updateMatrixWorld(true)
  const marks=scene.getObjectByName('hsengineering-road_mesh-0')
  assert(marks instanceof Mesh&&marks.visible)
  const color=marks.geometry.getAttribute('color')
  // One clipped corner inside each white bar. The long asphalt faces
  // crest above the contact grid between its vertices.
  const samples=[[-1285.183,-65.5714],[-1285.0823,-66.0347],[-1284.8417,-66.8478],[-1284.6011,-67.6609]]
  const rays=samples.map(([x,z])=>new Raycaster(new Vector3(x,s.roadHeight(x,z)+1,z),new Vector3(0,-1,0)))
  const pages=new SpatialPages(meta,'.'),tops=samples.map(()=>-Infinity),point=new Vector3()
  for(const ref of pages.near(-1285,-66,2)){
    if(ref.level!==0)continue
    const project=groundProjection(meta,s,ref.bounds)
    for(const b of pages.blocks(ref)){
      if(!(b.ink instanceof Uint8Array))continue
      const {position:p,ink}=project(b.chunk,b.fragment,b.part,b.position.slice(),b.ink.slice())
      const [,x,y,z,q]=b.part
      const v=(i:number)=>new Vector3(x+q*p[i],y+q*p[i+1],z+q*p[i+2])
      for(let i=0,k=0;i<p.length;i+=9,k+=12){
        if(!streetInk.every((c,j)=>ink[k+j]===c))continue
        const a=v(i),b=v(i+3),c=v(i+6)
        for(const [j,{ray}] of rays.entries()){
          const hit=ray.intersectTriangle(a,b,c,true,point)
          if(hit)tops[j]=Math.max(tops[j],hit.y)
        }
      }
    }
  }
  for(const [j,ray] of rays.entries()){
    const hit=ray.intersectObject(marks,false).find(h=>h.face&&Math.round(255*color.getX(h.face.a))===177)
    assert(hit&&Number.isFinite(tops[j]),'missing paint or asphalt at '+samples[j])
    const gap=hit.point.y-tops[j]
    assert(gap>.001&&gap<.025,'paint gap '+gap+' at '+samples[j])
  }
})
