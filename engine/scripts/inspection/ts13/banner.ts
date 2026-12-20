// SPDX-License-Identifier: MIT
/** Validate the two unmodified sets of extruded type, then retire just the
 * archived fragments that project onto their vertices. Never remove the
 * dark backing, green separator, neighbouring fascia or interior hardware. */
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
import {gunzipSync,gzipSync} from 'node:zlib'
import {Box3,Mesh,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile,hash} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'

const root=resolve(process.argv[2])
const data=readFileSync(join(root,'public/models/ts13sign.glb.gz'))
const pack=JSON.parse(readFileSync(join(root,'content/packs/ts13sign.json'),'utf8'))
assert.equal(pack.models.ts13sign,'models/ts13sign.glb.gz')
const model=await new GLTFLoader().parseAsync(Uint8Array.from(gunzipSync(data)).buffer,'')
model.scene.updateMatrixWorld()
const positions:Vector3[]=[]
const parts=[],bounds=new Box3()
let n=0
for(const [lang,text] of [['en','ENTRANCE'],['zh','超市入口']]){
  const mesh=model.scene.getObjectByName('ts13_sign_'+lang)
  assert.ok(mesh instanceof Mesh)
  const {sourceIds,glyphs}=mesh.userData
  assert.deepEqual(sourceIds,['ts-shop-13.entrance.'+lang])
  assert.equal(mesh.userData.text,text)
  assert.equal(glyphs.length,text.length)
  const g=mesh.geometry,index=g.index,p=g.getAttribute('position')
  const area=new Box3(),labels=[]
  let first=0
  for(const [i,char] of [...text].entries()){
    const glyph=glyphs[i]
    assert.equal(glyph.char,char)
    assert.equal(glyph.firstFace,first)
    // The original source gives each outline a front, back and side walls.
    // Every undirected edge must have exactly two neighbours. Missing even
    // one small front triangle invalidates the reconstruction.
    const edges=new Map<string,number>()
    for(let face=first;face<first+glyph.faces;face++)for(let j=0;j<3;j++){
      const a=index.getX(face*3+j),b=index.getX(face*3+(j+1)%3)
      assert.ok(a!==b&&a<p.count&&b<p.count)
      const edge=Math.min(a,b)+'/'+Math.max(a,b)
      edges.set(edge,(edges.get(edge)??0)+1)
    }
    assert.ok(edges.size>0&&[...edges.values()].every(v=>v===2))
    const box=new Box3()
    for(let j=first*3;j<(first+glyph.faces)*3;j++)
      box.expandByPoint(new Vector3().fromBufferAttribute(p,index.getX(j)).applyMatrix4(mesh.matrixWorld))
    labels.push({id:sourceIds[0]+'.'+i,name:text+' · '+(i+1),text:char,font:'shop_letters.json',
      sourceId:sourceIds[0],bounds:[box.min.toArray(),box.max.toArray()],start:first,triangles:glyph.faces})
    area.union(box)
    first+=glyph.faces
  }
  assert.equal(first*3,index.count)
  bounds.union(area)
  parts.push({id:sourceIds[0],name:text,host:'ts13sign.letters',type:'MESH',role:'sign',
    mesh:mesh.name,materials:[0],source:mesh.userData.source,start:0,triangles:first,
    bounds:[area.min.toArray(),area.max.toArray()],draw:[{node:mesh.name,firstFace:0,faces:first}],labels})
  n+=first
  for(let i=0;i<p.count;i++)positions.push(new Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld))
}
assert.equal(n,1284)
const atlas=compile(loadSources('campus'),'campus').atlas!,pages=new SpatialPages(atlas,'.')
const spans:[string,number,number,number][]=[]
let matched=0,maxError=0
for(const ref of pages.near(1018.19,499,4))for(const b of pages.blocks(ref)){
  const {part:[faces,x,y,z,step,m],position:p,ink}=b
  if(m!==0)continue
  for(let i=0;i<faces;i++){
    const k=i*12
    if(ink[k]!==255||ink[k+1]!==244||ink[k+2]!==206||ink[k+3]!==0)continue
    let error=0
    for(let j=i*9;j<i*9+9;j+=3){
      const v=new Vector3(x+p[j]*step,y+p[j+1]*step,z+p[j+2]*step)
      let d=Infinity
      for(const point of positions)d=Math.min(d,point.distanceTo(v))
      error=Math.max(error,d)
    }
    if(error>.0006)continue
    const last=spans.at(-1)
    if(last&&last[0]===ref.page&&last[1]===b.chunk&&last[2]+last[3]===i)last[3]++
    else spans.push([ref.page,b.chunk,i,1])
    maxError=Math.max(error,maxError)
    matched++
  }
}
assert.deepEqual(spans,[['72baedf43e2cea88',50,0,22],['72baedf43e2cea88',50,30,12]])
const cut={schema:1,site:'ts-shop-13-sign',source:atlas.source,geometry:atlas.geometry.sha256,
  contact:atlas.contact.sha256,sha256:hash(data),spans,matched,maxError}
const out=join(root,'cut.json')
if(existsSync(out))assert.deepEqual(JSON.parse(readFileSync(out,'utf8')),cut)
else writeFileSync(out,JSON.stringify(cut)+'\n',{flag:'wx'})
console.log(JSON.stringify(cut))

// Keep the renderer unaware of this optional authoring index.
const id=cut.site,folder=join(root,'authoring')
const page=gzipSync(Buffer.from(JSON.stringify({schema:1,id,glbSHA256:cut.sha256,
  objects:parts,materials:['TS13-lit']})),{level:9})
const site={id,name:'泰山 13 栋 · 超市入口灯箱',zone:'taishan',codes:['TS-025'],collection:'shop.py#fascia',
  parcel:'205502524',prefix:'ts-shop-13.entrance.',asset:'ts13sign',counts:{objects:2,meshes:2,triangles:n,labels:12},
  bounds:[bounds.min.toArray(),bounds.max.toArray()],pivot:bounds.getCenter(new Vector3()).toArray(),
  sha256:'71a57e0856f764bf4e6723498bb32d0284f1f432ee91a242c620ffa41f9dfe08',
  glbSHA256:cut.sha256,digest:hash(page),bytes:page.length}
mkdirSync(folder,{recursive:true})
for(const [name,content] of [[id+'.json.gz',page],['index.json',Buffer.from(JSON.stringify({schema:1,sites:[site]})+'\n')]] as const){
  const file=join(folder,name)
  if(existsSync(file))assert.ok(readFileSync(file).equals(content))
  else writeFileSync(file,content,{flag:'wx'})
}
