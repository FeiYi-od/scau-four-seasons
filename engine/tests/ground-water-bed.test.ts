// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Precipitation} from '../src/view/precipitation'
import {Sky} from '../src/view/sky'
import {createWater} from '../src/view/water'

test('West lake / snapped bed is local, depth stays continuous from flight to immersion',async()=>{
  await ready()
  const world=new World(compile(loadSources('campus'),'campus'))
  try{
    const scene=new T.Scene(),sky=new Sky(scene,false)
    const water=createWater(scene,world,sky,new Precipitation(scene,world,false),false,false)!
    const lake=world.physics.water.at(-1205,-356)!
    const sheet=scene.getObjectByName('地表水')!.children.find(o=>o.userData.waterId===lake.body.id)
    const bed=scene.getObjectByName('近岸 · 湖床')
    assert.ok(sheet instanceof T.Mesh&&bed instanceof T.Mesh)
    const camera=new T.PerspectiveCamera(51,1.6,.04,320)
    function down(x:number,y:number,z:number){
      camera.position.set(x,y,z)
      camera.lookAt(x,y-115,z-.02)
      camera.updateMatrixWorld()
      water.update(camera,840)
      return water.metrics.bedFaces
    }
    // Endpoints straddle an 8 m grid snap on both axes. A distant first
    // visit still needs the baked shelf but must not draw the moving patch.
    const u=sheet.material.uniforms,map=u.bedMap.value
    for(const t of [-.001,.001]){
      assert.equal(down(-1204+t,110.094,-332+t),0)
      assert.ok(sheet.visible&&!bed.visible&&map.version>0)
    }
    const revision=map.version,positions=bed.geometry.getAttribute('position')
    for(const t of [-.001,.001]){
      const x=-1204+t,z=-356+t
      assert.ok(down(x,lake.level+2,z)>0)
      assert.ok(sheet.visible&&bed.visible)
      const first=0,last=positions.count-1
      const reach=Math.min(x-positions.getX(first),positions.getX(last)-x,
        z-positions.getZ(first),positions.getZ(last)-z)
      assert.ok(u.bedReach.value>lake.body.depth&&u.bedReach.value<reach)
    }
    // Submersion looking down culls the surface. The same mesh must
    // reappear after retreating without making a new depth texture.
    assert.equal(down(-1205,110,-356),0)
    assert.ok(down(-1205,lake.level-1,-356)>0)
    assert.ok(water.throughWater&&!sheet.visible&&bed.visible)
    assert.equal(u.bedMap.value,map)
    assert.equal(map.version,revision)
  }finally{world.dispose()}
})
