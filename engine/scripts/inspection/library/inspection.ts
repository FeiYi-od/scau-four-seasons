// SPDX-License-Identifier: MIT
// Emit only authored source relationships and mounts needed by rigidity.py.
// Catalog verifies the signed model and component pages before this join.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {Euler,Matrix4} from 'three'
import {compile,hash} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {ensure} from '../../../src/authoring/contract'
import {digest} from '../../../src/authoring/storage'
import {catalog} from './catalog'

const folders:Record<string,string>={
  'taishan-dorm-09':'dorm9','taishan-eastlab':'blender','taishan-eastlab-roof':'roof',
  'taishan-eastlab-signs':'signs','ts-shop-13':'shop','ts-shop-13-sign':'banner'
}
type Source={id:string;parent?:string;name:string;collection?:string;role:string;mesh?:string}
const [root,...keys]=process.argv.slice(2)
ensure(root&&keys.length>0,'inspection.ts ROOT ASSET...')
process.chdir(resolve(root))
const d=compile(loadSources('campus'),'campus')
const assets=[]
for(const key of keys){
  const c=catalog(d,'.',key),entry=c.assets.get(key)
  ensure(entry,'inspection-no-asset',{key})
  const names=new Map<string,string[]>(),parts=new Map<string,Source>()
  for(const [site,revision]of Object.entries(entry.pages)){
    const dir=folders[site]
    ensure(dir,'inspection-unregistered-page',{site})
    const folder='content/authoring/'+dir+'/'
    const index=JSON.parse(readFileSync(folder+'index.json','utf8'))
    const record=index.sites.find((o:{id:string})=>o.id===site)
    const raw=readFileSync(folder+site+'.json.gz')
    ensure(digest(record)===revision&&hash(raw)===record.digest,'inspection-stale-source')
    const {objects}:{objects:Source[]}=JSON.parse(gunzipSync(raw,{maxOutputLength:16777216}).toString())
    for(const o of objects){
      parts.set(o.id,o)
      const ids=names.get(o.name)??[]
      ids.push(o.id)
      names.set(o.name,ids)
    }
  }
  ensure(entry.hosts.length===1,'inspection-single-host-required')
  const host=d.entities.find(e=>entry.hosts.includes(e.id))!
  const rotation=host.body?.rotation
  const matrix=new Matrix4().makeRotationFromEuler(rotation?new Euler(...rotation):new Euler(0,host.yaw??0,0)).setPosition(...host.p)
  const entities=d.entities.filter(e=>d.index[e.id]?.pack===entry.owner.pack&&(e.body||e.anchor||e.seat)).map(e=>({
    id:e.id,name:e.name,p:e.p,yaw:e.yaw??0,body:e.body,anchor:e.anchor,seat:e.seat,source:d.index[e.id]
  }))
  const objects=[]
  for(const placement of c.instances.values()){
    const {sources,node,nodeIndex,ordinal,mesh,matrix}=placement
    ensure(sources.length>0,'inspection-unknown-node',{key,node})
    for(const origin of sources){
      const part=parts.get(origin.id)
      ensure(part,'inspection-no-source',{key,node,id:origin.id})
      const parents=part.parent?names.get(part.parent):undefined
      objects.push({id:origin.id,name:part.name,range:origin.draw,packet:origin.packet,first:origin.first,
        triangles:origin.triangles,role:part.role,collection:part.collection,meshName:part.mesh,parent:part.parent,
        parentId:parents?.length===1?parents[0]:undefined,sourceDigest:origin.sha256,site:origin.site,
        slots:digest(origin.materials??[]),node,nodeIndex,ordinal,mesh,matrix})
    }
  }
  assets.push({id:key,model:entry.model,owner:entry.owner,pages:entry.pages,host:host.id,matrix:matrix.toArray(),entities,objects})
}
console.log(JSON.stringify({schema:1,version:d.version,assets}))
