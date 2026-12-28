// SPDX-License-Identifier: MIT
// Node-side, built from the installed map. Never attach the authoring index
// to a save or a player download. "library" opens the meshes on demand.
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {z} from 'zod'
import {lightingPlan} from '../../scripts/lighting/schedule'
import {assetId,mapDocuments} from '../../scripts/art/inventory.mjs'
import {gateJointParcels,roadParcels} from '../view/roads'
import gate from '../view/gateApron.json'
import {sourcePages} from '../../scripts/inspection/library/catalog'
import {modelRegions} from '../../scripts/campus/model-regions'
import {digest} from '../authoring/storage'
import {ensure} from '../authoring/contract'
import {hash} from '../content/compiler'
import type {WorldDef} from '../content/schema'
import {surfaceFor,type FileRef} from '../content/surface'
import {spatialVolumes} from '../content/compileAtlas'
import {flightInputs,staticModels} from './artSources'
export {staticModels} from './artSources'
import {spraysFor,crownCode} from './siteSprays'
import {plantingFor} from './sitePlantings'
import {family,groveRoot} from '../view/botany/forms'
import kit from '../content/landscape-kit.json'
import elevations from './skylineBays.json'
import exhibits from './exhibits.json'
import type {Exhibit} from '../view/art/printshop'
import apertureData from './apertures.json'
import type {WindowBook} from '../view/surfaceWindows'
import floors from './surfaceDecks.json'
import commons from './commonsDecks.json'
import streetDecks from './streetDecks.json'
import arena from './arenaInstances.json'

const category=z.enum(['model','tree','cover','finish','apron','road','atlas','flight'])
const label=z.string().trim().min(1).max(255)
export const mapArtRequest=z.strictObject({
  schema:z.literal(1),kind:category.optional(),id:label.optional(),asset:label.optional(),
  query:label.optional(),host:label.optional(),shared:z.boolean().optional(),audit:z.boolean().optional(),
  limit:z.int().min(1).max(128).optional(),
  cursor:z.strictObject({filter:label,offset:z.int().nonnegative()}).optional()
})
type Input=z.infer<typeof mapArtRequest>
type ArtRef=FileRef&{id:string}
type Card=FileRef&{model:string}
type Aerial={source:string;projection?:Record<string,string>;geometry:string;contact:string;layers:Record<string,string>;models:Record<string,string>}
type Tile={bytes:number;sha256:string;file:string;places:string[];box:number[]}
type Issue={kind:'stale'|'missing'|'unlisted'|'duplicate'|'invalid';file:string;dependency?:string}
type Use={id:string;count:number;unit:string}
export type ArtItem={kind:z.infer<typeof category>;id:string;name:string;hosts:string[];uses:Use[];
  files:ArtRef[];assets:string[];detail:object}
type Entries=ReturnType<typeof sourcePages>

const namesOf=(d:WorldDef,ids:string[])=>ids.map(id=>d.entities.find(e=>e.id===id)?.name).filter(Boolean)
function sources(asset:string,registry:Entries){
  return (registry.get(asset)??[]).map(({role,file:path,site:s})=>({
    role,site:s.id,codes:s.codes,collection:s.collection,source:s.source,sha256:s.sha256,status:s.status,
    ...(s.projectExport?{projectExport:s.projectExport}:{}),
    model:s.glbSHA256,file:{id:assetId(path),path,sha256:s.digest,bytes:s.bytes}
  }))
}
function get<T>(root:string,name:string):T|undefined{
  const file=join(root,'content/authoring',name+'.json')
  return existsSync(file)?JSON.parse(readFileSync(file,'utf8')):undefined
}
const builders:Record<string,string>={
  jsrf:'scripts/inspection/ascent/jiaosan/install.ts',huize:'scripts/inspection/huize/stage.py',
  s76taishan:'scripts/inspection/shuttle76.mjs'
}
const file=(r:FileRef):ArtRef=>({path:'public/'+r.path,id:assetId('public/'+r.path),bytes:r.bytes,sha256:r.sha256})

export function artDirectory(d:WorldDef,root='.',audit=false){
  const rows:ArtItem[]=[],issues:Issue[]=[],checks=new Map<string,FileRef>()
  const atlas=d.atlas,s=surfaceFor(d)
  const fixed=staticModels(d),campus=d.id==='campus'&&!!atlas
  const volumes=campus?spatialVolumes(atlas.geometry,root).map(v=>({...v,
    files:v.files.map(t=>({...t,id:assetId(t.path)}))})):[]
  const cards=campus?get<Record<string,Card>>(root,'campus-art')??{}:{}
  const docs=campus?mapDocuments(root):[]
  const registry=sourcePages(root,docs,true)
  const regions=campus?modelRegions(d,root)??[]:[]
  const decks:Record<string,typeof floors.archives>=campus?{...floors,...commons}:{}
  const roads:Record<string,typeof floors.archives>=campus?streetDecks:{}
  const roadPath='src/adapters/streetDecks.json'
  const asphalt=kit.streets.asphalt
  const exhibitsPath='src/adapters/exhibits.json'
  const show:Record<string,Exhibit>=campus?exhibits:{}
  const apertures:WindowBook=campus?apertureData:{}
  const aperturePath='src/adapters/apertures.json'
  const finishes=['','封闭窗玻璃','暗色玻璃','透明门窗','外墙砖','马赛克']
  const deckPath=(key:string)=>Object.hasOwn(commons,key)?'src/adapters/commonsDecks.json':'src/adapters/surfaceDecks.json'
  const deckStyles=['','原铺面细纹','浅釉砖','花岗岩','场地草皮','塑胶面层','矿物铺装','沥青路面','植被边坡']
  const instanced=new Map<string,Map<string,Use>>()
  const track=(key:string,id:string,unit:string,n=1)=>{
    const refs=instanced.get(key)??new Map<string,Use>()
    const entry=refs.get(id)??{id,count:0,unit}
    entry.count+=n
    refs.set(id,entry);instanced.set(key,refs)
  }
  const known=new Set(fixed.map(([k])=>k))
  function stale(path:string,dependency:string){issues.push({kind:'stale',file:path,dependency})}
  function check(r:FileRef){
    if(!/^(public\/(models|campus)|content\/authoring)(\/[a-zA-Z0-9_.-]+)+$/.test(r.path)||
       r.path.split('/').some(k=>k==='..'||k==='.')||!Number.isSafeInteger(r.bytes)||r.bytes<1||
       !/^[a-f0-9]{64}$/.test(r.sha256)){
      issues.push({kind:'invalid',file:r.path});return
    }
    const prev=checks.get(r.path)
    if(prev){
      if(prev.bytes!==r.bytes||prev.sha256!==r.sha256)stale(r.path,'conflicting-signatures')
      return
    }
    checks.set(r.path,r)
    if(!audit)return
    const path=join(root,r.path)
    if(!existsSync(path)){issues.push({kind:'missing',file:r.path});return}
    const b=readFileSync(path)
    if(b.length!==r.bytes||hash(b)!==r.sha256)stale(r.path,'content')
  }
  for(const doc of docs){
    if(doc.role==='revision')stale(doc.file,doc.site.id+' / source revision')
    else if(!doc.asset||!known.has(doc.asset))issues.push({kind:'unlisted',file:doc.file,dependency:doc.site.id})
  }
  const byOwner=new Map<string,string>()
  const owners=new Map<string,typeof d.entities>()
  for(const e of d.entities){
    const id=e.view?.asset
    if(!id||!known.has(id))continue
    byOwner.set(e.id,id)
    if(e.view?.kind==='model')owners.set(id,[...owners.get(id)??[],e])
  }
  const baked=new Map<string,string>()
  for(const [asset,model] of fixed){
    const hosts=owners.get(asset)!,card=cards[asset],deck=decks[asset]
    const files=[file(model)],origin=d.index['asset.'+asset]
    const ref=sources(asset,registry)
    for(const item of ref){
      if(item.model&&item.model!==model.sha256)stale(item.file.path,asset)
      files.push(item.file)
    }
    if(card){
      if(card.model!==model.sha256||card.path!=='campus/art/'+asset+'.json.gz')stale('content/authoring/campus-art.json',asset)
      else files.push(file(card))
    }
    const detail=asset==='huize'?d.models.huizeDetail:undefined
    if(detail)files.push(file(detail))
    const used=new Set<string>()
    const surfaceFaces:Record<string,number>={}
    if(deck){
      if(deck.sha256!==model.sha256||Object.hasOwn(floors,asset)&&Object.hasOwn(commons,asset))stale(deckPath(asset),asset)
      else for(const p of deck.parts)for(const [,n,slot,,repeat=1]of p.runs){
        // Authored surfaces get grain over the original colour. Keep the
        // actual number of triangles per finish available to editors.
        const style=deckStyles[slot]
        if(!style){issues.push({kind:'invalid',file:deckPath(asset),dependency:asset});continue}
        const id=slot===2?'floor.porcelain':slot===3?'floor.granite':'floor.authored'
        surfaceFaces[style]=(surfaceFaces[style]??0)+n*repeat
        track(id,asset,'faces',n*repeat);used.add(id)
      }
    }
    // A source mesh can have both a surveyed commons layer and additional
    // nodes in the street survey. Keep the base material record for editors.
    const extra=roads[asset]
    if(extra&&(extra.sha256!==model.sha256||extra.parts.some(p=>
      deck?.parts.some(d=>d.name===p.name)||p.runs.some(r=>r[2]!==asphalt.deck))))stale(roadPath,asset)
    const streetParts=[deck,extra].flatMap((b,i)=>b&&b.sha256===model.sha256?b.parts.flatMap(p=>{
      const faces=p.runs.reduce((n,[,count,slot,,repeat=1])=>n+(slot===asphalt.deck?count*repeat:0),0)
      return faces?[{node:p.name,sourceFaces:faces,definition:i?roadPath:deckPath(asset),
        recipe:'scripts/inspection/sitefit/'+(i?'street_decks':'commons')+'.py'}]:[]
    }):[])
    const street=streetParts.length?{finish:asphalt.id,sourceParts:streetParts,sha256:model.sha256,
      adjustments:s?.layers?.relief?.spec.graded?.filter(q=>q.asset===asset&&q.asphalt).map(q=>({
        node:q.part,regradedVertices:q.asphalt!.length}))}:undefined
    if(street){
      track(asphalt.id,asset,'faces',streetParts.reduce((n,p)=>n+p.sourceFaces,0))
      used.add(asphalt.id)
    }
    const circuit='content/lighting/'+asset+'.json'
    let illumination
    if(existsSync(join(root,circuit))){
      try{
        const plan=lightingPlan.parse(JSON.parse(readFileSync(join(root,circuit),'utf8')))
        if(plan.sha256!==model.sha256)stale(circuit,asset)
        else{
          const sources=plan.parts.filter(p=>p.kind!=='tile')
          track('lighting.practical',asset,'groups',sources.length)
          used.add('lighting.practical')
          illumination={definition:circuit,recipe:'scripts/lighting/practicals.ts',tint:plan.tint,day:plan.day,
            groups:sources.map(({source,node,kind,copies})=>({source,node,kind,copies:copies??1}))}
        }
      }catch{issues.push({kind:'invalid',file:circuit,dependency:asset})}
    }
    const sheet=show[asset]
    let exhibition
    if(sheet){
      if(sheet.sha256!==model.sha256)stale(exhibitsPath,asset)
      else{
        track('exhibit.prints',asset,'plates',sheet.prints.panels.length)
        used.add('exhibit.prints')
        exhibition={definition:exhibitsPath,recipe:'src/view/art/printshop.ts',...sheet}
      }
    }
    const shell=apertures[asset],windowFaces:Record<string,number>={}
    if(shell){
      if(shell.sha256!==model.sha256)stale(aperturePath,asset)
      else for(const p of shell.parts)for(const [,n,slot,,repeat=1]of p.runs){
        const style=finishes[slot]
        if(!style){issues.push({kind:'invalid',file:aperturePath,dependency:asset});continue}
        windowFaces[style]=(windowFaces[style]??0)+n*repeat
        track('facade.authored',asset,'faces',n*repeat);used.add('facade.authored')
      }
    }
    if(baked.has(model.sha256)&&baked.get(model.sha256)!==model.path)
      issues.push({kind:'duplicate',file:model.path,dependency:baked.get(model.sha256)})
    baked.set(model.sha256,model.path)
    const region=regions.find(r=>r.asset===asset)
    rows.push({kind:'model',id:'model.'+asset,name:hosts[0].name??asset,hosts:hosts.map(e=>e.id),
      assets:[asset],uses:hosts.map(e=>({id:e.id,count:model.instances,unit:'instances'})),files,
      detail:{origin,sourcePages:ref,illumination,exhibition,street,
        facade:shell?{definition:aperturePath,recipe:'scripts/inspection/sitefit/apertures.py',faces:windowFaces}:undefined,
        surfaceFaces:deck?surfaceFaces:undefined,definition:deck?deckPath(asset):undefined,
        recipe:builders[asset]??(deck?'scripts/inspection/sitefit/'+(Object.hasOwn(commons,asset)?'commons':'decks')+'.py':undefined),blend:asset==='arena'&&arena.modelSha256===model.sha256?
          {path:arena.blend,sha256:arena.blendSha256}:undefined,
        triangles:model.triangles,instances:model.instances,finishes:[...used],art:!!card,
        loading:detail?'near-detail':region?'regional':'base',bounds:region?.bounds,
        position:hosts[0].p,inspect:{schema:1,asset,layer:'sources'}}})
  }
  for(const asset of Object.keys(cards))if(!known.has(asset))stale('content/authoring/campus-art.json',asset)
  for(const asset of Object.keys(show))if(!known.has(asset))stale(exhibitsPath,asset)
  for(const asset of Object.keys(apertures))if(!known.has(asset))stale(aperturePath,asset)
  for(const asset of Object.keys(decks))if(!known.has(asset))stale(deckPath(asset),asset)
  for(const asset of Object.keys(roads))if(!known.has(asset))stale(roadPath,asset)
  if(campus&&s){
    const trees=(code:number)=>kit.trees[family(code)].id
    for(const ids of s.forest.values())for(const i of ids)track(trees(s.trees[i+5]),'surface.trunk','trees')
    for(const v of plantingFor(atlas)?.trees??[])track(trees(v.code),v.host,'trees')
    for(const v of spraysFor(atlas)?.byId.values()??[])track(trees(crownCode),v.id,'trees')
    for(const e of d.entities){
      const m=/^grounds\.grove-(\d+)$/.exec(e.id)
      if(m)track(trees(groveRoot(+m[1],0,0).code),e.id,'trees')
    }
    const fit=s.layers?.fit
    const transplants=new Map<string,string[]>()
    const finishes=new Map(kit.finishes.flatMap(r=>(r.codes??[r.kind!]).map(code=>[code,r.id] as const)))
    for(const b of fit?.spec.display??[])for(const [,n,code]of b.finish??[]){
      const id=finishes.get(code)
      if(id)track(id,code===85?'site.js':code===86?'site.hs':'site.xy','faces',n)
    }
    const supports=new Map<string,Map<string,number>>()
    for(const page of s.pages.values())for(const part of page){
      if(!part.support||part.layer!=='sitefit')continue
      const id=/^sitefit-([a-z0-9]+)-/.exec(part.kind)?.[1]
      if(!id)continue
      const group=supports.get(id)??new Map<string,number>()
      group.set(part.key,part.length)
      supports.set(id,group)
    }
    for(const {spec:r,data}of fit?.frontages??[]){
      const items=new Set<string>()
      function add(id:string,unit:string){items.add(id);track(id,'apron.'+r.id,unit)}
      for(let i=21;i<r.faces*22;i+=22){
        const id=finishes.get(data[i])
        if(id)add(id,'faces')
      }
      for(let i=r.faces*22+7;i<data.length;i+=10)add(kit.groundcover[data[i]].id,'clumps')
      for(const [i] of r.transplants??[]){
        const proto=trees(s.trees[6*i+5])
        items.add(proto)
        transplants.set(proto,[...transplants.get(proto)??[],'apron.'+r.id])
      }
      const path=r.id==='qnsouth'?'service_lane':r.id==='hscross'?'plaza_seam':'trim'
      const support=Object.fromEntries(supports.get(r.id)??[])
      if(Object.values(support).reduce((a,b)=>a+b,0)!==r.contacts)stale('public/campus/sitefit.bin.gz',r.id+' / supports')
      const definition=r.gallery?'content/authoring/roads/'+r.id+'.json':undefined
      if(definition){
        const declared=get<{gallery?:unknown}>(root,'roads/'+r.id)
        if(!declared?.gallery||digest(declared.gallery)!==digest(r.gallery))stale(definition,'gallery')
      }
      rows.push({kind:'apron',id:'apron.'+r.id,name:r.name,hosts:r.hosts,
        assets:r.hosts.flatMap(h=>byOwner.get(h)??[]),files:[],uses:r.hosts.map(id=>({id,count:1,unit:'frontage'})),
        detail:{...r,definition,support,resources:[...items],recipe:'scripts/inspection/sitefit/'+path+'.py'}})
    }
    const fields:Record<string,[string,string[],string]>={
      eastapproach:['紫荆桥东引道 · 南侧红砖人行道',['district.eastapproach.street'],'east_verges'],
      'ts5-porch':['泰山 5 栋 · 南门草坪',['campus.plot.205502450','district.huijinggate'],'huijing_joints'],
      'ts5-east':['泰山 5 栋 · 东梯铺砖与沥青',['campus.plot.205502450','district.huijinggate'],'huijing_joints'],
      'huijing-square':['汇景北门 · 东门广场',['district.huijinggate'],'east_verges'],
      'huijing-parking':['汇景北门 · 泰山一路停车场',['district.huijinggate'],'east_verges'],
      'xinghu-north':['星湖桥 · 北岸步道与沿湖路',['district.hsroads.bank','district.hsroads.lake','district.hsroads.arch'],'xinghu_shoulders'],
      'xinghu-south':['星湖桥 · 南岸步道与沿湖路',['district.hsroads.lake','district.hsroads.arch'],'xinghu_shoulders'],
      lake:['西园湖侧 · 台阶弯道',['district.hsroads.yard'],'lake_verge'],
      arboretum:['树木园 · 园路入口',['garden.ridge','garden.arboretum'],'project_roads'],
      qnsouth:['教五组团 · 服务路',['campus.plot.957193796'],'service_paint']
    }
    const live=new Map(atlas.layers?.map(r=>[r.path,r.sha256]))
    const addRoad=(id:string,name:string,recipe:string,hosts:string[],data:object,pages:string[])=>{
      rows.push({id:'road.'+id,kind:'road',name,hosts,assets:hosts.flatMap(h=>byOwner.get(h)??[]),
        uses:hosts.map(h=>({id:h,count:1,unit:'connection'})),files:[],
        detail:{...data,recipe,pages:[...new Set(pages)]}})
    }
    if(gate.geometry!==atlas.geometry.sha256)stale('src/view/gateApron.json','geometry')
    addRoad('gate','校门 · 井盖与路面标线','scripts/campus/gate_apron.py',[],
      {definition:'src/view/gateApron.json'},gate.chunks.map(c=>c.page))
    for(const r of roadParcels){
      const path=gateJointParcels.includes(r)?'src/view/grounds/huijingJoints.json':'src/view/roadSurfaces.json'
      if(r.geometry!==atlas.geometry.sha256||!s.roads?.meta.roads.some(w=>w[0]===r.way))stale(path,r.id)
      for(const [key,digest]of Object.entries(r.layers))if(!digest||live.get(key)!==digest)stale(path,r.id+' / '+key)
      const [name,hosts,tool]=fields[r.id]??[r.way,[],'project_roads']
      const n=(slot:number)=>r.chunks.reduce((n,c)=>n+(c.coats??[]).reduce((s,list)=>s+list.slice(1).filter(i=>i===slot).length,0),0)
      const materials:string[]=[]
      for(const [id,count]of [[asphalt.id,n(1)],['path.edge',n(2)],['path.stone',n(3)+r.chunks.reduce((s,c)=>s+(c.paving?.length??0),0)]] as const){
        if(count){track(id,'road.'+r.id,'faces',count);materials.push(id)}
      }
      addRoad(r.id,name,'scripts/inspection/sitefit/'+tool+'.py',hosts,
        {way:r.way,layers:r.layers,definition:path,resources:materials,fragments:r.chunks.length},r.chunks.map(c=>c.page))
    }
    const names=new Map(d.entities.map(e=>[e.id,e.name]))
    for(const [id,name] of [['site.xy','西园'],['site.hs','华山'],['site.js','第三教学楼 · 教三']])names.set(id,name)
    for(const r of rows)names.set(r.id,r.name)
    const append=(kind:'tree'|'cover'|'finish',spec:{id:string;name:string},recipe:string)=>{
      const uses=[...instanced.get(spec.id)?.values()??[]]
      const grouped=[...uses.map(u=>u.id),...transplants.get(spec.id)??[]]
      const refs=grouped.flatMap(key=>rows.filter(r=>['model','apron','road'].includes(r.kind)&&
        (r.id===key||r.kind==='model'&&r.assets.includes(key)||r.hosts.includes(key))))
      const unique=(v:string[])=>[...new Set(v)]
      const hosts=unique([...grouped,...refs.flatMap(r=>r.hosts)])
      const assets=unique(refs.flatMap(r=>r.assets))
      rows.push({kind,id:spec.id,name:spec.name,files:[],assets,hosts,uses,
        detail:{spec,recipe,places:hosts.map(h=>names.get(h)).filter(Boolean),definition:spec.id==='exhibit.prints'?exhibitsPath:spec.id==='lighting.practical'?'content/lighting':spec.id==='facade.authored'?aperturePath:
          spec.id==='floor.authored'?'src/adapters/surfaceDecks.json · src/adapters/commonsDecks.json':'src/content/landscape-kit.json'}})
    }
    for(const item of kit.trees)append('tree',item,'src/view/botany/forms.ts')
    for(const item of kit.groundcover)append('cover',item,'src/view/botany/understory.ts')
    for(const item of kit.finishes)append('finish',item,item.map?'src/view/sitePaint.ts':'src/view/campusMaterials.ts')
    if(instanced.has(asphalt.id))append('finish',asphalt,'src/view/groundPaint.ts')
    if(instanced.has('exhibit.prints'))append('finish',{id:'exhibit.prints',name:'门厅印刷、木作与室内花盆'},'src/view/art/printshop.ts')
    if(instanced.has('lighting.practical'))append('finish',{id:'lighting.practical',name:'原模型灯具、顶灯与局部照明'},'scripts/lighting/practicals.ts')
    if(instanced.has('facade.authored'))append('finish',{id:'facade.authored',name:'建筑窗玻璃、外墙砖与马赛克'},'src/view/surfaceWindows.ts')
    if(instanced.has('floor.authored'))append('finish',{id:'floor.authored',name:'原模型表面 · 保留原分色与接缝'},'src/view/surfaceDecks.ts')
    const add=(id:string,name:string,ref:FileRef,detail:object={})=>rows.push({
      id:'atlas.'+id,kind:'atlas',name,detail,hosts:[],uses:[],assets:[],files:[file(ref)]})
    // The WSP is a logical view assembled by the compiler from a base and revision,
    // not a physical public/campus/scene.wsp. Never mark its shards as leftovers.
    rows.push({id:'atlas.geometry',kind:'atlas',name:'分区底图',files:[],hosts:[],uses:[],assets:[],
      detail:{volumes,logical:{path:atlas.geometry.path,sha256:atlas.geometry.sha256,bytes:atlas.geometry.bytes},pages:atlas.pages.length,bands:atlas.totals}})
    if(elevations.geometry===atlas.geometry.sha256)
      rows.push({id:'facade.context',kind:'finish',name:'周边简化楼体 · 非实测背景立面',files:[],hosts:['atlas.geometry'],
        uses:[],assets:[],detail:{...elevations.summary,surveyed:false,collisions:false,geometry:elevations.geometry,
        definition:'src/adapters/skylineBays.json',recipe:'scripts/inspection/skyline-bays.ts',material:'src/view/skylineBays.ts'}})
    add('contact','地形与接触',atlas.contact)
    if(atlas.navigation)add('navigation','路网',atlas.navigation)
    if(atlas.cover)add('cover','地面覆盖',atlas.cover)
    if(atlas.finishes)add('finishes','地面声学材质',atlas.finishes)
    for(const r of [...atlas.textures,...atlas.layers??[]])add(r.path.split('/').at(-1)!.split('.')[0],r.path,r)

    const aerial=get<Aerial&FileRef>(root,'overflight')
    const sectors=get<{source:Aerial;tiles:Tile[]}>(root,'flight-regions')
    const projection=audit?flightInputs(d).signature:undefined
    const anchors=new Set(d.entities.filter(e=>e.anchor).map(e=>e.id))
    const verify=(item:Aerial,name:string)=>{
      const path='content/authoring/'+name+'.json'
      if(item.source!==atlas.source)stale(path,'source')
      for(const [key,stamp]of Object.entries(projection??{}))
        if(item.projection?.[key]!==stamp)stale(path,'projection.'+key)
      if(item.geometry!==atlas.geometry.sha256)stale(path,'geometry')
      if(item.contact!==atlas.contact.sha256)stale(path,'contact')
      const bound=Object.fromEntries((atlas.layers??[]).map(r=>[r.path,r.sha256]))
      for(const key of new Set([...Object.keys(bound),...Object.keys(item.layers)]))
        if(item.layers[key]!==bound[key])stale(path,key)
      for(const key of new Set([...known,...Object.keys(item.models)]))
        if(!known.has(key)||item.models[key]!==d.models[key]?.sha256)stale(path,key)
    }
    if(!aerial||!sectors)issues.push({kind:'missing',file:'content/authoring/'+(!aerial?'overflight':'flight-regions')+'.json'})
    if(aerial){
      verify(aerial,'overflight')
      rows.push({kind:'flight',id:'flight.base',name:'传送全景',hosts:[],uses:[],assets:[],
        files:[file({...aerial,path:'campus/overflight.bin.gz'})],detail:{recipe:'scripts/inspection/sitefit/overflight.py'}})
    }
    if(sectors){
      verify(sectors.source,'flight-regions')
      for(const id of sectors.tiles.flatMap(t=>t.places))if(!anchors.delete(id))stale('content/authoring/flight-regions.json',id)
      for(const id of anchors)stale('content/authoring/flight-regions.json',id)
      for(const tile of sectors.tiles)rows.push({kind:'flight',id:'flight.'+tile.file.split('.')[0],
        name:(namesOf(d,tile.places)[0]??tile.file)+' · 附近航拍',hosts:tile.places,assets:[],files:[file({...tile,path:'campus/flight/'+tile.file})],
        uses:tile.places.map(id=>({id,count:1,unit:'anchor'})),detail:{box:tile.box,places:namesOf(d,tile.places)}})
    }
  }
  const ids=new Set<string>()
  for(const row of rows){
    ensure(!ids.has(row.id),'duplicate-art-id',{id:row.id})
    ids.add(row.id)
    row.files.forEach(check)
  }
  // Only these two directories are owned exclusively by map art exporters.
  // Orphans are review candidates. An audit never unlinks a contributor file.
  if(campus&&audit)for(const folder of ['public/campus/art','public/campus/flight']){
    if(!existsSync(join(root,folder)))continue
    for(const name of readdirSync(join(root,folder)).sort()){
      const file=folder+'/'+name
      if(name.endsWith('.gz')&&!checks.has(file))issues.push({kind:'unlisted',file})
    }
  }
  const counts=Object.fromEntries(category.options.map(k=>[k,rows.filter(r=>r.kind===k).length]))
  const physical=volumes.flatMap(part=>part.files)
  return {rows,counts,issues,files:checks.size+physical.length,bytes:physical.reduce((n,r)=>n+r.bytes,0)+[...checks.values()].reduce((n,r)=>n+r.bytes,0)}
}

export function searchArt(index:ReturnType<typeof artDirectory>,d:WorldDef,request:Input){
  const {cursor,limit=16,...q}=request
  const {rows,...summary}=index
  const filter=digest({v:d.version,rows,q,issues:summary.issues})
  if(cursor)ensure(cursor.filter===filter,'stale-cursor')
  const term=q.query?.normalize('NFKC').toLowerCase()
  const list=rows.filter(row=>(!q.kind||q.kind===row.kind)&&(!q.id||row.id===q.id)&&
    (!q.asset||row.assets.includes(q.asset))&&(!q.host||row.hosts.includes(q.host))&&
    (q.shared===undefined||q.shared===(row.uses.length>1))&&
    (!term||JSON.stringify(row).normalize('NFKC').toLowerCase().includes(term)))
  const start=cursor?.offset??0
  return {schema:1,map:d.id,version:d.version,...summary,audited:!!q.audit,total:list.length,
    items:list.slice(start,start+limit),next:start+limit<list.length?{offset:start+limit,filter}:undefined}
}
export function mapArt(d:WorldDef,input:unknown,root='.'){
  const q=mapArtRequest.parse(input)
  return searchArt(artDirectory(d,root,q.audit),d,q)
}
