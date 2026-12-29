// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,Ray,Texture,Triangle,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {onRoad} from '../src/content/huashanAvenue'
import {surfaceFor} from '../src/content/surface'
import type {Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {gradeParts} from '../src/view/grounds/gradedParts'
import {gradeFurnishings} from '../src/view/xiyuanWest'

test('Huashan 9 / both pours at the north bend follow the tyre and walking contacts',async()=>{
  const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
  const axis=onRoad(s,'852603771.0')
  const model=def.models!.hslane,raw=gunzipSync(readFileSync('public/'+model.path))
  const loader=new GLTFLoader().register(()=>({name:'withoutImages',loadTexture:async()=>new Texture()}))
  const {scene}=await loader.parseAsync(Uint8Array.from(raw).buffer,'')
  gradeParts(scene,'hslane',model.sha256,s.layers!.relief!.spec.graded!)
  const mesh=scene.getObjectByName('hslane-road_mesh-0')
  assert(mesh instanceof Mesh&&mesh.visible)
  const g=mesh.geometry,before=g.getAttribute('position').clone(),ink=g.getAttribute('color').clone()
  gradeFurnishings(scene,s.west!)
  const p=g.getAttribute('position'),index=g.index!
  const seams=new Map<string,number>(),counts=new Map<number,number>()
  let joints=0
  for(let i=0;i<p.count;i++){
    const x=before.getX(i),z=before.getZ(i)
    if(x< -1057.4||x> -1047||z< -274||z> -258.55)continue
    assert.equal(p.getX(i),x)
    assert.equal(p.getZ(i),z)
    const red=Math.round(255*ink.getX(i)),y=p.getY(i)
    // The two archived strips meet at nine identical asphalt vertices.
    if(red===32&&z> -264.01&&z< -262.91){
      const key=x+','+z,other=seams.get(key)
      if(other===undefined)seams.set(key,y)
      else{
        assert.equal(y,other)
        assert(Math.abs(y-s.roadHeight(x,z)-.002)<.0001)
        joints++
      }
    }
    if(z< -272||z> -259)continue
    const lift=red===172?.009:red===7?.014:red===27?.006:red===114?.004:red===123?.012:undefined
    if(lift===undefined)continue
    assert(Math.abs(y-s.roadHeight(x,z)-lift)<.0002,'missing stripe, drain or paving at '+[x,z,red])
    counts.set(red,(counts.get(red)??0)+1)
  }
  assert.equal(joints,9)
  for(const red of [172,7,27,114,123])assert(counts.has(red))
  const tris:Triangle[]=[],sample=(j:number)=>new Vector3().fromBufferAttribute(p,index.getX(j))
  for(let j=0;j<index.count;j+=3){
    const a=sample(j)
    if(a.x< -1059||a.x> -1044||a.z< -276||a.z> -256)continue
    tris.push(new Triangle(a,sample(j+1),sample(j+2)))
  }
  const ray=new Ray(new Vector3(),new Vector3(0,-1,0)),out=new Vector3()
  await ready()
  const w=new World(def,true)
  try{
    w.physics.refresh([-1050,.1,-265])
    for(const offset of [-1.94,-1.82,-1.46,-.58,0,.58,1.46,1.82,1.94]){
      let prior:Vec|undefined
      for(let i=100;i<=237;i++){
        const [x,,z]=axis.at(i/10,-offset),point:Vec=[x,s.roadHeight(x,z),z]
        const base=w.physics.support(point,.28,.28,['player'])
        assert(base&&Math.abs(base.y-point[1])<.001,'missing tyre support at '+point)
        ray.origin.set(x,base.y+.9,z)
        let top=-Infinity
        for(const {a,b,c} of tris)if(ray.intersectTriangle(a,b,c,false,out))top=Math.max(top,out.y)
        // Allow the 19 mm lip on the brick side entrance only there.
        const lip=offset===1.94&&x> -1048.3&&z> -263.77&&z< -261.30
        const limit=Math.abs(offset)<1?.008:lip?.026:.018
        assert(Math.abs(top-base.y)<limit,'visible gap at '+[i/10,offset,x,z,top,base.y])
        if(prior){
          const hit=w.space.trace(prior,point,Math.abs(offset)<=.58?'ride':'walk')
          assert.equal(hit.status,'clear',JSON.stringify(hit.reason))
          assert.equal(hit.evidence,'live')
        }
        prior=point
      }
    }
  }finally{w.dispose()}
})
