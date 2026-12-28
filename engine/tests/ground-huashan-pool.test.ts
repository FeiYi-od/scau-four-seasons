// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import commons from '../src/adapters/commonsDecks.json'
import streets from '../src/adapters/streetDecks.json'
import {compile} from '../src/content/compiler'
import {sportsRise} from '../src/content/huashanSports'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {pathRoots} from '../src/view/botany/pathRoots'
import {gradeParts} from '../src/view/grounds/gradedParts'
import {connectStreets} from '../src/view/streetDecks'
import {gradeFurnishings} from '../src/view/xiyuanWest'

test('Huashan / the pool bend and entrance retain their own pavement and root clearance across the grade',async()=>{
  const def=compile(loadSources('campus'),'campus'),live=surfaceFor(def)!,west=live.west!
  const loader=new GLTFLoader().register(()=>({name:'no_images',loadTexture:async()=>new T.Texture()}))
  const ray=new T.Raycaster()
  for(const [asset,part,points] of [
    ['hspool','hspool-road_mesh-0',[[-1433,-132,99,99],[-1434,-134,73,106],[-1429,-134],[-1433.61,-130]]],
    ['hslane','hslane-entries-mesh',[[-1153,-309,86,23],[-1106.82,-291.53,78,11],[-1153,-307],[-1108.82,-291.53]]]
  ] as const){
    const model=def.models[asset],raw=gunzipSync(readFileSync('public/'+model.path))
    const {scene}=await loader.parseAsync(Uint8Array.from(raw).buffer,'')
    gradeParts(scene,asset,model.sha256,live.layers!.relief!.spec.graded??[])
    assert(connectStreets(scene,asset,model.sha256,commons,streets,new T.ShaderMaterial())>0)
    const mesh=scene.getObjectByName(part)
    assert(mesh instanceof T.Mesh)
    const pieces=asset==='hspool'?['hspool-road_mesh-0','hspool-verge-0','hspool-921932536-0']:[]
    const originals=pieces.map(name=>{
      const tile=scene.getObjectByName(name)
      assert(tile instanceof T.Mesh)
      const p=tile.geometry.getAttribute('position')
      return {name,p,prior:p.clone()}
    })
    // Use the same casts on the survey and the installed road. The outside
    // pair must remain plantable, even when the adjacent slab rises.
    for(const surface of [west.survey,live]){
      if(surface===live)gradeFurnishings(scene,west)
      scene.updateMatrixWorld(true)
      const blocked=pathRoots(surface.layers)!
      for(const [x,z,before,after] of points){
        const expected=surface===live?after:before
        const y=surface.height(x,z)
        ray.set(new T.Vector3(x,y+3,z),new T.Vector3(0,-1,0))
        const hit:T.Intersection|undefined=ray.intersectObject(mesh,true)[0]
        assert.equal(blocked(x,z),expected!==undefined,asset+' roots at '+[x,z])
        if(expected===undefined)assert.equal(hit,undefined)
        else assert(hit&&Math.abs((hit.point.y-y)*1000-expected)<1,asset+' pavement at '+[x,z])
      }
    }
    for(const {name,p,prior} of originals){
      for(let i=0;i<p.count;i++){
        const x=prior.getX(i),z=prior.getZ(i)
        const rise=name==='hspool-921932536-0'?sportsRise:live.height(x,z)-west.survey.height(x,z)
        assert(p.getX(i)===x&&p.getZ(i)===z&&Math.abs(p.getY(i)-prior.getY(i)-rise)<.00001,name+' #'+i)
      }
    }
  }
})
