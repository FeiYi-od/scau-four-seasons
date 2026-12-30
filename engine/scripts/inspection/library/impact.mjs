// SPDX-License-Identifier: MIT
// Plan work from explicit input -> export -> assembly links. Read files and
// Git names only. A nearby place or a similar-looking mesh is not ownership.
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join,resolve} from 'node:path'
import {assembly,projectionPath,revisionFiles} from './assembly-impact.mjs'
import {drawingInputs} from './impact.sources.mjs'
import {roadImpact} from './impact.roads.mjs'
import {districtSources} from './upstream.mjs'

const read=p=>JSON.parse(readFileSync(p,'utf8'))
const here=fileURLToPath(new URL('.',import.meta.url))
const sorted=items=>[...new Set(items)].sort()
const key=s=>/^[a-z][a-z0-9_.-]{0,95}$/.test(s)
const box=a=>Array.isArray(a)&&a.length===4&&a.every(Number.isFinite)&&a[0]<a[2]&&a[1]<a[3]
const overlaps=(a,b)=>a[0]<b[2]&&a[1]<b[3]&&a[2]>b[0]&&a[3]>b[1]
const enclose=(rects,margin=0)=>rects.length?[
  ...[0,1].map(i=>Math.floor(Math.min(...rects.map(b=>b[i]))-margin)),
  ...[2,3].map(i=>Math.ceil(Math.max(...rects.map(b=>b[i]))+margin))
]:null

export function pathsBetween(root,base){
  const git=(...args)=>execFileSync('git',['-c','core.fsmonitor=false','-C',root,...args],
      {encoding:'utf8',maxBuffer:32*1024*1024})
  const revision=git('rev-parse','--verify','--end-of-options',base+'^{commit}').trim()
  const files=git('diff','--name-only','--no-renames','--no-ext-diff','--no-textconv','-z',revision,'--')
  return {revision,paths:files.split('\0').filter(Boolean)}
}

function references(row,links){
  const refs=new Map()
  const add=(path,how)=>{if(path&&!refs.has(path))refs.set(path,how)}
  for(const file of row.files)add('engine/'+file.path,file.path.startsWith('public/models/')?'binary':'assembly')
  if(row.detail.recipe)add('engine/'+row.detail.recipe,'recipe')
  if(row.detail.definition)add('engine/'+row.detail.definition,'definition')
  if(row.detail.origin?.file)add('engine/'+row.detail.origin.file,'pack')
  for(const p of row.detail.sourcePages??[]){
    const q=p.projectExport
    if(q){
      add(q.entry?.path,'entry')
      for(const item of q.modules??[])add(item.path,'module')
      add(q.exporter?.path,'exporter')
      for(const item of q.parts??[])add(item.path,'part')
    }
  }
  for(const m of links)if(m.id===row.id){
    add(m.path,m.via)
    if(m.basis==='ordered'){
      add(m.manifest,'definition')
      for(const path of m.inputs)add(path,m.via)
    }
  }
  return refs
}

const comparable=p=>/^(src\/(campus|districts)\/|models\/|tools\/(gamekit|terrain_survey)\/|game\/roads\/|engine\/(public\/(campus|models)|content\/(campus|authoring)|src\/(view\/(roadSurfaces|gateApron|grounds\/huijingJoints)|content\/landscape-kit)|scripts\/inspection\/sitefit\/))/.test(p)
const sourceKinds=new Set(['entry','module','exporter','part','sha256','revision','recipe','definition'])
const bundled=new Set(['binary','assembly','pack','layer'])

// Blender-local bounds cannot be fed to game-space --box. Only the
// approved source digest ties a native selection to a contributor's update.
export function reuseImpact(reuse,recipes){
  const revise=reuse?.revision
  if(!revise||reuse.schema!==1||!Number.isInteger(revise.index)||revise.index<1||
      !reuse.sources?.[revise.index]||!Array.isArray(revise.changes))throw Error('Expected reuse.json with --updated')
  const base=reuse.sources[0],after=reuse.sources[revise.index]
  if(![base,after].every(r=>/^[a-f0-9]{64}$/.test(r.sha256)))throw Error('Incomplete Blender identity')
  const affected=[]
  for(const [source,record] of Object.entries(recipes.sources)){
    if(record.sha256!==base.sha256)continue
    const items=recipes.components.filter(c=>c.source===source)
    for(const c of items){
      const names=new Set([c.object,...(c.include??[])])
      const rows=revise.changes.filter(v=>names.has(v.name))
      const fields=sorted(rows.flatMap(v=>v.fields))
      const scope=revise.unitChanged?'units':c.collection?'collection-review':
          fields.length?'changed':'unchanged'
      affected.push({key:c.key,source,scope,fields})
    }
  }
  return {from:base.sha256,to:after.sha256,unitChanged:revise.unitChanged,
     objectChanges:revise.changes.length,components:affected}
}

export function plan({paths,models,projects,recipes,drawings=[],roads,oldModels=[],oldProjects=[],flight=[],reuse,delta}){
  const changed=sorted(paths)
  const all=new Set(changed),unresolved=new Set(changed.filter(v=>comparable(v)&&!/\.(md|rst|jpg|webp|png)$/i.test(v)))
  const entries=new Map(),review=new Map()
  const remember=(row,links,old)=>{
    if(row.kind!=='model'||!row.id.startsWith('model.')||!key(row.id.slice(6)))return
    const id=row.id.slice(6)
    if(!entries.has(id))entries.set(id,{id,matches:new Map()})
    const entry=entries.get(id)
    entry[old?'past':'live']=row
    for(const [path,how] of references(row,links)){
      if(!all.has(path))continue
      unresolved.delete(path)
      if(!entry.matches.has(path)||!old)entry.matches.set(path,{path,how})
    }
  }
  for(const [list,groups,old] of [[oldModels,oldProjects,true],[models,projects,false]]){
    const links=groups.flatMap(g=>g.matches)
    for(const row of list)remember(row,links,old)
    if(!old)for(const link of links)if(link.via==='revision'){
      const item={asset:link.id.slice(6),entry:link.path,changed:link.changed?.length?link.changed:[link.path]}
      review.set(item.asset,item)
    }
  }
  for(const {id,path,via,...proof} of drawings){
    const asset=id.slice(6),item=entries.get(asset)
    if(!item?.live)continue
    unresolved.delete(path)
    const evidence=item.matches.get(path)??{path,how:via}
    evidence.drawings??=[]
    evidence.drawings.push(proof)
    item.matches.set(path,evidence)
    if(via==='revision'){
      const prior=review.get(asset)
      review.set(asset,{asset,entry:prior?.entry??path,changed:sorted([...(prior?.changed??[]),path])})
    }
  }
  const gaps=[...(roads?.gaps??[])]
  for(const m of delta?.models??[]){
    if(!entries.has(m.asset)&&key(m.asset)&&box(m.previous)&&!m.current){
      // The old layer can still supply the exact removed footprint even
      // without --previous. Do not invent its payload, author or name.
      entries.set(m.asset,{id:m.asset,matches:new Map(),
        past:{name:m.asset,files:[],detail:{bounds:m.previous}}})
    }
    const item=entries.get(m.asset)
    if(!item)gaps.push({path:m.path,asset:m.asset,reason:'unknown-model'})
    if(item){
      item.matches.set(m.path,{path:m.path,how:'layer',fields:m.fields})
      if(box(m.previous))item.before=m.previous
    }
  }
  const trials=[]
  for(const [id,row] of entries){
    const evidence=[...row.matches.values()]
    if(!evidence.length)continue
    const before=row.past?.detail.bounds??row.before,now=row.live?.detail.bounds
    const extent=enclose([before,now].filter(box),14)
    const source=evidence.some(v=>sourceKinds.has(v.how)),installed=evidence.some(v=>bundled.has(v.how))
    const payload=record=>record?.files.find(v=>v.path.startsWith('public/models/'))?.sha256
    const hasPair=!!row.past&&!!row.live&&!!payload(row.past)&&!!payload(row.live)
    const status=!row.live?'retired':source&&!installed?'source-only':!source&&!installed?'site-only':
        source?'check-export':'assembled'
    const neighbours=extent?[...oldModels,...models].filter(m=>m.kind==='model'&&m.id!=='model.'+id&&
        box(m.detail.bounds)&&overlaps(extent,m.detail.bounds)).map(m=>m.id.slice(6)):[]
    const sectors=extent?flight.filter(s=>box(s.box)&&overlaps(extent,s.box)).map(s=>s.file):[]
    const components=recipes.components.filter(c=>c.asset===id).map(c=>c.key)
    const assetArgs=['--asset',id]
    const moved=box(before)&&box(now)&&before.some((n,i)=>n!==now[i])
    const trialArgs=!extent?null:box(now)&&!moved?assetArgs:['--box',...extent.map(String),'--border','0']
    trials.push({asset:id,name:(row.live??row.past).name,status,evidence,
       binaryChanged:hasPair?payload(row.past)!==payload(row.live):null,
       previous:box(before)?before:null,current:box(now)?now:null,extent,trialArgs,
       neighbours:sorted(neighbours),sectors:sorted(sectors),components:sorted(components),
       roads:models.filter(m=>m.kind==='road'&&m.assets?.includes(id)).map(m=>({id:m.id,way:m.detail.way})),
       finishes:row.live?.detail.surfaceFaces,
       changedInputs:review.get(id)?.changed??[]})
  }
  trials.sort((a,b)=>a.asset<b.asset?-1:a.asset>b.asset?1:0)
  for(const path of roads?.handled??[])unresolved.delete(path)
  // Runtime indexes and generated tiles travel with the affected source.
  // Do not present each derived file as a new unowned building.
  const derivatives=sorted([...unresolved].filter(p=>/^engine\/(public\/campus\/(flight\/sector--?\d+--?\d+|overflight)\.bin\.gz|content\/authoring\/(overflight|flight-regions)\.json)$/.test(p)))
  const shared=sorted([...unresolved].filter(p=>p==='engine/content/campus/atlas.json'||p==='engine/content/campus/checkpoints.json'||
      /^engine\/content\/authoring\/[\w/-]+\/index\.json$/.test(p)||delta?.models.some(m=>m.path===p&&entries.has(m.asset))||delta?.surfaces.some(s=>s.path===p)))
  for(const path of [...derivatives,...shared])unresolved.delete(path)
  const projectsToInspect=[]
  for(const p of projects){
    const paths=p.files.map(f=>f.path).filter(path=>unresolved.has(path))
    if(paths.length)projectsToInspect.push({project:p.id,paths,candidates:sorted(p.matches.map(m=>m.id))})
  }
  const referencesToReview=Object.entries(recipes.sources).filter(([,r])=>all.has(r.reference))
      .map(([source,r])=>({source,path:r.reference,
          components:recipes.components.filter(c=>c.source===source).map(c=>c.key)}))
  const surfaces=[...(delta?.surfaces??[]),...(roads?.surfaces??[])].map(r=>({...roads?.details?.get(r.way),...r,
    trialArgs:r.box?['--box',...r.box.map(String),'--border','0']:null,
    neighbours:r.box?sorted([...oldModels,...models].filter(m=>m.kind==='model'&&box(m.detail.bounds)&&overlaps(r.box,m.detail.bounds)).map(m=>m.id.slice(6))):[],
    sectors:r.box?sorted(flight.filter(s=>box(s.box)&&overlaps(r.box,s.box)).map(s=>s.file)):[]
  }))
  return {schema:1,paths:changed,trials,derivatives,shared,surfaces,rebound:delta?.rebound??[],geometryMatched:delta?.geometryMatched,unresolved:sorted(unresolved),projectsToInspect,
    gaps,referencesToReview,sourceDrift:[...review.values()],
    ...(reuse?{blender:reuseImpact(reuse,recipes)}:{})}
}

const reasons={
  'check-export':'新输入与已登记的导出指纹不一致，先核对来源与换版',
  'shared-map':'另查建筑、岸线和地皮。校外同号路不复用校内导航',
  'grid-and-portals':'另查成本格与分区连接，轴线相同仍可能改变通行',
  'shared-palette':'共享材质影响范围还需查 WSP、地被与未登记铺装',
  'missing-extent':'缺少有效范围，请提供控制点',
  'unknown-model':'旧层未能对应现有模型，请复查旧址和退役接触',
  'outside-frame':'超出试烘焙范围，请按已测边界分段核对',
  'no-navigation':'没有同号的现役校内导航段'
}
const labels={'retired':'只在上次目录找到','source-only':'仅上游输入变化','site-only':'仅地点关联',
              'check-export':'核对导出和装配版本','assembled':'装配文件变化'}
export function report(result){
  const lines=['# 五山 · 试装影响',
    '',result.omitted?'本地没有比较基线，仅列出当前版本的来源差异。':
    '纳入 '+result.paths.length+' 个变动路径。关联 '+result.trials.length+' 个模型、'+result.surfaces.length+' 处道路与接缝，另有 '+result.unresolved.length+' 条路径需人工定位。',
    '','以下命令在 engine/ 执行，只试烘焙运行版。上游修改先导出并完成装配。空间相邻只表示检查范围。']
  const text=s=>String(s).replace(/[^\p{L}\p{N}./_ +\-\u3000-\u303f]/gu,'·').slice(0,200)
  if(result.geometryMatched===false)lines.push('','原始地形几何已更换，旧面号暂不转换为新版坐标。')
  if(result.surfaces.length){
    lines.push('','## 接缝与通行面')
    lines.push('','轴线只用于定位。检查物理格、桥上桥下与相邻区，按原通行权限往返。报告中的道路级别沿用来源标记。')
    for(const item of result.surfaces.slice(0,20)){
      const meta=[item.inputs?labels[item.status]:item.chunks.length+' 处来源片段',
        item.highway,item.layer&&'layer '+item.layer,item.bridge&&'bridge '+item.bridge,
        item.tunnel&&'tunnel '+item.tunnel,item.foot&&'foot '+item.foot,item.surface,
        ...(item.projections??[]).map(p=>p.id),reasons[item.reason]].filter(Boolean).map(text).join(' · ')
      lines.push('','- '+text(item.id)+'　'+meta+'，涉及 '+item.sectors.length+' 个航拍分区')
      if(item.trialArgs&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/.test(item.id))lines.push('','      python3 scripts/inspection/sitefit/trial.py local/seam-'+item.id+' '+item.trialArgs.join(' '))
    }
  }
  if(result.surfaces.length>20)lines.push('','全部 '+result.surfaces.length+' 处见 impact.json。')
  for(const gap of result.gaps??[])lines.push('','- '+text(gap.path)+' '+text(gap.asset??'')+'　'+reasons[gap.reason]+'。')
  if(result.rebound.length)lines.push('','仅支撑层指纹更新，路面投影未改动的地块有 '+result.rebound.map(text).join('、')+'。')
  for(const item of result.trials.slice(0,18)){
    lines.push('','## '+text(item.name)+' · '+item.asset,'',labels[item.status]+'。')
    for(const e of item.evidence)if(e.drawings?.length)lines.push('来源 '+text(e.path)+'　'+
      (e.drawings.some(d=>d.actual!==d.sourceHash)?'上游指纹已变化，复核导出':'与登记指纹相符')+'。')
    if(item.roads?.length)lines.push('相接路面 '+item.roads.map(r=>text(r.id)+' '+text(r.way??'')).join('、')+'。')
    if(item.binaryChanged===false)lines.push('两个目录中的模型包字节相同。')
    if(item.neighbours.length)lines.push('邻接 '+item.neighbours.map(text).join('、')+'。')
    if(item.components.length)lines.push('关联构件 '+item.components.map(text).join('、')+'。')
    if(item.trialArgs)lines.push('','    python3 scripts/inspection/sitefit/trial.py local/trial-'+item.asset+' '+item.trialArgs.join(' '))
    else lines.push('缺少独立占地记录，先在当前游戏定位，按 XZ 选取范围。')
  }
  if(result.trials.length>18)lines.push('','其余条目见 impact.json。')
  if(result.shared.length||result.derivatives.length)lines.push('','共享装配文件 '+result.shared.length+' 个，航拍派生文件 '+result.derivatives.length+' 个。另核对签名、接触层和旧存档。')
  if(result.sourceDrift.length){
    lines.push('','## 当前目录的来源差异','')
    for(const v of result.sourceDrift.slice(0,16))lines.push('- '+text(v.asset)+'　'+v.changed.map(text).join('、'))
  }
  if(result.unresolved.length){
    lines.push('','## 待定位的共享数据或上游文件','')
    for(const path of result.unresolved.slice(0,12))lines.push('- '+text(path))
  }
  if(result.referencesToReview.length){
    lines.push('','## 构件参考资料有变化','')
    for(const r of result.referencesToReview)lines.push('- '+text(r.path)+'　'+r.components.map(text).join('、'))
  }
  if(result.blender){
    const a=result.blender
    lines.push('','## Blender 更新','',a.objectChanges+' 条对象差异。匹配旧文件的构件 '+a.components.length+' 件。')
    for(const r of a.components)lines.push('- '+text(r.key)+'　'+text(r.scope)+'　'+r.fields.map(text).join('、'))
    lines.push('保留原组件。复核单位、基点与材质后更新配方来源。')
  }
  return lines.join('\n')+'\n'
}

function snapshot(dir){
  const folder=existsSync(join(dir,'campus.json'))?dir:join(dir,'web')
  const art=read(join(folder,'campus.json')),projects=read(join(folder,'projects.json'))
  if(art.schema!==1||art.version!==projects.version||projects.schema!==1)throw Error('Mismatched art snapshots')
  return {models:art.rows,projects:projects.projects,version:art.version}
}

export async function main(argv){
  const [dest,...opts]=argv
  const get=k=>opts.find(v=>v.startsWith('--'+k+'='))?.slice(k.length+3)
  if(!dest||dest.startsWith('--')||opts.some(v=>!/^--(path|base|previous|catalogue|reuse)=.+/.test(v)&&v!=='--audit'))
    throw Error('impact.mjs NEW_FOLDER [--base=REV | --path=FILE ... | --audit] [--previous=DIR] [--reuse=reuse.json] [--catalogue=DIR]')
  if(realpathSync('.')!==realpathSync(join(here,'../../..')))throw Error('Run from engine/')
  const paths=opts.filter(k=>k.startsWith('--path=')).map(k=>k.slice(7))
  if([!!paths.length,!!get('base'),opts.includes('--audit')].filter(Boolean).length>1)throw Error('Choose one path source')
  let revision,omitted=false
  if(get('base')){
    const diff=pathsBetween('..',get('base'))
    paths.push(...diff.paths);revision=diff.revision
  }else if(opts.includes('--audit')){
    omitted=true
  }else if(!paths.length&&!get('reuse'))throw Error('Supply --base, --path or --reuse')
  let data,atlas
  if(get('catalogue'))data=snapshot(resolve(get('catalogue')))
  else{
    const {compile}=await import('../../../src/content/compiler.ts')
    const {loadSources}=await import('../../../src/content/load.ts')
    const {artDirectory}=await import('../../../src/adapters/mapArt.ts')
    const world=compile(loadSources('campus'),'campus')
    atlas=world.atlas
    const art=artDirectory(world,'.',true)
    if(art.issues.length)throw Error('Review stale art inputs before deriving trial targets')
    const {register}=districtSources('..',{...art,version:world.version})
    data={models:art.rows,projects:register.projects,version:world.version}
  }
  const earlier=get('previous')?snapshot(resolve(get('previous'))):null
  const sheet=read('content/authoring/flight-regions.json')
  const root=resolve('..'),files=revisionFiles(root,revision)
  const drawings=drawingInputs(root,paths,data.models)
  let delta
  if(revision||paths.some(projectionPath)||(!atlas&&paths.length)){
    if(!atlas){
      const {compile}=await import('../../../src/content/compiler.ts')
      const {loadSources}=await import('../../../src/content/load.ts')
      const world=compile(loadSources('campus'),'campus')
      if(world.version!==data.version)throw Error('Rebuild catalogue before inspecting live geometry')
      atlas=world.atlas
    }
    let lookup
    if(atlas){
      const {SpatialPages}=await import('../../../src/adapters/mapGeometryPages.ts')
      const pages=new SpatialPages(atlas,'.')
      lookup=(page,chunk)=>pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    }
    delta=assembly(root,revision,paths,lookup,files)
  }
  const roads=roadImpact(files,paths,data.models,sheet.source.box,delta?.surfaces)
  const result=plan({...data,paths,delta,drawings,roads,oldModels:earlier?.models,oldProjects:earlier?.projects,
      recipes:read(join(here,'components.json')),flight:sheet.tiles,reuse:get('reuse')?read(get('reuse')):undefined})
  Object.assign(result,{omitted,version:data.version,previousVersion:earlier?.version,revision})
  mkdirSync(dest)
  const memo=report(result)
  writeFileSync(join(dest,'impact.json'),JSON.stringify(result,null,2)+'\n')
  writeFileSync(join(dest,'README.md'),memo)
  console.log(memo)
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main(process.argv.slice(2))
