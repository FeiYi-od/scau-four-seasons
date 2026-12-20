// SPDX-License-Identifier: MIT
import type {Entity,Vec} from './schema'

export type Field=Entity&{pitch:NonNullable<Entity['pitch']>}
export type Player=Entity&{footballer:NonNullable<Entity['footballer']>}
export const isField=(e:Entity):e is Field=>!!e.pitch
export const isFootballer=(e:Entity):e is Player=>!!e.footballer
export const attacks=(side:number)=>side===0?-1:1
export function axes(v:Vec,yaw=0):Vec{
  const c=Math.cos(yaw),s=Math.sin(yaw)
  return [v[0]*c+v[2]*s,v[1],v[2]*c-v[0]*s]
}
export function worldPoint(e:Field,local:Vec):Vec{
  const [x,y,z]=axes(local,e.yaw)
  return [x+e.p[0],y+e.p[1],z+e.p[2]]
}
export function localPoint(e:Field,p:Vec){
  return axes([p[0]-e.p[0],p[1]-e.p[1],p[2]-e.p[2]],-(e.yaw??0))
}

/** One source for the physical mouth, the rendered net and the scoring
 * plane. Each part is addressable in the inspector and the event graph.
 * No invisible sideline walls: the ball can leave the grounds. */
export function goalBodies(e:Field){
  const {length,goal:[w,h,d]}=e.pitch,r=.065,out:Entity[]=[]
  for(const dir of [-1,1]){
    const suffix=dir<0?'north':'south',title=dir<0?'北门':'南门'
    const box=(name:string,label:string,x:number,y:number,back:number,size:Vec,net=false)=>{
      out.push({id:e.id+'.'+suffix+'.'+name,name:e.name+' · '+title+label,tags:[net?'goal.net':'goal.frame'],
        p:worldPoint(e,[x,y,dir*(length/2+back)]),yaw:e.yaw,
        body:{mode:'fixed',shape:'box',size,surface:net?'cloth':'metal',friction:net?.66:.36,restitution:net?.032:.67}})
    }
    for(const x of [-w/2,w/2]){
      const side=x<0?'west':'east'
      box(side,'门柱',x,h/2,0,[2*r,h,2*r])
      box(side+'Net','侧网',x,h*.485,d/2,[.029,h*.97,d],true)
    }
    box('bar','横梁',0,h,0,[w+2*r,2*r,2*r])
    box('back','球网',0,(h-.21)/2,d,[w,h-.21,.032],true)
    box('roof','顶网',0,h-.08,d/2,[w,.033,d],true)
  }
  return out
}
