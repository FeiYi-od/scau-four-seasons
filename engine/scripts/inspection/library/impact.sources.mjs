// SPDX-License-Identifier: MIT
// Only follow an installed drawing whose receipt and model both match the
// catalogue. A filename, material swatch or nearest building is not a join.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {artFiles} from '../../art/inventory.mjs'

const hash=buf=>createHash('sha256').update(buf).digest('hex')
const source=/^(?:src\/(?:campus|districts)|tools\/gamekit|game\/roads|models|engine\/scripts)\/(?:[\w-]+\/)*[\w.-]+\.(?:py|ts|json|ply\.gz)$/
const digest=/^[a-f0-9]{64}$/

export function drawingInputs(root,paths,models){
  const wanted=new Set(paths.filter(p=>source.test(p)))
  const links=[]
  if(!wanted.size)return links
  const files=artFiles(root),present=new Map()
  for(const row of models){
    if(row.kind!=='model')continue
    for(const page of row.detail.sourcePages??[]){
      const file=page.file?.path
      if(page.role!=='drawing'||!/^content\/authoring\/[\w-]+\/[\w-]+\.json\.gz$/.test(file)||
         !digest.test(page.model)||!row.files.some(f=>f.path.startsWith('public/models/')&&f.sha256===page.model))continue
      const path='engine/'+file
      if(!files.regular(path))throw Error('Missing drawing: '+file)
      const bytes=readFileSync(join(root,path))
      if(bytes.length!==page.file.bytes||hash(bytes)!==page.file.sha256)throw Error('Stale drawing: '+file)
      const doc=JSON.parse(gunzipSync(bytes,{maxOutputLength:16*1024*1024}))
      if(doc.schema!==1||doc.id!==page.site||doc.glbSHA256!==page.model)throw Error('Different drawing owner: '+file)
      // Some exporters (e.g. the Zijing approach) store filenames under
      // the explicitly named site directory. Never guess that directory.
      const dir=page.source?.match?.(/(?:^|\s)(src\/districts\/[\w-]+\/[\w-]+)\/?$/)?.[1]
      const found=new Map()
      function use(name,sha256,part){
        if(!name||!digest.test(sha256))return
        const input=dir&&/^[\w.-]+\.py$/.test(name)?dir+'/'+name:name
        if(!wanted.has(input))return
        if(!present.has(input))present.set(input,files.regular(input)?hash(readFileSync(join(root,input))):null)
        const actual=present.get(input),key=input+'@'+sha256
        if(!found.has(key))found.set(key,{id:row.id,path:input,via:actual===sha256?'sha256':'revision',
          sourceHash:sha256,actual,drawing:file,objects:0,faces:0,roles:[],materials:[]})
        if(!part)return
        const r=found.get(key)
        r.objects++
        for(const draw of part.draw??[])if(Number.isSafeInteger(draw.faces))r.faces+=draw.faces
        if(part.role&&!r.roles.includes(part.role))r.roles.push(part.role)
        for(const i of part.materials??[]){
          const m=doc.materials?.[i]
          if(typeof m==='string'&&!r.materials.includes(m))r.materials.push(m)
        }
      }
      for(const [name,sha] of Object.entries(doc.sources??{}))use(name,sha)
      for(const part of doc.objects??[])use(part.source,part.sha256,part)
      links.push(...found.values())
    }
  }
  return links
}
