// SPDX-License-Identifier: MIT
// A fixed-camera, fixed-shading comparison. Never edits or serves a map.
// Left substitutes one extracted object in its real surroundings. Right is
// decoded WSP only. A separate depth pass measures visible named components.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {build} from 'esbuild'
import {launch} from '../../chrome.mjs'

const [input,output]=process.argv.slice(2)
const data=name=>JSON.parse(readFileSync(join(input,name+'.json'),'utf8'))
const audit=data('audit')
const bundle=await build({stdin:{contents:'import * as T from "three"; window.T=T',resolveDir:process.cwd()},
  write:false,bundle:true,minify:true})
mkdirSync(output)
const browser=await launch()
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error'||/GL_INVALID|WebGL.*(?:error|lost)/i.test(e.text()))errors.push(e.text())})
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  const results=[]
  const poses=data('poses')
  for(const {name,pose} of poses){
    const sample=name.replace(/-standing$/,'')
    const origin=poses.find(view=>view.name===sample).pose.eye
    const mesh=gunzipSync(readFileSync(join(input,sample+'.bin.gz')))
    assert.equal(mesh.length%40,0)
    const source=audit.objects[audit.witnesses[sample]]
    const preview=await page.evaluate(({pose,origin,encoded,details})=>{
      const T=window.T, w=1600,h=960
      const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
      renderer.setSize(w,h)
      const scene=new T.Scene()
      const camera=new T.PerspectiveCamera(pose.fov,w/h,.023,16)
      camera.position.fromArray(pose.eye).sub(new T.Vector3(...origin))
      camera.lookAt(new T.Vector3(...pose.target).sub(new T.Vector3(...origin)))
      const key=new T.DirectionalLight(0xfff6e4,1.45)
      key.position.set(2,3,-2)
      scene.add(key,new T.HemisphereLight(0xf8fcff,0xcecbc4,2.4))
      const bytes=Uint8Array.from(atob(encoded),v=>v.charCodeAt(0))
      const xyz=new Float32Array(bytes.buffer)
      const groups=new Map()
      const paint=new T.Color()
      for(let at=0;at<bytes.length;at+=40){
        const id=bytes[at+39]
        if(!groups.has(id))groups.set(id,{pos:[],rgb:[]})
        const {pos,rgb}=groups.get(id)
        paint.setRGB(bytes[at+36]/255,bytes[at+37]/255,bytes[at+38]/255,T.SRGBColorSpace)
        for(let j=at/4;j<at/4+9;j+=3){
          pos.push(xyz[j],xyz[j+1],xyz[j+2])
          rgb.push(paint.r,paint.g,paint.b)
        }
      }
      const surface=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true})
      for(const [id,g] of groups){
        const geo=new T.BufferGeometry()
        geo.setAttribute('position',new T.Float32BufferAttribute(g.pos,3))
        geo.setAttribute('color',new T.Float32BufferAttribute(g.rgb,3))
        geo.computeVertexNormals()
        g.mesh=new T.Mesh(geo,surface)
        g.mesh.renderOrder=id
        scene.add(g.mesh)
      }
      renderer.setClearColor(0xdfe3e6)
      const pair=document.createElement('canvas')
      pair.width=1920;pair.height=576
      const ctx=pair.getContext('2d')
      ctx.imageSmoothingQuality='high'
      for(const right of [false,true]){
        for(const [id,g] of groups)g.mesh.visible=id===0||(right?id===2:id!==2)
        renderer.render(scene,camera)
        ctx.drawImage(renderer.domElement,right?960:0,0,960,576)
      }
      // Conservative visibility. Equal-depth ties go to the surrounding
      // occluder, and a stable pixel must have eight neighbours of its ID.
      // Limit the depth readback to rays entirely inside the 6m capture box.
      const corner=Math.hypot(1,Math.tan(pose.fov*Math.PI/360)*Math.hypot(1,w/h))
      camera.far=(6-camera.position.length())/corner
      camera.updateProjectionMatrix()
      const rt=new T.WebGLRenderTarget(w,h,{samples:0})
      renderer.setRenderTarget(rt)
      renderer.setClearColor(0)
      const counts={}
      for(const [id,g] of groups){
        const detail=id>=3
        g.mesh.visible=id!==2
        g.mesh.material=new T.MeshBasicMaterial({color:new T.Color(detail?id/255:0,0,0),
          side:T.DoubleSide,depthFunc:T.LessDepth})
        if(detail)counts[details[id]]={pixels:0,interior:0}
      }
      renderer.render(scene,camera)
      const pixels=new Uint8Array(w*h*4)
      renderer.readRenderTargetPixels(rt,0,0,w,h,pixels)
      for(let i=0;i<pixels.length;i+=4){
        const id=pixels[i]
        if(!id)continue
        const result=counts[details[id]]
        result.pixels++
        if(i%(4*w)===0||i%(4*w)===4*(w-1))continue
        let interior=true
        for(let j=i-4*w;j<=i+4*w;j+=4*w){
          if(pixels[j-4]!==id||pixels[j]!==id||pixels[j+4]!==id)interior=false
        }
        if(interior)result.interior++
      }
      const [original,wsp]=[true,false].map(left=>[...groups].reduce((n,[id,g])=>
        n+((left?id===1||id>=3:id===2)?g.pos.length/9:0),0))
      rt.dispose()
      for(const g of groups.values()){g.mesh.geometry.dispose();g.mesh.material.dispose()}
      surface.dispose();renderer.dispose()
      return {image:pair.toDataURL('image/png').split(',')[1],w,h,far:camera.far,counts,original,wsp}
    },{pose,origin,encoded:mesh.toString('base64'),details:audit.details})
    const {image,...stats}=preview
    assert.equal(stats.original,source.opaque.source)
    assert.equal(stats.wsp,source.wsp)
    assert(Object.keys(stats.counts).length)
    writeFileSync(join(output,name+'.png'),Buffer.from(image,'base64'))
    results.push({name,pose,object:source.object,site:source.site,...stats})
    console.log(name,stats.counts)
  }
  assert.deepEqual(errors,[])
  writeFileSync(join(output,'visibility.json'),JSON.stringify(results,null,2)+'\n')
}finally{await browser.close()}
