// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {selection,asGlb} from '../src/app/modelFiles'

const one=(name:string,path='')=>Object.assign(new File(['sample'],name),{webkitRelativePath:path})
test('models / the picker accepts a model anywhere in a single local file set',async()=>{
  const model=one('Alex.OBJ','pack/Alex.OBJ'),mtl=one('alex.MTL','pack/alex.MTL')
  const png=one('衣领.PNG','pack/red/衣领.PNG'),alt=one('衣领.png','pack/blue/衣领.png')
  const files=selection([alt,png,mtl,model,mtl])
  assert.equal(files.root,model)
  assert.equal(files.format,'obj')
  assert.equal(files.find('./alex.mtl'),mtl)
  assert.equal(files.find('red\\衣领.png',files.folder(mtl)),png)
  assert.throws(()=>files.find('衣领.png'),/重名/)
  for(const source of ['../衣领.PNG','https://host/red/衣领.PNG','file:///tmp/a.png','/foo/衣领.PNG','%2e%2e/r.png','a?b.png']){
    assert.throws(()=>files.find(source),/相对路径/)
  }
  assert.throws(()=>selection([model,one('a.pmx')]),/一次/)
  assert.throws(()=>selection([one('a.mtl')]),/请选择/)
  assert.throws(()=>selection([new File([],'a.pmd')]),/为空/)
  assert.throws(()=>selection([one('a.fbx'),{name:'large.png',size:64*1024**2} as File]),/64 MB/)
  const b=one('alex.VRM')
  assert.deepEqual(await asGlb(selection([b])),await b.arrayBuffer())
})
