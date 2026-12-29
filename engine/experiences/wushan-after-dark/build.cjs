// Build the local story against an unmodified 游历五山 checkout and its corresponding staged campus.
const fs=require('fs'),P=require('path')
const engine=P.resolve(process.env.ENGINE_ROOT||P.join(__dirname,'../..')),out=process.argv[2]
const site=process.env.WUSHAN_SITE||P.join(engine,'local/site/ea6ee38057aeeb48')
const {build}=require(P.join(engine,'node_modules/esbuild'))
const text=k=>fs.readFileSync(P.join(engine,k),'utf8')
const inline=k=>JSON.stringify('data:image/webp;base64,'+fs.readFileSync(P.join(engine,k),'base64'))
const source=P.join(__dirname,'src')
const hack=(s,a,b)=>{if(!s.includes(a))throw Error('upstream mismatch '+a);return s.replace(a,b)}
async function compile(phone,shared){
 const dest=phone?P.join(engine,'out'):out
 const worker=async(k,alias)=>JSON.stringify((await build({absWorkingDir:engine,entryPoints:['src/'+k+'.ts'],bundle:true,platform:'browser',format:'iife',write:false,minify:true,target:'es2022',alias})).outputFiles[0].text)
 const define={__NIGHT_QA__:!phone&&process.env.NIGHT_QA==='1'?'true':'false',__HANDSET_ICONS__:inline('art/handset/apps.webp'),__MODULAR__:'false',__MOD_CATALOG__:'[]',__MOVEMENT__:'false',__MOVEMENT_WEB__:'false',__PORTRAIT_WORKER__:await worker('view/atelier/shapesWorker',{three:'three/src/Three.Core.js'}),__PARTITION_WORKER__:await worker('view/partitionWorker'),__FOOTPRINT_TILE__:inline('art/footprints/app.webp'),__CONTACT_DECODER__:await worker('app/contact.worker'),__BUILTIN_AVATARS__:'false',__HAS_CAST__:'true',__VEHICLE_RIG__:'true',__SPATIAL__:'true',__GLB__:'true'}
 const {outputFiles}=await build({absWorkingDir:engine,entryPoints:['src/app/index.ts'],bundle:true,platform:'browser',format:'iife',write:false,inject:['src/adapters/campusView.ts'],outdir:dest,minify:!!phone||!process.env.NIGHT_PROFILE,target:'es2022',charset:'utf8',legalComments:'external',define,loader:{'.woff2':'dataurl'},nodePaths:[P.join(engine,'node_modules')],plugins:[...(phone?[shared]:[]),{name:'wushan-night',setup(ctx){
 require('./speed.cjs')(ctx,engine,__dirname)
 require('./fit.cjs')(ctx,engine,__dirname)
 ctx.onResolve({filter:/^night-scenery$/},()=>({path:P.join(source,'scenery.ts')}))
 ctx.onResolve({filter:/^night-zones$/},()=>({path:P.join(source,'zones.ts')}))
 ctx.onResolve({filter:/^night-cast$/},()=>({path:P.join(source,'cast.ts')}))
 ctx.onResolve({filter:/^night-prime$/},()=>({path:P.join(source,'prime.ts')}))
 ctx.onResolve({filter:/^night-entry$/},()=>({path:P.join(source,'main.ts')}))
 ctx.onResolve({filter:/^ws\//},r=>({path:P.join(engine,'src',r.path.slice(3)+'.ts')}))
 ctx.onLoad({filter:/[/\\]src[/\\]app[/\\]index\.ts$/},()=>{
 let s=text('src/app/index.ts').replace(/\r\n/g,'\n')
 s=hack(s,'const [data]=await Promise.all([assets(),ready()])',`const pending=Promise.all([assets(),ready()])
  if(params.get('quality')!=='fast')primeStreet(document.querySelector('canvas')!,matchMedia('(pointer: coarse)').matches||innerWidth<700)
  const [data]=await pending`)
 s=hack(s,'start().catch(e=>{','start().catch(e=>{endPrime()')
 s=hack(s,'const w=new World(data.def', "data.def.entities.push({id:'night.stranger',name:'陌生人',p:[910,-70,480],yaw:0,resident:{outfit:'varsity',lines:['你听见了吗？'],voice:null,face:'he',appearance:{height:176}}});const w=new World(data.def")
 s=hack(s,'const w=new World(data.def','const cast=passengers(data);primePassengers(cast);const w=new World(data.def')
 s=hack(s,'if(!guest)enterWorld(w,route)',"initWorld(w)")
 s=hack(s,"const fast=guest&&params.get('quality')!=='clear'||params.get('quality')==='fast'","const fast=params.get('quality')==='fast'")
 s=hack(s,"if(params.get('quality')==='clear')","if(!fast)")
 s=hack(s,"const chosen=params.get('character')??(capture||!preferred?manifest.preview?.character:undefined)","const chosen=undefined")
 s=hack(s,'if(student.portrait)','if(false&&student.portrait)')
 s=hack(s,'else if(preferred&&!capture&&!demo)','else if(false&&preferred&&!capture&&!demo)')
 s=hack(s,"if(openingView){","if(openingView&&!view.fast){")
 // The native opening sample computes the streaming region, camera and
 // lighting before input starts. Only the later story frame is presented.
 s=hack(s,'view.frame(.018)\n    status(97', 'view.nightPlanning=true;try{view.frame(.018)}finally{view.nightPlanning=false}\n    status(97')
 s=hack(s,'const [control]=await','const actors=prepareCast(view,data,cast);const [control]=await')
 s=hack(s,'const room=w.def.id', 'const room=false&&w.def.id')
 s=hack(s,'function stepCampus(){', 'const night=await initNight(w,view,input,hud,data,await actors);function stepCampus(){if(night.paused())return;night.before()')
 s=hack(s,'mods?.beforeStep()', 'night.control();mods?.beforeStep()')
 s=hack(s,'mods?.afterStep(events)','mods?.afterStep(events);night.after(events)')
 s=hack(s,'mods?.update(dt);hud.update(dt,true)','night.frame(dt);mods?.update(dt);hud.update(dt,true)')
 s=hack(s,'room?.update()','room?.update();night.frame(dt)')
 s=hack(s,'else if(!courtyard&&!guest&&opening','else if(false&&!courtyard&&!guest&&opening')
 s=hack(s,'hud.introduceLook()','night.ready()')
 s=hack(s,'if(capture)view.frame(.018);else pacing.draw(performance.now(),openingView?0:.018,false)',"night.ready();night.frame(.018);if(capture)view.frame(.018);else pacing.draw(performance.now(),.018,false)")
 s=hack(s,'handOver(capture)','endPrime();handOver(capture);if(capture)night.ready()')
 if(phone)s=phone(s)
 return {loader:'ts',contents:"import {primeStreet,primePassengers,endPrime} from 'night-prime';import {prepareCast,passengers} from 'night-cast';import {initWorld,initNight} from 'night-entry';\n"+s}
 })
 ctx.onLoad({filter:/[/\\]src[/\\]systems[/\\]community[/\\]index.ts$/},()=>{
  const s=hack(text('src/systems/community/index.ts'),'if(id===receiving){project(w,id,m);continue}',"if(id==='night.stranger'||id===receiving){project(w,id,m);continue}")
  return {contents:s,loader:'ts'}
 })
 ctx.onLoad({filter:/[/\\]src[/\\]view[/\\]community.ts$/},()=>{
  let s=hack(text('src/view/community.ts'),'=>!live.has(id)',"=>id!=='night.stranger'&&!live.has(id)")
  s=hack(s,'return this.local.getRig(id)??',"if(id==='night.stranger')return this.nightRig;return this.local.getRig(id)??")
  s=hack(s,'if(this.still.has(e.id)||',"if(e.id==='night.stranger'||this.still.has(e.id)||")
  // A remote scrimmage is not part of the departure camera. Its
  // participants still use the original native visibility/arrival path.
  s=hack(s,'if(!event)return','if(!event||distance(event.scrimmage.host)>150)return')
  return {contents:s,loader:'ts'}
 })
 ctx.onLoad({filter:/[/\\]src[/\\]view[/\\]vehicle[/\\]shuttleCrew\.ts$/},()=>{
  const s=hack(text('src/view/vehicle/shuttleCrew.ts'),'const s=v.service',"if(id==='fleet.zijing')continue;const s=v.service")
  return {contents:s,loader:'ts'}
 })
 ctx.onLoad({filter:/[/\\]src[/\\]systems[/\\]melee\.ts$/},()=>{
  let s=hack(text('src/systems/melee.ts'),'function residentEntry(','export function residentEntry(')
  s=hack(s,'m.yaw,size,lower,r)','m.yaw,size,lower,r+(e.id==="night.stranger"&&s.melee?.kind==="kick"?.028:0))')
  s=hack(s,'const effect=response(person,','const effect=id==="night.stranger"&&w.nightFinisher?"fall":response(person,')
  s=hack(s,'const fwd=forward(a.yaw)','const fwd=w.nightDrop??forward(a.yaw)')
  return {loader:'ts',contents:s}
 })
 ctx.onLoad({filter:/[/\\]src[/\\]systems[/\\]transfer\.ts$/},()=>{
  let s=text('src/systems/transfer.ts')
  s=hack(s,'entries.sort((a,b)=>rank(a)-rank(b))',"entries.sort((a,b)=>e.id==='fleet.zijing'?sign(a)-sign(b):rank(a)-rank(b))")
  s=hack(s,'for(const [dz,dx] of samples)for(const entry of entries){','for(const [entry,[dz,dx]] of (e.id==="fleet.zijing"?entries.flatMap(e=>samples.map(t=>[e,t])):samples.flatMap(t=>entries.map(e=>[e,t])))){')
  return {loader:'ts',contents:s}
 })
 ctx.onLoad({filter:/[/\\]src[/\\]view[/\\]ragdoll\.ts$/},()=>({
   loader:'ts',contents:hack(text('src/view/ragdoll.ts'),'function withDigits(','export function withDigits(')
 }))
 ctx.onLoad({filter:/[/\\]src[/\\]view[/\\]scene\.ts$/},()=>{
  let s="import {sceneryTransforms} from 'night-scenery'\nimport {takeStreet} from 'night-prime'\n"+text('src/view/scene.ts')
  s=hack(s,'this.renderer=new T.WebGLRenderer(','this.renderer=takeStreet()??new T.WebGLRenderer(')
  s=hack(s,'this.scene.add(cars)','this.scene.add(cars);this.nightParked=cars')
  s=hack(s,'for(const child of this.scene.children)if(child.visible)child.updateMatrixWorld(true)','this.nightRefresh??=sceneryTransforms(this.nightParked,this.landscape?.stage);for(const child of this.scene.children)if(child.visible)this.nightRefresh(child)')
  s=hack(s,'private renderScene(){','private renderScene(){if(this.nightPlanning)return;')
  s=hack(s,'if(view.detailAsset)this.vehicleDetails?.bind',"if(view.detailAsset&&e.id!=='fleet.zijing')this.vehicleDetails?.bind")
  s=hack(s,'renderer.shadowMap.enabled=!this.software;','renderer.shadowMap.enabled=!this.software&&!fast;')
  s=hack(s,'if(file)b.detail=detailDriver',"if(file&&e.id!=='fleet.zijing')b.detail=detailDriver")
  s=hack(s,'this.ragdolls.residents(s,','this.nightCast?.(s,dt);this.ragdolls.residents(s,')
  s=hack(s,'if(this.movementPose)this.movementPose(playerFrame,a.p)','this.nightReach?.(playerFrame);if(this.movementPose)this.movementPose(playerFrame,a.p)')
  s=hack(s,'else this.player.update(playerFrame)','else this.player.update(playerFrame);this.nightContact?.(s,playerFrame)')
  return {loader:'ts',contents:s}
 })
 ctx.onLoad({filter:/[/\\]src[/\\]kernel[/\\]world.ts$/},()=>{
 let s=text('src/kernel/world.ts').replace(/\r\n/g,'\n')
 // A subject with an existing membership still runs the complete ordered
 // exit/settling scan. Otherwise only zones crossing its grid cell can enter.
 s="import {indexZones} from 'night-zones'\n"+s
 s=hack(s,'private sensorList?:string[]','private nightZones;private sensorList?:string[]')
 s=hack(s,'if(!this.sensorList){','if(!this.sensorList){this.nightZones=indexZones(this.zones);')
 s=hack(s,'for(const z of this.zones){\n        const was=prior?', 'for(const z of prior?this.zones:this.nightZones(pos)){\n        const was=prior?')
 s=hack(s,"const result=this.physics.move('player',d,a.held,this.blocked)","this.nightSpacing?.(d);const result=this.physics.move('player',d,a.held,this.blocked)")
 s=hack(s,'for(const id of services.keys()){','for(const id of services.keys()){\n if(id==="fleet.zijing"&&(this as any).nightReserved)continue;')
 return {contents:s,loader:'ts'}
 })
 }}]})
 return outputFiles
}
module.exports=compile
async function main(){
 if(!out)throw Error('Supply a build directory')
 fs.mkdirSync(out,{recursive:true})
 const outputFiles=await compile()
 let html=fs.readFileSync(P.join(site,'play.html'),'utf8')
 html=html.replace(/<script src="\.\/engine\.[^"]+" integrity="[^"]+"/,'<script src="./night.js"').replace(/<title>.*?<\/title>/,'<title>五山怪谈 · 五卷夜班档案</title>')
 // Give the engine bundle a head start alongside the map fetches. A
 // content-specific URL lets static hosts invalidate an old script too.
 const code=outputFiles.find(f=>f.path.endsWith('.js'))
 const script='./night.js?v='+require('node:crypto').createHash('sha256').update(code.contents).digest('hex').slice(0,16)
 html=html.replace('src="./night.js"','src="'+script+'"').replace('<title>', '<link rel="preload" as="script" href="'+script+'" fetchpriority="high"><title>')
 html=html.replace('</head>','<style>'+fs.readFileSync(P.join(source,'style.css'),'utf8')+'</style></head>')
 if(!html.includes('src="'+script+'"'))throw Error('script')
 fs.writeFileSync(P.join(out,'index.html'),html)
 for(const file of outputFiles){if(file.path.endsWith('.js'))fs.writeFileSync(P.join(out,'night.js'),file.contents);if(file.path.endsWith('LEGAL.txt'))fs.writeFileSync(P.join(out,'night.NOTICE.txt'),file.contents)}
 console.log('Live campus built at',out)
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1})
