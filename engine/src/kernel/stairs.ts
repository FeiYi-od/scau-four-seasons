import type {Entity,Vec} from '../content/schema'
// A tagged, regular stair run has a single smooth surface for walking. Loose
// objects keep the original steps. Irregular runs retain their actual shapes.
export function stairs(entities:Entity[]){
  const runs=new Map<string,Entity[]>()
  const ramps:{id:string;p:Vec;angle:Vec;size:Vec;steps:string[]}[]=[]
  for(const e of entities)if(e.stair&&e.body?.shape==='box'&&e.body.mode==='fixed'){
    const list=runs.get(e.stair)??[];list.push(e);runs.set(e.stair,list)
  }
  for(const [id,list] of runs){
    if(list.length<2)continue
    const top=(e:Entity)=>e.p[1]+(e.body!.shape==='box'?e.body!.size[1]/2:0)
    list.sort((a,b)=>top(a)-top(b))
    const a=list[0],b=list.at(-1)!,body=a.body!
    if(body.shape!=='box')continue
    const ax=Math.abs(b.p[0]-a.p[0])>Math.abs(b.p[2]-a.p[2])?0:2
    const side=ax===0?2:0,n=list.length
    const run=(b.p[ax]-a.p[ax])/(n-1),rise=(top(b)-top(a))/(n-1)
    if(rise<=0||rise>.235||Math.abs(run)<.12||list.some((e,i)=>
      Math.abs(top(e)-top(a)-rise*i)>.006||Math.abs(e.p[ax]-a.p[ax]-run*i)>.006||
      Math.abs(e.p[side]-a.p[side])>.006||e.body?.shape!=='box'||Math.abs(e.body.size[ax]-Math.abs(run))>.02
    ))continue
    const angle=Math.atan(rise/run),thickness=.1
    const size:Vec=[...body.size],p:Vec=[...a.p],rotation:Vec=[0,0,0]
    size[ax]=Math.hypot(run,rise)*n;size[1]=thickness
    p[ax]=(a.p[ax]+b.p[ax])/2+Math.sin(angle)*thickness/2
    p[1]=top(b)-n*rise/2-Math.cos(angle)*thickness/2+rise*.32
    rotation[side]=ax===0?angle:-angle
    ramps.push({id,p,angle:rotation,size,steps:list.map(e=>e.id)})
  }
  return ramps
}
