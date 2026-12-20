// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Partitions,sourceInstance} from '../src/view/partitions'
function batch(siteBands:unknown,soft=false){
  const frame=new T.Group()
  frame.position.x=37
  const source=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial(),4)
  source.userData={siteBands}
  for(const [i,z]of [-78,-12,-5,-40].entries())source.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,z))
  frame.add(source)
  const partitions=new Partitions(soft,false)
  partitions.add(frame)
  const camera=new T.PerspectiveCamera(60,1,.05,200)
  const far=source.children[0] as T.InstancedMesh|undefined
  function at(z:number){
    camera.position.set(37,0,z)
    camera.updateMatrixWorld()
    partitions.update(camera)
    const ordinals=(mesh:T.InstancedMesh|undefined)=>Array.from({length:mesh?.count??0},(_,i)=>sourceInstance(mesh!,i))
    return [ordinals(source),ordinals(far)]
  }
  return {source,far,at}
}
const bands={near:7,reach:38,faces:[3,11]}
test('model bands / short batches share original buffers and retain source ordinals across thresholds',()=>{
  const {source,far,at}=batch(bands)
  assert.deepEqual(at(0),[[2],[1]])
  assert.equal(source.geometry.attributes.position,far!.geometry.attributes.position)
  const idx=source.geometry.index!.array
  assert.deepEqual([...far!.geometry.index!.array],[...idx.slice(9,12),...idx.slice(33,36)])
  assert.deepEqual(at(3),[[2],[1]])
  assert.deepEqual(at(4),[[],[1,2]])
  assert.deepEqual(at(2.5),[[],[1,2]])
  assert.deepEqual(at(1),[[2],[1]])
  assert.deepEqual(at(-10),[[1],[3]])
  assert.deepEqual(at(-38),[[3],[]])
  assert.deepEqual(at(100),[[],[]])
  assert.deepEqual(at(0),[[2],[1]])
  assert.deepEqual(batch(bands,true).at(1),[[],[1,2]])
})
test('model bands / malformed hints leave a static GLB unchanged',()=>{
  for(const value of [null,{}, {...bands,reach:1},{...bands,faces:[12]}, {...bands,near:NaN},
      {...bands,faces:[2.5]}, {...bands,faces:[3,3]}]){
    const {source,far,at}=batch(value)
    assert.equal(far,undefined)
    assert.deepEqual(at(0),[[0,1,2,3],[]])
    assert.equal(source.geometry.index!.count,36)
  }
})
