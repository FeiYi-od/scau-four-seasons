// SPDX-License-Identifier: MIT
// Explicit local authoring operation. The read-only Agent request has no
// filesystem destination and cannot publish or replace a model.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync,gzipSync} from 'node:zlib'
import {compile,hash,inspectGLB} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {digest} from '../../../src/authoring/storage'
import {ensure} from '../../../src/authoring/contract'
import type {WorldDef} from '../../../src/content/schema'
import {catalog,type Catalog,type Instance,sourceModel} from './catalog'
import {Model} from './glb'

function metadata(c:Catalog,d:WorldDef,id:string){
  const single=c.instances.get(id)
  const group=c.prototypes.get(single?.prototype??id)
  ensure(group,'unknown-library-id',{id})
  const entries=single?[single]:group.uses
  const assets=[...new Set(entries.map(o=>o.asset))].map(key=>c.assets.get(key)!)
  const source=entries[0]
  const ownership={pack:assets[0].owner.pack,file:assets[0].owner.file,pointer:assets[0].owner.pointer,
    modelSHA256:assets[0].model.sha256,node:source.node,mesh:source.mesh}
  const provenance={schema:1,prototype:group.id,scope:group.scope,ownership,origin:source.sources[0]?.id,
    placements:digest(entries),rights:'not-declared'}
  return {schema:1,map:d.id,version:d.version,selection:id,prototype:group.id,scope:group.scope,signature:group.signature,
    frame:'glTF metres; column-major matrix, world = instance × local; authored rest pose',
    assets,instances:entries,provenance}
}

function checkMatrix(expected:Instance,actual:number[]){
  ensure(actual.length===16&&actual.every((v,i)=>Math.abs(v-expected.matrix[i])<1e-9),'library-placement',{id:expected.id})
}

export function verifyBundle(c:Catalog,d:WorldDef,id:string,out:string){
  const expected=metadata(c,d,id)
  const source=JSON.parse(readFileSync(join(out,'source.json'),'utf8'))
  ensure(digest(source.record)===digest(expected),'library-origin-changed')
  const zip=readFileSync(join(out,'model.glb.gz'))
  const local=readFileSync(join(out,'model.glb')),placed=readFileSync(join(out,'placed.glb'))
  ensure(source.local===hash(local)&&source.placed===hash(placed)&&source.compressed===hash(zip)&&
    gunzipSync(zip,{maxOutputLength:256*1024*1024}).equals(local),'library-output-changed')
  const asset=inspectGLB(join(out,'model.glb.gz')).asset
  ensure(asset.instances===1&&asset.triangles===expected.signature.triangles,'library-roundtrip')
  for(const raw of [local,placed]){
    const model=new Model(raw)
    ensure(model.g.meshes.length===1&&digest(model.isolate(0).signature)===digest(expected.signature),'library-identity')
    ensure(digest(model.g.extras?.wushan)===digest(expected.provenance),'library-origin-missing')
    const items=model.occurrences()
    if(raw===placed){
      ensure(items.length===expected.instances.length,'library-missing-instance')
      items.forEach((value,i)=>{
        ensure(value.node===expected.instances[i].id,'library-node-order')
        checkMatrix(expected.instances[i],value.matrix)
      })
    }else{
      ensure(items.length===1&&items[0].matrix.every((v,i)=>v===(i%5?0:1)),'library-pivot')
    }
  }
  return {id,prototype:expected.prototype,instances:expected.instances.length,triangles:asset.triangles,
    bytes:zip.length,sha256:source.compressed as string}
}

export function exportBundle(c:Catalog,d:WorldDef,id:string,root:string,out:string){
  const record=metadata(c,d,id),first=record.instances[0]
  const {signature,exportGLB}=sourceModel(root,record.assets[0].model).isolate(first.mesh,true)
  ensure(digest(record.signature)===digest(signature),'library-stale-source')
  const local=exportGLB([{name:record.prototype}],record.provenance)
  const placed=exportGLB(record.instances.map(o=>({name:o.id,matrix:o.matrix,extras:{source:o.sources[0]?.id}})),record.provenance)
  const zip=gzipSync(local,{level:9})
  const receipt={record,local:hash(local),placed:hash(placed),compressed:hash(zip)}
  mkdirSync(out)
  for(const [name,data] of [['model.glb',local],['model.glb.gz',zip],['placed.glb',placed],
    ['source.json',JSON.stringify(receipt,null,2)+'\n']]as const){
    writeFileSync(join(out,name),data,{flag:'wx'})
  }
  return verifyBundle(c,d,id,out)
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [rootArg,map,id,outArg,flag]=process.argv.slice(2)
  if(!rootArg||!map||!id||!outArg||flag&&flag!=='--check')throw Error('export.ts ROOT MAP PROTOTYPE_OR_INSTANCE_ID NEW_DIR [--check]')
  const root=resolve(rootArg),out=resolve(outArg)
  process.chdir(root)
  const d=compile(loadSources(map),map),c=catalog(d,root)
  console.log(JSON.stringify(flag?verifyBundle(c,d,id,out):exportBundle(c,d,id,root,out)))
}
