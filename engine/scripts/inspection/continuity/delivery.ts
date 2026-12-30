// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import type {DetailDirectory} from '../../../src/view/detailPackets'

// Derive the exact public names from the signed authoring ledger. A directory
// prefix alone must never admit an unrelated mesh or another WSP's masks.
export function siteDetails(source:DetailDirectory|undefined,installed:DetailDirectory|undefined,
                            geometry:string,files:Record<string,{sha256:string;bytes:number}>){
  const accepted=new Set<string>()
  if(source){
    assert.equal(source.schema,1)
    assert.match(geometry,/^[0-9a-f]{64}$/)
    assert.equal(source.geometry,geometry,'Details were baked against a different campus')
    const ids=new Set<string>()
    const packets=source.packets.map(row=>{
      const {id,bytes,sha256}=row
      assert.match(id,/^[a-z0-9][a-z0-9_-]*$/)
      assert(!ids.has(id),'Duplicate detail packet '+id)
      ids.add(id)
      assert.equal(row.path,'campus/parts/'+id+'.bin.gz')
      assert.match(sha256,/^[0-9a-f]{64}$/)
      assert(Number.isSafeInteger(bytes)&&bytes>0)
      const path='campus/parts/'+id+'.bin.'+sha256.slice(0,12)+'.gz'
      assert(Object.hasOwn(files,path),'Missing detail packet '+id)
      assert.deepEqual(files[path],{bytes,sha256},'Mismatched detail packet '+id)
      accepted.add(path)
      return {...row,path}
    })
    assert.deepEqual(installed,{...source,packets},'Stale architectural detail directory')
  }else assert.equal(installed,undefined)
  for(const path of Object.keys(files))if(path.startsWith('campus/parts/'))assert(accepted.has(path),path)
  return accepted
}
