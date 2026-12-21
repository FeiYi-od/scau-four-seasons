// SPDX-License-Identifier: MIT
import {gunzipSync} from 'node:zlib'
import {unpackPractical} from '../../src/view/lighting/practicalField'

type Files=Record<string,{sha256:string}>
type MapFiles={paths:Record<string,string>,practicals?:Record<string,string>}

// A light volume is valid only for the exact mesh it was baked against.
// Keep the public file allowlist as narrow as the map's own references.
export function siteLights(map:MapFiles,files:Files,read:(path:string)=>Uint8Array){
  const accepted=new Set<string>()
  for(const [model,path] of Object.entries(map.practicals??{})){
    if(!Object.hasOwn(map.paths,model)||!Object.hasOwn(files,map.paths[model])||
       !Object.hasOwn(files,path)||!/^models\/lights\.[0-9a-f]{16}\.bin\.gz$/.test(path)||
       path!=='models/lights.'+files[path].sha256.slice(0,16)+'.bin.gz')
      throw Error('Invalid light reference for '+model)
    const bytes=gunzipSync(read(path),{maxOutputLength:16*1024*1024})
    const {header}=unpackPractical(new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength))
    if(header.sha256!==files[map.paths[model]].sha256)throw Error('Lighting is stale for '+model)
    accepted.add(path)
  }
  return accepted
}
