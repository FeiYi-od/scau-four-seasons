// SPDX-License-Identifier: MIT
// Read the same quantised pages as the browser. Keep the page identity on
// the original triangles so the author can inspect or rebuild an interaction.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {readSpatialAsset} from '../../src/content/compileAtlas'
import type {FixtureFace} from '../../src/content/fixtures'
import type {Vec} from '../../src/content/schema'
import {unpack,type Atlas,type Page} from '../../src/content/surface'

type Chunk=[number,number,number,number,number,number]
type Window=(x:number,y:number,z:number)=>boolean
type Color=(r:number,g:number,b:number,code:number)=>boolean
export function surveyFaces(select:(page:Page)=>Window|undefined,color?:Color){
  const {geometry}:Atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
  const {header,data}=unpack<{pages:Page[]}>(readSpatialAsset(geometry))
  const faces:FixtureFace[]=[]
  let offset=0
  for(const row of header.pages){
    const [level,x,z,,,,,,,,length,hash]=row
    const page=data.subarray(offset,offset+length)
    offset+=length
    const near=select(row)
    if(!near)continue
    const source='scene.wsp#'+level+'/'+x+'/'+z+'@'+hash
    const {header:chunks,data:stream}=unpack<Chunk[]>(gunzipSync(page,{maxOutputLength:32*1024*1024}))
    let at=0
    for(const [n,bx,by,bz,step,kind] of chunks){
      const begin=at
      at+=n*(kind>=2?27:22)
      if(color&&kind!==0)continue
      // The first vertex is absolute in chunk coordinates. The other two
      // encode signed offsets to it, with all 18 byte planes transposed.
      for(let i=0;i<n;i++){
        const j=begin+i+18*n
        if(color&&!color(stream[j],stream[j+n],stream[j+2*n],stream[j+3*n]))continue
        const value=(k:number)=>{
          const j=begin+i+k*2*n
          return (stream[j]|(stream[j+n]<<8))<<16>>16
        }
        const px=bx+step*value(0),py=by+step*value(1),pz=bz+step*value(2)
        if(!near(px,py,pz))continue
        const relative=(k:number):Vec=>[px+step*value(k),py+step*value(k+1),pz+step*value(k+2)]
        faces.push({source,points:[[px,py,pz],relative(3),relative(6)]})
      }
    }
    assert.equal(at,stream.length,'Page layout has changed at '+source)
  }
  return faces
}
