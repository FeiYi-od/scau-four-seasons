// SPDX-License-Identifier: MIT
// Optional author-only scene. Crop the real atlas rather than rebuilding a
// second copy of the building from the upstream facade generator.
import {mkdirSync,copyFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {Color} from 'three'
import type {Pack,WorldDef} from '../../../src/content/schema'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import type {ShopMask} from './mask'
import assert from 'node:assert/strict'

function sceneMesh(p:number[],colors:number[]){
  const raw=Buffer.concat([Buffer.from(Float32Array.from(p).buffer),Buffer.from(colors)])
  const count=p.length/3
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  p.forEach((v,i)=>{min[i%3]=Math.min(min[i%3],v);max[i%3]=Math.max(max[i%3],v)})
  const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'ts13_site',mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0,COLOR_0:1},material:0}]}],
    materials:[{doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.79}}],
    accessors:[{bufferView:0,componentType:5126,type:'VEC3',count,min,max},
      {bufferView:1,componentType:5121,normalized:true,type:'VEC4',count}],
    bufferViews:[{buffer:0,byteLength:count*12},{buffer:0,byteOffset:count*12,byteLength:count*4}],
    buffers:[{byteLength:raw.length}]}
  const json=JSON.stringify(doc),header=Buffer.from(json.padEnd(Math.ceil(json.length/4)*4,' '))
  const words=(...args:number[])=>Buffer.from(Uint32Array.from(args).buffer)
  return gzipSync(Buffer.concat([words(0x46546c67,2,28+header.length+raw.length,header.length,0x4e4f534a),
    header,words(raw.length,0x004e4942),raw]))
}

export function sitePreview(def:WorldDef,pack:Pack,src:string,root:string,mask:ShopMask){
  const pages=new SpatialPages(def.atlas!,'.')
  const p:number[]=[],paint:number[]=[],inkColor=new Color()
  let retired=0,lowered=0
  for(const page of pages.near(1021,499,32))for(const block of pages.blocks(page)){
    const {part:[count,bx,by,bz,step,material],ink}=block
    if(material!==0||!(ink instanceof Uint8Array))continue
    const row=mask.render.find(a=>a.page===page.page&&a.chunk===block.chunk)
    const position=block.position.slice()
    if(row){
      assert.equal(row.fragment,block.fragment)
      assert.equal(row.faces,count)
      for(const [v,was,next] of row.lower){
        assert.equal(position[3*v+1],was)
        position[3*v+1]=next
        lowered++
      }
    }
    for(let i=0;i<count;i++){
      const j=9*i,v=12*i
      const x=bx+step*(position[j]+position[j+3]+position[j+6])/3
      const z=bz+step*(position[j+2]+position[j+5]+position[j+8])/3
      if(x<994||x>1050||z<476||z>523)continue
      if(row?.drop.some(([start,n])=>i>=start&&i<start+n)){retired++;continue}
      inkColor.setHex(ink[v]*65536+ink[v+1]*256+ink[v+2])
      for(let k=j;k<j+9;k+=3){
        p.push(bx+step*position[k],by+step*position[k+1],bz+step*position[k+2])
        paint.push(Math.round(255*inkColor.r),Math.round(255*inkColor.g),Math.round(255*inkColor.b),255)
      }
    }
  }
  assert.equal(retired,mask.stats.faces)
  assert.equal(lowered,mask.stats.vertices)
  // Reject a carve which still leaves a solid horizontal sheet through
  // the doorway or the aisle at any station along the tested route.
  for(let x=1011;x<=1027;x+=.25){
    const z=500.039-(x-1013.32)*.003875
    for(let i=0;i<p.length;i+=9){
      const a=p[i+3]-p[i],b=p[i+5]-p[i+2],c=p[i+6]-p[i],d=p[i+8]-p[i+2]
      const det=a*d-c*b
      if(Math.abs(det)<1e-7)continue
      const u=((x-p[i])*d-(z-p[i+2])*c)/det,v=(a*(z-p[i+2])-b*(x-p[i]))/det
      if(u<0||v<0||u+v>1)continue
      const h=p[i+1]*(1-u-v)+u*p[i+4]+v*p[i+7]
      if(h> -10.875&&h< -9.045)throw Error('Residual TS13 obstruction '+[x,h,z].join(','))
    }
  }
  const data=structuredClone(pack)
  const campus=def.entities.find(e=>e.id==='campus.ts13')!
  data.map='ts13';data.spawn='ts13.approach';delete data.requires
  data.models!.ts13site='models/ts13-site.glb.gz'
  data.entities.push({id:'ts13.site',name:'泰山 13 栋 · 截面',p:[0,0,0],view:{kind:'model',asset:'ts13site'}},
    {id:'ts13.approach',name:'校园超市门前',p:campus.p,anchor:campus.anchor},
    {id:'ts13.street',name:'门前路面近似支撑',p:[1002,-11.46,499],body:{mode:'fixed',shape:'box',size:[16.7,.22,42],surface:'stone'}})
  const mesh=sceneMesh(p,paint)
  mkdirSync(root)
  mkdirSync(join(root,'content/packs'),{recursive:true})
  mkdirSync(join(root,'public/models'),{recursive:true})
  copyFileSync(join(src,'public/models/ts13.glb.gz'),join(root,'public/models/ts13.glb.gz'))
  writeFileSync(join(root,'public/models/ts13-site.glb.gz'),mesh)
  writeFileSync(join(root,'content/packs/ts13.json'),JSON.stringify(data))
  return {data,stats:{triangles:p.length/9,bytes:mesh.length,retired,lowered}}
}
