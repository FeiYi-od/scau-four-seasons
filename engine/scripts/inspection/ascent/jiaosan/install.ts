// SPDX-License-Identifier: MIT
import {existsSync,readFileSync,realpathSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {gunzipSync,gzipSync} from 'node:zlib'
import {SpatialPages} from '../../../../src/adapters/mapGeometryPages'
import {compileAtlas,freshRoads,readSpatialAsset} from '../../../../src/content/compileAtlas'
import {hash} from '../../../../src/content/compiler'
import {ContactLayers,maxLayerBytes} from '../../../../src/content/contactLayers'
import type {Pack} from '../../../../src/content/schema'
import type {SiteCut} from '../../../../src/content/siteCuts'
import {SurfaceData} from '../../../../src/content/surface'
import {encode} from '../encode'
import {anchor,mesh,stairhall} from './model'

const atlasFile='content/campus/atlas.json',path='campus/jsrf.bin.gz',asset='models/jsrf.glb.gz'
const pack:Pack={schema:1,map:'campus',id:'campus.jsrf',title:'教三 · 西楼梯屋面出口（游戏补建）',
  requires:['campus.world'],models:{jsrf:asset},
  entities:[{id:'jsrf.stairhall',name:'教三 · 西楼梯 6F 至 RF',p:anchor,view:{kind:'model',asset:'jsrf'}}]}

// Three detail levels contribute simultaneously. The cap, door returns,
// posts and rails are independent source spans, not one coarse proxy.
const cuts:[string,number,[number,number][]][]=[
  ['c3ce87a6f63f027e',13,[[927,4],[971,16],[1494,4],[1502,4]]],
  ['392b4363ceab0055',9,[[1172,4],[1236,48]]],
  ['392b4363ceab0055',11,[[0,8]]],
  ['2936aa3789e763ff',37,[[108,128]]],
  ['2936aa3789e763ff',47,[[222,2]]],
  ['2936aa3789e763ff',48,[[0,2]]]
]
// Fingerprint only the affected triangles after applying elevations, not
// unrelated building work. The installed layer also pins its actual parent.
const spans:[string,number,[number,number][],string][]=[
  ['building',11424,[[11030,36]],'accb80a22be0dc21b179fe74d7d2e06766f41fe338aec76da3fc35a65e51203a'],
  ['architecture-roof-205503549',51,[[3,2],[9,2]],'f152c2cbb471664514d3799bd12c6b6aaefdfb00bbc6f070f1ebaa457be577a8'],
  ['architecture-edge-205503549',58,[[44,4]],'a970666aec54702a1843a98e63397011903240334164ce68a12c9395c9f626bf']
]

export function buildJiaosan(root='.'){
  const {meta,surface}=compileAtlas(atlasFile,root)
  const parentLayer=meta.layers?.find(f=>f.path==='campus/architecture.bin.gz')?.sha256
  if(!parentLayer||!meta.layers||meta.layers.some(f=>f.path===path))throw Error('jsrf-missing-or-duplicate')
  const pages=new SpatialPages(meta,root)
  const render=cuts.map(([page,chunk,drop])=>{
    const block=pages.blocks(pages.locate({page,chunk,sourceFace:drop[0][0]}))[chunk]
    return {page,chunk,fragment:block.fragment,faces:block.part[0],drop,lower:[]}
  })
  const index=new Map([...surface.pages.values()].flat().map(row=>[row.key,row]))
  const physical=spans.map(([kind,faces,drop,sum])=>{
    const id='surface.'+kind+'.-22.-4',row=index.get(id)
    if(!row||row.length!==faces)throw Error('jsrf-missing-'+id)
    const points=surface.triangles(row)
    const source=Buffer.concat(drop.map(([start,n])=>Buffer.from(points.slice(start*9,(start+n)*9).buffer)))
    if(points.length!==faces*9||hash(source)!==sum)throw Error('jsrf-stale-'+id)
    return {id,faces,drop}
  })
  const triangles=stairhall(),model=mesh(triangles),sha256=hash(model)
  const placement:SiteCut={site:'jiaosan-rf',asset:'jsrf',sha256,grid:[],physical,render}
  // Omit cosmetic pieces and the 718 coplanar tile subdivisions from Rapier.
  const {rows,parts}=encode('jsrf',surface.shape.tile,stairhall(false).filter(f=>f.kind!=='detail'))
  const header=Buffer.from(JSON.stringify({schema:1,name:'jsrf',contact:meta.contact.sha256,geometry:meta.geometry.sha256,
    parentLayer,pages:rows,placements:[placement],supports:['jsrf-deck'],models:{jsrf:sha256}}))
  const size=Buffer.alloc(4);size.writeUInt32LE(header.length)
  const bytes=gzipSync(Buffer.concat([size,header,...parts]),{level:9})
  const ref={path,sha256:hash(bytes),bytes:bytes.length}
  const atlas={...meta,layers:[...meta.layers,ref]}
  const layers=new ContactLayers(atlas,[...meta.layers.map(r=>gunzipSync(readSpatialAsset(r,root),{maxOutputLength:maxLayerBytes})),gunzipSync(bytes)])
  const data=new SurfaceData(gunzipSync(readSpatialAsset(meta.contact,root),{maxOutputLength:96*1048576}),
    freshRoads(meta,root),surface.cover,surface.finishes,layers)
  const proof={schema:1,source:meta.source,parentLayer,ref,placement,triangles:triangles.length,meshBytes:model.length,rows}
  return {atlas,data,model,bytes,pack,proof}
}

/** Install only into a staged copy. Keep volume recipes and unknown
 * manifest fields verbatim as data. Commit the manifest last. */
export function installJiaosan(directory:string){
  const root=realpathSync(directory),atlas=join(root,atlasFile)
  if(root===realpathSync(fileURLToPath(new URL('../../../../',import.meta.url)))||realpathSync(atlas)!==atlas)
    throw Error('jsrf-staging-directory-required')
  const stage=atlas+'.jsrf.tmp'
  const paths=[join(root,'public',asset),join(root,'public',path),join(root,'content/packs/campus.jsrf.json'),join(root,'jsrf-proof.json'),stage]
  if(paths.some(f=>existsSync(f)||realpathSync(dirname(f))!==dirname(f)))throw Error('jsrf-output-conflict')
  const {model,bytes,proof}=buildJiaosan(root)
  const next=JSON.parse(readFileSync(atlas,'utf8'))
  next.layers.push(proof.ref)
  const files=[model,bytes,JSON.stringify(pack)+'\n',JSON.stringify(proof,null,2)+'\n',JSON.stringify(next)+'\n']
  const created:string[]=[]
  try{
    for(const [i,file]of paths.entries()){
      writeFileSync(file,files[i],{flag:'wx'})
      created.push(file)
    }
    renameSync(stage,atlas)
  }catch(error){
    for(const file of created)unlinkSync(file)
    throw error
  }
  return proof
}

if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
  const root=process.argv[2]
  if(!root)throw Error('install.ts STAGED_ROOT')
  console.log(JSON.stringify(installJiaosan(root)))
}
