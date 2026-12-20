// SPDX-License-Identifier: MIT
// --out page.html embeds all images next to the offline game.
// --web new-folder produces explore.html and ./explore/*.webp for a sibling play.html.
import {readFileSync,existsSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {parseArgs} from 'node:util'
import {basename,join,dirname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {launch} from '../../chrome.mjs'
import {zones,destinations} from './locations.mjs'

const {values:{root,game:target,out,cache,web},positionals:dirs}=parseArgs({allowPositionals:true,options:{
  root:{type:'string',default:'.'},game:{type:'string'},
  out:{type:'string'},web:{type:'string'},cache:{type:'string'}
}})
assert.ok(!!out!==!!web&&dirs.length,'node launch.mjs (--out page.html | --web new-folder) [--game name.html] [--cache folder] ...screenshots')
const pagePath=web?join(web,'explore.html'):out
const game=target??(web?'play.html':'五山引擎.html')
assert.ok(game===basename(game)&&game.endsWith('.html')&&game!==basename(pagePath))
if(!web)assert.ok(existsSync(resolve(dirname(out),game)),'Missing offline game')
assert.ok(!existsSync(web||out),'Pick a new launch page path')
const data=path=>JSON.parse(readFileSync(join(root,'content',path),'utf8'))
const records=new Map(data('authoring/districts/index.json').sites.map(s=>[s.asset,s]))
const entities=new Map()
for(const file of readdirSync(join(root,'content/packs')).filter(p=>/^campus\..+\.json$/.test(p))){
  for(const e of data('packs/'+file).entities??[])if(e.anchor?.travel){
    assert.ok(!entities.has(e.id),'Duplicate location '+e.id)
    entities.set(e.id,e)
  }
}
const images=new Map(),claimed=new Set()
const menu=destinations.map(([asset,name,entry,description])=>{
  const s=records.get(asset)
  assert.ok(s&&zones[s.area]&&s.status==='installed','Missing '+asset)
  const ids=asset==='linfeng'?[...s.anchors,...records.get('gardenland').anchors]:s.anchors
  const points=ids.map(id=>{
    const e=entities.get(id)
    assert.ok(e?.tags?.includes('district.'+s.area)&&!claimed.has(id),'Invalid anchor '+id)
    claimed.add(id)
    const file=dirs.map(d=>join(d,'desktop-'+id+'.png')).find(f=>existsSync(f))
    assert.ok(file,'Missing desktop image '+id)
    images.set(id,file)
    return {id,label:e.name.split(' · ').at(-1)}
  })
  const main=points.find(p=>p.id.endsWith('.'+entry))
  assert.ok(main,'Missing default '+entry)
  return {area:s.area,name,alias:[s.name,...s.codes].join(' '),description,points,main:main.id}
})
assert.deepEqual(claimed,new Set([...records.values()].flatMap(r=>r.anchors)),'Unlisted destinations')
// A web build may consume an existing read-only render cache.
if(cache&&!web)mkdirSync(cache,{recursive:true})
const photos={}
let browser,page
try{
  for(const [id,file]of images){
    const bytes=readFileSync(file)
    const hash=createHash('sha256').update('launch-webp-v1').update(bytes).digest('hex')
    const cached=cache&&join(cache,hash+'.json')
    if(cached&&existsSync(cached)){
      photos[id]=JSON.parse(readFileSync(cached,'utf8'))
      continue
    }
    if(!browser){
      browser=await launch()
      page=await browser.newPage({offline:true,serviceWorkers:'block'})
    }
    photos[id]=await page.evaluate(async src=>{
      const img=new Image()
      img.src=src
      await img.decode()
      const encode=(max,quality)=>{
        const c=document.createElement('canvas')
        c.width=Math.min(max,img.naturalWidth)
        c.height=Math.round(c.width*img.naturalHeight/img.naturalWidth)
        const ctx=c.getContext('2d')
        ctx.imageSmoothingQuality='high'
        ctx.drawImage(img,0,0,c.width,c.height)
        return c.toDataURL('image/webp',quality)
      }
      return [encode(1320,.87),encode(172,.81)]
    },'data:image/png;base64,'+bytes.toString('base64'))
    assert.ok(photos[id].every(s=>s.startsWith('data:image/webp;base64,')&&s.length>256))
    if(cached&&!web)writeFileSync(cached,JSON.stringify(photos[id]),{flag:'wx'})
  }
}finally{await browser?.close()}
const assets=new Map()
for(const [id,urls]of Object.entries(photos)){
  assert.ok(Array.isArray(urls)&&urls.length===2,'Expected main and thumbnail for '+id)
  for(const [i,url]of urls.entries()){
    const prefix='data:image/webp;base64,'
    assert.ok(url.startsWith(prefix)&&url.length>256,'Missing WebP for '+id)
    if(!web)continue
    const bytes=Buffer.from(url.slice(prefix.length),'base64')
    assert.ok(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&
      bytes.readUInt32LE(4)+8===bytes.length,'Invalid WebP for '+id)
    const path='./explore/'+createHash('sha256').update(bytes).digest('hex').slice(0,24)+'.webp'
    assert.ok(!assets.has(path)||assets.get(path).equals(bytes),'Conflicting image '+path)
    assets.set(path,bytes)
    urls[i]=path
  }
}
const read=f=>readFileSync(fileURLToPath(new URL(f,import.meta.url)),'utf8')
const payload=JSON.stringify({zones,menu,photos,game:encodeURIComponent(game),web:!!web}).replaceAll('<','\\u003c')
const html=read('launch.html').replace('<!--DATA-->',()=>payload)
if(web){
  mkdirSync(dirname(web),{recursive:true})
  mkdirSync(web)
  mkdirSync(join(web,'explore'))
  for(const [path,bytes]of assets)writeFileSync(join(web,path),bytes,{flag:'wx'})
}
writeFileSync(pagePath,html,{flag:'wx'})
console.log(menu.length+' destinations, '+images.size+' views, '+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB')
