// SPDX-License-Identifier: MIT
// Offline development reads the same files a contributor opens on GitHub.
// Source indexes are logical paths in the public repository, never host paths.
import {lstatSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import type {Input} from './compiler'

export function communityInputs(parent='..', examples:string[]=[]):Input[]{
  // A standalone copy can run without the campus contribution directory.
  if(!examples.length&&!lstatSync(join(parent,'game'),{throwIfNoEntry:false}))return []
  const seen=new Set<string>(), inputs:Input[]=[]
  function regular(file:string, isDir=false) {
    const info=lstatSync(join(parent,file))
    if(info.isSymbolicLink()||!(isDir?info.isDirectory():info.isFile()))
      throw Error('Expected a regular game pack path: '+file)
    const key=file.toLowerCase()
    if(seen.has(key))throw Error('Duplicate pack path: '+file)
    seen.add(key)
    return info
  }
  function add(file:string){
    if(inputs.length>=32)throw Error('At most 32 community packs per campus, including examples')
    if(file.length>180||!/^game\/(?:packs|examples)\/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.json$/.test(file))
      throw Error('Invalid game pack path: '+file)
    if(regular(file).size>256*1024)throw Error('Game pack exceeds 256 KiB: '+file)
    let data
    try{data=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(readFileSync(join(parent,file))))}
    catch(error){throw Error(file+': '+String(error))}
    if(data?.map!=='campus')throw Error('Room for independent worlds is in engine/content/packs: '+file)
    inputs.push({file,data})
  }
  function visit(dir:string){
    regular(dir,true)
    for(const name of readdirSync(join(parent,dir)).sort()){
      const file=dir+'/'+name
      if(file==='game/packs/README.md'){regular(file);continue}
      if(lstatSync(join(parent,file)).isDirectory())visit(file)
      else add(file)
    }
  }
  regular('game',true)
  if(!examples.length&&!lstatSync(join(parent,'game/packs'),{throwIfNoEntry:false}))return []
  visit('game/packs')
  if(examples.length)regular('game/examples',true)
  for(const file of examples){
    if(!/^game\/examples\/[a-zA-Z0-9_-]+\.json$/.test(file))throw Error('Invalid example: '+file)
    add(file)
  }
  return inputs
}
