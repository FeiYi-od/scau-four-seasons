// SPDX-License-Identifier: MIT
import {after} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import type {Atlas} from '../src/content/surface'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {readSpatialAsset} from '../src/content/compileAtlas'

/** Stage only the source manifest. Geometry volumes stay signed and read-only.
 * Roof authoring starts with the quay and structure, before optional packs
 * take the remaining slots. Never mask duplicate installs in production. */
export function structuralSource(){
  const file='content/campus/atlas.json'
  const live=JSON.parse(readFileSync(file,'utf8')) as Atlas
  const layers=live.layers!.filter(r=>['campus/quay.bin.gz','campus/architecture.bin.gz'].includes(r.path))
  assert.equal(layers.length,2)
  const root=mkdtempSync(join(tmpdir(),'wushan-roof-'))
  after(()=>rmSync(root,{force:true,recursive:true}))
  mkdirSync(join(root,'content/campus'),{recursive:true})
  writeFileSync(join(root,file),JSON.stringify({...live,layers}))
  symlinkSync(resolve('public'),join(root,'public'),'junction')
  return {root,live}
}

/** Project the register before optional models and their interactions mount.
 * SourceRef.pack is the compiler's record. Names and prefixes are not stable
 * enough to determine ownership of independently contributed entities. */
export function componentSource(live:import('../src/content/schema').WorldDef,packs:string[],assets:string[]){
  const entities=live.entities.filter(o=>!packs.includes(live.index[o.id].pack))
  const models=Object.fromEntries(Object.entries(live.models).filter(([id])=>!assets.includes(id)))
  return {...live,entities,models}
}

// zlib in different Node releases can emit different DEFLATE streams at
// level 9. Check both envelopes, both model digests and every original byte
// of the underlying model, layer header and binary triangle buffer.
export function assertLayerPayload(live:Parameters<typeof readSpatialAsset>[0],ref:{path:string;sha256:string;bytes:number},
  built:Buffer,model?:{live:Buffer;built:Buffer}){
  const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
  assert.deepEqual(ref,{path:live.path,bytes:built.length,sha256:sha(built)})
  const inflate=(buf:Buffer)=>gunzipSync(buf,{maxOutputLength:24*1024*1024})
  const original=inflate(readSpatialAsset(live)),candidate=inflate(built)
  if(model){
    assert.ok(inflate(model.live).equals(inflate(model.built)),'GLB bytes changed')
    const header=(buf:Buffer)=>buf.subarray(4,4+buf.readUInt32LE(0)).toString('utf8')
    const expected=header(original),next=header(candidate)
    const digest=sha(model.live),rebuilt=sha(model.built)
    for(const [h,sum] of [[expected,digest],[next,rebuilt]]){
      const record=JSON.parse(h)
      assert.equal(record.placements[0].sha256,sum)
      assert.equal(record.models.jsrf,sum)
      assert.equal(h.split(sum).length,3)
    }
    assert.equal(expected.replaceAll(digest,rebuilt),next)
    Buffer.from(next).copy(original,4)
  }
  assert.ok(original.equals(candidate),'authored layer bytes changed')
}
