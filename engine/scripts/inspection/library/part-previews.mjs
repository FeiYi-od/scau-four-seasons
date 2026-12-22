// SPDX-License-Identifier: MIT
// Measure the actual GLBs through the same renderer as the art shelf.
// No Blender, CDN or external image service is needed to view the results.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve,join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {launch} from '../../chrome.mjs'

const [input,dest]=process.argv.slice(2)
if(!input||!dest)throw Error('part-previews.mjs PARTS_DIR NEW_PREVIEW_DIR')
const book=JSON.parse(readFileSync(join(input,'parts.json'),'utf8'))
const hash=b=>createHash('sha256').update(b).digest('hex')
if(book.schema!==1||!book.items?.length)throw Error('No component data')
const folder=resolve(dest)
mkdirSync(folder)
const {outputFiles}=await build({entryPoints:[fileURLToPath(new URL('./shelf-render.mjs',import.meta.url))],
  write:false,bundle:true,platform:'browser',format:'iife',minify:true,target:'es2022'})
const output=[],errors=[]
const browser=await launch()
try{
  const page=await browser.newPage({offline:true,serviceWorkers:'block'})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  await page.addScriptTag({content:outputFiles[0].text})
  for(const {key,file,receipt,sha256,receiptSHA256,size,category,instances} of book.items){
    if(!/^[a-z][a-z0-9-]{0,63}$/.test(key)||file!==key+'.glb'||receipt!==key+'.json')throw Error('Bad key')
    const glb=readFileSync(join(input,file)),meta=readFileSync(join(input,receipt))
    if(hash(glb)!==sha256||hash(meta)!==receiptSHA256)throw Error('Changed '+key)
    const info=JSON.parse(meta)
    const doc=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString())
    if(doc.buffers.some(v=>v.uri)||doc.images?.some(v=>v.uri))throw Error('Linked resource in '+key)
    const meshes=doc.nodes.filter(n=>n.mesh!=null)
    if(meshes.length!==instances)throw Error('Missing instance '+key)
    const triangles=meshes.reduce((sum,node)=>sum+doc.meshes[node.mesh].primitives.reduce(
        (s,p)=>s+doc.accessors[p.indices??p.attributes.POSITION].count/3,0),0)
    const task={kind:'model',id:key,data:gzipSync(glb).toString('base64'),
      view:info.view??(size[2]>3.4?{tilt:.11}:{})}
    const {image,metres}=await page.evaluate(args=>window.paintSample(args),task)
    if(errors.length)throw Error(errors.join('\n').slice(0,1024))
    const webp=Buffer.from(image.split(',')[1],'base64')
    if(!image.startsWith('data:image/webp;base64,')||webp.length<600)throw Error('Empty render '+key)
    if([size[0],size[2],size[1]].some((n,i)=>!Number.isFinite(metres[i])||Math.abs(n-metres[i])>.002))
      throw Error('Wrong orientation or dimensions '+key+' '+size+' vs '+metres)
    // Blender displays a square asset-browser icon. Preserve the silhouette.
    const preview=await page.evaluate(async uri=>{
      const img=new Image();img.src=uri;await img.decode()
      const pad=document.createElement('canvas')
      pad.width=pad.height=256
      const ctx=pad.getContext('2d')
      ctx.fillStyle='#edf0ee';ctx.fillRect(0,0,256,256)
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(img,0,(256-256*img.height/img.width)/2,256,256*img.height/img.width)
      return pad.toDataURL('image/png').split(',')[1]
    },image)
    const png=Buffer.from(preview,'base64')
    writeFileSync(join(folder,key+'.webp'),webp,{flag:'wx'})
    writeFileSync(join(folder,key+'.png'),png,{flag:'wx'})
    output.push({key,sha256,receiptSHA256,triangles,materials:doc.materials?.length??0,metres,
      webp:hash(webp),png:hash(png)})
    console.log(key,triangles,'triangles',webp.length,'bytes')
  }
}finally{await browser.close()}
writeFileSync(join(folder,'previews.json'),JSON.stringify({schema:1,world:book.world,items:output},null,2)+'\n',{flag:'wx'})
