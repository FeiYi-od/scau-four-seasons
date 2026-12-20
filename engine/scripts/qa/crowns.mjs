// SPDX-License-Identifier: MIT
// node scripts/qa/crowns.mjs. No map, server or assets required.
// Six fixed azimuths per family. Normalize absolute luminance change by
// occupied pixels, so an empty background cannot hide a disappearing crown.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {build} from 'esbuild'
import {launch} from '../chrome.mjs'

function compare(T,tree,families,materials,random,leafBase){
  const W=512,H=480
  const rng=random(94702)
  const bytes=new Uint8Array(256*256*4)
  for(let i=0;i<bytes.length;i++)bytes[i]=rng()*256
  const noise=new T.DataTexture(bytes,256,256,T.RGBAFormat)
  noise.minFilter=T.LinearMipmapLinearFilter;noise.magFilter=T.LinearFilter
  noise.generateMipmaps=true;noise.wrapS=noise.wrapT=T.RepeatWrapping;noise.needsUpdate=true
  const out=[]
  for(const compact of [false,true]){
    const renderer=new T.WebGLRenderer({antialias:!compact,alpha:false,preserveDrawingBuffer:true})
    const gl=renderer.getContext()
    renderer.setSize(W,H);renderer.setClearColor(0xdbe4eb)
    const scene=new T.Scene(),cam=new T.PerspectiveCamera(48,W/H,.025,350)
    const sun=new T.DirectionalLight(0xfff3dd,2.34)
    sun.position.set(-.43,.84,-.317)
    scene.add(sun,new T.HemisphereLight(0xe8f5ff,0xd5c8b7,1.55))
    const sky={sun,leafTint:new T.Color(1.03,.99,.95),overcast:.03,season:'spring'}
    const paint=materials(compact,noise,{uniforms:{rainfall:{value:0},wetness:{value:0}}})
    const atlas=paint.atlas.image,cell=atlas.width/4
    const ink=atlas.getContext('2d').getImageData(0,0,cell*4,cell*2).data
    for(let i=0;i<8;i++){
      const x=(i%4+.5)*cell,y=(i>>2)*cell+Math.floor(leafBase(i)*cell/512)
      if(ink[4*(x+y*cell*4)+3]<160)throw Error('transparent root in atlas cell '+i)
    }
    const read=()=>{
      const pixels=new Uint8Array(W*H*4)
      gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      return pixels
    }
    for(const [j,form] of families.entries()){
      const group=[],images={},variant=(compact?'mobile':'desk')+'-'+form
      for(const band of [0,1,2]){
        const g=tree(form,band,compact)
        const b=new T.InstancedMesh(g.wood,paint.bark,1),l=new T.InstancedMesh(g.leaves,paint.canopy,1)
        for(const m of [b,l]){m.setColorAt(0,new T.Color([0,1,3,4,5][j],.495,10));m.visible=false;scene.add(m)}
        group.push([b,l])
      }
      let angle=.44
      const set=(band,d=11.8,time=0)=>{
        cam.position.set(d*Math.sin(angle),3.54,d*Math.cos(angle));cam.lookAt(0,5.14,0)
        for(let i=0;i<3;i++)for(const m of group[i])m.visible=i===band
        paint.update(time,sky,cam.position)
        renderer.render(scene,cam)
        return read()
      }
      const cover=arr=>{
        let area=0
        for(let i=0;i<arr.length;i+=4)if(arr[i]<211&&arr[i+2]<215)area++
        return area
      }
      const delta=(a,b)=>{
        let abs=0
        for(let i=0;i<a.length;i+=4){
          const d=Math.abs(a[i]-b[i])*.23+Math.abs(a[i+1]-b[i+1])*.67+Math.abs(a[i+2]-b[i+2])*.1
          abs+=d
        }
        return abs/Math.max(1,cover(a))
      }
      let size=[0,0,0],churn=0,jump=0,flutter=0,drift=0,detail=0,alias=0
      const n=6
      for(let k=0;k<n;k++){
        angle=.44+k*.933
        for(const band of [0,1,2]){
          const p=set(band)
          if(k===0)images[band]=renderer.domElement.toDataURL('image/jpeg',.91)
          size[band]+=cover(p)/(W*H*n)
        }
        // Compare both meshes at identical distances on approach.
        const r1=compact?20.9:32.8,r2=compact?60:88
        const a=set(0,r1),b=set(1,r1),c=set(1,r2),d=set(2,r2)
        churn+=delta(a,b)/n;jump+=delta(c,d)/n
        const s=set(0,r1*.6,1.4)
        flutter+=delta(s,set(0,r1*.6,1.4+1/60))/n
        drift+=delta(s,set(0,r1*.6,1.4))/n
        // One metre above ground, away from silhouettes and foliage.
        // Check how closely a half pixel shift follows interpolated luminance.
        cam.position.set(Math.sin(angle),1,Math.cos(angle));cam.lookAt(0,1,0)
        paint.update(0,sky,cam.position)
        renderer.render(scene,cam)
        const still=read()
        if(k===0)images.bark=renderer.domElement.toDataURL('image/jpeg',.94)
        cam.setViewOffset(W,H,.5,0,W,H)
        renderer.render(scene,cam)
        const shifted=read()
        cam.clearViewOffset()
        const luma=(a,i)=>.23*a[i]+.67*a[i+1]+.1*a[i+2]
        for(let y=H/2-96;y<H/2+96;y++)for(let x=W/2-42;x<W/2+42;x++){
          const i=4*(y*W+x),left=luma(still,i),right=luma(still,i+4)
          detail+=Math.abs(left-right)/(n*192*84)
          alias+=Math.abs(.5*(left+right)-luma(shifted,i))/(n*192*84)
        }
      }
      out.push({variant,area:size.map(i=>+(100*i).toFixed(2)),churn:+churn.toFixed(2),jump:+jump.toFixed(2),flutter:+flutter.toFixed(3),drift,
        detail:+detail.toFixed(2),alias:+alias.toFixed(2),images})
      for(const pair of group)for(const m of pair){scene.remove(m);m.geometry.dispose();m.dispose()}
    }
    paint.atlas.dispose();paint.bark.dispose();paint.canopy.dispose()
    renderer.dispose()
  }
  return out
}

const out=process.env.QA_OUT||'local/runs/crowns'
mkdirSync(out,{recursive:true})
const contents=`
  import * as T from 'three'
  import {tree,families} from './src/view/botany/forms'
  import {materials} from './src/view/botany/materials'
  import {leafBase} from './src/view/botany/atlas'
  import {random} from './src/view/grounds/shape'
  window.compare=()=>(${compare})(T,tree,families,materials,random,leafBase)
`
const result=await build({stdin:{contents,resolveDir:process.cwd()},format:'iife',target:'es2022',bundle:true,write:false})
const browser=await launch()
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,1000))})
  await page.addScriptTag({content:result.outputFiles[0].text})
  const rows=await page.evaluate(()=>window.compare())
  const report=[]
  for(const {images,...row} of rows){
    for(const [band,jpeg] of Object.entries(images)){
      writeFileSync(out+'/'+row.variant+'-'+band+'.jpg',Buffer.from(jpeg.split(',')[1],'base64'))
    }
    report.push(row)
  }
  writeFileSync(out+'/report.json',JSON.stringify(report,null,2))
  console.table(report)
  assert.deepEqual(errors,[])
  for(const row of report){
    assert.ok(row.area.every(p=>p>4&&p<60),row.variant+' coverage')
    assert.ok(row.churn<44&&row.jump<44,row.variant+' level change')
    assert.ok(row.flutter<1,row.variant+' wind step')
    assert.equal(row.drift,0,row.variant+' repeated frame')
    assert.ok(row.detail>1&&row.detail<10,row.variant+' bark contrast')
    assert.ok(row.alias<3,row.variant+' subpixel camera shift')
  }
}finally{await browser.close()}
