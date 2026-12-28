// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {drawingInputs} from './impact.sources.mjs'
import {axes,roadImpact} from './impact.roads.mjs'
import {compareLayer,compareRoads,resolveCorners} from './assembly-impact.mjs'
import {plan,report,reuseImpact} from './impact.mjs'

const model=(id,bounds,recipe,sha256='a')=>({
  id:'model.'+id,name:id,kind:'model',files:[{path:'public/models/'+id+'.glb.gz',sha256}],
  detail:{bounds,sourcePages:[{projectExport:recipe}]}
})
const build='src/districts/a/build.py',shared='tools/gamekit/export_x.py'
const house=model('house',[5,2,12,14],{entry:{path:build},modules:[{path:'src/districts/a/window.py'}],
   exporter:{path:shared},parts:[{path:'game/roads/a.ply.gz'}]})
const corner=model('corner',[12,8,14,18]),far=model('other',[50,50,90,91])
const project={id:'a',files:[{path:build}],matches:[
  {id:house.id,path:build,via:'revision',changed:[shared]},
  {id:corner.id,path:'src/districts/a/status.json',via:'site'}]}
const recipes={sources:{native:{sha256:'a'.repeat(64)}},components:[
   {key:'seat',asset:'house'},{key:'foo',source:'native',object:'S',include:['T']},
   {key:'tree',source:'native',collection:'Garden'}]}
const opts={models:[house,corner,far],projects:[project],recipes,flight:[
  {file:'east',box:[6,0,45,25]},{file:'north',box:[-5,5,10,20]}]}

test('ordered sources / a changed interior or list selects the installed owner, not nearby drawings',()=>{
  const manifest='src/districts/a/assembly-inputs.json'
  const interior='src/districts/a/room.py'
  const record={id:house.id,path:build,via:'sha256',basis:'ordered',manifest,inputs:[build,interior]}
  const projects=[{...project,matches:[record]}]
  for(const path of [manifest,interior]){
    const out=plan({...opts,projects,paths:[path]})
    assert.deepEqual(out.trials.map(t=>t.asset),['house'])
    assert.deepEqual(out.unresolved,[])
  }
})

test('export recipe selects the owner, leaves nearby models alone and flags actual compiler drift',()=>{
  for(const path of [build,'src/districts/a/window.py',shared,'game/roads/a.ply.gz']){
    const impact=plan({...opts,paths:[path]})
    assert.equal(impact.trials.length,1)
    const [item]=impact.trials
    assert.equal(item.status,'source-only')
    assert.deepEqual(item.neighbours,['corner'])
    assert.deepEqual(item.components,['seat'])
    assert.deepEqual(item.sectors,['east','north'])
    assert.deepEqual(item.changedInputs,[shared])
    assert.deepEqual(item.trialArgs,['--asset','house'])
    assert.equal(impact.unresolved.length,0)
  }
})

test('site hints, unknown Blender files and assets without bounds cannot claim an export',()=>{
  const result=plan({...opts,paths:['src/districts/a/status.json','models/future.blend']})
  assert.equal(result.trials[0].status,'site-only')
  assert.deepEqual(result.unresolved,['models/future.blend'])
  const unplaced=model('box')
  const item=plan({...opts,models:[unplaced],paths:['engine/public/models/box.glb.gz']}).trials[0]
  assert.equal(item.trialArgs,null)
})

test('moved and removed packages include their entire old footprint',()=>{
  const old=model('house',[-88,-44,-40,-12],null,'before')
  const gone=model('former',[10,21,29,30])
  const result=plan({...opts,oldModels:[old,gone],paths:[build,'engine/public/models/house.glb.gz','engine/public/models/former.glb.gz']})
  const [a,b]=result.trials
  assert.equal(a.status,'retired')
  assert.equal(b.status,'check-export')
  assert.equal(b.binaryChanged,true)
  assert.deepEqual(b.trialArgs,['--box','-102','-58','26','28','--border','0'])
})

test('retired collision and a raised threshold are caught with a byte-identical GLB',()=>{
  const path='engine/public/campus/hsreal.bin.gz'
  const place=n=>({site:'a',asset:'house',sha256:'same',physical:[{drop:[[32,n]]}]})
  const display=n=>[{page:'addr',chunk:2,move:[[1,2,n],[4,3,7]]}]
  const layer=n=>({placements:[place(n)],fit:{display:display(n)}})
  const delta=compareLayer(path,layer(3),layer(27))
  const impact=plan({...opts,oldModels:opts.models,paths:[path],delta})
  assert.equal(impact.trials[0].binaryChanged,false)
  assert.deepEqual(impact.trials[0].evidence[0].fields,['placement'])
  assert.deepEqual(delta.surfaces[0].chunks[0].vertices,[0])
  assert.deepEqual(resolveCorners(delta.surfaces[0],()=>({part:[1,-30,2,1,.001],position:[1000,0,2000]})).box,[-37,-5,-21,11])
})

test('a new signature alone is not another road crossing',()=>{
  const item=(h,point=42)=>({parcels:[{id:'path',geometry:'g',way:'2',layers:{support:h},
    chunks:[{page:'p',chunk:4,frame:[1,0,0,0,.001],ties:[[1,4,point]]}]}]})
  assert.deepEqual(compareRoads(item('a'),item('b')),{surfaces:[],rebound:['path']})
  const diff=compareRoads(item('a'),item('b',47))
  assert.equal(diff.surfaces.length,1)
  assert.throws(()=>resolveCorners(diff.surfaces[0],()=>({part:[3,0,0,0,.001]})),/frame/)
})

test('use the actual base Blender digest, including linked pieces and unit changes',()=>{
  const reuse={schema:1,sources:[{sha256:'a'.repeat(64)},{sha256:'b'.repeat(64)}],
    revision:{index:1,unitChanged:false,changes:[{name:'T',fields:['finish']}]}}
  const info=reuseImpact(reuse,recipes)
  assert.deepEqual(info.components.map(c=>c.scope),['changed','collection-review'])
  assert.deepEqual(info.components[0].fields,['finish'])
  reuse.revision.unitChanged=true
  assert(reuseImpact(reuse,recipes).components.every(c=>c.scope==='units'))
  reuse.sources[0].sha256='c'.repeat(64)
  assert.equal(reuseImpact(reuse,recipes).components.length,0)
  assert.throws(()=>reuseImpact({},recipes),/updated/)
})

test('a catalogue string, unknown path or ambient filename cannot inject CI commands',()=>{
  const evil={...house,name:'<tag>\n::error::fake'}
  const result=plan({...opts,models:[evil],paths:[build,'models/file\n::warning::x']})
  const memo=report(result)
  assert(!memo.includes('::')&&!memo.includes('<tag>'))
})

const digest=b=>createHash('sha256').update(b).digest('hex')
const bytes=obj=>Buffer.from(JSON.stringify(obj))
const geo='src/campus/terrain74/inputs/geo/base.json',nav='engine/public/campus/navigation.bin.gz'
const entries='game/roads/huashan-entries.json'
const box=[-1600,-1152,1600,832]

function stage(roads=[],input={}){
  const body=bytes({roads}),n=Buffer.alloc(4)
  n.writeUInt32LE(body.length)
  const packet=gzipSync(Buffer.concat([n,body]))
  const registry={'engine/content/campus/atlas.json':{navigation:{sha256:digest(packet),bytes:packet.length}},...input}
  return p=>p===nav?packet:Object.hasOwn(registry,p)?bytes(registry[p]):null
}

test('signed drawing inputs retain author and material evidence, not guessed same-name matches',t=>{
  const root=mkdtempSync(join(tmpdir(),'impact-'))
  t.after(()=>rmSync(root,{force:true,recursive:true}))
  const write=(p,b)=>{mkdirSync(dirname(join(root,p)),{recursive:true});writeFileSync(join(root,p),b)}
  const path='src/districts/a/east/ground.py',other='src/districts/b/west/ground.py'
  const config='src/districts/a/east/config.py'
  const input=digest('base'),payload=digest('model')
  write(path,'changed');write(other,'base');write(config,'base')
  const file='content/authoring/districts/east.json.gz'
  const record={schema:1,id:'east',glbSHA256:payload,sources:{[config]:input},materials:['grass','stone'],
    objects:['floor','floor'].map((role,i)=>({role,source:'ground.py',sha256:input,materials:[i],draw:[{faces:12}]}))}
  const body=gzipSync(bytes(record))
  write('engine/'+file,body)
  const drawing={model:payload,role:'drawing',source:'author · src/districts/a/east',site:'east',
    file:{path:file,bytes:body.length,sha256:digest(body)}}
  const m=model('east',[1,2,3,4],null,payload)
  m.detail.sourcePages=[drawing]
  const paths=[path,other,config]
  const links=drawingInputs(root,paths,[m])
  const result=plan({...opts,paths,models:[m],drawings:links})
  assert.deepEqual(result.unresolved,[other])
  const [trial]=result.trials
  assert.equal(trial.status,'source-only')
  assert.deepEqual(trial.changedInputs,[path])
  assert.equal(trial.evidence.find(e=>e.path===config).how,'sha256')
  const proof=trial.evidence.find(e=>e.path===path).drawings[0]
  assert.deepEqual([proof.sourceHash,proof.actual,proof.objects,proof.faces],[input,digest('changed'),2,24])
  assert.deepEqual(proof.materials,['grass','stone'])
  drawing.source='unscoped'
  assert.deepEqual(drawingInputs(root,[other,path],[m]),[])
  write('engine/'+file,bytes({}))
  assert.throws(()=>drawingInputs(root,paths,[m]),/Stale drawing/)
})

test('same-way old and new declarations, active axis, neighbours and flight windows stay distinct',()=>{
  const id='hs.walk.d02.1',line=[id,'',2,'footway',[[8,10],[10,12]]]
  const input=x=>({[entries]:{walksEN:{'d02.1':[[x,-2],[x+1,-4]],unchanged:[[0,1],[2,3]]}}})
  const files={prior:stage([line],input(-33)),latest:stage([line],input(61)),revision:'base'}
  const roads=roadImpact(files,[entries],[],box)
  const result=plan({...opts,paths:[entries],roads})
  assert.equal(result.surfaces.length,1)
  const [row]=result.surfaces
  assert.equal(row.status,'source-only')
  assert.deepEqual(row.previous,row.current)
  assert.deepEqual(row.inputs,[{path:entries,previous:[-33,2,-32,4],current:[61,2,62,4]}])
  assert.deepEqual(row.box,[-47,-12,76,27])
  assert.deepEqual(row.trialArgs,['--box','-47','-12','76','27','--border','0'])
  assert.deepEqual(row.sectors,['east','north'])
  assert.deepEqual(row.neighbours,['corner','house'])
  assert.equal(result.gaps[0].reason,'check-export')
})

test('a context tunnel and campus bridge can have the same way, without sharing a navigation axis',()=>{
  const road=(x,tags,id=5)=>({id,part:0,xy:[[x,1],[x+4,3]],tags,width_m:2})
  const survey={roads:[road(2,{bridge:'yes',layer:'1'})],
    context_roads:[road(100,{tunnel:'yes',foot:'no',layer:'-1'}),road(12,{},400487951)]}
  const roads=[['5.0','',2,'path',[[2,-1],[6,-3]]],['400487951.0','',2,'service',[[12,-1],[16,-3]]]]
  const files={latest:stage(roads,{[geo]:survey}),prior:()=>null}
  const [bridge,tunnel,tea]=roadImpact(files,[geo],[],box).surfaces
  assert.equal(bridge.layer,'1')
  assert.equal(bridge.scope,'roads')
  assert.deepEqual(bridge.box,[-13,-18,21,14])
  assert.equal(tunnel.scope,'context_roads')
  assert.equal(tunnel.foot,'no')
  assert.equal(tunnel.layer,'-1')
  assert.equal(tunnel.current,null)
  assert.deepEqual(tunnel.box,[85,-18,119,14])
  assert.equal(tea.scope,'context_roads')
  assert.deepEqual(tea.current,[11,-4,17,0])
})

test('Huashan bends and paths use EN, links and road cards use XZ; changed world signatures are rejected',()=>{
  const d={ways:[7],pavement:{'7.0':4},lampsEN:{},detours:{},bendsEN:{'7.0':[[3,7],[6,8]]},
    pathsEN:{s:['7.0',null,2,[[1,7],[3,8]]]},approaches:{t:['7.0',[[3,-8],[4,-2]]]}}
  const result=axes('game/roads/huashan.json',bytes(d))
  assert.deepEqual(result.get('way.7.0').bounds,[1,-10,8,-5])
  assert.deepEqual(result.get('way.hs.path.s').bounds,[0,-9,4,-6])
  assert.deepEqual(result.get('way.hs.link.t').bounds,[3,-8,4,-2])
  const path='engine/content/authoring/roads/qnsouth.json'
  const row={id:'road.qnsouth',kind:'road',detail:{way:'7.0',resources:['path.edge'],layers:{'campus/site.bin.gz':'test'}}}
  const files={prior:()=>null,latest:stage([],{[path]:{id:'qnsouth',way:'7.0',width:2,straight:[[0,-2],[3,-4]]}})}
  const [s]=roadImpact(files,[path],[row],box).surfaces
  assert.deepEqual(s.box,[-15,-19,18,13])
  assert.deepEqual(s.projections[0].resources,['path.edge'])
  assert.deepEqual(s.projections[0].layers,['campus/site.bin.gz'])
  const bad=p=>p===nav?Buffer.from('stale'):files.latest(p)
  assert.throws(()=>roadImpact({...files,latest:bad},[path],[],box),/navigation/)
})

test('removed axis retains its old bounds, out-of-frame work cannot emit a trial command',()=>{
  const before=stage([['3.0','',2,'path',[[1,2],[11,4]]]])
  const after=stage([['8.0','',2,'path',[[11,7],[1700,4]]]])
  const roads=roadImpact({prior:before,latest:after,revision:'base'},[nav],[],box)
  const [old,unplaced]=plan({...opts,paths:[nav],roads}).surfaces
  assert.equal(old.status,'retired')
  assert.deepEqual(old.box,[-14,-13,26,19])
  assert.equal(unplaced.trialArgs,null)
  assert.equal(unplaced.reason,'outside-frame')
  assert.equal(roads.gaps[0].reason,'grid-and-portals')
})

test('removed regions without an old catalogue are retained beside moved and unidentified layer entries',()=>{
  const path='engine/public/campus/bank.bin.gz'
  const delta=compareLayer(path,{regions:{house:[-36,0,-20,9],former:[31,1,36,3]},models:{missing:'old'}},
    {regions:{house:[5,2,12,14]}})
  const result=plan({...opts,paths:[path],delta})
  assert.deepEqual(result.trials.map(r=>[r.asset,r.status,r.extent]),[
    ['former','retired',[17,-13,50,17]],['house','assembled',[-50,-14,26,28]]])
  assert.deepEqual(result.gaps,[{path,asset:'missing',reason:'unknown-model'}])
})

test('street palette and frontage recipes identify possible neighbours without claiming a new install',()=>{
  const kit='engine/src/content/landscape-kit.json',recipe='scripts/inspection/sitefit/floor.py'
  const models=[{kind:'road',id:'road.a',detail:{way:'3.0',resources:['path.edge']}},
    {kind:'apron',id:'apron.a',detail:{recipe}}]
  const street=colour=>stage([['3.0','',2,'service',[[1,2],[11,4]]]],{[kit]:{finishes:[],streets:[colour]}})
  const files={prior:street('a'),latest:street('b'),revision:'base'}
  const paths=[kit,'engine/'+recipe]
  const roads=roadImpact(files,paths,models,box)
  const result=plan({...opts,models,paths,roads})
  assert.equal(result.surfaces.length,1)
  assert.equal(result.surfaces[0].status,'source-only')
  assert.deepEqual(result.surfaces[0].inputs.map(i=>i.path),paths)
  assert.deepEqual(result.unresolved,[kit])
  assert.equal(result.gaps[0].reason,'shared-palette')
})
