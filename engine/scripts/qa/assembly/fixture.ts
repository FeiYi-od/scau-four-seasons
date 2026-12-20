// SPDX-License-Identifier: MIT
// A tiny independent authoring fixture. Distances are metres. Station s
// grows along -Z. The width, rise and grade below are synthetic.
import * as T from 'three'
import {PackSchema,type Pack,type Entity,type Vec,type WorldDef} from '../../../src/content/schema'
import {World} from '../../../src/kernel/world'
import {prop} from '../../../src/view/props'

type Span=[number,number]
export type Patch={id:string;x:Span;s:Span;y:Span;level:'road'|'terrain'|'lower'|'upper'|'step'}
type Portal={x:Span;s:Span;bottom:number;top:number}
export type Assembly={pack:Pack;patches:Patch[];well:Portal;entrance:number}
const average=([a,b]:Span)=>(a+b)*.5
const span=([a,b]:Span)=>b-a
const palette={road:'#4c6367',terrain:'#8d9f66',lower:'#ddcfab',upper:'#f1e0bb',step:'#b87854'}

export function assemble(grade=.12,storey=3.24):Assembly{
  if(!(Math.abs(grade)<=.23&&storey>=2.7&&storey<=4.2))throw Error('Out of fixture range')
  const panel=.14,rail=.1,entrance=16,n=Math.ceil(storey/.18-1e-9),tread=.33,rise=storey/n
  const ramp:Span=[3,13],bottom=span(ramp)*grade,top=bottom+storey
  const front=entrance+4,end=front+n*tread,back=end+5
  const well:Portal={x:[-1,1],s:[front,end],bottom,top}
  const entities:Entity[]=[],patches:Patch[]=[]
  const solid=(id:string,p:Vec,size:Vec,color:string,angle=0)=>{
    const e:Entity={id,name:id,p,body:{shape:'box',mode:'fixed',size,rotation:[angle,0,0]},view:{kind:'box',color}}
    entities.push(e);return e
  }
  function slab(id:string,level:Patch['level'],x:Span,s:Span,y0:number,y1=y0){
    const y:Span=[y0,y1],angle=Math.atan2(span(y),span(s)),depth=panel+(level==='step'?rise:0)
    const surface:Patch={id,level,x,s,y}
    patches.push(surface)
    // Move the centre along the slab normal. A purely vertical offset
    // would shift the high edge away from the threshold as grade changes.
    const e=solid(id,[average(x),average(y)-depth*.5*Math.cos(angle),-average(s)-depth*.5*Math.sin(angle)],
      [span(x),depth,Math.hypot(span(s),span(y))],palette[level],angle)
    if(level==='step')e.stair='flight'
  }
  const road:Span=[-2.4,2.4],width:Span=[-6,6]
  for(const [index,x] of ([[width[0],road[0]],road,[road[1],width[1]]] as Span[]).entries()){
    const name=['west','lane','east'][index],level=x===road?'road':'terrain'
    slab(name+'.base',level,x,[-3,ramp[0]],0)
    slab(name+'.grade',level,x,ramp,0,bottom)
    slab(name+'.apron',level,x,[ramp[1],entrance],bottom)
  }
  // The opening is cut from both storeys. No hidden duplicate floor is
  // placed under the flight. Its last tread meets the far landing.
  for(const level of ['lower','upper'] as const){
    const y=level==='upper'?well.top:well.bottom
    slab(level+'.entry',level,width,[entrance,front],y)
    slab(level+'.landing',level,width,[end,back],y)
    for(const [i,x] of ([[width[0],well.x[0]-rail],[well.x[1]+rail,width[1]]] as Span[]).entries())
      slab(level+'.side'+i,level,x,well.s,y)
  }
  for(let i=0;i<n;i++)slab('tread.'+i,'step',well.x,[front+i*tread,front+(i+1)*tread],i+1===n?top:bottom+(i+1)*rise)
  const door=2,beam=bottom+2.5,roof=top+1.08,wall='#4b706c',guard='#ad5938'
  for(const sign of [-1,1]){
    const side=sign===1?'right':'left'
    solid('door.'+side,[sign*(width[1]+door)/2,(bottom+roof)/2,-entrance+panel/2],[width[1]-door,roof-bottom,panel],wall)
    solid('outer.'+side,[sign*(width[1]+panel/2),(bottom-panel+roof)/2,-(entrance+back)/2],
      [panel,roof-bottom+panel,back-entrance+2*panel],wall)
    solid('guard.'+side,[sign*(well.x[1]+rail/2),(bottom-panel+roof)/2,-average(well.s)],
      [rail,roof-bottom+panel,span(well.s)],guard)
  }
  solid('door.header',[0,(beam+roof)/2,-entrance+panel/2],[door*2,roof-beam,panel],wall)
  solid('outer.back',[0,(bottom-panel+roof)/2,-back-panel/2],[span(width),roof-bottom+panel,panel],wall)
  // The lower exit and upper exit are opposite. Close the unused end on
  // each storey, without placing an invisible wall across the flight.
  solid('guard.base',[average(well.x),(bottom+top-panel)/2,-well.s[1]-rail/2],
    [span(well.x)+2*rail,top-bottom-panel,rail],guard)
  solid('guard.end',[average(well.x),(top+roof)/2,-well.s[0]+rail/2],
    [span(well.x)+2*rail,roof-top,rail],guard)
  const anchor=(id:string,s:number,y:number)=>entities.push({id,name:id,p:[0,y,-s],
    anchor:{target:[0,y+1.6,-s-3],travel:true}})
  anchor('start',0,0);anchor('lobby',front-2,bottom);anchor('balcony',front-2,top);anchor('upstairs',end+2,top)
  entities.push({id:'bike',name:'单轨试验车',p:[-1.54,.62,0],body:{shape:'box',mode:'kinematic',size:[.65,1.2,1.6]},
    view:{kind:'box',color:'#d79039'},ride:{frontHub:[0,.2,-.5],rearHub:[0,.2,.5],steeringPivot:[0,.46,-.35],
      steeringAxis:[0,1,0],offset:[0,.62,0],seat:[0,.72,.21],grip:[.22,1,-.18],foot:[.08,.23,-.08],
      wheelRadius:.2,wheelbase:1,maxSpeed:6,summon:true,parking:[]}})
  return {pack:{schema:1,id:'section',title:'坡道与楼梯试件',map:'section',spawn:'start',entities},patches,well,entrance}
}

export function levels(a:Assembly,x:number,s:number){
  const heights=new Map<number,string>()
  for(const q of a.patches)if(x>=q.x[0]&&x<=q.x[1]&&s>=q.s[0]&&s<=q.s[1]){
    const h=q.y[0]+span(q.y)*(s-q.s[0])/span(q.s)
    heights.set(h,q.id)
  }
  return [...heights].sort(([a],[b])=>a-b)
}
// An in-memory preview of this fixed, single-pack fixture. The browser
// never loads arbitrary JSON, files or addons. Real exports use compile().
export function preview(a:Assembly):WorldDef{
  const p=PackSchema.parse(a.pack)
  const index=Object.fromEntries(p.entities.map((e,i)=>[e.id,{pack:p.id,file:'section.json',pointer:'/entities/'+i}]))
  return {schema:1,id:p.map!,title:p.title,spawn:p.spawn!,version:'preview',packs:[p.id],entities:p.entities,
    models:{},refs:{},index,paths:[],rules:[],actions:[]}
}

/** Compare the authored sections to independent measurements from the same
 * renderer props and Rapier contacts as a running map. */
export function inspect(a:Assembly,definition:WorldDef){
  const w=new World(definition),root=new T.Group(),ray=new T.Raycaster()
  const issues:{id:string;kind:string;at:Vec}[]=[]
  let checks=0,visual=0,contact=0
  try{
    for(const e of w.def.entities)if(e.body?.mode==='fixed'&&e.view){
      const mesh=prop(e)
      mesh.name=e.id;mesh.position.fromArray(e.p)
      if(e.body.rotation)mesh.rotation.set(...e.body.rotation)
      root.add(mesh)
    }
    root.updateMatrixWorld(true)
    const hit=(from:Vec,dir:Vec,length:number)=>{
      ray.set(new T.Vector3(...from),new T.Vector3(...dir));ray.far=length
      return ray.intersectObject(root)[0]
    }
    for(const q of a.patches){
      // Check every designed junction against the exact top of the box
      // before sampling just inside the generic prop's 12 mm bevel.
      const body=w.defs.get(q.id)?.body,model=root.getObjectByName(q.id)
      for(const i of [0,1])for(const j of [0,1]){
        const at:Vec=[q.x[i],q.y[j],-q.s[j]]
        const corner=body?.shape==='box'&&model?new T.Vector3(
          (i-.5)*body.size[0],body.size[1]/2,(.5-j)*body.size[2]).applyMatrix4(model.matrixWorld):null
        if(!corner||corner.distanceTo(new T.Vector3(...at))>.001)issues.push({id:q.id,kind:'seam',at})
        checks++
      }
      for(const x of [q.x[0]+.024,average(q.x),q.x[1]-.024]){
        for(const s of [q.s[0]+.024,average(q.s),q.s[1]-.024]){
          const y=q.y[0]+span(q.y)*(s-q.s[0])/span(q.s),at:Vec=[x,y,-s]
          const floor=w.physics.support(at,.11,.11,['flight'])
          const mesh=hit([x,y+.11,-s],[0,-1,0],.22)
          checks++
          if(!floor||Math.abs(floor.y-y)>.002)issues.push({id:q.id,kind:'support',at})
          else contact=Math.max(contact,Math.abs(floor.y-y))
          if(!mesh||Math.abs(mesh.point.y-y)>.002)issues.push({id:q.id,kind:'render',at})
          else visual=Math.max(visual,Math.abs(mesh.point.y-y))
        }
      }
    }
    const {well}=a
    function check(id:string,at:Vec,dir:Vec){
      const to=new T.Vector3(...at).addScaledVector(new T.Vector3(...dir),.65).toArray()
      if(w.physics.cast(at,to,.01,['player'])?.id!==id)issues.push({id,kind:'open-contact',at})
      if(hit(at,dir,.65)?.object.parent?.name!==id)issues.push({id,kind:'open-render',at})
      checks++
    }
    for(const x of [well.x[0]+.2,average(well.x),well.x[1]-.2]){
      check('guard.end',[x,well.top+.78,-well.s[0]+.35],[0,0,-1])
      check('guard.base',[x,well.bottom+.78,-well.s[1]-.35],[0,0,1])
    }
    for(const side of [-1,1])
      check(side<0?'guard.left':'guard.right',[side*(well.x[1]-.35),well.top+.78,-average(well.s)],[side,0,0])
    return {issues,checks,visual,contact}
  }finally{
    root.traverse(item=>{if(item instanceof T.Mesh){item.geometry.dispose();item.material.dispose()}})
    w.dispose()
  }
}

export type Route='walk'|'drive'|'edge'|'down'
export function play(a:Assembly,route:Route,definition:WorldDef,frame?:(world:World,support?:string)=>void){
  const w=new World(definition),actor=w.actor
  try{
    if(route==='edge')w.run({type:'travel',id:'balcony'})
    if(route==='down'){
      w.run({type:'travel',id:'upstairs'})
      w.run({type:'look',yaw:Math.PI,pitch:0})
    }
    w.advance(25)
    if(route==='drive'){
      w.run({type:'ride',id:'bike'})
      w.advance((actor.transition?.duration??0)+4)
      if(actor.riding!=='bike')throw Error('Trial vehicle did not mount')
    }
    const start=[...actor.p],parts=new Set<string>()
    let min=actor.p[1],air=0
    frame?.(w,w.physics.support(actor.p,.32,.35)?.id)
    w.request({type:'move',forward:1,right:0,sprint:false})
    function tick(){
      w.step()
      const p=actor.p
      min=Math.min(min,p[1])
      if(!actor.grounded)air++
      const floor=w.physics.support(p,.32,.35)
      frame?.(w,floor?.id)
      if(floor)parts.add(floor.id)
      return p
    }
    for(let i=0;i<1500;i++){
      const p=tick()
      if(route==='drive'&&-p[2]>a.entrance+1||route==='walk'&&-p[2]>a.well.s[1]+2||
        route==='down'&&-p[2]<a.entrance+2||route==='edge'&&i>=160)break
    }
    w.request({type:'move',forward:0,right:0,brake:true})
    for(let i=0;i<80;i++)tick()
    const events=w.events.since(0).events
    return {route,start,end:actor.p,min,air,parts:[...parts],ride:actor.riding,
      stopped:events.filter(e=>e.type==='actor.blocked').map(e=>e.target),
      recovered:events.some(e=>e.type==='actor.recovered')}
  }finally{w.dispose()}
}
