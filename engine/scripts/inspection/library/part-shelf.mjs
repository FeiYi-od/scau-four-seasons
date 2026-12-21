// SPDX-License-Identifier: MIT
// The local companion can include geometry. The site gets only contact
// sheets, the recipe ID and provenance. Never statically serve the kit.
import {readFileSync,writeFileSync,mkdirSync,realpathSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {build} from 'esbuild'

const here=fileURLToPath(new URL('.',import.meta.url))
const hash=b=>createHash('sha256').update(b).digest('hex')
const read=(root,name,stamp)=>{
  const f=join(root,name)
  if(f!==realpathSync(f))throw Error('Expected a regular file inside the component library')
  const b=readFileSync(f)
  if(stamp!==undefined&&hash(b)!==stamp)throw Error('Changed '+name)
  return b
}
const file='五山构件图册.html'
const href=online=>online?'components/index.html':file
export const entry=(html,online,n)=>html.replace('<!--PARTS-->',
  '<a class="part-link" href="'+href(online)+'">构件图册 · '+n+' 件<span aria-hidden="true"> ↗</span></a>')

export function partBook(folder,data){
  const root=realpathSync(resolve(folder))
  const book=JSON.parse(read(root,'parts.json'))
  if(book.schema!==1||book.world!==data.version||!book.previews||book.units!=='m'||!book.items?.length||
    book.library!=='五山校园构件.blend')throw Error('Rebuild and package the component library for this world')
  read(root,book.library,book.librarySHA256)
  read(root,'blender_assets.cats.txt',book.catalogSHA256)
  const recipes=JSON.parse(readFileSync(join(here,'components.json')))
  const seen=new Set()
  const parts=book.items.map(row=>{
    const {key,label,category,bytes,size,source,mount,triangles,asset,finish,instances,meshes,materials,sha256}=row
    const pick=recipes.components.find(p=>p.key===key)
    if(!pick||seen.has(key)||!/^[a-z][a-z0-9-]{0,63}$/.test(key)||row.file!==key+'.glb'||
       row.receipt!==key+'.json'||row.preview!=='preview/'+key+'.webp')throw Error('Unknown package '+key)
    seen.add(key)
    const raw=read(root,row.receipt,row.receiptSHA256)
    const receipt=JSON.parse(raw)
    const model=data.rows.find(r=>r.id==='model.'+asset)
    const pin=source?recipes.sources[source]:null
    if(label!==pick.label||category!==pick.category||mount!==pick.mount||source!==(pick.source??null)||
       asset!==(pick.asset??null)||receipt.finish!==finish||!Array.isArray(size)||size.length!==3||
       !size.every((n,i)=>Number.isFinite(n)&&n>0&&Math.abs(n-receipt.bounds[1][i]+receipt.bounds[0][i])<.0001)||
       ![bytes,triangles,instances,meshes,materials].every(n=>Number.isSafeInteger(n)&&n>0)||
       Object.entries(pick).some(([k,v])=>JSON.stringify(receipt[k])!==JSON.stringify(v))||
       (pin?pin.sha256!==receipt.sourceRecord?.sha256:!model||receipt.parts?.length!==pick.objects.length||
        receipt.parts.some((p,i)=>p.object!==pick.objects[i]||!model.files.some(f=>f.sha256===p.modelSHA256))))
      throw Error('Stale or unverified recipe '+key)
    const glb=read(root,row.file,sha256),webp=read(root,row.preview,row.previewSHA256)
    if(glb.length!==bytes||glb.toString('ascii',0,4)!=='glTF'||webp.toString('ascii',8,12)!=='WEBP')
      throw Error('Component type or size changed '+key)
    const names=pin?(pick.collection?[pick.collection]:[pick.object,...(pick.include||[])])
      :receipt.parts.map(p=>p.name)
    const part={key,label,category,bytes,size,mount,triangles,finish,instances,meshes,materials,
      source:pin?.title??model.name,names,reference:pin?.reference??receipt.parts[0].owner.file,
      authoring:pin?.file??asset,code:source,view:pick.view,sha256,input:pin?.sha256??receipt.parts[0].modelSHA256}
    return {part,webp,raw,glb}
  })
  const front=['xy-booth','js-bamboo','xy-pan','hs-study','arena-basket','xy-wood','xy-prep','xy-picnic',
    'hs-ground','xy-till','hs-seat','sc-chair','tai-cabinet','xy-amber','xy-tree-hero']
  const rank=p=>front.includes(p.part.key)?front.indexOf(p.part.key):front.length
  return parts.sort((a,b)=>rank(a)-rank(b))
}

export async function partShelf(items,data,output,online){
  const template=readFileSync(join(here,'part-shelf.html'),'utf8')
  const {outputFiles}=await build({entryPoints:[join(here,'part-viewer.mjs')],write:false,
    bundle:true,platform:'browser',format:'iife',minify:true,target:'es2022',legalComments:'inline'})
  const json=d=>JSON.stringify(d).replaceAll('<','\\u003c')
  const lookup=items.map(({part,webp})=>({...part,image:'data:image/webp;base64,'+webp.toString('base64')}))
  const payload=items.map(({part,glb,raw})=>'<script type="application/octet-stream" id="part-'+part.key+'">'+
    gzipSync(glb).toString('base64')+'</script><script type="application/json" id="source-'+part.key+'">'+
    json(JSON.parse(raw))+'</script>').join('\n')
  let html=template.replace('/*PARTS*/',()=>json({items:lookup,web:false})).replace('<!--VIEWER-->',
    ()=>'<script>'+outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>\n'+payload)
  writeFileSync(join(output,file),html,{flag:'wx'})
  if(online){
    const dest=join(output,'web','components')
    mkdirSync(dest)
    const written=new Set()
    const photos=items.map(({part,webp})=>{
      const image=hash(webp).slice(0,24)+'.webp'
      if(!written.has(image))writeFileSync(join(dest,image),webp,{flag:'wx'})
      written.add(image)
      return {...part,image}
    })
    const index={schema:1,version:data.version,items:photos}
    html=template.replace('/*PARTS*/',()=>json({items:photos,web:true}))
      .replace('img-src data: blob:',"img-src 'self'").replace('connect-src blob: data:',"connect-src 'none'")
      .replace('href="五山校园美术库.html"','href="../index.html"')
    writeFileSync(join(dest,'index.html'),html,{flag:'wx'})
    writeFileSync(join(dest,'components.json'),JSON.stringify(index,null,2)+'\n',{flag:'wx'})
  }
  return items.length
}
