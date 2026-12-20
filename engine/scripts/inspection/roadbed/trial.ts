// SPDX-License-Identifier: MIT
// Compile against the current assets in a disposable overlay. Never mount
// two roadbeds, even when rebuilding from a previously integrated archive.
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {compile,hash} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {FileRef} from '../../../src/content/surface'

export function baseline(){
  const atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
  atlas.layers=(atlas.layers??[]).filter((r:FileRef)=>r.path!=='campus/roadbed.bin.gz')
  return atlas
}
export function trial(folder:string,install=false){
  const tmp=mkdtempSync(join(folder,'trial-'))
  try{
    for(const dir of ['content/campus','public/campus']){
      mkdirSync(join(tmp,dir),{recursive:true})
      for(const name of readdirSync(dir))if(name!=='atlas.json'&&name!=='roadbed.bin.gz')
        symlinkSync(resolve(dir,name),join(tmp,dir,name))
    }
    symlinkSync(resolve('public/models'),join(tmp,'public/models'))
    const atlas=baseline()
    if(install){
      const ref=JSON.parse(readFileSync(join(folder,'ref.json'),'utf8'))
      const pack=join(folder,'roadbed.bin.gz')
      assert.equal(ref.path,'campus/roadbed.bin.gz')
      assert.equal(ref.sha256,hash(readFileSync(pack)))
      symlinkSync(pack,join(tmp,'public',ref.path))
      atlas.layers.push(ref)
    }
    writeFileSync(join(tmp,'content/campus/atlas.json'),JSON.stringify(atlas))
    return compile(loadSources('campus'),'campus',{root:tmp})
  }finally{rmSync(tmp,{recursive:true,force:true})}
}
