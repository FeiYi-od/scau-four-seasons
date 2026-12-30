// SPDX-License-Identifier: MIT
// From engine/  node --import tsx scripts/inspection/sitefit/mountedFinishes.ts
//   [--asset KEY]... [--glb FILE] [--world FULL_SHA] [--out NEW.json] [--strict]
// A loose file can borrow one entity's pose. It never replaces an installed GLB.
// Read only local files. No browser, network, GPU or shadow copy of the map.
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {basename} from 'node:path'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compile,hash} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {activeModels} from '../../../src/content/modelRefs'
import {modelOwner} from '../../../src/content/modelRegions'
import {surfaceFor} from '../../../src/content/surface'
import {modelRegions} from '../../campus/model-regions'
import {campusTiles} from '../../../src/adapters/campusTiles'
import stationDecks from '../../../src/adapters/surfaceDecks.json'
import common from '../../../src/adapters/commonsDecks.json'
import streets from '../../../src/adapters/streetDecks.json'
import windows from '../../../src/adapters/apertures.json'
import {connectAuthoredFinishes,type AuthoredFinishReport} from '../../../src/view/authoredFinishes'
import {connectStreets} from '../../../src/view/streetDecks'
import {dressDecks,type Book} from '../../../src/view/surfaceDecks'
import {surfaceLibrary} from '../../../src/view/sitePaint'
import {registerModel} from '../../../src/view/modelSource'
import {gradeParts} from '../../../src/view/grounds/gradedParts'
import {joinRoadMarkings} from '../../../src/view/grounds/roadMarkings'
import {fitHuijingPits} from '../../../src/view/grounds/huijingPits'
import {orderSurfaces,type OrderBook} from '../../../src/view/surfaceOrder'
import {tileFinish} from '../../../src/view/ceramic'
import {dressWindows} from '../../../src/view/surfaceWindows'
import {vertex,fragment} from '../../../src/view/campusMaterials'

const commons:Book=common,extra:Book=streets,decks:Book={...stationDecks,...common}
const limit=256*1024*1024
type Card={model:string;sha256:string;path:string;bytes:number}
type Options={asset?:string[];glb?:string;world?:string;strict?:boolean}

export function mountedCampus(world?:string){
  const def=compile(loadSources('campus'),'campus')
  if(world!==undefined&&world!==def.version)throw Error('World mismatch. Mounted '+def.version)
  const layers=surfaceFor(def)?.layers
  if(!layers)throw Error('Campus layers not installed')
  const regions=new Map(modelRegions(def)?.map(r=>[r.asset,r]))
  const cuts=new Set(layers.cuts?.sites.map(s=>s.asset))
  const library=layers.fit?.palette&&surfaceLibrary(layers.fit.palette)
  const paint=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,lights:true,
    uniforms:{...library},defines:library?{SITE_FINISH:1}:{}})
  Object.assign(paint.defaultAttributeValues,{paneCorner:[0]})
  const index='content/authoring/campus-art.json'
  const cards:Record<string,Card>=existsSync(index)?JSON.parse(readFileSync(index,'utf8')):{}
  return {def,regions,cuts,library,paint,cards,noise:new T.Texture(),graded:layers.relief?.spec.graded??[]}
}
type Campus=ReturnType<typeof mountedCampus>

// Same scene routes as app/assets.ts and campusView.attach. An asset referenced
// by a vehicle or a movable assembly is not a freestanding campus floor.
function resolveSite({def,regions,cuts}:Campus,asset:string){
  const owner=modelOwner(def,asset),region=regions.get(asset)
  const refs=def.entities.filter(e=>e.view?.asset===asset)
  const detail=def.entities.filter(e=>e.view?.detailAsset===asset)
  const entity=owner??(refs.length===1?refs[0]:undefined)
  const excluded=!asset?null:!refs.length?detail.length?'detail-model':'unregistered':
    asset==='arena'?'arena':refs.some(e=>e.ride)?'vehicle':
    entity?.tags?.includes('sport.indoor')?'indoor-sport':
    !owner?refs.length>1?'multiple-owners':'not-fixed':null
  const route=!asset?'isolated':excluded?'excluded':region?'regional':cuts.has(asset)?'building':'fixed'
  const rotation=entity?.body?.rotation??[0,entity?.yaw??0,0]
  const placement=entity?{p:entity.p,rotation}:asset?null:{p:[0,0,0],rotation:[0,0,0]}
  return {owner:entity?.id??null,entities:[...refs,...detail].map(e=>e.id),placement,route,
    site:region?.site??null,excluded}
}

type JsonGLB={
  materials?:{extras?:Record<string,unknown>}[]
  buffers?:{uri?:string}[]
  images?:{uri?:string}[]
}

// Parse the JSON chunk first. Loading buffers, scene nodes and textures is
// unnecessary for legacy models without either a declaration or a signed plan.
export function glbHeader(bytes:Buffer){
  if(bytes.length<20||bytes.length>limit||bytes.readUInt32LE(0)!==0x46546c67||
     bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length||
     bytes.readUInt32LE(16)!==0x4e4f534a)throw Error('Expected a GLB v2 file')
  const n=bytes.readUInt32LE(12)
  if(!n||n%4||20+n>bytes.length)throw Error('Invalid GLB JSON length')
  const doc:JsonGLB=JSON.parse(bytes.toString('utf8',20,20+n))
  if([...(doc.buffers??[]),...(doc.images??[])].some(e=>e.uri!==undefined))
    throw Error('External GLB references are not supported')
  return (doc.materials??[]).filter(r=>r.extras&&Object.hasOwn(r.extras,'wushanFinish')).length
}
function file(path:string){
  const bytes=readFileSync(path)
  const raw=bytes[0]===31&&bytes[1]===139?gunzipSync(bytes,{maxOutputLength:limit}):bytes
  return {bytes:bytes.length,sha256:hash(bytes),raw,rawSHA256:hash(raw)}
}

async function load(raw:Buffer,asset:string,generated:boolean){
  const manager=new T.LoadingManager().setURLModifier(()=>{throw Error('External GLB request')})
  // Keep texture *presence* so the runtime protects every mapped material.
  // Node need not decode a bitmap or contact any URL.
  const loader=new GLTFLoader(manager).register(()=>({name:'offline-images',loadTexture:async()=>new T.Texture()}))
  const glb=await loader.parseAsync(Uint8Array.from(raw).buffer,'')
  registerModel(asset,glb,generated)
  return glb.scene
}

function signedPlans(asset:string,digest:string){
  const row=decks[asset],street=extra[asset]
  const signed:string[]=[],stale:string[]=[]
  if(row)(row.sha256===digest?signed:stale).push(Object.hasOwn(commons,asset)?'commonsDecks':'surfaceDecks')
  if(street)(street.sha256===digest?signed:stale).push('streetDecks')
  return {signed,stale}
}

// Reuse the installed face selectors, including retired indices and graded
// asphalt additions. Count each surviving triangle once, after separation.
function applySite(ctx:Campus,root:T.Group,asset:string,digest:string,installed:boolean){
  const {cards,noise,graded,library,paint,def}=ctx
  if(asset==='eastapproach')root.traverse(o=>{
    if(o instanceof T.Mesh&&o.material.name==='eastapproach_paint')o.material.polygonOffset=true
  })
  if(campusTiles[digest])tileFinish(root,campusTiles[digest],noise)
  const dressed=dressDecks(root,asset,digest,decks,library,noise)
  if(installed)gradeParts(root,asset,digest,graded)
  joinRoadMarkings(root,asset,digest,def.models)
  if(asset==='huijinggate')fitHuijingPits(root,digest)
  const card=cards[asset]
  if(card?.model===digest&&card.path==='campus/art/'+asset+'.json.gz'){
    const blob=file('public/'+card.path)
    if(blob.sha256!==card.sha256||blob.bytes!==card.bytes)throw Error('Stale art '+asset)
    const plan:OrderBook[string]=JSON.parse(blob.raw.toString('utf8'))
    orderSurfaces(root,asset,digest,{[asset]:plan})
  }
  dressWindows(root,asset,digest,windows,{},false,noise)
  const streetFaces=connectStreets(root,asset,digest,commons,extra,paint)
  let signedFaces=streetFaces
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const attr=o.geometry.getAttribute('surfaceDeck'),index=o.geometry.index
    if(!attr||!index)return
    for(let i=0;i<index.count;i+=3){
      const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2),k=attr.getX(a)
      if(k&&k!==7&&a!==b&&a!==c&&b!==c&&k===attr.getX(b)&&k===attr.getX(c))signedFaces++
    }
  })
  const planned=decks[asset]?.sha256===digest?decks[asset].parts:[]
  const added=extra[asset]?.sha256===digest?extra[asset].parts:[]
  const expectRoad=[...planned,...added].some(p=>p.runs.some(r=>r[2]===7))
  return {signedParts:dressed+(streetFaces?added.length:0),signedFaces,streetFaces,
    signatureOK:planned.length===dressed&&expectRoad===(streetFaces>0)}
}

async function inspect(ctx:Campus,asset:string,glb?:string){
  const ref=asset?ctx.def.models[asset]:undefined
  if(asset&&!Object.hasOwn(ctx.def.models,asset))throw Error('Unknown model '+asset)
  const mounted=ref&&file('public/'+ref.path)
  if(ref&&(mounted?.sha256!==ref.sha256||mounted.bytes!==ref.bytes||mounted.raw.length!==ref.rawBytes))
    throw Error('Model changed since compile '+asset)
  const input=glb?file(glb):mounted!
  const {sha256,rawSHA256,raw,bytes}=input
  // An exact raw export can identify its installed package. A supplied gzip
  // must itself match the mounted digest, even if the payload is identical.
  const installed=!!mounted&&(sha256===mounted.sha256||sha256===rawSHA256&&rawSHA256===mounted.rawSHA256)
  // The actual signed bytes remain authoritative for a matching raw export.
  // Never inherit a previous mask simply by borrowing its asset key or pose.
  const digest=installed?mounted!.sha256:sha256
  const taggedMaterials=glbHeader(raw)
  const {signed,stale}=signedPlans(asset,digest)
  const site=resolveSite(ctx,asset)
  const eligible=!site.excluded&&!signed.length
  const building=site.route==='regional'||site.route==='building'
  let legacy={signedParts:0,signedFaces:0,streetFaces:0,signatureOK:!signed.length}
  let declared:AuthoredFinishReport={applied:0,faces:0,byFinish:{},skipped:[]}
  if(taggedMaterials||signed.length){
    const root=await load(raw,asset,!!ref&&/^models\/ws_[0-9a-f]{24}\.glb\./.test(ref.path))
    if(site.placement){
      root.position.fromArray(site.placement.p)
      const [x,y,z]=site.placement.rotation
      root.rotation.set(x,y,z)
    }
    // A legacy plan owns the entire asset. Collect diagnostics before a
    // signed split can turn one source primitive into multiple draw meshes.
    if(!eligible&&taggedMaterials)declared=connectAuthoredFinishes(root,ctx.paint,true)
    if(building)legacy=applySite(ctx,root,asset,digest,installed)
    if(eligible&&taggedMaterials)declared=connectAuthoredFinishes(root,ctx.paint)
  }
  const skipped=declared.skipped.map(r=>({...r,reason:site.excluded??r.reason}))
  const tagged=declared.applied+skipped.length
  const mode=site.excluded?'excluded':signed.length?'signed':taggedMaterials?'declared':'original'
  const reason=site.excluded??(signed.length?legacy.signatureOK?'signed-deck':'signature-not-applied':
    !taggedMaterials?'no-tag':!tagged?'no-active-tag':!declared.applied?'not-applied':skipped.length?'partial':'applied')
  return {asset:asset||null,...site,path:glb?basename(glb):ref!.path,sha256,rawSHA256,bytes,rawBytes:raw.length,
    mountedSHA256:ref?.sha256??null,mountedRawSHA256:mounted?.rawSHA256??null,installed,
    mode,reason,eligible,taggedMaterials,tagged,...declared,skipped,
    signed,stale,...legacy}
}

export async function mountedFinishes(ctx:Campus,options:Options={}){
  const {def}=ctx
  if(options.world!==undefined&&def.version!==options.world)throw Error('World mismatch. Mounted '+def.version)
  const active=activeModels(def).map(([key])=>key)
  const keys=options.asset?.length?[...new Set(options.asset)]:options.glb?['']:active
  if(options.glb!==undefined&&(!options.glb||keys.length!==1))throw Error('A single GLB needs at most one placement')
  if(options.asset?.some(k=>!k))throw Error('Empty asset')
  const assets=[]
  for(const key of keys)assets.push(await inspect(ctx,key,options.glb))
  const totals={assets:assets.length,eligible:0,signed:0,signedParts:0,signedFaces:0,streetFaces:0,
    taggedMaterials:0,tagged:0,applied:0,faces:0,skipped:0}
  const issues=[]
  for(const row of assets){
    totals.eligible+=Number(row.eligible)
    totals.signed+=Number(!!row.signed.length)
    totals.skipped+=row.skipped.length
    for(const key of ['taggedMaterials','tagged','applied','faces','signedParts','signedFaces','streetFaces'] as const)
      totals[key]+=row[key]
    if(!row.signatureOK||row.installed&&row.stale.length||row.skipped.length||
       row.taggedMaterials&&!row.tagged||options.glb&&!row.applied&&!row.signedFaces)
      issues.push({asset:row.asset,reason:row.installed&&row.stale.length?'stale-signature':row.reason})
  }
  return {schema:1,world:def.version,active:active.length,unregistered:Object.keys(def.models).length-active.length,
    trial:!!options.glb,ok:!issues.length,issues,assets,totals}
}

async function main(){
  const {values}=parseArgs({options:{asset:{type:'string',multiple:true},glb:{type:'string'},world:{type:'string'},
    out:{type:'string'},strict:{type:'boolean'},help:{type:'boolean'}}})
  if(values.help){
    console.log('mountedFinishes.ts [--asset KEY]... [--glb LOCAL_FILE] [--world FULL_SHA] [--out NEW.json] [--strict]')
    return
  }
  const report=await mountedFinishes(mountedCampus(values.world),values)
  const text=JSON.stringify(report,null,2)+'\n'
  if(values.out!==undefined)writeFileSync(values.out,text,{flag:'wx'})
  else process.stdout.write(text)
  if(values.strict&&!report.ok)process.exitCode=1
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(error=>{console.error((error as Error).message);process.exitCode=2})
