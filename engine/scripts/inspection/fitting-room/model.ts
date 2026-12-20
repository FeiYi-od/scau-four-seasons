// SPDX-License-Identifier: MIT
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {importModel} from '../../../src/view/avatar/import'

// Keep all joint, weight, vertex and morph data. Only texture decoding
// needs a browser. The fitting room tests cover the complete files there.
export async function loadGarment(id:string){
  if(!/^[a-z][a-z0-9._-]{0,79}$/.test(id))throw Error('Unexpected clothing identifier')
  const raw=gunzipSync(readFileSync('public/models/wear-'+id+'.glb.gz'))
  const end=20+raw.readUInt32LE(12)
  const doc=JSON.parse(raw.subarray(20,end).toString())
  delete doc.images;delete doc.textures;delete doc.samplers
  doc.materials=[{}]
  const header=Buffer.from(JSON.stringify(doc))
  if(header.length>end-20)throw Error('Cannot prepare a geometry-only GLB')
  raw.fill(32,20,end);header.copy(raw,20)
  return importModel(Uint8Array.from(raw).buffer)
}
