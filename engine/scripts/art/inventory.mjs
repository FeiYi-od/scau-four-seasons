// SPDX-License-Identifier: MIT
import {createHash} from 'node:crypto'
import {createReadStream,lstatSync,readdirSync,readFileSync} from 'node:fs'
import {isAbsolute,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'

const image=/\.(?:webp|png|jpe?g|avif|ktx2|svg)(?:\.gz)?$/i
const sound=/\.(?:wav|ogg|mp3|m4a|flac)$/i
const excluded=/(^\.|(?:^|[._-])(?:local|credentials?|secrets?|private|tokens?|api[._-]?keys?|auth|passwords?|drafts?|incoming|unreviewed|quarantine)(?:[._-]|$))/i

// Match manifest media paths only to discovered regular files. Never open
// a media URL or traverse a symlink supplied by a content pack.
function sources(root){
  const at=file=>join(root,file)
  function entry(file){
    let path=root
    const parts=file.split('/')
    for(const [i,part] of parts.entries()){
      if(excluded.test(part))return
      path=join(path,part)
      const stat=lstatSync(path,{throwIfNoEntry:false})
      if(!stat||stat.isSymbolicLink())return
      if(i===parts.length-1)return stat
      if(!stat.isDirectory())return
    }
  }
  const regular=file=>entry(file)?.isFile()
  const files=(dir,deep=false)=>{
    if(!entry(dir)?.isDirectory())return []
    return readdirSync(at(dir),{withFileTypes:true}).flatMap(entry=>{
      if(excluded.test(entry.name))return []
      const path=dir+'/'+entry.name
      return entry.isFile()?[path]:deep&&entry.isDirectory()?files(path,true):[]
    }).sort()
  }
  const text=file=>regular(file)?readFileSync(at(file),'utf8'):''
  const json=file=>regular(file)?JSON.parse(readFileSync(at(file),'utf8')):{}
  return {regular,files,text,json}
}

function catalog({files,text,json,regular}){
  const index=new Map()
  function bind(file,kind,source,data={}){
    if(!index.has(file))index.set(file,{kind,refs:[]})
    const fields=Object.fromEntries(Object.entries(data).filter(([,value])=>value!==undefined))
    index.get(file).refs.push({source,...fields})
  }
  for(const source of ['content/campus/street.pack.json',...files('content/packs').filter(f=>f.endsWith('.json'))]){
    const {models,id:pack,map}=json(source)
    for(const [key,path] of Object.entries(models??{}))
      bind('public/'+path,'model',source,{pack,map,key})
  }
  const venue='content/venues/arena.json'
  if(json(venue).asset?.file==='arena.glb')
    bind('public/models/arena.glb.gz','model',venue,{pack:'arena',map:'campus',key:'arena'})
  for(const group of ['parking','coach-parked','street-parked']){
    const source='content/vehicles/'+group+'.json'
    const list=json(source)
    const units=[...(list.vehicles??[]),...(list.cars??[]),...(list.units??[])]
    for(const key of [...new Set(units.map(u=>u.asset))].sort()){
      if(typeof key!=='string'||!/^[a-z][a-z0-9-]*$/.test(key))continue
      const metadata='content/vehicles/'+key+'.json'
      const {name,copyright,modelId}=json(metadata)
      if(modelId===key)bind('public/models/'+key+'.glb.gz','vehicle',source,{pack:'fleet',map:'campus',key,metadata,name,copyright})
    }
  }
  const build='scripts/build.mjs'
  if(text(build).includes('models/player.bin.gz'))bind('public/models/player.bin.gz','character',build,{key:'player'})

  const cast='art/catalog.json'
  for(const row of json(cast).characters??[]){
    for(const item of [row,...row.outer])bind('public/models/wear-'+item.id+'.glb.gz','character',cast,
      {pack:'campus.people',map:'campus',key:item.id,name:item.name,character:row.id,
        part:item===row?'body':'outer',metadata:regular('art/edits/'+item.id+'.json')?
          'art/edits/'+item.id+'.json':'art/'+(item===row?'cast/':'wardrobe/')+item.id+'/asset.json'})
  }
  const atlas='content/campus/atlas.json',a=json(atlas)
  function layer(ref,pointer,kind='map'){
    if(!ref?.path)return
    // Same 8 MiB transport volumes as src/content/compileAtlas.ts.
    const count=ref.path.endsWith('.wsp')?Math.ceil(ref.bytes/(8*1024*1024)):1
    if(!Number.isSafeInteger(count)||count<1||count>20)throw Error('Invalid atlas volume count at '+pointer)
    for(let i=0;i<count;i++){
      const file=count===1?ref.path:ref.path.slice(0,-4)+'.'+String(i).padStart(3,'0')+'.wsp'
      bind('public/'+file,kind,atlas,{pack:'campus.world',map:'campus',pointer,...(count>1&&{volume:i})})
    }
  }
  for(const key of ['contact','cover','navigation','finishes'])layer(a[key],'/'+key)
  if(a.geometry?.storage){
    for(const key of ['base','revision'])layer(a.geometry.storage[key],'/geometry/storage/'+key)
  }else layer(a.geometry,'/geometry')
  a.layers?.forEach((l,i)=>layer(l,'/layers/'+i))
  a.textures?.forEach((l,i)=>layer(l,'/textures/'+i,'texture'))

  const clips='content/audio/index.json'
  json(clips).clips?.forEach(({id,bank,group},i)=>
    bind('content/audio/'+id+'.wav','audio',clips,{key:id,bank,group,pointer:'/clips/'+i}))
  const arrival='scripts/arrival.mjs'
  const plates=text(arrival).match(/\bconst\s+plates\s*=\s*\[([^\]]*)\]/)?.[1]??''
  for(const [,key] of plates.matchAll(/['"]([\w-]+)['"]/g))
    bind('src/app/arrival/'+key+'.webp','arrival',arrival,{key})
  return index
}

function report(assets,notices){
  const byHash=new Map(),byKind={}
  let bytes=0
  for(const asset of assets){
    const group=byKind[asset.kind]??={count:0,bytes:0}
    group.count++
    group.bytes+=asset.bytes
    bytes+=asset.bytes
    if(!byHash.has(asset.sha256))byHash.set(asset.sha256,[])
    byHash.get(asset.sha256).push(asset.file)
  }
  const duplicates=[...byHash].filter(([,files])=>files.length>1).map(([sha256,files])=>({sha256,files}))
  return {schema:1,assets,duplicates,totals:{count:assets.length,bytes,byKind},notices}
}

export async function inventory(root){
  if(!isAbsolute(root)||!lstatSync(root).isDirectory())throw Error('Expected absolute repository directory')
  const dirs=sources(root),refs=catalog(dirs)
  const paths=[...dirs.files('public',true),...dirs.files('content/audio').filter(f=>sound.test(f)),
    ...dirs.files('src/app/arrival').filter(f=>image.test(f))].sort()
  const assets=[]
  for(const file of paths){
    const declaration=refs.get(file)
    // Binary models and packed data require a production declaration.
    const kind=declaration?.kind??(image.test(file)?file.startsWith('src/')?'arrival':'texture':sound.test(file)?'audio':null)
    if(!kind)continue
    const digest=createHash('sha256')
    let bytes=0
    for await(const chunk of createReadStream(join(root,file))){
      digest.update(chunk)
      bytes+=chunk.length
    }
    const id='art.'+createHash('sha256').update(file).digest('hex').slice(0,24)
    assets.push({id,kind,file,sha256:digest.digest('hex'),bytes,refs:declaration?.refs??[]})
  }
  const notices=['CREDITS.md','LICENSE-MIT','LICENSE','Apache-2.0.txt','upstream.json']
    .map(f=>'content/campus/'+f).filter(dirs.regular)
  return report(assets,notices)
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {values:{kind,query,help}}=parseArgs({options:{kind:{type:'string'},query:{type:'string'},help:{type:'boolean'}}})
  if(help)console.log('node scripts/art/inventory.mjs [--kind vehicle] [--query so7]')
  else{
    const {assets,notices}=await inventory(fileURLToPath(new URL('../../',import.meta.url)))
    const find=query?.toLowerCase()
    const matches=assets.filter(({id,file,sha256,kind:type,refs})=>(!kind||type===kind)&&
      (!find||[id,file,sha256,type,...refs.flatMap(Object.values)].some(v=>String(v).toLowerCase().includes(find))))
    console.log(JSON.stringify(report(matches,notices),null,2))
  }
}
