// SPDX-License-Identifier: MIT
// A changed placement may retire faces or move contact without changing a
// single GLB byte. Inspect the named assembly layers at both revisions.
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {isDeepStrictEqual as equal} from 'node:util'
import {artFiles} from '../../art/inventory.mjs'

const ledger='engine/content/campus/atlas.json',roads='engine/src/view/roadSurfaces.json'
const joints='engine/src/view/grounds/huijingJoints.json',gate='engine/src/view/gateApron.json'
export const projectionPath=p=>p===roads||p===joints||p===gate
const binary=/^engine\/public\/campus\/[a-zA-Z0-9_-]+\.bin\.gz$/
const max=96*1024*1024
export function header(bytes){
  if(!bytes)return {}
  const data=gunzipSync(bytes,{maxOutputLength:max})
  const end=4+data.readUInt32LE()
  if(end>data.length)throw Error('Truncated terrain layer')
  return JSON.parse(data.subarray(4,end))
}
function table(rows,id){
  const entries=new Map()
  for(const v of rows??[]){
    const k=id(v)
    if(entries.has(k))throw Error('Duplicated map address '+k)
    entries.set(k,v)
  }
  return entries
}
function pairs(a,b,id,visit){
  const prior=table(a,id),latest=table(b,id)
  for(const k of new Set([...prior.keys(),...latest.keys()])){
    const x=prior.get(k),y=latest.get(k)
    if(!equal(x,y))visit(k,x,y)
  }
}

export function compareLayer(path,a,b){
  const modelChanges=new Map(),surfaces=[]
  function owner(asset,field){
    if(!modelChanges.has(asset))modelChanges.set(asset,new Set())
    modelChanges.get(asset).add(field)
  }
  pairs(a.placements,b.placements,r=>r.site,(_,x,y)=>{
    for(const v of [x,y])if(v)owner(v.asset,'placement')
  })
  for(const id of new Set([...Object.keys(a.regions??{}),...Object.keys(b.regions??{})])){
    if(!equal(a.regions?.[id],b.regions?.[id]))owner(id,'region')
  }
  for(const id of new Set([...Object.keys(a.models??{}),...Object.keys(b.models??{})])){
    if(a.models?.[id]!==b.models?.[id])owner(id,'model')
  }
  const chunks=[],contact=[]
  pairs(a.fit?.display,b.fit?.display,v=>v.page+'/'+v.chunk,(_,x,y)=>{
    const {page,chunk}=y??x
    const vertices=[]
    pairs(x?.move,y?.move,v=>v[0],k=>vertices.push(Math.floor(k/3)))
    const other=p=>Object.fromEntries(Object.entries(p??{}).filter(([k])=>k!=='move'))
    chunks.push({page,chunk,vertices,whole:!equal(other(x),other(y))})
  })
  pairs(a.fit?.contact,b.fit?.contact,v=>v.page,k=>contact.push(k))
  if(chunks.length||contact.length)surfaces.push({id:'sitefit',path,chunks,contact})
  return {models:[...modelChanges].map(([asset,s])=>({path,asset,fields:[...s],
    previous:a.regions?.[asset],current:b.regions?.[asset]})),surfaces}
}

export function compareRoads(a,b,path=roads){
  const surfaces=[],rebound=[]
  pairs(a.parcels,b.parcels,v=>v.id,(id,x,y)=>{
    if(equal(x?.chunks,y?.chunks)&&x?.geometry===y?.geometry&&x?.way===y?.way){
      rebound.push(id)
      return
    }
    const chunks=[]
    for(const parcel of [x,y])for(const c of parcel?.chunks??[]){
      const vertices=new Set((c.ties??[]).map(r=>Math.floor(r[0]/3)))
      const extra=[]
      for(const row of c.panels??[]){
        for(let k=0;k<3;k++)vertices.add(row[0]*3+k)
        for(let k=14;k<row.length;k+=3)extra.push([row[k],row[k+2]])
      }
      for(const [face] of c.marks??[])for(let k=0;k<3;k++)vertices.add(face*3+k)
      for(const [start,n] of c.covers??[])for(let k=start*3;k<(start+n)*3;k++)vertices.add(k)
      chunks.push({page:c.page,chunk:c.chunk,frame:c.frame,vertices:[...vertices],extra,side:parcel===x?'previous':'current'})
    }
    surfaces.push({id,path,way:(y??x).way,chunks})
  })
  return {surfaces,rebound}
}

export function resolveCorners(surface,lookup,margin=8){
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  function add(x,z){
    left=Math.min(left,x);right=Math.max(right,x)
    top=Math.min(top,z);bottom=Math.max(bottom,z)
  }
  let touched=0
  for(const {page,chunk,frame,vertices,extra,whole} of surface.chunks){
    const {position,part}=lookup(page,chunk)
    if(frame&&!frame.every((v,i)=>v===part[i]))throw Error('Different fragment frame')
    const [n,x,,z,q]=part
    for(const v of whole?Array.from({length:n*3},(_,j)=>j):vertices){
      if(!Number.isInteger(v)||v<0||v>=n*3)throw Error('Invalid source corner')
      add(x+position[v*3]*q,z+position[v*3+2]*q)
      touched++
    }
    for(const [u,v] of extra??[])add(x+u*q,z+v*q)
  }
  if(!Number.isFinite(left))return null
  return {vertices:touched,box:[Math.floor(left-margin),Math.floor(top-margin),Math.ceil(right+margin),Math.ceil(bottom+margin)]}
}

export function revisionFiles(root,revision){
  if(revision&&!/^[0-9a-f]{40,64}$/.test(revision))throw Error('Use a resolved Git revision')
  const source=artFiles(root)
  const git=(...args)=>execFileSync('git',['-c','core.fsmonitor=false','-C',root,...args],{maxBuffer:max})
  const tracked=revision?new Set(git('ls-tree','-r','--name-only','-z',revision,'--',
    'engine/public/campus/',ledger,roads,joints,gate,'engine/content/authoring/roads/',
    'src/campus/terrain74/inputs/geo/base.json','game/roads/','engine/src/content/landscape-kit.json'
  ).toString().split('\0')):new Set()
  const prior=p=>tracked.has(p)?git('cat-file','blob',revision+':'+p):null
  const latest=p=>source.regular(p)?readFileSync(join(root,p)):null
  return {prior,latest,revision}
}
const json=b=>b?JSON.parse(b):{}
function parcels(path,data){
  if(path===gate)return {parcels:data?[{...json(data),id:'gate'}]:[]}
  return path===joints?{parcels:data?json(data):[]}:json(data)
}

export function assembly(root,revision,paths,lookup,files=revisionFiles(root,revision)){
  const {prior,latest}=files
  const current=json(latest(ledger)),old=revision?json(prior(ledger)):current
  const eligible=new Set([...(old.layers??[]),...(current.layers??[])].map(r=>'engine/public/'+r.path))
  const models=[],surfaces=[],rebound=[]
  for(const path of paths){
    if(revision&&binary.test(path)&&eligible.has(path)){
      const delta=compareLayer(path,header(prior(path)),header(latest(path)))
      models.push(...delta.models)
      surfaces.push(...delta.surfaces)
    }else if(projectionPath(path)){
      const delta=compareRoads(parcels(path,prior(path)),parcels(path,latest(path)),path)
      surfaces.push(...delta.surfaces)
      rebound.push(...delta.rebound)
    }
  }
  const matched=!!old.geometry&&old.geometry.sha256===current.geometry?.sha256&&old.source===current.source
  return {models,rebound,geometryMatched:matched,surfaces:surfaces.map(s=>{
    const sides={}
    if(matched&&lookup&&projectionPath(s.path)){
      for(const side of ['previous','current']){
        const chunks=s.chunks.filter(c=>c.side===side)
        sides[side]=resolveCorners({chunks},lookup,0)?.box??null
      }
    }
    const bounds=matched&&lookup?resolveCorners(s,lookup):null
    return {id:s.id,path:s.path,way:s.way,contact:s.contact,...bounds,...sides,
      chunks:s.chunks.map(({page,chunk})=>({page,chunk}))}
  })}
}
