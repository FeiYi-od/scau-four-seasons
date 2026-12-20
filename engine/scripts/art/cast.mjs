// SPDX-License-Identifier: MIT
// Produce stable appearance IDs from the identity/garment geometry. A new
// texture profile, a renamed label and a moved asset all keep the same save.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {gunzipSync,gzipSync} from 'node:zlib'
import {unpack} from './texture-profile.mjs'
import {inspectPieces} from './inspect-pieces.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url))
const unique=()=>{const seen=new Set();return value=>{assert(!seen.has(value),'Duplicate cast reference '+value);seen.add(value)}}
const digest=parts=>createHash('sha256').update(parts.join('\n')).digest('hex')
const sha=x=>assert(typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),'Invalid material digest')
const label=x=>assert(typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=40,'Invalid display label')
const color=x=>assert(typeof x==='string'&&/^#[a-fA-F0-9]{6}$/.test(x),'Invalid swatch')
const slug=x=>assert(typeof x==='string'&&/^[a-z][a-z0-9_-]{0,47}$/.test(x),'Invalid cast id')
const slots=['head','hand.L','hand.R','lower']
export const modelPath=id=>'models/wear-'+id+'.glb.gz'

export function compileCast(catalog,resolve){
  assert.equal(catalog.schema,1)
  assert(Array.isArray(catalog.characters)&&catalog.characters.length<=128)
  const key=unique(),outfit=unique(),identity=unique()
  return catalog.characters.map(row=>{
    const {id,name,location,style,outer}=row
    slug(id);label(name);label(location);label(style);color(row.color)
    assert(Array.isArray(outer)&&outer.length<=64)
    function file(asset,part){
      slug(asset);key(asset)
      const {bytes,path}=resolve(asset)
      const file=unpack(bytes),{doc}=file
      const m=doc.asset.extras.wushan
      assert(m.fit==='campus-a1'&&m.part===part&&m.actor===id,'Wrong binding '+asset)
      assert(m.seamEdges===m.matchedEdges&&m.seamEdges>0&&Number.isSafeInteger(m.seamEdges))
      assert(m.height>.3&&m.height<=4&&Number.isFinite(m.height))
      assert.equal(m.outfit,part==='outer'?asset:id+'-home')
      sha(m.master)
      for(const k of [...slots,'outer'])sha(m.identity[k])
      const meshes=doc.nodes.filter(n=>n.mesh!==undefined)
      assert.deepEqual(meshes.map(n=>n.name).sort(),(part==='outer'?['outer']:[...slots,'outer']).sort())
      assert(meshes.every(n=>doc.skins[n.skin]&&doc.meshes[n.mesh].primitives.length===1))
      const assetId=digest(['wushan.appearance.v1',id,m.master,...slots.map(k=>m.identity[k]),m.identity.outer])
      outfit(assetId)
      const {edge,skeleton}=inspectPieces(file)
      return {m,path,asset:assetId,edge,skeleton}
    }
    const body=file(id,'body'),base=body.m
    identity(base.identity.head)
    const clothes=[{id:base.outfit,name:style,color:row.color,asset:body.asset}]
    for(const o of outer){
      color(o.color);label(o.name)
      const jacket=file(o.id,'outer'),p=jacket.m
      assert(jacket.edge===body.edge&&jacket.skeleton===body.skeleton&&
        p.master===base.master&&p.height===base.height&&p.seamEdges===base.seamEdges&&
        slots.every(k=>base.identity[k]===p.identity[k]),'Incompatible clothing '+o.id)
      clothes.push({id:o.id,name:o.name,color:o.color,path:jacket.path,asset:jacket.asset})
    }
    return {id,name,location,body:body.path,head:base.identity.head,master:base.master,height:base.height,clothes}
  })
}

export function shipCast(media){
  function icon(name){
    const b=readFileSync(join(root,'art/portraits',name+'.jpg'))
    assert(b.length<=32768&&b.readUInt16BE(0)===0xffd8)
    return 'data:image/jpeg;base64,'+b.toString('base64')
  }
  const spec=JSON.parse(readFileSync(join(root,'art/catalog.json'),'utf8'))
  return compileCast(spec,id=>{
    const path=modelPath(id)
    const bytes=gunzipSync(readFileSync(join(root,'public',path)),{maxOutputLength:64*1024**2})
    return {bytes,path:media(path)}
  }).map(row=>({...row,thumb:icon(row.id),clothes:row.clothes.map(o=>({...o,thumb:icon(o.id)}))}))
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const source=process.argv[2]
  if(!source)throw Error('Provide a directory of calibrated GLB pieces')
  const catalog=JSON.parse(readFileSync(join(root,'art/catalog.json'),'utf8'))
  const changes=[]
  const directory=compileCast(catalog,id=>{
    const bytes=readFileSync(join(source,id+'.glb')),path=modelPath(id)
    const dest=join(root,'public',path),output=gzipSync(bytes,{level:9})
    if(!existsSync(dest))changes.push({dest,output})
    else assert(gunzipSync(readFileSync(dest)).equals(bytes),'Previous export differs, keep it separately before updating '+id)
    return {path,bytes}
  })
  for(const {dest,output} of changes){
    mkdirSync(join(root,'public/models'),{recursive:true})
    writeFileSync(dest,output,{flag:'wx'})
  }
  console.log(directory.map(x=>[x.id,x.clothes.map(y=>y.id),x.head.slice(0,12)]))
}
