// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Ray,Vector3} from 'three'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'

test('Huashan arch / all 84 oblique sight lines stop at the original stone walk',()=>{
  const world=compile(loadSources('campus'),'campus'),surface=surfaceFor(world)!
  const page='b3405fd77b75ca5d',chunk=7,sourceFace=156
  const pages=new SpatialPages(world.atlas!,'.')
  const block=pages.blocks(pages.locate({page,chunk,sourceFace}))[chunk]
  assert(block.ink instanceof Uint8Array)
  assert.equal(block.fragment,3388)
  const [,ox,oy,oz,q]=block.part
  const fan=surface.layers!.relief!.fan(page,chunk)!
  const bank=fan[7].find(r=>r[0]===79)!,walk=fan[7].find(r=>r[0]===sourceFace)
  assert.deepEqual([...block.ink.slice(79*12,79*12+4)],[153,183,97,4])
  assert.deepEqual([...block.ink.slice(sourceFace*12,sourceFace*12+4)],[181,173,153,0])
  assert.equal(bank[2].length,13*9)
  const data=walk?.[2]??[]
  const vertex=(j:number)=>new Vector3(ox+q*data[j],oy+q*data[j+1],oz+q*data[j+2])
  // The old projection found two tiny holes. The vertical opening was
  // much larger. Shoot through 21 interior heights at each measured cut
  // from two standing positions, with backface culling enabled.
  let closed=0
  const normal=new Vector3(1.4,0,3.1).normalize()
  for(const [x,z,low,high]of [
    [-1232.70871415,-369.625,-5.3200209,-5.2483612],
    [-1233.28080952,-369.36666667,-5.2766915,-5.2487277],
  ])for(const distance of [.8,1.2]){
    const eye=new Vector3(x,0,z).addScaledVector(normal,distance)
    eye.y=surface.height(eye.x,eye.z)+1.6
    for(let j=1;j<=21;j++){
      const target=new Vector3(x,low+(high-low)*j/22,z)
      const ray=new Ray(eye,target.clone().sub(eye).normalize())
      let count=0
      for(let k=9;k<data.length;k+=9){
        const p=ray.intersectTriangle(vertex(k),vertex(k+3),vertex(k+6),true,new Vector3())
        if(p&&p.distanceTo(target)<.0005)count++
      }
      if(count===1)closed++
    }
  }
  assert.equal(closed,84,'open or overlapping bank below stone face 156')
  assert.deepEqual(data.slice(0,9),walk![1])
  assert.equal(data.length,9*9)
})
