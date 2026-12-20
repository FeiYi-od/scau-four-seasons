// SPDX-License-Identifier: MIT
import * as T from 'three'
import {parts,shell,surround,indicator,type Corner,type Finish} from './moulding'

type Kit=ReturnType<typeof parts>
type Profile=[number,number][]
const black=0x121a23,coal=0x24313d,steel=0x687988,tip=0xff6318

// Small moulded legends. Their paths share the case's static material, so
// there are no alpha planes, texture downloads or canvas dependencies.
const o:Profile=[[0,1],[1,0],[6,0],[7,1],[7,9],[6,10],[1,10],[0,9]]
const hole:Profile=[[2,2],[5,2],[5,8],[2,8]]
const glyphs:Record<string,Profile[]>={
  A:[[[0,0],[2,10],[6,10],[8,0],[5.8,0],[5.4,2.4],[2.6,2.4],[2.2,0]],[[3,4.2],[5,4.2],[4,8.8]]],
  L:[[[0,0],[0,10],[2.2,10],[2.2,2],[6,2],[6,0]]],
  T:[[[0,10],[7,10],[7,8],[4.6,8],[4.6,0],[2.4,0],[2.4,8],[0,8]]],
  O:[o,hole],'0':[o,hole],
  '6':[[[0,1],[1,0],[6,0],[7,1],[7,5],[6,6],[2,6],[2,8],[6.5,8],[6.5,10],[1,10],[0,9]],[[2,1.8],[5,1.8],[5,4.25],[2,4.25]]],
  '8':[o,[[2,1.8],[5,1.8],[5,4.1],[2,4.1]],[[2,5.9],[5,5.9],[5,8.2],[2,8.2]]],
  W:[[[0,10],[2,10],[3,3],[4.5,8],[5.5,8],[7,3],[8,10],[10,10],[8.3,0],[6,0],[5,4],[4,0],[1.7,0]]],
  H:[[[0,0],[0,10],[2,10],[2,6],[5,6],[5,10],[7,10],[7,0],[5,0],[5,4],[2,4],[2,0]]],
  I:[[[0,0],[0,10],[2,10],[2,0]]],
  R:[[[0,0],[0,10],[6,10],[7,9],[7,5],[6,4],[5,4],[7.5,0],[5,0],[2.8,4],[2,4],[2,0]],[[2,5.8],[5,5.8],[5,8],[2,8]]],
  S:[[[0,0],[0,2],[5,2],[5,4],[1,4],[0,5],[0,9],[1,10],[7,10],[7,8],[2,8],[2,6],[6,6],[7,5],[7,1],[6,0]]],
  P:[[[0,0],[0,10],[6,10],[7,9],[7,4],[6,3],[2,3],[2,0]],[[2,5],[5,5],[5,8],[2,8]]],
  F:[[[0,0],[0,10],[7,10],[7,8],[2,8],[2,6],[6,6],[6,4],[2,4],[2,0]]]
}

export function tooling(kit:Kit){
  const {put,disc,box,patch}=kit
  const slab=(p:Corner[],a:number,b:number,r:number,c:number,f:Finish='satin')=>put(shell(p,a,b,r),c,f)
  function cheeks(p:Corner[],a:number,b:number,r:number,c:number,f:Finish='satin'){
    slab(p,-b,-a,r,c,f);slab(p,a,b,r,c,f)
  }
  function legend(label:string,x:number,y:number,z:number,height:number,c:number){
    const glyph=[...label].map(key=>glyphs[key]??[])
    const widths=glyph.map(([p])=>p?Math.max(...p.map(([u])=>u))+1.35:2.4)
    const scale=height/10
    let left=-widths.reduce((a,b)=>a+b,0)/2
    glyph.forEach(([outline,...holes],i)=>{
      if(outline)for(const s of [-1,1]){
        const path=(v:Profile)=>v.map(([u,h])=>new T.Vector2((left+u+.15*h)*scale,h*scale))
        const mark=new T.Shape(path(outline))
        for(const ring of holes)mark.holes.push(new T.Path(path(ring)))
        put(new T.ShapeGeometry(mark).rotateY(s*Math.PI/2).translate(s*x,y,z),c)
      }
      left+=widths[i]
    })
  }
  function pin(x:number,y:number,z:number,r=3.2){
    for(const s of [-1,1]){
      disc([s*x,y,z],r+.95,1.15,black,'satin','x')
      disc([s*(x+.51),y,z],r,1,steel,'metal','x')
      disc([s*(x+1.02),y,z],r*.47,.25,black,'satin','x')
      box([s*(x+1.17),y,z],[.13,.8,r*1.48],0,black,'satin',[.58,0,0])
    }
  }
  // A pair of small alignment dots, legible looking down the top in play.
  function sights(front:number,rear:number,y:number,accent:number){
    box([0,y,front],[27,6,25],2,coal)
    box([0,y+8,front],[7,15,18],2,black)
    box([0,y+13,front],[4.5,5,15],1.7,accent,'gloss')
    disc([0,y+12.8,front+9],2,.9,accent,'gloss')
    box([0,y+1,rear],[56,8,26],2.5,black)
    for(const s of [-1,1]){
      box([s*15,y+8,rear],[14,16,20],2.5,coal,'satin',[0,0,s*.08])
      disc([s*13,y+11,rear+10.2],2.5,1,0xfbf7cf,'gloss')
      box([s*23,y+1.8,rear],[3,7,17],1,steel)
    }
  }
  // Dark inset behind a three-face, state-driven status bar.
  function gauge(n:number,x:number,y:number,z:number,deck:number,topZ:number,spacing:number){
    const first=z-(n-1)*spacing/2,top=topZ-(n-1)*spacing/2
    box([0,y,z],[2*x-.62,11,n*spacing+5],3.1,black)
    box([0,deck-1.75,topZ],[21,3.2,n*spacing+4],1.38,black)
    for(let i=0;i<n;i++){
      const p=top+spacing*i
      patch([[-8,deck-.08,p-2.8],[-8,deck-.08,p+2.8],[8,deck-.08,p+2.8],[8,deck-.08,p-2.8]],[0,1,0],0x3e4b55)
    }
    return indicator(n,(i,lamp)=>{
      const a=first+spacing*i,b=top+spacing*i
      const c=i===0?0xff7722:i===1?0xfded67:0x80fbe8
      for(const s of [-1,1])lamp(c,[[x*s,y-3,a-3],[x*s,y-3,a+.9],[x*s,y+3,a+3],[x*s,y+3,a-.9]])
      lamp(c,[[-7.4,deck+.14,b-2.3],[-7.4,deck+.14,b+2.3],[7.4,deck+.14,b+2.3],[7.4,deck+.14,b-2.3]])
    })
  }
  return {slab,cheeks,legend,pin,sights,gauge}
}

// Common resilient bumper. Keep the bore on the entity's actual outlet,
// including its recess and mould split. Distances are tool-local mm.
export function bumper(kit:Kit,z:number,y:number,r:number){
  const ring=(p:number[][],c:number,f:Finish='gloss')=>
    kit.put(surround(p.map(([v,w])=>[z+v,r+w]),2.07).translate(0,y-23,0),c,f)
  ring([[28,0],[5,.4],[1,1.2],[0,3],[0,6],[1.6,8],[3,9],[17,9],[19,8],[19,6],[23,6],[23,8],[31,8],[33,7],[33,0]],tip)
  ring([[29,-.4],[6,-.4],[3,.5],[2,1],[1,1.2]],0xd1410b)
  ring([[12,-.35],[14,-.85],[15,-.2]],0xff932e)
  ring([[19,6.3],[19.2,7.3],[22.5,7.3],[23,6.3]],0xad3917)
  ring([[29,6],[31,10],[33,11],[37,11],[40,9]],black,'satin')
  kit.disc([0,y,z+27],r+.5,3,0x283440,'satin')
  kit.disc([0,y,z+25.4],r*.81,1,0x1b2836,'satin')
  kit.ring([0,y,z+24.5],r*.91,1.15,0xd6490c,'satin')
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5
    kit.box([-Math.sin(a)*(r+9),y+Math.cos(a)*(r+9),z+10],[4.1,2,11],.9,0xff8d30,'gloss',[0,0,a])
  }
}

export function paddle(z:number){
  const path:Corner[]=[[12,28,3],[-4,28,4],[1,18,3],[5,10,3],[4,2,3],[-3,-7,3],[-9,-11,2],[-8,-14,2],[1,-13,3],[11,-6,4],[15,5,4],[15,19,3]]
  const tap=new T.Mesh(shell(path,-9,9,2),new T.MeshStandardMaterial({color:tip,roughness:.33}))
  tap.name='ToyButton';tap.castShadow=true;tap.position.set(3,-31,z)
  return tap
}
