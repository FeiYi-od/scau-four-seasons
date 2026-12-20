// SPDX-License-Identifier: MIT
// ATELIER_REOPEN=1 node --import tsx --test tests/atelier-export.test.ts
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readCage} from '../src/view/atelier/cage'
import {faceSurface} from '../src/view/atelier/surface'
import type {Portrait} from '../src/content/portrait'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const {main,recipe}=await import(new URL('../scripts/inspection/atelier/export.mjs',import.meta.url).href)
const portraits=await import(pathToFileURL(resolve('src/content/portrait.ts')).href)
const read=(p:unknown)=>recipe(p,portraits)
test('Atelier / portable recipes inherit the real game preset without editing it',()=>{
  for(const look of portraits.looks){
    const appearance=portraits.basePortrait(look)
    assert.deepEqual(read({look}),{schema:1,appearance})
    const custom={look,headSize:.88,height:145,frame:1,tone:0,jaw:1,bridge:-1,style:'tail',
      earTilt:.66,earlobe:-.56,browWidth:.84,browLength:.67,freckles:.87,patch:1,patchX:-.81,
      patchSize:.54,mole:.41,moleY:-.12,irisTint:1,lidArc:-.87,noseTip:.5,shoulders:.91,
      hairColor:'#774d3C',tipColor:'#c08362',tint:.78,rootShade:.7,sheen:.52,browColor:'auto',irisColor:'#586b6c'}
    const envelope={schema:1,id:'town.example',appearance:custom}
    assert.deepEqual(read(envelope),{...envelope,appearance:{...appearance,...custom}})
    assert.deepEqual(read(read(envelope)),read(envelope))
    assert.deepEqual(appearance,portraits.basePortrait(look))
  }
})
test('Atelier / reject foreign materials, bad IDs, non-finite numbers and out-of-range shapes',()=>{
  for(const field of [{headSize:1.151},{build:.83},{tone:NaN},{tilt:Infinity},{eyes:'0'},
    {patchSize:1.01},{freckles:-.1},{irisTint:1.1},{moleX:NaN},{earlobe:false},{scapula:2},
    {hairColor:'#123'},{tipColor:'other.jpg'},{irisColor:'#12556600'},{browColor:0},{sheen:1.1},
    {chin:-1.01},{height:155.25},{style:'none'},{dye:'no'},{map:'file:///foreign.png'}])
    assert.throws(()=>read({look:'lin',...field}))
  for(const bad of [null,[],{},JSON.parse('{"look":"lin","__proto__":{"jaw":0}}'),
    {schema:1,id:'../test',appearance:{look:'jun'}},{schema:2,appearance:{look:'qiao'}},
    {schema:1,source:'foreign.js',appearance:{look:'ning'}}])assert.throws(()=>read(bad))
})
test('Atelier / never overwrite an existing companion or follow a user image path',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'atelier-test-'))
  try{
    const path=join(dir,'a.glb'),settings=join(dir,'a.json')
    await writeFile(settings,'preserve')
    await assert.rejects(main(['lin',path,'--json']),/已存在/)
    await assert.rejects(main(['face.webp',path]),/json/)
    await assert.rejects(main(['qiao',path,'--size','999999']),/尺寸/)
    assert.equal(await readFile(settings,'utf8'),'preserve')
  }finally{await rm(dir,{recursive:true,force:true})}
})

test('Atelier / real shader bake, GLB and editable Blend round-trip in Blender',
  {skip:process.env.ATELIER_REOPEN!=='1',timeout:240000},async()=>{
    const dir=await mkdtemp(join(tmpdir(),'atelier-reopen-'))
    try{
      const altered={schema:1,id:'town.trial',appearance:{look:'lin',chin:.77,dye:'copper',style:'long',
        browArch:.87,browTilt:.45,earlobe:.93,earHeight:.57,earTilt:.74,noseTip:.8,eyeWidth:.69}}
      const input=join(dir,'custom.json')
      await writeFile(input,JSON.stringify(altered))
      for(const source of ['qiao',input]){
        const path=join(dir,source===input?'a.glb':'b.glb')
        const out=await main([source,path,'--blend','--json','--size','512'])
        const saved=JSON.parse(await readFile(out.json,'utf8'))
        assert.deepEqual(saved,read(source===input?altered:{look:'qiao'}))
        const data=await readFile(path)
        assert.equal(data.readUInt32LE(0),0x46546c67)
        assert.equal(data.readUInt32LE(8),data.length)
        const gl=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString())
        assert.equal(gl.buffers.length,1)
        assert(!gl.buffers[0].uri)
        assert.equal(gl.images.length,2)
        const hair=gl.materials.find((m:{name:string})=>m.name.startsWith('Hair'))
        assert(Math.abs(hair.pbrMetallicRoughness.roughnessFactor-.722)<1e-5)
        if(source===input)await comparePaint(dir,gl,data,saved.appearance)
        for(const image of gl.images){
          assert(!image.uri&&image.mimeType==='image/png'&&Number.isInteger(image.bufferView))
        }
        assert.deepEqual(gl.nodes.map((n:{name:string})=>n.name).sort(),['Face','Hair'])
        for(const node of gl.nodes){
          const mesh=gl.meshes[node.mesh]
          assert.deepEqual(JSON.parse(node.extras.wushanPortrait),saved)
          if(node.name==='Face'){
            assert.deepEqual(mesh.extras.targetNames,['Blink','Speak','Smile'])
            assert.deepEqual(mesh.weights,[0,0,0])
          }
          let count=0
          for(const prim of mesh.primitives){
            const pos=gl.accessors[prim.attributes.POSITION]
            assert(pos.min.every((n:number)=>n>-.5)&&pos.max.every((n:number)=>n<.5))
            assert.equal(gl.accessors[prim.attributes.TEXCOORD_0].count,pos.count)
            count+=gl.accessors[prim.indices].count
            if(node.name==='Face')assert.equal(prim.targets.length,3)
          }
          assert.equal(count,out[node.name].triangles*3)
          assert(out[node.name].coverage>.25)
        }
      }
    }finally{await rm(dir,{recursive:true,force:true})}
  })

// Probe the GLB itself. A valid JSON payload alone is no proof that an edit
// reached the geometry or the baked atlas. Resolve test points from the mesh
// UVs, which Blender is free to repack, instead of fixing pixel coordinates.
async function comparePaint(dir:string,gl:any,data:Buffer,p:Portrait){
  function mesh(doc:any,name='Face'){
    return doc.meshes[doc.nodes.find((n:{name:string})=>n.name===name).mesh].primitives
  }
  function read(doc:any,bytes:Buffer,id:number){
    const v=doc.bufferViews[id],start=28+bytes.readUInt32LE(12)+(v.byteOffset??0)
    return bytes.subarray(start,start+v.byteLength)
  }
  function image(doc:any,bytes:Buffer,name='Face'){
    const slot=doc.materials[mesh(doc,name)[0].material].pbrMetallicRoughness.baseColorTexture
    return read(doc,bytes,doc.images[doc.textures[slot.index].source].bufferView).toString('base64')
  }
  function attribute(id:number){
    const a=gl.accessors[id],raw=read(gl,data,a.bufferView)
    return new Float32Array(raw.buffer,raw.byteOffset+(a.byteOffset??0),a.count*(a.type==='VEC2'?2:3))
  }
  const points:number[][]=[]
  for(const prim of mesh(gl)){
    const a=prim.attributes,xyz=attribute(a.POSITION),uv=attribute(a.TEXCOORD_0),n=attribute(a.NORMAL)
    const eye=Number(gl.materials[prim.material].name==='Cornea')
    for(let i=0,j=0;i<xyz.length;i+=3,j+=2)
      points.push([xyz[i]*1e3,xyz[i+1]*1e3,xyz[i+2]*1e3,eye,uv[j],uv[j+1],n[i],n[i+1],n[i+2]])
  }
  const cage=readCage(Uint8Array.from(gunzipSync(await readFile('public/models/atelier.bin.gz'))).buffer)
  const fitted=faceSurface(cage,p),{position:v,normal:n}=fitted.attributes
  for(const key of ['earlobe','earTilt','browArch','noseTip','eyeWidth']){
    const rest=faceSurface(cage,{...p,[key]:0}),u=rest.attributes.position
    let id=0,d=0
    for(let i=0;i<v.count;i++){
      const delta=Math.hypot(v.getX(i)-u.getX(i),v.getY(i)-u.getY(i),v.getZ(i)-u.getZ(i))
      if(delta>d){id=i;d=delta}
    }
    assert(d>.4&&points.some(([x,y,z,,,,nx,ny,nz])=>
      Math.hypot(x-v.getX(id),y-v.getY(id),z-v.getZ(id))<.001&&
      nx*n.getX(id)+ny*n.getY(id)+nz*n.getZ(id)>.995),key+' position and normal')
    rest.dispose()
  }
  fitted.dispose()
  const path=join(dir,'paint.json')
  await writeFile(path,JSON.stringify({...p,browWidth:.93,browLength:.8,freckles:1,irisTint:1,
    patch:1,patchX:-.65,patchY:.1,patchSize:.5,mole:1,moleX:.76,moleY:-.32,
    hairColor:'#274272',tipColor:'#f49345',rootShade:.75,tint:.96,sheen:.83,browColor:'#443164',irisColor:'#549c86'}))
  const out=await main([path,join(dir,'paint.glb'),'--blend','--size','512'])
  const painted=await readFile(out.glb)
  const other=JSON.parse(painted.subarray(20,20+painted.readUInt32LE(12)).toString())
  const probes=[[-36,-29,0],[43,-53,0],[36,-24,0],[35,22,0],[31,-4,1]].map(([x,y,eye])=>{
    const error=([a,b]:number[])=>Math.hypot(a-x,b-y)
    return points.filter(q=>q[3]===eye&&q[2]>0).sort((a,b)=>error(a)-error(b))[0].slice(4,6)
  })
  const {launch}=await import(new URL('../scripts/chrome.mjs',import.meta.url).href)
  const browser=await launch()
  try{
    const page=await browser.newPage({offline:true,serviceWorkers:'block'})
    const {samples,blue,copper}=await page.evaluate(async({sheets,probes}:{sheets:string[],probes:number[][]})=>{
      const images=await Promise.all(sheets.map(async encoded=>{
        const raw=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
        const img=await createImageBitmap(new Blob([raw],{type:'image/png'}))
        const canvas=new OffscreenCanvas(img.width,img.height),ctx=canvas.getContext('2d')!
        ctx.drawImage(img,0,0);img.close()
        return ctx
      }))
      const pixels=images[2].getImageData(0,0,512,512).data
      let blue=0,copper=0
      for(let i=0;i<pixels.length;i+=4){
        if(pixels[i+2]-pixels[i]>22)blue++
        if(pixels[i]-pixels[i+2]>35)copper++
      }
      const samples=probes.map(([u,v])=>{
        const [a,b]=images.slice(0,2).map(ctx=>ctx.getImageData(u*512-11,v*512-11,22,22).data)
        return a.reduce((max,x,i)=>Math.max(max,Math.abs(x-b[i])),0)
      })
      return {samples,blue,copper}
    },{sheets:[image(gl,data),image(other,painted),image(other,painted,'Hair')],probes})
    assert(blue>1000&&copper>1000,'hair has both cool roots and copper tips')
    for(const [i,label] of ['patch','mole','freckles','brows','iris'].entries())
      assert(samples[i]>8,label+' should change nearby pixels: '+samples)
  }finally{await browser.close()}
}
