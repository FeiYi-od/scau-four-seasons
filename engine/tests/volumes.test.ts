// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {readSpatialAsset} from '../src/content/compileAtlas'

test('volumes / page reuse verifies the sources, spans and final digest separately before publication',()=>{
  const root=mkdtempSync(join(tmpdir(),'wushan-volumes-'))
  try{
    const ref=(path:string,data:string)=>({path:'campus/'+path+'.wsp',bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')})
    const base=ref('one','old'),revision=ref('two','NEW'),full=ref('one','oNEWd')
    mkdirSync(join(root,'public/campus'),{recursive:true})
    writeFileSync(join(root,'public',base.path),'old')
    writeFileSync(join(root,'public',revision.path),'NEW')
    type Spans=[0|1,number,number][]
    const spans:Spans=[[0,0,1],[1,0,3],[0,2,1]]
    const read=(ranges=spans,a=base,b=revision)=>readSpatialAsset({...full,storage:{base:a,revision:b,spans:ranges}},root)
    assert.equal(read().toString(),'oNEWd')
    assert.equal(readSpatialAsset(base,root).toString(),'old')
    assert.throws(()=>read([[0,3,1]]),/range/)
    assert.throws(()=>read([[1,-1,1]]),/range/)
    assert.throws(()=>read([[0,0,1]]),/size mismatch/)
    assert.throws(()=>read(spans,base,base),/layout/)
    assert.throws(()=>read(spans,Object.assign({},base,{storage:{base,revision,spans}})),/layout/)
    assert.throws(()=>read([[0,2,1],[1,0,3],[0,0,1]]),/hash/)
    writeFileSync(join(root,'public',base.path),'o_d') // A byte intentionally unused by the new map.
    assert.throws(()=>read(),/hash/)
  }finally{rmSync(root,{recursive:true,force:true})}
})
