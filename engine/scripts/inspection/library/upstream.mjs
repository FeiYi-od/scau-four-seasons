// SPDX-License-Identifier: MIT
// A separate authoring snapshot. No model generation or imports from a district.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,realpathSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {assetId,artFiles} from '../../art/inventory.mjs'

const base='src/districts'
// The bridge recipe records a baseline and the current component hashes.
// Read only these three extra tracked files. None of them are executed.
const bridgeInputs=new Set(['tools/gamekit/huashan_bridge.py','tools/gamekit/huashan_landmarks.py',
  'engine/scripts/inspection/hs40/bridge.py'])
const coverNames={
  'history/jiaosan':'west-v16.jpg','huashan/dorm_12_13':'six-after.jpg','huashan/precinct':'track.jpg',
  'yanshan/hospital':'west.jpg','yanshan/tianhe_archives':'front.jpg'
}
const hash=body=>createHash('sha256').update(body).digest('hex')
const packedBuilding=/^src\/districts\/[\w-]+\/buildings\/[A-Z]{2}-\d{3}\.glb\.xz$/
function glbReceipt(bytes){
  const script=fileURLToPath(new URL('./glb_digest.py',import.meta.url))
  const python=process.platform==='win32'?'python':'python3'
  return JSON.parse(execFileSync(python,['-IB',script],{input:bytes,timeout:15000,maxBuffer:8192}))
}
const text=s=>typeof s==='string'?s.trim().slice(0,180):''
const cmp=(a,b)=>a<b?-1:a>b?1:0

// Blender writes the full path of the original .blend as a JPEG comment.
// Omit only that stamp from preview derivatives. Keep authored credits, colour
// profiles, original file digests and the entire compressed scan unchanged.
export function previewJPEG(input){
  if(input[0]!==0xff||input[1]!==0xd8)throw Error('Expected a JPEG cover')
  const parts=[]
  let p=2,start=0
  while(p<input.length){
    const marker=p
    if(input[p++]!==0xff)break
    while(input[p]===0xff)p++
    const tag=input[p++]
    if(tag===0xda||tag===0xd9){
      if(!parts.length)return input
      return Buffer.concat([...parts,input.subarray(start)])
    }
    if(tag===1||tag>=0xd0&&tag<=0xd7)continue
    if(!tag||p+2>input.length)break
    const n=input.readUInt16BE(p)
    if(n<2||p+n>input.length)break
    if(tag===0xfe&&input.subarray(p+2,Math.min(p+n,p+15)).toString('ascii')==='Blender:File:'){
      parts.push(input.subarray(start,marker))
      start=p+n
    }
    p+=n
  }
  throw Error('Malformed JPEG cover header')
}

// Only tracked paths from the explicitly selected checkout. The recorded SHA-256
// is for the working copy so that a local change cannot inherit an old match.
export function districtSources(checkout,catalogue){
  const root=realpathSync(checkout)
  const git=(...args)=>execFileSync('git',['-c','core.fsmonitor=false','-C',root,...args],
    {encoding:'utf8',maxBuffer:16*1024*1024})
  if(realpathSync(git('rev-parse','--show-toplevel').trim())!==root)throw Error('Expected the community Git root')
  const paths=git('ls-files','-z','--stage','--',base+'/','tools/','game/','engine/scripts/inspection/hs40/bridge.py').split('\0').filter(Boolean).map(entry=>{
    const [meta,...name]=entry.split('\t')
    if(!meta.endsWith(' 0'))throw Error('Resolve unmerged district files first')
    return /^100(?:644|755) /.test(meta)?name.join('\t'):''
  })
  return indexDistricts(root,paths,catalogue)
}

export function indexDistricts(root,tracked,catalogue){
  const guard=artFiles(root)
  const inputs=[...new Set(tracked)].filter(p=>p.startsWith(base+'/')&&!/[\x00-\x1f\\]/.test(p)
    &&(/\.(?:md|txt|py|json(?:\.gz)?|jpg|jpeg|png|webp|html|c?js|ps1|glb|blend)$/i.test(p)||packedBuilding.test(p))
    &&guard.regular(p)).sort(cmp)
  const read=p=>readFileSync(join(root,p))
  if(!inputs.includes(base+'/regions.json'))throw Error('Missing tracked src/districts/regions.json')
  const regions=JSON.parse(read(base+'/regions.json'))
  const zones=new Map(regions.map(r=>[r.id,text(r.name)]))
  const groups=new Map(),images={},digests=new Map(),byPath=new Map()
  for(const path of inputs){
    const parts=path.slice(base.length+1).split('/')
    const [zone]=parts
    const dir=parts.length===1?'':parts.slice(0,zones.has(zone)&&parts.length>2?2:1).join('/')
    if(!groups.has(dir))groups.set(dir,{dir,files:[],sites:[],matches:[]})
    const group=groups.get(dir)
    const bytes=read(path),sha256=hash(bytes)
    const file={path,id:assetId(path),bytes:bytes.length,sha256}
    if(packedBuilding.test(path))file.unpacked=glbReceipt(bytes)
    group.files.push(file)
    byPath.set(path,{group,file})
    if(!digests.has(sha256))digests.set(sha256,[])
    digests.get(sha256).push({group,path})
    if(parts.length===2&&zones.has(zone)&&path.endsWith('.json')){
      const sites=JSON.parse(bytes).sites
      if(Array.isArray(sites))for(const s of sites){
        if(text(s?.id)&&text(s.name))group.sites.push({id:s.id,name:text(s.name),path})
      }
    }
    if(path===base+'/'+dir+'/README.md')group.heading=text(bytes.toString().match(/^#\s+(.+)$/m)?.[1])
    if(coverNames[dir]&&path===base+'/'+dir+'/'+coverNames[dir]&&bytes[0]===255&&bytes[1]===216){
      group.cover=path
      const cover=previewJPEG(bytes)
      if(cover!==bytes)file.preview={bytes:cover.length,sha256:hash(cover),omitted:'Blender:File'}
      images[path]='data:image/jpeg;base64,'+cover.toString('base64')
    }
  }
  // A site ID relates records but cannot establish which revision is deployed.
  // Never infer identity from a Chinese label, proximity, or a matching basename.
  // A Blender generator, its exported meshes and the assembled GLB have
  // different digests. Only join an explicit chain of tracked inputs.
  const trackedSet=new Set(tracked),external=new Map()
  function inputHash(path){
    if(byPath.has(path))return byPath.get(path).file.sha256
    if(!trackedSet.has(path)||(!bridgeInputs.has(path)&&!/^((tools\/[^/]+\/export_[\w-]+\.py)|(game\/(?:[\w-]+\/)+[\w-]+\.ply\.gz))$/.test(path))
       ||!guard.regular(path))return
    if(!external.has(path))external.set(path,hash(read(path)))
    return external.get(path)
  }
  const exportMatch=(row,page,attach)=>{
    const recipe=page.projectExport
    if(!recipe)return
    const {entry,modules,exporter,parts,revision,baseRevision}=recipe
    if((revision===undefined)===(baseRevision===undefined))return
    const record=revision===undefined?{baseRevision}:{revision}
    const drawing=byPath.get(entry?.path)
    if(!drawing||!Array.isArray(modules)||!Array.isArray(parts)||!parts.length||
       !/^[a-f0-9]{40}$/.test(revision??baseRevision)||!row.files?.some(f=>f.path.startsWith('public/models/')&&f.sha256===page.model))return
    const inputs=[entry,...modules,exporter,...parts]
    if(!inputs.every(f=>typeof f?.path==='string'&&/^[a-f0-9]{64}$/.test(f.sha256)))return
    const changed=inputs.filter(f=>inputHash(f.path)!==f.sha256).map(f=>f.path)
    attach(drawing.group,entry.path,changed.length?'revision':'export',{
      sourceHash:entry.sha256,...record,parts:parts.map(f=>f.path),...(changed.length?{changed}:{})
    })
  }
  // Keep the tracked file hash intact. Some drawings sign an unwrapped GLB
  // or a complete ordered input set, never the compressed file or entry alone.
  function directLink({file,group},row,page,attach){
    const path=file.path
    const name=path.slice(path.lastIndexOf('/')+1)
    const dir=path.slice(0,-name.length)
    const manifest=dir+'assembly-inputs.json'
    const record=byPath.has(manifest)?JSON.parse(read(manifest)):null
    let digest=file.sha256,proof
    if(file.unpacked){
      digest=file.unpacked.sha256
      proof={basis:'glb'}
    }else if(record?.entry===name){
      const files=record.ordered
      if(record.schema!==1||!Array.isArray(files)||!files.includes(name)||files.length!==new Set(files).size||
          !files.every(f=>typeof f==='string'&&/^[\w-]+\.(?:py|json(?:\.gz)?)$/.test(f)))
        throw Error('Invalid assembly inputs '+manifest)
      const inputs=files.map(f=>dir+f)
      const missing=inputs.filter(p=>!byPath.has(p))
      proof={basis:'ordered',inputs,manifest,...(missing.length?{changed:missing}:{})}
      digest=missing.length?null:hash(JSON.stringify(files.map(f=>[f,byPath.get(dir+f).file.sha256])))
    }
    const installed=!proof||row.files?.some(f=>f.path.startsWith('public/models/')&&f.sha256===page.model)
    attach(group,path,installed&&digest===page.sha256?'sha256':'revision',proof)
  }
  const bound=new Map()
  const rank={site:0,revision:1,export:2,sha256:3}
  for(const row of catalogue.rows){
    for(const page of row.detail.sourcePages||[]){
      const candidates=digests.get(page.sha256)||[]
      const declared=text(page.source).split(' / ')[0]
      const direct=byPath.get(declared)
      const match=candidates.length===1?candidates[0]:null
      const attach=(group,path,via,extra)=>{
        const tag=JSON.stringify([group.dir,row.id,page.site])
        const prior=bound.get(tag)
        if(prior&&rank[prior.via]>=rank[via])return
        const record={id:row.id,site:page.site,path,via}
        if(via!=='site')record.sourceHash=page.sha256
        if(extra)Object.assign(record,extra)
        if(prior)group.matches.splice(group.matches.indexOf(prior),1)
        bound.set(tag,record)
        group.matches.push(record)
      }
      exportMatch(row,page,attach)
      if(direct&&page.sha256)directLink(direct,row,page,attach)
      else if(match&&!declared.startsWith(base+'/'))attach(match.group,match.path,'sha256')
      for(const group of groups.values()){
        const source=group.sites.find(s=>s.id===page.site)
        if(source)attach(group,source.path,'site')
      }
    }
  }
  const projects=Array.from(groups.values(),g=>{
    const {dir,heading,cover,sites,files,matches}=g
    const directory=dir?base+'/'+dir:base
    const parent=dir.split('/')[0]
    const role=!dir?'shared':zones.has(dir)?'district':zones.has(parent)?'module':'assembly'
    const name=zones.get(dir)||(dir==='taishan/shop_super62'?'泰山 13 栋西端校园超市 · 货架与收银':heading)
      ||dir||'全校分区与装配工具'
    return {id:'project.'+(dir||'root').replaceAll('/','.'),directory,name,role,cover,sites,files,matches}
  })
  if(new Set(projects.map(p=>p.id)).size!==projects.length)throw Error('Project ID collision')
  const reasons=projects.flatMap(p=>p.matches.map(r=>r.via))
  const counts={districts:projects.filter(p=>p.role==='district').length,projects:projects.length,
    files:inputs.length,previews:Object.keys(images).length,
    byEvidence:Object.fromEntries(Object.keys(rank).map(key=>[key,reasons.filter(k=>k===key).length]))}
  const register={schema:1,version:catalogue.version,root:base,counts,
    fingerprint:hash(JSON.stringify(projects)),projects}
  return {register,images}
}
