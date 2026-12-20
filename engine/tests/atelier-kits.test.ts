// SPDX-License-Identifier: MIT
// ATELIER_KITS=1 node --import tsx --test tests/atelier-kits.test.ts
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Box3,Mesh,SkinnedMesh} from 'three'
import {build} from 'esbuild'
import {campusKits,resolvePortrait,styles,type Portrait} from '../src/content/portrait'
import {frameRig} from '../src/view/atelier/frameRig'
import {proportion} from '../src/view/atelier/surface'
import {makeHuman} from '../src/view/avatar/human'
import {coveredByHair} from '../src/view/residentPortrait'
const {main}=await import(new URL('../scripts/inspection/atelier/export.mjs',import.meta.url).href)
const {launch}=await import(new URL('../scripts/chrome.mjs',import.meta.url).href)
const body=Uint8Array.from(gunzipSync(await readFile('public/models/player.bin.gz'))).buffer

type Kit=(typeof campusKits)[number]
const slots:Record<Kit,string[]>={
  pine:[],home:[],sprig:['sprig-collar'],relay:['relay-collar'],
  court:['court-wrap','court-right'],varsity:['knit-collar','knit-left','knit-right'],
  trail:['travel'],scholar:['oxford-collar','oxford-cuffs'],mist:['fleece-hood','fleece-cuffs'],
  kapok:['camp-collar','canvas-sling'],expedition:['field-pack','field-scarf','rolled-sleeves']
}

// Independent measurement of what the live desk actually displays. Go
// through the skin weights as well as the transforms of rigid accessories.
function live(p:Portrait,style:Kit){
  const player=makeHuman(body),skin=player.rig.hip.parent as SkinnedMesh
  const frame=frameRig(skin),bounds:Record<string,number[]>={}
  try{
    player.rig.helmet.visible=player.rig.phone.visible=false
    player.root.rotation.y=Math.PI
    player.root.scale.set(p.build,proportion(p).bodyY,p.build)
    skin.skeleton.pose()
    player.setOutfit(style)
    frame.fit(p.bodyFrame,0,p)
    frame.pose()
    player.root.updateMatrixWorld(true)
    player.root.traverseVisible(m=>{
      if(!(m instanceof Mesh)||m===skin||coveredByHair(m.name))return
      const b=new Box3().setFromObject(m,true)
      assert.ok(!b.isEmpty(),m.name)
      bounds[m.name]=[...b.min.toArray(),...b.max.toArray()]
    })
    return bounds
  }finally{frame.dispose();player.dispose()}
}

test('Atelier / every campus outfit works on both live bodies and the CLI uses the same choices',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'atelier-choices-')),path=join(dir,'keep.glb')
  try{
    await writeFile(path,'preserve')
    assert.deepEqual([...campusKits].sort(),Object.keys(slots).sort())
    for(const style of campusKits){
      await assert.rejects(main(['qiao',path,'--body','--outfit',style]),/已存在/)
      for(const look of ['qiao','lin'] as const){
        const actual=live(resolvePortrait({look}),style)
        assert.deepEqual(Object.keys(actual).sort(),[...slots[style]].sort())
      }
    }
    for(const invalid of ['authored','kite','../logo.png','__proto__',''])
      await assert.rejects(main(['qiao',path,'--body','--outfit',invalid]),/衣装/)
    assert.equal(await readFile(path,'utf8'),'preserve')
  }finally{await rm(dir,{recursive:true,force:true})}
})

async function checkFile(path:string,p:Portrait,style:Kit){
  const bytes=await readFile(path)
  const gl=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString())
  const expected=live(p,style)
  assert.equal(gl.animations.length,1)
  assert.equal(gl.skins.length,1)
  assert.equal(gl.skins[0].joints.length,44)
  const nodes=gl.nodes.filter((n:any)=>n.mesh!==undefined)
  assert.equal(nodes.length,3+slots[style].length)
  for(const node of nodes){
    assert.equal(node.skin,0)
    const mesh=gl.meshes[node.mesh]
    if(node.name==='Hair'){
      const material=gl.materials[mesh.primitives[0].material]
      assert.equal(material.alphaMode??'OPAQUE','OPAQUE')
      assert.equal(material.pbrMetallicRoughness.baseColorFactor?.[3]??1,1)
      assert.equal(material.doubleSided,true)
    }
    if(['Face','Hair','Body'].includes(node.name))continue
    const slot=node.extras.wushanSlot
    assert.ok(Object.hasOwn(expected,slot),slot)
    assert.equal(mesh.primitives.length,1)
    const pos=gl.accessors[mesh.primitives[0].attributes.POSITION]
    const xyz=[...pos.min,...pos.max]
    assert.ok(xyz.every((q,i)=>Math.abs(q-expected[slot][i])<.00001),slot+' left its attachment')
    delete expected[slot]
  }
  assert.equal(Object.keys(expected).length,0)
}

// A valid 44-bone file can still be mapped onto too few drivers on import.
// Exercise the actual browser adapter including its texture and morph budget.
async function roundTrip(files:string[]){
  const {outputFiles}=await build({stdin:{resolveDir:process.cwd(),contents:`
    import {importModel} from './src/view/avatar/import'
    import {parts} from './src/view/avatar/model'
    window.read=async raw=>{
      const fitted=await importModel(Uint8Array.from(atob(raw),c=>c.charCodeAt(0)).buffer)
      const names={}
      try{
        for(const mesh of fitted.root.children){
          const {skinIndex:j,skinWeight:w}=mesh.geometry.attributes
          const keys=new Set()
          for(let i=0;i<j.count;i++)for(let k=0;k<4;k++)
            if(w.getComponent(i,k)>0)keys.add(parts[j.getComponent(i,k)])
          names[mesh.name]=Array.from(keys)
        }
        return {kind:fitted.kind,names}
      }finally{fitted.dispose()}
    }`},bundle:true,write:false,format:'iife'})
  const browser=await launch()
  try{
    const page=await browser.newPage({offline:true,serviceWorkers:'block'})
    await page.addScriptTag({content:outputFiles[0].text})
    for(const path of files){
      const raw=(await readFile(path)).toString('base64')
      const {kind,names}=await page.evaluate((x:string)=>(window as any).read(x),raw)
      assert.equal(kind,'skinned')
      for(const side of ['L','R']){
        for(const segment of ['arm','sleeve','hand','thigh','shin','foot'])
          assert.ok(names.Body.includes(segment+side),path+' lost '+segment+side)
        for(const key of side==='L'?['court-wrap','knit-left']:['court-right','knit-right'])
          if(names[key])assert.deepEqual(names[key],['sleeve'+side])
      }
    }
  }finally{await browser.close()}
}

test('Atelier / reopen 11 kits on both frames with Blender and load the GLBs back into the game',
  {skip:process.env.ATELIER_KITS!=='1',timeout:480000},async()=>{
    const dir=await mkdtemp(join(tmpdir(),'atelier-kits-')),files:string[]=[]
    try{
      let index=0
      for(const bodyFrame of [0,1])for(const kit of campusKits){
        const look=bodyFrame?'lin':'qiao'
        const input=join(dir,'model.json'),dest=join(dir,bodyFrame+'-'+kit+'.glb')
        const fromRoster=kit==='court'&&bodyFrame===0
        const override=!fromRoster&&index%2===1
        const attire=override||fromRoster?'authored':kit
        const appearance={look,attire,style:styles[index++%styles.length],bodyFrame,
          height:kit==='scholar'?(bodyFrame?205:145):bodyFrame?179:166,
          build:kit==='scholar'?(bodyFrame?.84:1.14):bodyFrame?1:.94}
        const doc=fromRoster?{schema:1,id:'town.rain',appearance}:appearance
        await writeFile(input,JSON.stringify(doc))
        const report=await main([input,dest,'--size','512','--demo','--blend','--json','--body',
          ...override?['--outfit',kit]:[]])
        assert.equal(report.rig.style,kit)
        const saved=JSON.parse(await readFile(report.json,'utf8'))
        assert.equal(saved.appearance.attire,fromRoster?'authored':kit)
        assert.deepEqual(JSON.parse(await readFile(input,'utf8')),doc)
        const {collapsed,triangles}=report.Hair
        assert.ok(triangles>0&&collapsed>=0&&triangles/(triangles+collapsed)>=.95)
        for(const check of [report.rig.glb,report.rig.blend]){
          assert.ok(check.returnMm<.1&&check.demoArmM>.15&&check.seamMm<.02&&check.hairMm<.02)
          assert.deepEqual(Object.keys(check.trimMotionMm).sort(),[...slots[kit]].sort())
          for(const slot of slots[kit])assert.ok(check.trimMotionMm[slot]>.5,slot)
        }
        await checkFile(dest,saved.appearance,kit)
        files.push(dest)
      }
      await roundTrip(files)
    }finally{await rm(dir,{recursive:true,force:true})}
  })
