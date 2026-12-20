// SPDX-License-Identifier: MIT
// A generated pack is native JSON. The immutable GLB contains its source
// bindings and exact semantic definition, excluding the self-referential URL.
import {readFileSync} from 'node:fs'
import {envelope} from './lathe'
import {gunzipSync} from 'node:zlib'
import {isDeepStrictEqual} from 'node:util'
import {z} from 'zod'
import {hash,type Input} from './compiler'
import {PackSchema} from './schema'
import {nativePart,partReader} from './parts'
import {euler,vadd,yawQ} from '../kernel/math'
import {checkRig} from './blenderVehicle'

const name=z.string().min(1).max(255).regex(/^[^/\\\x00-\x1f]+$/)
const key=PackSchema.shape.id
const provenance=z.strictObject({
  schema:z.literal(1),blend:name.endsWith('.blend'),collection:name,asset:key,
  definition:PackSchema.omit({models:true}),
  links:z.record(key,z.strictObject({
    role:z.enum(['collection','anchor','zone','fixed','dynamic','seat','vehicle','part','panel']),object:name,
    marker:z.strictObject({kind:z.enum(['hinge','end']),object:name,p:PackSchema.shape.entities.element.shape.p}).optional(),
    pieces:z.array(name),node:name.optional(),host:key.optional()
  }))
})
const n=z.number().int().nonnegative()
const vector=z.array(z.number()).length(3)
const header=z.object({
  asset:z.object({version:z.literal('2.0'),extras:z.object({wushan:provenance})}),
  scene:n,scenes:z.array(z.object({nodes:z.array(n)})),
  nodes:z.array(z.object({
    name:z.string(),mesh:n,translation:vector.optional(),rotation:z.array(z.number()).length(4).optional(),
    scale:vector.optional(),matrix:z.never().optional(),children:z.never().optional()
  })),
  meshes:z.array(z.object({primitives:z.array(z.object({attributes:z.object({POSITION:n})})).min(1)})),
  accessors:z.array(z.object({min:z.array(z.number()).optional(),max:z.array(z.number()).optional()})),
  buffers:z.array(z.object({uri:z.never().optional()})),images:z.array(z.object({uri:z.never().optional()})).optional()
})
function requireLink(value:unknown,code:string,id:string):asserts value{
  if(!value)throw Error('blender.'+code+' · '+id)
}
function decode(zip:Buffer){
  const raw=gunzipSync(zip,{maxOutputLength:256*1024*1024})
  const end=20+raw.readUInt32LE(12)
  requireLink(raw.readUInt32LE()===0x46546c67&&raw.readUInt32LE(4)===2&&raw.readUInt32LE(8)===raw.length&&
    raw.readUInt32LE(16)===0x4e4f534a&&end+8<=raw.length&&raw.readUInt32LE(end+4)===0x004e4942&&
    end+8+raw.readUInt32LE(end)===raw.length,'format','GLB')
  return JSON.parse(raw.toString('utf8',20,end)) as unknown
}
const near=(a:number[],b:number[])=>a.every((x,i)=>Math.abs(x-b[i])<.00002+Math.abs(x)*1e-7)
const pointer=(s:string)=>s.replaceAll('~','~0')
export function blenderSource(file:string,raw:unknown,buffer?:Buffer){
  const pack=PackSchema.parse(raw),assets=Object.entries(pack.models??{})
  requireLink(file==='content/generated/'+pack.id+'.json'&&assets.length===1,'pack',file)
  const [asset,model]=assets[0]
  requireLink(/^models\/ws_[a-f0-9]{24}\.glb\.gz$/.test(model),'path',file)
  const zip=buffer??readFileSync('public/'+model),digest=hash(zip)
  requireLink(model==='models/ws_'+digest.slice(0,24)+'.glb.gz','hash',model)
  const data=decode(zip),meta=header.pick({asset:true}).parse(data).asset.extras.wushan
  requireLink(asset===meta.asset&&isDeepStrictEqual(raw,{...meta.definition,models:{[asset]:model}}),'stale-pack',file)
  const origins:Record<string,string>=Object.create(null)
  const base=meta.blend+'#/collections/'+pointer(meta.collection)
  origins['asset.'+asset]=base
  const expected=new Set<string>()
  function link(id:string,role:string){
    const binding=meta.links[id]
    requireLink(!expected.has(id)&&binding?.role===role,'binding',id)
    requireLink((role==='panel')===!!binding.marker,'marker',id)
    expected.add(id)
    origins[id]=role==='collection'?base:base+'/objects/'+pointer(binding.object)
    return binding
  }
  if(pack.entities.some(e=>e.ride)){
    requireLink(pack.entities.length===1&&!pack.spawn,'vehicle-pack',file)
    const e=pack.entities[0]
    checkRig(data,e,asset,meta.links)
    for(const [id,binding] of Object.entries(meta.links))link(id,binding.role)
    const input:Input={file,data:pack,generated:true,origins}
    partReader(input,()=>Object.entries(meta.links).map(([id,binding])=>({
      ...(id===e.id?nativePart(e):{id,name:binding.object,host:e.id,kind:'visual' as const}),
      render:{source:origins[id],asset,node:binding.node,pieces:binding.pieces}
    })))
    return {input,meta,pack,model,digest,bytes:zip.length}
  }
  const doc=header.parse(data)
  const roots=doc.scenes[doc.scene]?.nodes??[]
  const nodes=new Map(roots.map(i=>[doc.nodes[i]?.name,doc.nodes[i]]))
  requireLink(nodes.size===doc.nodes.length&&roots.length===doc.nodes.length&&roots.every(i=>i<doc.nodes.length),'scene',model)
  for(const e of pack.entities){
    const {id,view,body}=e
    const role=e.slide?'panel':body?.mode??(e.anchor?'anchor':e.zone?'zone':'collection')
    const bound=link(id,role)
    requireLink(role!=='collection'||view?.kind==='model'&&view.asset===asset&&id===pack.id+'.shell','shell',id)
    requireLink(role!=='dynamic'||view?.kind==='node'&&view.asset===asset&&view.node===bound.node&&bound.node,'dynamic',id)
    if(e.slide){
      const motion=e.slide,marker=bound.marker!
      requireLink(view?.kind==='node'&&view.asset===asset&&view.node===bound.node&&bound.node&&
        body?.mode==='kinematic'&&body.shape==='box'&&!body.rotation&&motion.manual&&
        meta.links[motion.gate]?.role==='zone'&&(!motion.pocket||meta.links[motion.pocket]?.role==='zone'),'panel',id)
      if('hinge' in motion){
        const [x,y,z]=motion.hinge.pivot,c=Math.cos(e.yaw??0),s=Math.sin(e.yaw??0)
        requireLink(marker.kind==='hinge'&&!y&&near([marker.p[0],marker.p[2]],
          [e.p[0]+x*c+z*s,e.p[2]-x*s+z*c]),'hinge',id)
      }else requireLink(marker.kind==='end'&&near(marker.p,vadd(e.p,motion.travel)),'end',id)
    }
    for(const s of e.seat?.slots??[]){
      const seat=link(id+'.'+s.id,'seat')
      requireLink(seat.host===id&&!seat.node&&!seat.pieces.length&&!s.source,'seat-host',id+'.'+s.id)
    }
    requireLink(!!bound.node===!!bound.pieces.length,'pieces',id)
    if(!bound.node)continue
    const node=nodes.get(bound.node),q=body?.rotation?euler(body.rotation):yawQ(e.yaw??0)
    const rotation=node?.rotation??[0,0,0,1]
    requireLink(node&&doc.meshes[node.mesh]&&bound.node==='ws_'+hash(id).slice(0,20),'node',id)
    requireLink(near(node.translation??[0,0,0],e.p)&&near(node.scale??[1,1,1],[1,1,1])&&
      (near(rotation,q)||near(rotation,q.map(v=>-v))),'transform',id)
    // Recheck the actual exported local extents, independent of Blender's
    // display proxy. Animated nodes are driven in this exact rigid frame.
    if(body){
      const size=envelope(body)
      for(const {attributes} of doc.meshes[node.mesh].primitives){
        const range=doc.accessors[attributes.POSITION]
        for(const v of [range?.min,range?.max])
          requireLink(v?.length===3&&v.every((x,i)=>Math.abs(x)<=size[i]/2+.0251),'bounds',id)
      }
    }
    nodes.delete(bound.node)
  }
  requireLink(!nodes.size&&expected.size===Object.keys(meta.links).length&&expected.has(pack.id+'.shell'),'unbound',model)
  const input:Input={file,data:pack,generated:true,origins}
  partReader(input,()=>pack.entities.map(e=>{
    const part=nativePart(e),link=meta.links[e.id]
    if(link.node)part.render={source:origins[e.id],asset,node:link.node,pieces:link.pieces}
    if(link.marker)part.render!.marker=link.marker
    return part
  }))
  return {input,meta,pack,model,digest,bytes:zip.length}
}
