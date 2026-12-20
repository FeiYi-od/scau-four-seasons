// SPDX-License-Identifier: MIT
import {mkdirSync,readFileSync,writeFileSync,realpathSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {registerSurface,surfaceFor} from '../../../src/content/surface'
import type {Vec,WorldDef} from '../../../src/content/schema'
import {clamp,dist,look,plane} from '../../../src/kernel/math'
import {ready} from '../../../src/kernel/physics'
import {World} from '../../../src/kernel/world'
import {checkR78Walk,r78Courses} from './r78'
import {qilinCourses} from './qilin'
import {flightCourses} from './flights'
import {authorPack,buildAscent} from './build'

type Route={id:string;zone:string;branch?:string;prefix?:number;points:Vec[]}
type Site={id:string;approach:Vec[];branches:Record<string,Vec[]>}
export function courses():Route[]{
  const corridors=JSON.parse(readFileSync('content/campus/corridors.json','utf8')) as Site[]
  const url=new URL('../../../content/authoring/ascent/routes.json',import.meta.url)
  const routes:Route[]=JSON.parse(readFileSync(url,'utf8'))
  return routes.map(c=>{
    if(!c.branch)return c
    const site=corridors.find(s=>Object.hasOwn(s.branches,c.branch!))!
    return {...c,points:[...site.approach,...site.branches[c.branch].slice(1,c.prefix),...c.points]}
  })
}
export function campus(trial:boolean){
  const inputs=loadSources('campus')
  if(!trial)return compile(inputs,'campus')
  const pack=buildAscent()
  if(!inputs.some(r=>r.file===authorPack.file))inputs.push({...authorPack,data:pack.pack})
  const def=compile(inputs,'campus')
  const assembled=def.atlas?.layers?.find(l=>l.path===pack.proof.ref.path)
  if(assembled&&assembled.sha256!==pack.proof.ref.sha256)throw Error('ascent-stale')
  if(!assembled){
    def.atlas={...def.atlas!,layers:pack.atlas.layers}
    registerSurface(def,pack.data)
  }
  return def
}
export function walk(def:WorldDef,course:Route){
  const {id,points,zone,branch}=course
  const map={...def,spawn:'probe.entry',entities:[...def.entities,{
    id:'probe.entry',name:'入口复测',p:points[0],anchor:{target:points[1],travel:false}
  }]}
  registerSurface(map,surfaceFor(def)!)
  const w=new World(map),a=w.actor
  const trace:[number,...Vec,boolean,string|undefined][]=[]
  const marks:{stage:string;target:Vec;p:Vec;tick:number;support?:string}[]=[]
  const obstacles:string[]=[]
  let distance=0,steps=0,high=-Infinity,low=Infinity,air=0,longestAir=0,delta=0
  let stage='start',goal=points[0],error:string|undefined
  function step(n:number){
    for(let i=0;i<n;i++){
      const prev:Vec=[...a.p]
      const events=w.step()
      for(const ev of events){
        if(['actor.recovered','command.rejected','actor.traveled'].includes(ev.type))throw Error(ev.type)
        if(ev.type==='actor.blocked'&&obstacles.length<10)obstacles.push(JSON.stringify(ev))
      }
      const d=dist(a.p,prev)
      if(d>.47)throw Error('discontinuity')
      distance+=d;steps++
      high=Math.max(high,a.p[1]);low=Math.min(low,a.p[1])
      delta=Math.max(delta,d);air=a.grounded?0:air+1;longestAir=Math.max(longestAir,air)
      trace.push([steps,...a.p,a.grounded,w.physics.support(a.p)?.id])
    }
  }
  function mark(){
    marks.push({stage,target:goal,p:[...a.p],tick:steps,support:w.physics.support(a.p)?.id})
  }
  function follow(list:Vec[]){
    for(const target of list){
      goal=target
      let best=Infinity,stuck=0
      for(let i=0;;i++){
        const d=plane(a.p,target)
        if(d<.09&&Math.abs(a.p[1]-target[1])<.245)break
        if(d<best-.007){best=d;stuck=0}
        if(++stuck>22||i>750||Math.abs(a.p[1]-target[1])>1.25*d+.8)throw Error('missed-portal')
        w.request({type:'look',yaw:look(a.p,target),pitch:-.11})
        w.request({type:'move',forward:clamp(1.55*d,.18,1),right:0})
        step(4)
      }
      mark()
    }
    w.request({type:'move',forward:0,right:0});step(28);mark()
    if(!a.grounded||dist(a.p,goal)>.245)throw Error('no-landing')
  }
  try{
    step(36);mark()
    if(!a.grounded||dist(a.p,goal)>.14)throw Error('bad-spawn')
    stage='outbound';follow(points.slice(1))
    stage='return';follow(points.slice(0,-1).reverse())
    if(longestAir||trace.some(t=>!t[5]))throw Error('unsupported-tick')
    checkR78Walk(id,trace)
    const summit=marks.filter(m=>m.stage==='outbound').at(-1)?.support
    if(id==='sx5'&&(!summit?.startsWith('surface.ascent-college.')||!trace.some(t=>t[5]==='ascent.sx.apron')))
      throw Error('missing-college-entry-or-landing')
    if(id==='lib1'&&!summit?.startsWith('surface.ascent-library.'))throw Error('missing-library-landing')
    if(id==='qn33'&&!summit?.startsWith('surface.ascent-qilin.'))throw Error('missing-qilin-landing')
    if(id==='a702'&&!summit?.startsWith('surface.ascent-fifth.'))throw Error('missing-fifth-landing')
    if(id.startsWith('hs1')&&(!trace.some(t=>t[5]?.includes('ascent-threshold.'))||
      !marks.filter(m=>m.stage==='outbound').at(-1)?.support?.startsWith('surface.architecture-roof-613986275.')))
      throw Error('not-on-terrace')
  }catch(e){error=String(e);mark()}
  finally{w.dispose()}
  return {id,zone,branch,distance,steps,high,low,longestAir,delta,ok:!error,stage,error,marks,obstacles,trace}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
  const [out,...args]=process.argv.slice(2)
  if(!out)throw Error('walk.ts OUTPUT_DIRECTORY [--trial] [COURSE...]')
  const trial=args.includes('--trial'),filter=args.filter(s=>s!=='--trial')
  const def=campus(trial),summary=[]
  await ready()
  mkdirSync(out,{recursive:true})
  const list=courses()
  if(def.entities.some(e=>e.id==='ascent.sx.apron'))list.push(...flightCourses())
  const surface=surfaceFor(def)!
  if(surface.pages.get(surface.cell(912.86,-143.54))?.some(p=>p.kind==='ascent-qilin'))list.push(...qilinCourses())
  list.push(...r78Courses(surface))
  for(const c of list){
    if(filter.length&&!filter.includes(c.id))continue
    const {trace,...r}=walk(def,c)
    writeFileSync(join(out,c.id+'.json'),JSON.stringify({version:def.version,trial,layers:def.atlas?.layers,...r,trace}),{flag:'wx'})
    console.log(r.id,r.ok,r.stage,r.distance.toFixed(1),r.high.toFixed(3),r.marks.length,r.longestAir,r.error||'',r.ok?'':JSON.stringify(r.marks.at(-1)))
    if(!r.ok)process.exitCode=1
    summary.push(r)
  }
  if(!summary.length)throw Error('missing-course')
  writeFileSync(join(out,'result.json'),JSON.stringify({version:def.version,trial,layers:def.atlas?.layers,summary},null,2),{flag:'wx'})
}
