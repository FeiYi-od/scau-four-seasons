// SPDX-License-Identifier: MIT
// Independent round-trip check for the Blender to glTF packing pass.
// Runtime lookup belongs to the authoring adapter, never the game bundle.
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
type Draw={node:string;instance?:number;firstFace?:number;faces?:number}
type Address={node:string;sha256:string;ordinal?:number;face?:number;sourceId?:string}
type Part={id:string;name:string;role:string;draw:Draw[];host?:string}

export function shopReader(root='content/authoring/shop'){
  const index=JSON.parse(readFileSync(join(root,'index.json'),'utf8'))
  const site=index.sites.find((s:{id:string})=>s.id==='ts-shop-13')
  const zip=readFileSync(join(root,'ts-shop-13.json.gz'))
  assert.equal(zip.length,site.bytes)
  assert.equal(createHash('sha256').update(zip).digest('hex'),site.digest)
  const page=JSON.parse(gunzipSync(zip,{maxOutputLength:16*1024*1024}).toString())
  assert.equal(page.id,site.id)
  assert.equal(page.glbSHA256,site.glbSHA256)
  const draws=new Map<string,{item:Part,draw:Draw}[]>()
  for(const item of page.objects as Part[])for(const draw of item.draw){
    const rows=draws.get(draw.node)??[]
    rows.push({item,draw});draws.set(draw.node,rows)
  }
  return (address:Address)=>{
    if(address.sha256!==site.glbSHA256)return
    const {ordinal,face}=address
    const matches=draws.get(address.node)?.filter(({draw})=>{
      if(draw.instance!==undefined)return ordinal===draw.instance
      return ordinal===undefined&&face!==undefined&&Number.isSafeInteger(face)&&
        face>=draw.firstFace!&&face<draw.firstFace!+draw.faces!
    })
    if(matches?.length!==1)return
    const [{item,draw}]=matches
    if(address.sourceId&&address.sourceId!==item.id)return
    return {sourceId:item.id,name:item.name,host:item.host,role:item.role,draw:{...draw}}
  }
}
