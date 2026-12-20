// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {mkdtemp,readFile,rm,symlink,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {promisify} from 'node:util'
import {inflateSync} from 'node:zlib'
import {main} from '../scripts/avatar/mmd/cli'
import {convertMmd,normalizeTexturePath} from '../scripts/avatar/mmd/convert'
import {sampleMmd} from '../scripts/avatar/mmd/sample'
import {texture} from '../scripts/avatar/mmd/textures'

function bitmap(){
  const bmp=Buffer.alloc(70)
  bmp.write('BM');bmp.writeUInt32LE(70,2);bmp.writeUInt32LE(54,10);bmp.writeUInt32LE(40,14)
  bmp.writeInt32LE(2,18);bmp.writeInt32LE(2,22);bmp.writeUInt16LE(1,26);bmp.writeUInt16LE(24,28)
  // Bottom-up, BGR, two bytes of row padding. The first visible row is red/green.
  bmp.set([255,0,0,255,255,255,0,0,0,0,255,0,255,0,0,0],54)
  return bmp
}

test('MMD / only normalized local diffuse keys reach a texture callback, once per image',async()=>{
  const calls:string[]=[]
  const input=sampleMmd('pmx21','.\\衣装\\cloth.bmp')
  const {glb,report}=await convertMmd(input,{readTexture(key){calls.push(key);return bitmap()}})
  assert.deepEqual(calls,['衣装/cloth.bmp'])
  assert.deepEqual(report.textures,calls)
  assert.deepEqual(report.missing,[])
  const len=new DataView(glb.buffer).getUint32(12,true)
  const doc=JSON.parse(new TextDecoder().decode(glb.subarray(20,20+len)))
  assert.equal(doc.images.length,1)
  assert.equal(doc.images[0].mimeType,'image/png')
  assert.doesNotMatch(JSON.stringify(doc),/"uri":/)
  for(const i of [1,3])assert.equal(doc.materials[i].pbrMetallicRoughness.baseColorTexture.index,0)
  const view=doc.bufferViews[doc.images[0].bufferView]
  const png=Buffer.from(glb.subarray(28+len+view.byteOffset,28+len+view.byteOffset+view.byteLength))
  assert.deepEqual(texture('packed.png',png).data,png)
  assert.deepEqual([...inflateSync(png.subarray(41,41+png.readUInt32BE(33)))],
    [0,255,0,0,255,0,255,0,255,0,0,0,255,255,255,255,255,255])
  const {report:wrapped}=await convertMmd(sampleMmd('pmd','panel.png*env.spa'),{readTexture:async()=>png})
  assert.deepEqual(wrapped.textures,['panel.png'])
  assert.match(wrapped.warnings.join(' '),/球面/)
  png[45]^=1
  assert.throws(()=>texture('broken.png',png),/损坏/)
})

test('MMD / TGA RLE and origin are unpacked within image bounds',()=>{
  const tga=Buffer.alloc(25)
  tga[2]=10;tga[12]=2;tga[14]=1;tga[16]=24;tga[17]=48
  tga.set([1,255,0,0,0,255,0],18)
  const png=Buffer.from(texture('shirt.tga',tga).data)
  assert.deepEqual([...inflateSync(png.subarray(41,41+png.readUInt32BE(33)))],[0,0,255,0,255,0,0,255,255])
  tga[18]=130
  assert.throws(()=>texture('shirt.tga',tga),/损坏/)
  tga[18]=129
  assert.equal(texture('shirt.tga',tga).pixels,2)
  tga.writeUInt16LE(65535,12)
  assert.throws(()=>texture('shirt.tga',tga),/尺寸/)
  const bmp=bitmap();bmp.writeInt32LE(32000,22)
  assert.throws(()=>texture('shirt.bmp',bmp),/尺寸/)
})

test('MMD / traversal, alternate streams, non-image paths and URLs never trigger reads',async()=>{
  const invalid=['../asset.png','dir/../../asset.jpg','..\\x.bmp','/asset.png','\\\\host\\x.tga','C:\\test.png',
    'file:///test.jpg','https://example.invalid/x.png','data:image/png;base64,000','a.png:fork.jpg',
    'tex/%2E%2E/x.png','NUL.png','folder/.. /x.png','bad\x00name.png','src/model.ts']
  for(const p of invalid)assert.throws(()=>normalizeTexturePath(p))
  let reads=0
  for(const key of [invalid[1],invalid[2],invalid[7]]){
    await assert.rejects(convertMmd(sampleMmd('pmx20',key),{readTexture:()=>{reads++;return bitmap()}}),/贴图/)
  }
  assert.equal(reads,0)
  const input=sampleMmd('pmx21','missing.jpg')
  const {report}=await convertMmd(input)
  assert.deepEqual(report.missing,['missing.jpg'])
  assert.ok(report.warnings.length)
  await assert.rejects(convertMmd(input,{strictTextures:true}),/缺少/)
  await assert.rejects(convertMmd(input,{readTexture:()=>Buffer.alloc(12)}),/损坏/)
})

test('MMD / invalid references, cyclic parents, huge counts and truncation are rejected',async()=>{
  const input=sampleMmd('pmd')
  const bad=(change:(v:Buffer)=>void)=>{const bytes=Buffer.from(input);change(bytes);return convertMmd(bytes)}
  await assert.rejects(bad(b=>b.writeUInt32LE(50000000,283)),/顶点/)
  await assert.rejects(bad(b=>b.writeFloatLE(NaN,287)),/坐标/)
  await assert.rejects(bad(b=>b.writeUInt16LE(56321,287+32)),/骨骼/)
  await assert.rejects(bad(b=>b.writeUInt16LE(65535,287+38*b.readUInt32LE(283)+4)),/顶点/)
  await assert.rejects(convertMmd(input,{scale:-1}),/比例/)
  await assert.rejects(convertMmd(Buffer.alloc(20)),/PMX/)
  for(const f of ['pmd','pmx20','pmx21'] as const){
    const data=sampleMmd(f)
    await assert.rejects(convertMmd(data.subarray(0,-1)),/截断/)
    await assert.rejects(convertMmd(data.subarray(0,340)),/截断/)
    await assert.rejects(convertMmd(sampleMmd(f,'',{cycle:true})),/循环/)
  }
})

test('MMD / CLI confines reads to a real model folder and never overwrites an existing GLB',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'wushan-mmd-'))
  try{
    const source=join(dir,'soft shape.pmx'),out=join(dir,'actor.glb'),image=join(dir,'panel.bmp')
    await writeFile(source,sampleMmd('pmx21','panel.bmp'))
    await writeFile(image,bitmap())
    const {stdout}=await promisify(execFile)(process.execPath,['--import','tsx','scripts/avatar/mmd/cli.ts',source,out,'--strict-textures'])
    assert.equal(JSON.parse(stdout).skinned,true)
    const file=await readFile(out)
    const reference=await convertMmd(await readFile(source),{readTexture:bitmap})
    assert.deepEqual(file,Buffer.from(reference.glb))
    await assert.rejects(main([source,out]),{code:'EEXIST'})
    assert.deepEqual(await readFile(out),file)
    await symlink(image,join(dir,'link.bmp'))
    await writeFile(source,sampleMmd('pmx21','link.bmp'))
    await assert.rejects(main([source,join(dir,'failed.glb')]),/安全/)
    await symlink(dir,join(dir,'redirect'),'dir')
    await writeFile(source,sampleMmd('pmx21','redirect/panel.bmp'))
    await assert.rejects(main([source,join(dir,'failed.glb')]),/安全/)
    await assert.rejects(readFile(join(dir,'failed.glb')),{code:'ENOENT'})
  }finally{await rm(dir,{recursive:true,force:true})}
})

test('MMD / a tiny rigid PMX can mix unsigned vertex widths and signed 32-bit empty references',async()=>{
  // One unrigged, three-vertex calibration plate, independently laid out
  // by offsets. Includes the PMX 2.1 rigid, joint and soft-body sections.
  for(const width of [1,4]){
    const b=Buffer.alloc(1024)
    b.write('PMX ');b.writeFloatLE(2.1,4);b.set([8,1,0,width,4,4,4,4,4],8)
    b.writeInt32LE(3,33)
    let k=37
    for(const [x,y] of [[0,0],[0,1],[1,1]]){
      b.writeFloatLE(x,k);b.writeFloatLE(y,k+4);b.writeFloatLE(-1,k+20)
      b.writeInt32LE(-1,k+33)
      k+=41
    }
    b.writeInt32LE(3,k);k+=4
    for(const i of [0,1,2]){b.writeUIntLE(i,k,width);k+=width}
    k+=4
    b.writeInt32LE(1,k);k+=4+8
    for(const color of [1,.4,.2,1]){b.writeFloatLE(color,k);k+=4}
    k+=28+1+20
    b.writeInt32LE(-1,k);b.writeInt32LE(-1,k+4);b.writeInt32LE(-1,k+10)
    k+=14+4
    b.writeInt32LE(3,k);k+=4+4+4+4
    b.writeInt32LE(1,k);k+=4+8+4+61
    b.writeInt32LE(1,k);k+=4+8+1+8+96
    b.writeInt32LE(1,k);k+=4+8+4+125
    b.writeInt32LE(1,k);k+=4+4+width+1
    b.writeInt32LE(1,k);k+=4+width
    const {report}=await convertMmd(b.subarray(0,k))
    assert.equal(report.skinned,false)
    assert.equal(report.vertices,3)
    assert.equal(report.triangles,1)
    assert.match(report.warnings.join(' '),/物理/)
  }
})
