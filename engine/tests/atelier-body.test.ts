// SPDX-License-Identifier: MIT
// ATELIER_REOPEN=1 node --import tsx --test tests/atelier-body.test.ts
import assert from 'node:assert/strict'
import {eyeLevel,proportion} from '../src/view/atelier/surface'
import type {Portrait} from '../src/content/portrait'
import {test} from 'node:test'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const {main}=await import(new URL('../scripts/inspection/atelier/export.mjs',import.meta.url).href)

test('Atelier / clothes are opt-in, recipes and existing exports stay separate',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'atelier-dress-'))
  try{
    const dest=join(dir,'qiao.glb'),blend=join(dir,'qiao.blend')
    await assert.rejects(main(['qiao',dest,'--outfit','sprig']),/--body/)
    await assert.rejects(main(['qiao',dest,'--demo']),/--body/)
    await assert.rejects(main(['qiao',dest,'--body','--outfit','../file.glb']),/sprig/)
    await writeFile(blend,'earlier head')
    await assert.rejects(main(['qiao',dest,'--body','--blend']),/已存在/)
    assert.equal(await readFile(blend,'utf8'),'earlier head')
    await assert.rejects(readFile(dest),/ENOENT/)
  }finally{await rm(dir,{recursive:true,force:true})}
})

// Inspect the actual interchange format in addition to Blender's post-import
// evaluation. Vertex indices change at UV boundaries but skinning must survive.
function checkActor(data:Buffer,settings:{appearance:{height:number}},outfit:string,demo:boolean){
  const len=data.readUInt32LE(12)
  const gl=JSON.parse(data.subarray(20,20+len).toString())
  const bin=data.subarray(28+len)
  assert.equal(gl.buffers.length,1)
  assert.equal(gl.buffers[0].uri,undefined)
  const parts=outfit==='pine'?['Body','Face','Hair']:['Body','Collar','Face','Hair']
  assert.equal(gl.images.length,parts.length)
  for(const img of gl.images){
    assert(!img.uri&&img.mimeType==='image/png'&&Number.isInteger(img.bufferView))
  }
  const named=new Map<string,number>(gl.nodes.map((n:{name:string},i:number)=>[n.name,i]))
  assert.equal(gl.skins.length,1)
  const skin=gl.skins[0]
  const jointNames=skin.joints.map((i:number)=>gl.nodes[i].name)
  assert.equal(jointNames.length,44)
  const rig=gl.nodes[named.get('Rig')!]
  assert.equal(rig.extras.wushanOutfit,outfit)
  assert.deepEqual(JSON.parse(rig.extras.wushanPortrait),settings)
  for(const side of ['L','R']){
    for(const bone of ['thigh','shin','foot','clavicle','upper_arm','forearm','hand',
        'index.01','middle.01','ring.01','little.01','thumb.01'])
      assert(jointNames.includes(bone+'.'+side))
  }
  const nodes=gl.nodes.filter((n:{mesh?:number})=>n.mesh!==undefined)
  assert.deepEqual(nodes.map((n:{name:string})=>n.name).sort(),parts)
  const start=(a:{bufferView:number,byteOffset?:number})=>
    (gl.bufferViews[a.bufferView].byteOffset??0)+(a.byteOffset??0)
  let body:Float32Array|undefined
  for(const n of nodes){
    assert.equal(n.skin,0)
    assert.deepEqual(JSON.parse(n.extras.wushanPortrait),settings)
    const mesh=gl.meshes[n.mesh]
    if(n.name==='Face'){
      const materials=mesh.primitives.map((p:{material:number})=>gl.materials[p.material].name)
      assert.deepEqual(materials.sort(),['Cornea','Face · Albedo'])
      assert.deepEqual(mesh.extras.targetNames,['Blink','Speak','Smile'])
      assert.deepEqual(mesh.weights,[0,0,0])
    }
    for(const primitive of mesh.primitives){
      const attr=primitive.attributes
      const pos=gl.accessors[attr.POSITION],j=gl.accessors[attr.JOINTS_0],w=gl.accessors[attr.WEIGHTS_0]
      assert.equal(gl.accessors[attr.TEXCOORD_0].count,pos.count)
      if(n.name==='Face'){
        // The corneas have their own glTF primitive. They should straddle
        // the rig's eye level, while the skin reaches the exact crown height.
        if(gl.materials[primitive.material].name==='Cornea'){
          const {bodyY,lift}=proportion(settings.appearance as Portrait)
          const y=bodyY*(eyeLevel+lift)
          assert(pos.min[1]<y&&pos.max[1]>y&&pos.max[1]-pos.min[1]<.03)
        }else assert.ok(Math.abs(pos.max[1]-settings.appearance.height*.01)<.0005)
      }
      assert.equal(j.count,pos.count)
      assert.equal(w.count,pos.count)
      assert.equal(j.componentType,5121)
      assert.equal(w.componentType,5126)
      const firstJoint=start(j),firstWeight=start(w)
      const rigid=n.name==='Hair'?'head':n.name==='Collar'?'thorax':undefined
      for(let i=0;i<pos.count;i++){
        let sum=0
        for(let k=0;k<4;k++){
          const value=bin.readFloatLE(firstWeight+16*i+4*k)
          const bone=jointNames[bin[firstJoint+4*i+k]]
          assert(value>=0&&value<=1&&bone)
          if(value&&rigid)assert.equal(bone,rigid)
          sum+=value
        }
        assert(Math.abs(sum-1)<1e-5)
      }
      if(n.name==='Body'){
        // The old head above the runtime neckline cannot remain in the body.
        const h=proportion(settings.appearance as Portrait).bodyY
        assert(pos.min[1]>-.001&&pos.min[1]<.001)
        assert(pos.max[1]>1.44*h&&pos.max[1]<1.495*h)
        // Blender can split a different number of vertices at UV and normal
        // seams. Compare expanded triangle corners, not file vertex indices.
        const index=gl.accessors[primitive.indices],base=start(index)
        const xyz=start(pos),norm=start(gl.accessors[attr.NORMAL])
        body=new Float32Array(index.count*6)
        for(let i=0;i<index.count;i++){
          const k=index.componentType===5123?bin.readUInt16LE(base+2*i):bin.readUInt32LE(base+4*i)
          for(let d=0;d<3;d++){
            body[i*6+d]=bin.readFloatLE(xyz+12*k+4*d)
            body[i*6+d+3]=bin.readFloatLE(norm+12*k+4*d)
          }
        }
      }
    }
  }
  if(demo){
    assert.equal(gl.animations.length,1)
    const moving=gl.animations[0].channels.map((c:{target:{node:number}})=>gl.nodes[c.target.node].name)
    for(const name of ['head','neck','thorax','upper_arm.R','forearm.R','hand.R'])assert(moving.includes(name))
  }else assert(!gl.animations?.length)
  assert(body)
  return body
}

function compareTorso(base:Float32Array,wide:Float32Array){
  assert.equal(base.length,wide.length)
  let breadth=0,slope=0,depth=0,shading=0
  for(let i=0;i<base.length;i+=6){
    const dx=Math.abs(wide[i])-Math.abs(base[i]),dy=wide[i+1]-base[i+1],dz=wide[i+2]-base[i+2]
    if(base[i+1]<.98)assert.ok(Math.hypot(dx,dy,dz)<.00001,'lower body must stay put')
    if(dx>.008)breadth++
    if(dy<-.006)slope++
    if(dz<-.004)depth++
    if(Math.hypot(wide[i+3]-base[i+3],wide[i+4]-base[i+4],wide[i+5]-base[i+5])>.02)shading++
  }
  assert(breadth>100&&slope>100&&depth>100&&shading>100,'missing fitted shoulders, back or normals')
}

test('Atelier / dressed actors survive GLB and Blend reload, pose and return to rest',
  {skip:process.env.ATELIER_REOPEN!=='1',timeout:300000},async()=>{
    const dir=await mkdtemp(join(tmpdir(),'atelier-full-'))
    try{
      const cases=[
        {look:'qiao',height:166,build:.94,headSize:1,outfit:'sprig',demo:true},
        {look:'lin',height:205,build:.84,headSize:.88,neckLength:1,neckWidth:-1,faceWidth:1,
          shoulders:-1,scapula:-1,shoulderSlope:-1,outfit:'relay',demo:false},
        {look:'qiao',height:145,build:1.14,headSize:1.15,ears:.7,volume:.65,fringe:-.55,outfit:'relay',demo:false},
        {look:'qiao',height:166,build:.94,headSize:1,shoulders:.87,scapula:.91,shoulderSlope:.8,outfit:'sprig',demo:true},
        {look:'qiao',height:166,build:.94,headSize:1.023,neckLength:-.13,bodyFrame:0,attire:'pine',outfit:'pine',demo:true}
      ]
      let neutral:Float32Array|undefined
      for(const [i,{outfit,demo,...appearance}] of cases.entries()){
        const id='town.'+appearance.look,input=join(dir,'in.json')
        await writeFile(input,JSON.stringify({schema:1,id,appearance}))
        const file=join(dir,'figure-'+i+'.glb')
        const report=await main([input,file,'--body','--blend','--json','--size','512',
          ...(demo?['--demo']:[]),...(i===2?['--outfit',outfit]:[])])
        const settings=JSON.parse(await readFile(report.json,'utf8'))
        assert.equal(settings.id,id)
        assert.deepEqual(Object.keys(settings).sort(),['appearance','id','schema'])
        assert.deepEqual({...settings.appearance,...appearance},settings.appearance)
        const body=checkActor(await readFile(file),settings,outfit,demo)
        if(i===0)neutral=body
        if(i===3)compareTorso(neutral!,body)
        assert.equal(report.rig.neckPairs,39)
        for(const result of [report.rig.blend,report.rig.glb]){
          assert(result.seamMm<.02&&result.hairMm<.02)
          assert(result.armM>.15)
          if(demo)assert(result.demoArmM>.15)
        }
        for(const part of outfit==='pine'?['Face','Hair','Body']:['Face','Hair','Body','Collar'])assert(report[part].coverage>.20)
      }
    }finally{await rm(dir,{recursive:true,force:true})}
  })
