// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import test,{type TestContext} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {SkinnedMesh,Vector3} from 'three'
import {sample} from '../scripts/avatar/sample'
import {createAvatar} from '../src/view/avatar'
import {importModel} from '../src/view/avatar/import'

const blender=process.env.BLENDER??(process.platform==='darwin'?'/Applications/Blender.app/Contents/MacOS/Blender':'blender')
const skip=spawnSync(blender,['--version'],{encoding:'utf8'}).error?.message??false
function fixture(t:TestContext){
  mkdirSync('local',{recursive:true})
  const dir=mkdtempSync(resolve('local/character-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=(name:string)=>join(dir,name)
  const write=(name:string,value:string|Uint8Array)=>writeFileSync(file(name),value)
  function run(input:string,stem:string,...args:string[]){
    return spawnSync(process.execPath,['--import','tsx','scripts/avatar/author/convert.ts',file(input),
      '--out',file(stem+'.glb'),'--report',file(stem+'.json'),...args],{
      encoding:'utf8',env:{...process.env,NODE_NO_WARNINGS:'1'},timeout:120000})
  }
  function reject(input:string,reason:string,...args:string[]){
    const r=run(input,'reject',...args)
    assert.equal(r.status,1,JSON.stringify([input,r.stderr]))
    assert(r.stderr.includes(reason),r.stderr)
    assert(!existsSync(file('reject.glb'))&&!existsSync(file('reject.json')))
  }
  function convert(input:string,stem:string,...args:string[]){
    const r=run(input,stem,...args)
    assert.equal(r.status,0,r.stderr)
    const info=JSON.parse(r.stdout),bytes=readFileSync(file(stem+'.glb'))
    assert.deepEqual(info,JSON.parse(readFileSync(file(stem+'.json'),'utf8')))
    assert.equal(info.output.sha256,createHash('sha256').update(bytes).digest('hex'))
    const text=bytes.toString('utf8',20,20+bytes.readUInt32LE(12)),doc=JSON.parse(text)
    assert(!/"uri"\s*:/.test(text)&&!text.includes(dir))
    assert.equal(doc.buffers.length,1)
    return {info,bytes,doc}
  }
  return {dir,file,write,run,reject,convert}
}

test('character converter rejects executable inputs, ambiguous maps and overwrites before import',t=>{
  const {file,write,reject,run}=fixture(t)
  write('author.blend','test')
  reject('author.blend','expected-.fbx-or-.obj')
  write('fake.obj','o fixture')
  reject('fake.obj','invalid-axes','--up=Y','--forward=-Y')
  reject('fake.obj','invalid-scale','--scale=0')
  write('bones.json',JSON.stringify({bones:{A:'hip',B:'hip'}}))
  reject('fake.obj','duplicate-bone-role','--map',file('bones.json'))
  write('blender','#!/bin/sh\nexit 0\n')
  reject('fake.obj','expected-blender-binary','--blender',file('blender'))
  write('keep.glb','preserve me')
  assert.match(run('fake.obj','keep').stderr,/output-exists/)
  assert.equal(readFileSync(file('keep.glb'),'utf8'),'preserve me')
})

test('character converter stages only named, local assets and reports a bare mesh', {skip},t=>{
  const {file,write,reject,convert}=fixture(t)
  write('script.obj','csh echo unsafe\n')
  reject('script.obj','unsupported-obj-command')
  write('outside.obj','mtllib ../outside.mtl\n')
  reject('outside.obj','unsafe-resource')
  write('invalid.fbx','; FBX 7.4.0\n')
  reject('invalid.fbx','binary-fbx-only')
  const triangle='v 0 0 0\nv 0 1 0\nv 1 0 0\nf 1 2 3\n'
  write('unsafe.obj','mtllib paint.mtl\n'+triangle)
  write('paint.mtl','newmtl paint\nmap_Kd https://example.invalid/file.png\n')
  reject('unsafe.obj','unsafe-resource')
  if(process.platform!=='win32'){
    symlinkSync(file('unsafe.obj'),file('leak.png'))
    write('paint.mtl','newmtl paint\nmap_Kd leak.png\n')
    reject('unsafe.obj','symlink-resource')
  }
  write('paint.mtl','newmtl paint\nKd spectral ../escape.rfl\n')
  reject('unsafe.obj','unsupported-mtl-value')
  write('paint.mtl','newmtl paint\nmap_Kd missing.png\n')
  write('unpainted.obj','mtllib paint.mtl\nusemtl paint\n'+triangle)
  const unpainted=convert('unpainted.obj','unpainted')
  assert(unpainted.info.warnings.includes('missing-image: missing.png'))
  assert.equal(unpainted.info.output.images,0)
  write('bare.obj','mtllib missing.mtl\n'+triangle)
  const {info}=convert('bare.obj','bare')
  assert.equal(info.rig.kind,'rigid')
  assert.equal(info.unassignedFaces,1)
  assert(info.warnings.includes('missing-material'))
  assert(info.warnings.includes('missing-mtl: missing.mtl'))
})

// The only .py file executed during fixture generation is this constant.
const original=String.raw`
import bpy, sys
from pathlib import Path
directory=Path(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(directory/'original.glb'), disable_bone_shape=True,
                          merge_vertices=False, guess_original_bind_pose=True)
rig,=bpy.data.armatures
body,=[o for o in bpy.context.scene.objects if o.type=='MESH']
for src,dst in [('hip','TorsoSocket'),('head','FaceSocket'),('handR','ReachR')]:
    rig.bones[src].name=dst
    assert body.vertex_groups.get(dst)
body.shape_key_add(name='Basis')
key=body.shape_key_add(name='blink_L')
key.value=0.0
i=max(body.data.vertices,key=lambda v:v.co.z).index
key.data[i].co.x+=.001
def fbx(name,embedded=False):
    bpy.ops.export_scene.fbx(filepath=str(directory/name),bake_anim=False,add_leaf_bones=False,
                             path_mode='COPY', embed_textures=embedded,use_mesh_modifiers=False)
fbx('person.fbx')
uv=body.data.uv_layers.new(name='UVMap')
for loop in body.data.loops:
    v=body.data.vertices[loop.vertex_index]
    uv.data[loop.index].uv=(.5+.4*v.co.x,.5*v.co.z)
im=bpy.data.images.new('teal',width=8,height=8)
im.pixels=[.12,.47,.45,1,.91,.5,.11,1]*32
im.filepath_raw=str(directory/'tile.png')
im.file_format='PNG'
im.save()
mat=bpy.data.materials.new('Jacket')
mat.use_nodes=True
tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
tex.image=im
mat.node_tree.links.new(tex.outputs['Color'],mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
body.data.materials.clear()
body.data.materials.append(mat)
fbx('embedded.fbx',True)
(directory/'nested').mkdir()
for target in [directory/'relative.fbx',directory/'nested'/'escape.fbx']:
    bpy.ops.export_scene.fbx(filepath=str(target),bake_anim=False,add_leaf_bones=False,
                             path_mode='RELATIVE',embed_textures=False,use_mesh_modifiers=False)
bpy.ops.wm.obj_export(filepath=str(directory/'person.obj'),export_materials=True,export_uv=True,
                       export_triangulated_mesh=True,path_mode='RELATIVE')
`

test('real Blender FBX and textured OBJ go back through the player adapter', {skip},async t=>{
  const {dir,file,write,reject,convert}=fixture(t)
  write('fixture.py',original)
  write('original.glb',new Uint8Array(sample('standard')))
  const f=spawnSync(blender,['--background','--factory-startup','--disable-autoexec','--offline-mode','--threads','2',
    '--python-exit-code','1','--python',file('fixture.py'),'--',dir],{encoding:'utf8',timeout:120000})
  assert.equal(f.status,0,f.stdout+f.stderr)
  const raw=convert('person.fbx','raw')
  assert.equal(raw.info.rig.kind,'rigid')
  assert(raw.info.rig.sourceNames.includes('FaceSocket'))
  const bones={TorsoSocket:'hip',FaceSocket:'head',ReachR:'handR'}
  write('map.json',JSON.stringify({bones}))
  write('wrong.json',JSON.stringify({bones:{Unknown:'hip'}}))
  reject('person.fbx','missing-or-ambiguous-bone','--map',file('wrong.json'))
  const rig=convert('person.fbx','mapped','--map',file('map.json'))
  assert.deepEqual(rig.info.rig.applied,bones)
  assert.equal(rig.info.rig.kind,'skinned')
  assert.equal(rig.info.weightedVertices,rig.info.vertices)
  assert.deepEqual(rig.info.rig.missingWeights,[])
  assert.deepEqual(rig.info.rig.shapeKeys,['blink_L'])
  assert.deepEqual(rig.info.rig.activeBlinks,[])
  assert(Math.abs(rig.info.heightMetres-1.76)<.0001)
  assert.equal(rig.doc.skins[0].joints.length,16)
  assert(rig.doc.meshes[0].primitives[0].attributes.COLOR_0!==undefined)
  const player=createAvatar(Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer)
  t.after(()=>player.dispose())
  const model=await importModel(Uint8Array.from(rig.bytes).buffer)
  player.root.add(model.root)
  t.after(()=>{player.root.remove(model.root);model.dispose?.()})
  model.update?.(player.rig)
  const mesh=model.root.children[0] as SkinnedMesh
  assert(mesh.isSkinnedMesh)
  const {position,skinIndex}=mesh.geometry.attributes
  const bone=(i:number)=>mesh.skeleton.bones[skinIndex.getX(i)]
  const posed=(i:number)=>mesh.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i))
  const local=(i:number)=>bone(i).worldToLocal(posed(i))
  let hand=-1,foot=-1,head=-1
  for(let i=0;i<position.count;i++){
    const id=bone(i).name
    if(id==='handR'&&(hand<0||position.getX(i)>position.getX(hand)))hand=i
    if(id==='footL'&&(foot<0||position.getY(i)<position.getY(foot)))foot=i
    if(id==='head'&&(head<0||position.getY(i)>position.getY(head)))head=i
  }
  assert(hand>=0&&foot>=0&&head>=0)
  const start=new Vector3()
  for(let tick=0;tick<64;tick++){
    const carry=tick>=32
    player.update({dt:1/60,time:tick/60,speed:carry?0:3.1,strafe:0,grounded:true,vertical:0,
      action:carry?'carry':'free',charge:carry?1:0,looking:.56,release:0,steer:0,pitch:.05,
      carry:carry?[.184,1.78,-.34]:null,ride:null,held:carry?{round:true,halfWidth:.122}:null})
    player.root.updateMatrixWorld(true)
    if(!tick)start.copy(posed(hand))
    assert(Math.abs(local(hand).y+.156)<.002)
    assert(Math.abs(local(foot).y+.105)<.001)
    assert(Math.abs(local(head).y-.21)<.002)
  }
  assert(posed(hand).distanceTo(start)>.5)
  model.firstPerson?.(true)
  const near=mesh.geometry.index!.array.slice(0,mesh.geometry.drawRange.count)
  assert(!near.includes(head)&&near.includes(hand))
  model.setExpression?.({blinkLeft:.7})
  assert(Math.abs(mesh.morphTargetInfluences![0]-.7)<.001)
  model.setExpression?.({blinkLeft:0})
  assert.equal(mesh.morphTargetInfluences![0],0)
  reject('nested/escape.fbx','unsafe-resource')
  const relative=convert('relative.fbx','relative','--map',file('map.json'))
  assert.equal(relative.info.output.maps[0].color,0)
  const baked=convert('embedded.fbx','images','--map',file('map.json'))
  const still=convert('person.obj','static','--forward=X','--up=Z','--scale=.5')
  assert.equal(still.info.rig.kind,'rigid')
  assert(Math.abs(still.info.heightMetres-.88)<.0001)
  for(const x of [baked,still]){
    assert.equal(x.info.output.images,1)
    assert.equal(x.doc.images[0].mimeType,'image/png')
    assert(x.doc.materials[0].pbrMetallicRoughness.baseColorTexture)
  }
  const executablePath=[process.env.CHROME_PATH,chromium.executablePath(),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/chromium','/usr/bin/google-chrome'].find(p=>p&&existsSync(p))
  await t.test('the browser decodes both original textured binaries offline',{skip:!executablePath},async()=>{
    const bundle=await build({stdin:{resolveDir:process.cwd(),contents:`
      import {importModel} from './src/view/avatar/import'
      import {Box3,Vector3} from 'three'
      window.probe=async b=>{
        const m=await importModel(Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer)
        const texture=m.root.children[0].material.map.image
        const d=m.kind==='rigid'?new Box3().setFromObject(m.root).getSize(new Vector3()):null
        const result={kind:m.kind,w:texture.width,h:texture.height,d}
        m.dispose()
        return result
      }`},bundle:true,platform:'browser',write:false})
    const browser=await chromium.launch({executablePath,args:['--disable-gpu']})
    try{
      const page=await browser.newPage({offline:true,serviceWorkers:'block'})
      await page.addScriptTag({content:bundle.outputFiles[0].text})
      for(const x of [baked,still]){
        const loaded=await page.evaluate(s=>(window as any).probe(s),x.bytes.toString('base64'))
        assert.deepEqual([loaded.kind,loaded.w,loaded.h],[x.info.rig.kind,8,8])
        if(loaded.d)assert(loaded.d.z>1.6&&loaded.d.x<.6)
      }
    }finally{await browser.close()}
  })
})
