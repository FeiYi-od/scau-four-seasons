// SPDX-License-Identifier: GPL-3.0-only
/** Reconstruct the TS13 replacement *addresses*. This does not rewrite any
 * campus file. Source face IDs stay local to a render chunk / contact page.
 * The R78 terrain profile is evaluated per original vertex, never by face
 * centroid. Unchanged edge vertices stay bit-identical. */
import assert from 'node:assert/strict'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {gzipSync,gunzipSync} from 'node:zlib'
import {compile,hash} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {WorldDef} from '../../../src/content/schema'
import {SurfaceData,surfaceFor} from '../../../src/content/surface'
import {readSpatialAsset} from '../../../src/content/compileAtlas'
import {replacedEntries} from '../../../src/content/siteCuts'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import {clamp} from '../../../src/kernel/math'

type Span=[first:number,count:number]
type Edit=[vertex:number,before:number,after:number]
type Page={id:string;faces:number;drop:Span[]}
type Fragment={page:string;chunk:number;fragment:number;faces:number;drop:Span[];lower:Edit[]}
const source='d6991615be2ba2b407329827e34f15ae2f6de513'
const geometry='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2'
const contact='ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236'
const site='ts-shop-13'

/** R78 facade78/terrain.py shop_cut, converted from survey ENU to world XYZ. */
function excavation(x:number,z:number){
  const first=Math.min((x-1010.16)/.84,(1029-x)/2,(513-z)/2,(z-487.15)/1.85)
  const second=Math.min((x-1025)/2,(1033-x)/2,(511-z)/2,(z-487.15)/1.85)
  const t=clamp(Math.max(first,second))
  return t*t*(3-2*t)
}

// Full bounds of the old stair, rails and retaining wall. The separate
// roadside kerb ends before x=1009.4. Authored districts stairs are later
// geometry on a different layer and never selected by this function alone.
function old(x:number,y:number,z:number){
  return x>1010.26&&x<1013.48&&z>489.59&&z<502.64&&y> -11.75&&y< -8.14
}
function span(rows:Span[],index:number){
  const prev=rows.at(-1)
  if(prev&&prev[0]+prev[1]===index)prev[1]++
  else rows.push([index,1])
}
export function shopMask(def:WorldDef,root='.'){
  const atlas=def.atlas!,elevation=surfaceFor(def)?.layers?.elevation
  assert.equal(atlas.source,source)
  assert.equal(atlas.geometry.sha256,geometry)
  assert.equal(atlas.contact.sha256,contact)
  // A mounted world already excludes the retired faces and has lower grid
  // samples. Rebuild from the signed source, keeping live elevation conflicts.
  const s=new SurfaceData(gunzipSync(readSpatialAsset(atlas.contact,root),{maxOutputLength:96*1048576})),h=s.shape
  const grid:Edit[]=[],physical:Page[]=[],render:Fragment[]=[]
  for(let z=488;z<=514;z+=h.step)for(let x=1010;x<=1034;x+=h.step){
    const i=(x-h.x+(z-h.z)*s.cols)/h.step
    const before=s.grid[i],after=Math.round(before+excavation(x,z)*Math.min(0,-1138-before))
    if(after!==before)grid.push([i,before,after])
  }
  for(const page of s.pages.get(s.cell(1012,500))!){
    if(page.key!=='surface.wall-ground.31.15')continue
    const a=s.triangles(page),drop:Span[]=[]
    for(let i=0;i<a.length;i+=9){
      if(old(a[i],a[i+1],a[i+2])&&old(a[i+3],a[i+4],a[i+5])&&old(a[i+6],a[i+7],a[i+8]))span(drop,i/9)
    }
    if(drop.length)physical.push({id:page.key,faces:page.length,drop})
  }
  const pages=new SpatialPages(atlas,root)
  for(const ref of pages.near(1021,500,15))for(const b of pages.blocks(ref)){
    const {part:[faces,bx,by,bz,step,material],position:p,ink}=b
    if(material!==0||!(ink instanceof Uint8Array))continue
    const drop:Span[]=[],lower:Edit[]=[]
    function legacy(j:number){return old(bx+step*p[j],by+step*p[j+1],bz+step*p[j+2])}
    for(let i=0;i<faces;i++){
      const j=i*9,v=i*12
      const rgb=ink[v]*65536+ink[v+1]*256+ink[v+2],kind=ink[v+3]
      if((kind===40||kind===41||kind===42||rgb===0x515b5c)&&legacy(j)&&legacy(j+3)&&legacy(j+6)){
        span(drop,i)
      }else if(kind===4||rgb===0xaeaa99){
        for(let k=j;k<j+9;k+=3){
          const x=bx+step*p[k],z=bz+step*p[k+2],before=p[k+1],y=by+step*before
          if(y>=-8||y<=-11.38)continue
          const after=Math.round(before+excavation(x,z)*(-11.38-y)/step)
          if(before===after)continue
          assert.ok(after<before&&after>=-32768)
          lower.push([k/3,before,after])
        }
      }
    }
    if(drop.length||lower.length)render.push({page:ref.page,chunk:b.chunk,fragment:b.fragment,faces,drop,lower})
  }
  if(elevation){
    // A fully retired entrance may span several WSP pages. A partial edit
    // or reshaping a live structural vertex is still an authoring error.
    const retired=replacedEntries({physical,render},elevation)
    for(const r of render){
      for(const [i,n] of r.drop)for(let j=i;j<i+n;j++){
        const part=elevation.component(r.page,r.fragment+j)
        assert.ok(!part||retired.has(part.id),'Conflicting structural face '+part?.id)
      }
      for(const [v] of r.lower)assert.ok(!elevation.component(r.page,r.fragment+Math.floor(v/3)))
    }
  }
  const counts=(rows:{drop:Span[]}[])=>rows.reduce((n,r)=>n+r.drop.reduce((a,b)=>a+b[1],0),0)
  const stats={samples:grid.length,contacts:counts(physical),faces:counts(render),
    vertices:render.reduce((n,r)=>n+r.lower.length,0)}
  assert.equal(physical.length,1)
  assert.equal(stats.samples,140)
  assert.ok(stats.contacts&&stats.faces&&stats.vertices)
  const data={schema:1,site,source,geometry,contact,grid,physical,render,stats}
  return {...data,digest:hash(JSON.stringify(data))}
}
export type ShopMask=ReturnType<typeof shopMask>

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const data=shopMask(compile(loadSources('campus'),'campus'))
  const file=process.argv[2]
  if(file){
    const bytes=Buffer.from(JSON.stringify(data))
    if(existsSync(file))assert.ok(gunzipSync(readFileSync(file)).equals(bytes),'shop-mask-mismatch')
    else writeFileSync(file,gzipSync(bytes,{level:9}),{flag:'wx'})
  }
  console.log(JSON.stringify({digest:data.digest,stats:data.stats,physical:data.physical}))
}
