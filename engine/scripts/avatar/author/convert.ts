// SPDX-License-Identifier: MIT
// Blender runs once in a private directory. Only the final checked GLB
// and the optional JSON receipt leave it. No runtime plugin is required.
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {closeSync,openSync,readSync,copyFileSync,existsSync,lstatSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {isAbsolute,delimiter,basename,dirname,extname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {SkinnedMesh} from 'three'
import {channelOf} from '../../../src/view/avatar/expressions'
import {importModel} from '../../../src/view/avatar/import'
import {parts} from '../../../src/view/avatar/model'

const usage='convert.ts model.fbx|model.obj --out player.glb [--map bones.json] [--report report.json] [--forward=Y --up=Z --scale=1] [--blender /path/to/blender]'
const sha=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex')
function check(value:unknown,reason:string):asserts value{if(!value)throw Error(reason)}
function local(path:string,types:string[],limit:number){
  check(types.includes(extname(path).toLowerCase()),'expected-'+types.join('-or-'))
  const stat=lstatSync(path)
  check(stat.isFile()&&stat.size>0&&stat.size<=limit,'invalid-input')
  return realpathSync(path)
}
function output(path:string|undefined,suffix:string){
  check(path&&extname(path).toLowerCase()===suffix,'expected-output-'+suffix)
  const file=resolve(path)
  check(!lstatSync(file,{throwIfNoEntry:false}),'output-exists')
  check(lstatSync(realpathSync(dirname(file))).isDirectory(),'expected-output-directory')
  return file
}

const labels=new Set<string>(parts.filter(p=>p!=='helmet'&&p!=='phone'))
function mapping(file?:string){
  if(!file)return new Map<string,string>()
  const doc=JSON.parse(readFileSync(local(file,['.json'],1024*1024),'utf8'))
  check(doc&&Object.keys(doc).length===1&&doc.bones&&typeof doc.bones==='object'&&!Array.isArray(doc.bones),'expected-bones-map')
  const names=new Map<string,string>(),targets=new Set<string>()
  for(const [key,role] of Object.entries(doc.bones)){
    check(key.trim()&&typeof role==='string'&&labels.has(role),'invalid-bone-role')
    check(!targets.has(role),'duplicate-bone-role')
    targets.add(role)
    names.set(key,role)
  }
  return names
}

function blender(exe:string|undefined,dir:string){
  const name=exe??process.env.BLENDER??(process.platform==='darwin'?'/Applications/Blender.app/Contents/MacOS/Blender':'blender')
  check(/^blender(?:\.exe)?$/i.test(basename(name)),'expected-blender')
  const binary=isAbsolute(name)?name:!exe?(process.env.PATH??'').split(delimiter).filter(isAbsolute)
    .map(dir=>join(dir,process.platform==='win32'?'blender.exe':'blender')).find(existsSync):undefined
  check(binary&&lstatSync(realpathSync(binary)).isFile(),'expected-blender-binary')
  const magic=Buffer.alloc(4),fd=openSync(binary,'r')
  try{readSync(fd,magic)}finally{closeSync(fd)}
  // An executable shell file renamed "blender" is not an importer.
  const signature=process.platform==='win32'?/^4d5a/:process.platform==='darwin'?/^(cafebabe|cafebabf|cffaedfe|feedfacf)$/:/^7f454c46$/
  check(signature.test(magic.toString('hex')),'expected-blender-binary')
  const tool=fileURLToPath(new URL('./convert.py',import.meta.url))
  const env={...process.env,BLENDER_USER_RESOURCES:dir,BLENDER_USER_SCRIPTS:dir,BLENDER_USER_CONFIG:dir,BLENDER_USER_EXTENSIONS:dir}
  const r=spawnSync(binary,['--background','--factory-startup','--offline-mode','--disable-autoexec','--threads','2',
    '--python-exit-code','1','--python',tool,'--',dir],{cwd:dir,env,encoding:'utf8',timeout:240000,maxBuffer:8*1024**2})
  if(r.error)throw r.error
  const report=join(dir,'result.json')
  if(!existsSync(report))throw Error('blender-failed '+(r.stderr||r.stdout||'').slice(-420))
  const result=JSON.parse(readFileSync(report,'utf8'))
  check(r.status===0&&result.ok,result.error??'blender-failed')
  return result
}

function encode(doc:unknown,bin:Buffer){
  const text=Buffer.from(JSON.stringify(doc)),n=(text.length+3)&~3
  const glb=Buffer.alloc(20+n+bin.length,32)
  ;[0x46546c67,2,glb.length,n,0x4e4f534a].forEach((v,i)=>glb.writeUInt32LE(v,4*i))
  text.copy(glb,20)
  bin.copy(glb,20+n)
  return glb
}

/** Rename only joint *nodes*. Vertex weights, joint indices, the bind
 * matrices and image bufferViews stay byte-identical, even when two names swap. */
async function inspect(path:string,map:Map<string,string>){
  check(lstatSync(path).size<=64*1024**2,'glb-over-64MiB')
  const raw=readFileSync(path),n=raw.readUInt32LE(12)
  check(n<=8*1024**2&&raw.readUInt32LE(0)===0x46546c67&&raw.readUInt32LE(8)===raw.length,'invalid-glb')
  const doc=JSON.parse(raw.toString('utf8',20,n+20),(key,value)=>{
    check(key!=='uri','external-resource')
    return value
  })
  const bin=raw.subarray(n+20),images=doc.images??[]
  check(images.length<=64&&images.every((image:{mimeType:string;bufferView:number})=>
    /^image\/(png|jpeg|webp)$/.test(image.mimeType)&&Number.isInteger(image.bufferView)&&doc.bufferViews[image.bufferView]?.byteLength>0),
  'invalid-embedded-image')
  const joints=new Set<number>()
  for(const skin of doc.skins??[])for(const i of skin.joints)joints.add(i)
  const sourceNames=Array.from(joints,i=>String(doc.nodes[i].name??''))
  for(const [key,to] of map){
    check(sourceNames.filter(v=>v===key).length===1,'missing-or-ambiguous-bone '+key)
    check(!doc.nodes.some((node:{name?:string})=>node.name===to&&to!==key&&!map.has(to)),'occupied-bone-name '+to)
  }
  for(const i of joints){
    const joint=doc.nodes[i]
    if(map.has(joint.name))joint.name=map.get(joint.name)
  }
  const maps=(doc.materials??[]).map((m:any)=>{
    const image=(ref?:{index:number})=>ref?doc.textures?.[ref.index]?.source:null
    return {color:image(m.pbrMetallicRoughness?.baseColorTexture),normal:image(m.normalTexture),
      metallicRoughness:image(m.pbrMetallicRoughness?.metallicRoughnessTexture)}
  })
  const names=new Set<string>(),activeBlinks=new Set<string>()
  for(const node of doc.nodes){
    const mesh=doc.meshes[node.mesh]
    if(!mesh)continue
    const weights=node.weights??mesh.weights??[]
    for(const [i,name] of (mesh.extras?.targetNames??[]).entries()){
      names.add(name)
      if(weights[i]>0&&channelOf(name)?.startsWith('blink'))activeBlinks.add(name)
    }
  }
  const bytes=map.size?encode(doc,bin):raw
  check(bytes.length<=64*1024**2&&bytes.readUInt32LE(12)<=8*1024**2,'glb-budget')
  // Node has no browser image decoder. Inspect the same skeleton, topology
  // and morph targets through the real adapter with a material-free copy.
  let probe=bytes
  if(images.length){
    for(const mesh of doc.meshes)for(const p of mesh.primitives)delete p.material
    delete doc.images;delete doc.textures;delete doc.materials;delete doc.samplers
    probe=encode(doc,bin)
  }
  const model=await importModel(Uint8Array.from(probe).buffer)
  try{
    const driven=new Set<string>()
    model.root.traverse(o=>{
      if(!(o instanceof SkinnedMesh))return
      const {skinIndex,skinWeight}=o.geometry.attributes
      for(let i=0;i<skinIndex.count;i++)for(let j=0;j<4;j++)if(skinWeight.getComponent(i,j)>.001)
        driven.add(parts[skinIndex.getComponent(i,j)])
    })
    const missing=['hip','head','armL','armR','sleeveL','sleeveR','handL','handR','thighL','thighR','shinL','shinR','footL','footR'].filter(k=>!driven.has(k))
    return {bytes,maps,rig:{kind:model.kind,title:model.title,sourceNames,applied:Object.fromEntries(map),
      driven:[...driven],missingWeights:missing,shapeKeys:[...names],activeBlinks:[...activeBlinks]},images:images.length}
  }finally{model.dispose?.()}
}

async function main(){
  const s={type:'string'} as const
  const {values:v,positionals:inputs}=parseArgs({allowPositionals:true,options:{
    out:s,report:s,map:s,scale:s,forward:s,up:s,blender:s,help:{type:'boolean'}}})
  if(v.help){console.log(usage);return}
  check(inputs.length===1,usage)
  const input=local(inputs[0],['.fbx','.obj'],256*1024**2),ext=extname(input).toLowerCase()
  const dest=output(v.out,'.glb'),report=v.report?output(v.report,'.json'):undefined
  const scale=Number(v.scale??1),forward=v.forward??'Y',up=v.up??'Z'
  check([forward,up].every(a=>/^-?[XYZ]$/.test(a))&&forward.at(-1)!==up.at(-1),'invalid-axes')
  check(Number.isFinite(scale)&&scale>0,'invalid-scale')
  const map=mapping(v.map)
  const dir=mkdtempSync(join(tmpdir(),'wushan-avatar-'))
  try{
    const copy=join(dir,'input'+ext)
    copyFileSync(input,copy)
    writeFileSync(join(dir,'request.json'),JSON.stringify({root:dirname(input),ext,scale,forward,up}))
    const result=blender(v.blender,dir)
    const {bytes,rig,images,maps}=await inspect(join(dir,'result.glb'),map)
    if(rig.kind==='rigid')result.warnings.push('rigid-only')
    else if(rig.missingWeights.length)result.warnings.push('partial-weights')
    if(rig.activeBlinks.length)result.warnings.push('nonzero-blink')
    if(maps.some((m:{normal:number|null;metallicRoughness:number|null})=>m.normal!=null&&m.normal===m.metallicRoughness))
      result.warnings.push('normal-used-as-metallic-roughness')
    if(images<result.textures.length)result.warnings.push('check-exported-textures')
    const receipt=JSON.stringify({schema:1,...result,rig,source:{format:ext.slice(1),sha256:sha(readFileSync(copy))},
      transform:{forward,up,scale},output:{sha256:sha(bytes),bytes:bytes.length,images,maps}},null,2)+'\n'
    writeFileSync(dest,bytes,{flag:'wx'})
    if(report)writeFileSync(report,receipt,{flag:'wx'})
    process.stdout.write(receipt)
  }finally{rmSync(dir,{recursive:true,force:true})}
}
main().catch(error=>{
  console.error(JSON.stringify({ok:false,error:String(error.message??error)}))
  process.exitCode=1
})
