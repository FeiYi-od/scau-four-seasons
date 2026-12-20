// SPDX-License-Identifier: MIT
// Run explicitly with node --import tsx scripts/art/check-character.ts.
// Only synthetic project geometry enters Blender. No captures or network.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {shapeFixture} from '../../tests/fixtures/avatar-shapes'
import {sample} from '../avatar/sample'

const dir=mkdtempSync(join(tmpdir(),'character-qa-'))
const path=(name:string)=>join(dir,name)
const script=resolve('scripts/art/inspect-character.py')
function blender(...args:string[]){
  execFileSync(process.env.BLENDER??'blender',['--background','--factory-startup','--offline-mode',
    '--disable-autoexec','--python-exit-code','1',...args],{cwd:dir,stdio:'pipe'})
}
function inspect(source:string,out=false){
  const report=source+'.json'
  blender('--python',script,'--',source,'--report',report,...out?['--out',source+'.bind.glb']:[])
  return JSON.parse(readFileSync(path(report),'utf8'))
}
const names=['eyeBlinkLeft','eyeBlinkRight','mouthSmileLeft','eyeLookDown_L']
try{
  writeFileSync(path('source.glb'),new Uint8Array(shapeFixture(names,undefined,'mixamo').bytes))
  blender('--python-expr',`
import bpy
from pathlib import Path
root=Path.cwd()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'source.glb'), disable_bone_shape=True)
scene=bpy.context.scene
scene.frame_start=1
scene.frame_end=11
rig=next(o for o in scene.objects if o.type=='ARMATURE')
mesh=next(o for o in scene.objects if o.type=='MESH')
bone=rig.pose.bones[0]
blink=mesh.data.shape_keys.key_blocks['eyeBlinkLeft']
for frame,value in [(1,0.),(11,1.)]:
    bone.location=(value,0.,0.)
    bone.keyframe_insert('location',frame=frame)
    blink.value=value
    blink.keyframe_insert('value',frame=frame)
scene.frame_set(1)
tree=mesh.data.materials[0].node_tree
image=bpy.data.images.new('test',width=16,height=16)
image.filepath_raw=str(root/'test.png')
image.file_format='PNG'
image.save()
tex=tree.nodes.new('ShaderNodeTexImage')
tex.image=image
shader=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
tree.links.new(tex.outputs['Color'],shader.inputs['Base Color'])
mesh.data.uv_layers.new(name='UV')
bpy.ops.export_scene.fbx(filepath=str(root/'clip.fbx'),embed_textures=True,path_mode='COPY',
    add_leaf_bones=False,use_mesh_modifiers=False,bake_anim_use_all_actions=False,bake_anim_use_nla_strips=False)
bpy.ops.export_scene.gltf(filepath=str(root/'clip.glb'),export_format='GLB',export_apply=False)
`)
  for(const source of ['clip.fbx','clip.glb']){
    const r=inspect(source,true),o=r.output
    assert.equal(r.status,'ok')
    assert.equal(r.geometry.heightM,1.76);assert.equal(r.geometry.weightedRatio,1)
    assert.deepEqual(r.armatures[0].missing,[])
    assert.equal(r.animation.actionCount,2);assert.equal(o.animationClips,0)
    assert.equal(o.triangles,6072);assert.equal(o.jointNames.length,16)
    assert(o.skinnedCandidate&&o.written&&o.rawSkin.weightedRatio===1)
    assert.equal(o.images,1);assert.equal(o.materials,1)
    assert.deepEqual(o.shapeNames,[...names].sort());assert.deepEqual(r.expressions.blink,['L','R'])
    assert.deepEqual(o.webBlockers,[])
  }
  const original=readFileSync(path('clip.glb')),length=original.readUInt32LE(12)
  const doc=JSON.parse(original.subarray(20,20+length).toString())
  const mat=doc.materials[0]
  mat.normalTexture={index:0}
  mat.pbrMetallicRoughness.metallicRoughnessTexture={index:doc.textures.push({source:0})-1}
  const data=Buffer.from(JSON.stringify(doc)),chunk=Buffer.concat([data,Buffer.alloc(-data.length&3,32)])
  const alias=Buffer.concat([original.subarray(0,20),chunk,original.subarray(20+length)])
  alias.writeUInt32LE(alias.length,8);alias.writeUInt32LE(chunk.length,12)
  writeFileSync(path('alias.glb'),alias)
  assert(inspect('alias.glb').issues.some((i:{code:string})=>i.code==='pbr-map-alias'))
  writeFileSync(path('zero.glb'),new Uint8Array(shapeFixture(names,d=>{
    delete d.accessors[d.meshes[0].primitives[0].attributes.WEIGHTS_0].bufferView
  }).bytes))
  const zero=inspect('zero.glb')
  assert.equal(zero.sourceGLB.rawSkin.weightedRatio,0)
  assert(zero.issues.some((i:{code:string})=>i.code==='raw-unweighted'))
  writeFileSync(path('rigid.glb'),new Uint8Array(sample('rigid')))
  assert.deepEqual(inspect('rigid.glb').issues.map((i:{code:string})=>i.code),['missing-rig','blink'])
  assert.throws(()=>inspect('clip.glb',true))
  assert.deepEqual(readFileSync(path('clip.glb')),original)
  console.log('Blender character QA passed: FBX, GLB, rig, weights, clips, PBR, morphs, no overwrite')
}finally{rmSync(dir,{recursive:true,force:true})}
