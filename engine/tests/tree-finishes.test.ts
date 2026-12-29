// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import * as T from 'three'
import {compile,hash} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {mapGround} from '../src/adapters/mapGround'
import {surfaceFor} from '../src/content/surface'
import {treeID} from '../src/adapters/treeIdentity'
import {treeRoots} from '../scripts/inspection/library/tree-roots'
import {compileAtlas} from '../src/content/compileAtlas'
import {trunkPaint,plantRegions,dressTrees} from '../src/view/botany/treeStyles'
import profiles from '../src/view/botany/treeProfiles.json'
import {survey,matchCrowns} from '../scripts/inspection/library/tree-check'
import {indexProfile,regionsFor} from '../scripts/inspection/library/tree-profile'
import {sourcePages} from '../scripts/inspection/library/catalog'
import {westTrees} from '../src/view/xiyuanWest'
import {checkNorthBank,checkSeat,checkTreeSeat,newStems,treeSeats,unplantedStock} from './fixtures/hs2-trees'

test('tree kit / paint follows the two measured trunks and the rebuilt verge is free of faceted duplicates',()=>{
  const {surface}=compileAtlas('content/campus/atlas.json')
  const painted=trunkPaint(surface)
  const second=surface.west?.court?treeSeats:[]
  // The original 436 surveyed slots plus 53 additional stock
  // trees. The checkpoint's 328 has an explicit natural bark finish.
  assert.equal(second.length,surface.west?.court?489:0)
  // f0137–0139 show the pair of white collars beside the hospital ramp.
  assert.equal(second.filter(row=>row[4]!==null).length,surface.west?.court?385:0)
  assert.equal(second.filter(row=>row[4]!==null&&row[4]>0).length,surface.west?.court?384:0)
  assert.deepEqual([...unplantedStock.keys()],[323,327,4397])
  assert.equal(second.filter(([id])=>!unplantedStock.has(id)).length,surface.west?.court?486:0)
  assert.equal(second.filter(([id])=>!unplantedStock.has(id)&&id!==328&&id!==4441).length,surface.west?.court?484:0)
  assert.equal(new Set(second.map(row=>row[0])).size,second.length,'duplicate tree in the second survey')
  for(const seat of second){
    checkTreeSeat(surface,seat)
    const [row,,,,wash]=seat
    if(wash===null)assert(!painted.has(row),'paint on bare trunk '+row)
    else assert.equal(painted.get(row),wash,'white collar '+row)
  }
  // Supplemental trees are sent to the renderer separately from the registry.
  if(surface.west?.court){
    const authored=westTrees(surface.west)
    assert.equal(newStems.length,175)
    assert.equal(authored.length,57+newStems.length)
    assert.equal(authored.slice(57).filter(t=>t.white>0).length,137)
    checkNorthBank(surface,authored[224])
    // The relocated boulevard tree now stands on soil beyond the tile edge.
    assert.deepEqual(surface.levels(-793.2,-121.28465).map(q=>q.id),['surface.ground.-25.-4'])
    // Downhill contacts at the trunk perimeter. The two bank trees and
    // the stem by Two all have considerably more cover at the centre.
    for(const [row,radius,step,deck,mm] of [
      [8313,.2628,16,'hs2-outer-1-deck-1',73],
      [11821,.3429,19,'hs2-outer-1-deck-1',89],
      [11865,.22005,15,'hs2-inner-walk2-deck-0',84]
    ] as const){
      const [x,y,z]=surface.trees.subarray(row*6,row*6+3),angle=step*Math.PI/12
      const at=surface.levels(x+radius*Math.cos(angle),z+radius*Math.sin(angle))
      assert(at.some(p=>p.id.startsWith('surface.'+deck+'.')&&
        Math.abs(p.y-y-mm*.001)<=.0051),'downhill root '+row)
    }
    assert.deepEqual(surface.levels(-981.59,-350.16).map(q=>q.id),['surface.ground.-31.-11'])
    for(const [i,seat] of newStems.entries()){
      const {p,h,white,code}=authored[57+i]
      checkSeat(surface,'supplement '+i,p,seat)
      if(seat[7]!==undefined)assert.equal(code,seat[7],'supplement species '+i)
      assert.equal(white,seat[3],'supplement collar '+i)
      assert(white>=0&&white<h,'supplement height '+i)
    }
  }
  // The Huashan frontage uses existing survey rows, separate from the
  // two parcel trunks and newly planted trees. Check the measured bands
  // against their actual final positions and the live forest index.
  const huashan=[
    [8533,-1116.63,-398.51,1.26],[16263,-1176.1,-396.782,1.24],[16265,-1169.12,-400.341,1.17],
    [16252,-1288.778,-299.479,1.13],[16254,-1276.005,-307.38,1.08],[16253,-1265.093,-314.322,1.16],
    [11911,-1248.037,-323.188,1.25],[8404,-1239.527,-327.603,1.19],[16259,-1228.161,-332.369,1.10],
    [16257,-1208.681,-337.469,1.16],[16262,-1203.437,-338.176,1.23],[16260,-1198.362,-338.526,1.09],
    [16261,-1192.718,-338.835,1.27],[12078,-1142.321,-340.965,1.06],
    [8316,-1318.82,-359.39,1.01],[223,-1299.08,-360.62,1.16],[16255,-1266.95,-366.75,1.04],
    [16258,-1258.14,-368.25,1.11],[4333,-1244.8,-374.6,1.07],
    [548,-1008.49551,-416.58478,1.18],[4607,-1046.012,-416.169,1.12],[8584,-1056.192,-419.935,1.08],
    [481,-1063.354,-422.584,1.14],[8583,-1070.799,-425.338,1.07],
    ...second.flatMap(([row,x,,z,wash])=>wash===null?[]:[[row,x,z,wash]]),
    [8581,-1049.6,-332.72,1.23],[4602,-1036.18,-304.4,1.1],[4551,-1050.106,-316.144,1.19],
    [16268,-1057.934,-325.882,1.25],[16267,-1046.618,-309.604,1.17]
  ]
  for(const [row,u,v,wash] of huashan){
    const [x,,z,,height]=surface.trees.subarray(row*6,row*6+5)
    assert.ok(Math.hypot(x-u,z-v)<.001&&wash<height,'trunk '+row)
    if(row===328)assert.equal(wash,0,'natural checkpoint trunk')
    else assert.ok(wash>0,'painted trunk '+row)
    assert.equal(surface.forest.get(surface.cell(x,z))?.filter(k=>k===row*6).length??0,unplantedStock.has(row)?0:1,'tree cell '+row)
  }
  assert.deepEqual([...painted],[[542,1.337],[604,1.337],
    ...surface.saplings.flatMap(({wash},i)=>wash?[[surface.shape.trees+i,wash]]:[]),
    ...huashan.map(([row,,,wash])=>[row,wash])])
  const model=survey('public/models/hsparcel.glb.gz')
  assert.deepEqual(model.review,[])
  const kit=profiles.forest[0]
  assert.equal(hash(readFileSync('public/models/'+kit.asset+'.glb.gz')),kit.sha256)
  const surveyGround=surface.west!.survey
  for(const t of kit.trunks){
    const [u,v,w0]=surveyGround.trees.subarray(6*t.id,6*t.id+3)
    assert.ok(Math.abs(v-surveyGround.height(u,w0))<.006,'survey root '+t.id)
    const [x,y,z,w,h]=surface.trees.slice(6*t.id,6*t.id+5)
    // The relocated stair cuts the coarse ground below the paved landing.
    // Trunk 604 keeps its measured 48 mm inset into the walking surface.
    let root=surface.height(x,z)
    if(t.id===604){
      const paving=surface.levels(x,z).find(p=>p.id.startsWith('surface.hsreal-lower-paving.'))
      assert.ok(paving)
      root=paving.y-.048
    }
    assert.ok(Math.abs(y-root)<.006,'fitted root '+t.id)
    assert.ok(Math.hypot(x-t.x,z-t.z)<.001&&Math.abs(.045*w-t.radius)<.001&&Math.abs(h-t.height)<.001)
  }
})

test('tree kit / mixed export keeps the sculpted palms and every original triangle address',async()=>{
  const profile=profiles.authored[0],b=readFileSync('public/models/'+profile.asset+'.glb.gz')
  for(const p of profiles.authored)assert.deepEqual(indexProfile(p),p)
  const id=hash(b)
  assert.equal(id,profile.sha256)
  const page=JSON.parse(gunzipSync(readFileSync('content/authoring/'+profile.page+'.json.gz')).toString())
  assert.equal(page.glbSHA256,id)
  const spans:number[][]=[]
  for(const row of page.objects){
    const band=profile.stem.includes(row.name)?1:profile.frond.includes(row.name)?2:0
    if(!band)continue
    for(const {node,firstFace,faces} of row.draw){
      assert.equal(node,profile.node)
      const prev=spans.at(-1)
      if(prev?.[2]===band&&prev[0]+prev[1]===firstFace)prev[1]+=faces
      else spans.push([firstFace,faces,band])
    }
  }
  assert.deepEqual(spans,profile.faces)
  const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
  const {scene}=await loader.parseAsync(Uint8Array.from(gunzipSync(b)).buffer,'')
  const object=scene.getObjectByName(T.PropertyBinding.sanitizeNodeName(profile.node)) as T.Mesh
  assert(object?.isMesh)
  const geometry=object.geometry,idx=geometry.index!,original=object.material
  const env={} as Parameters<typeof dressTrees>[3]
  assert.equal(dressTrees(scene,profile.asset,'other',env),0)
  assert.equal(dressTrees(scene,profile.asset,id,env),1)
  assert.equal(dressTrees(scene,profile.asset,id,env),0)
  assert.equal(object.geometry,geometry)
  assert.equal(geometry.index,idx)
  assert.notEqual(object.material,original)
  const bands=geometry.getAttribute('plantBand')
  const counts=[0,0,0]
  for(let i=0;i<idx.count;i+=3)counts[bands.getX(idx.getX(i))]++
  assert.deepEqual(counts,[idx.count/3-27024,6224,20800])
})

test('tree kit / a facade sharing a vertex stays intact',()=>{
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(new Float32Array(12),3))
  g.setIndex([0,1,2,1,2,3])
  assert.equal(plantRegions(g,[[0,1,2]]),undefined)
  assert.equal(plantRegions(g,[[0,3,2]]),undefined)
  assert.equal(plantRegions(g,[[0,1,1],[1,1,2]]),undefined)
  assert.equal(plantRegions(g,[[0,1,1],[0,1,1]]),undefined)
  assert.equal(plantRegions(g,[[1,1,1],[0,1,1]]),undefined)
  assert.equal(plantRegions(g,[]),undefined)
})

test('tree review / distinguish faceted leaves from a green roof, flat ground and a sign',()=>{
  type Leaves=Parameters<typeof matchCrowns>[1]
  const leaves:Leaves=[]
  const stems:Parameters<typeof matchCrowns>[0]=[{base:[0,0,0],radius:.13,height:1.6,node:'post',face:4}]
  for(let i=0;i<8;i++)for(const d of [-1,1]){
    const x=Math.sin(i*.7854),z=Math.cos(i*.7854)
    leaves.push({p:[x,4+d,z],area:.42,node:'model',face:5+i,normal:[x*.8,d*.6,z*.8]})
  }
  assert.equal(matchCrowns(stems,leaves).length,1)
  assert.equal(matchCrowns(stems,leaves.map(q=>({...q,normal:[0,1,0]}))).length,0)
  assert.equal(matchCrowns(stems,leaves.map(q=>({...q,normal:[0,0,1]}))).length,0)
  const roof=survey('public/models/huarui.glb.gz',sourcePages('.'))
  assert.equal(roof.review.length,0)
  assert('identified'in roof&&roof.identified.some(q=>q.crownSource?.role==='roof'))
})

test('tree kit / changed Blender object order rebuilds ranges and missing parts block the candidate',()=>{
  const p={...profiles.authored[0],stem:['stem'],frond:['brush']}
  const part=(name:string,firstFace:number)=>({name,draw:[{node:p.node,firstFace,faces:7}]})
  const page={glbSHA256:'new',objects:[part('brush',32),part('stem',2),part('wall',9),part('brush',25)]}
  assert.deepEqual(regionsFor(p,page,'new'),[[2,7,1],[25,14,2]])
  assert.throws(()=>regionsFor(p,page,'old'),/out of sync/)
  assert.throws(()=>regionsFor({...p,stem:['gone']},page,'new'),/missing tree parts/)
  assert.throws(()=>regionsFor({...p,node:'wall'},page,'new'),/wrong face range/)
  assert.throws(()=>regionsFor(p,{...page,objects:[...page.objects,part('stem',29)]},'new'),/overlapping/)
})

test('tree kit / root index uses the Agent address, preserving planters and transplants',()=>{
  const d=compile(loadSources('campus'),'campus')
  const index=treeRoots(d),{summary,rows,crowns}=index
  const surface=surfaceFor(d)!
  assert.equal(summary.survey,d.atlas!.trees)
  assert.equal(summary.saplings,surface.saplings.length)
  assert.equal(summary.forest,d.atlas!.trees+summary.saplings)
  assert.equal(rows.filter(r=>r.planting).length,summary.saplings)
  for(const [i,source] of surface.saplings.entries()){
    const row=rows[summary.survey+i]
    assert.equal(row.host,source.asset)
    assert.equal(row.source,d.models[source.asset].sha256)
    assert.deepEqual(row.planting,{site:source.site,row:source.row})
    assert.equal(row.relief,undefined)
  }
  assert.equal(summary.count,summary.forest+summary.arena+summary.planted)
  assert.equal(summary.missing,0)
  const held=rows.filter(r=>r.reservedBy)
  assert.equal(held.length,summary.reserved)
  assert.deepEqual(held.filter(r=>r.reservedBy==='tsexpress').map(r=>r.row),[3492,7504,7592,15335,15336,15337,15338])
  assert.deepEqual(held.filter(r=>r.reservedBy==='huijinggate').map(r=>r.row),[3263,3264,15083])
  for(const row of held)assert.equal(row.host,row.reservedBy)
  for(const tree of rows){
    assert.equal(!!tree.addresses,!!tree.from)
    if(!tree.addresses)continue
    const {before,current}=tree.addresses
    assert.deepEqual(new Set([before,current]),new Set(tree.alias?[tree.id,tree.alias]:[tree.id]))
    // The address belongs to the runtime instance. Printing XZ first can
    // change a decimetre tie by one cell. Do not freeze editable positions.
    const i=tree.row!*6
    assert.equal(current,treeID(surface.trees[i],surface.trees[i+2]))
    assert.equal(before,treeID(tree.from![0],tree.from![2]))
    assert.equal(tree.id,tree.street||tree.inherited||tree.host.startsWith('apron.')?before:current)
  }
  const handoff=rows[753]
  assert.equal(handoff.inherited,true)
  assert.equal(handoff.host,'hs053')
  assert.equal(handoff.id,'ground.tree.-8827.-3688')
  assert.equal(handoff.earlier,'ground.tree.-8794.-3688')
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
  assert.ok(summary.transplants>0&&summary.arena>0&&summary.planted>0&&summary.crownOnly>0)
  assert.ok(rows.filter(r=>r.basis==='box').every(r=>r.inset===-.006))
  const planter=rows.find(r=>r.id==='site.tree.js.trees.0')!
  assert.equal(planter.inset,.45)
  assert.ok(planter.residual!==null&&planter.residual>.3)
  const original=rows.find(r=>r.alias&&r.id!==r.alias)!
  assert.ok(original)
  const samples=[original,rows.find(r=>r.basis==='box')!,planter,rows.find(r=>r.basis==='boundary')!]
  for(const {id,p,alias} of [...samples,...crowns.map(r=>({...r,alias:undefined}))]){
    for(const key of alias?[id,alias]:[id]){
      const result=mapGround(d,{schema:1,kind:'tree',id:key})
      assert.ok(result.available)
      assert.equal(result.total,1,key)
      assert.equal(result.items[0].id,id)
      const at=result.items[0].p!
      assert.ok(Math.hypot(at[0]-p[0],at[1]-p[1],at[2]-p[2])<.002,key)
    }
  }
})
