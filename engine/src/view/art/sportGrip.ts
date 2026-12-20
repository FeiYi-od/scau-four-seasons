// SPDX-License-Identifier: MIT
import * as T from 'three'
import {parts,shell} from './moulding'
const tau=Math.PI*2,ink=0x374855,midnight=0x212e3a,ocean=0x738b9a
const ember=0xef551b,apricot=0xff8121,turquoise=0x9eeee7
type Kit=ReturnType<typeof parts>

// Sections are measured from the grasp centre along the curl of the
// palm. The thumb web needs a narrow neck, the little finger needs
// extra room ahead of the heel. Both toys can share this grip profile.
export function palmRest(kit:Kit,z:number,tint:number,short=false){
  const outline=[
    [-7,-8,22,30],[1,-8,22,29],[6,-9,21,23],[10,-9,20.5,22],[16,-8,20,21],
    [25,-7,20,22],[37,-4,19,22],[43,.4,18,20],[47,0,18.6,21],[60,2,18.4,21],
    [71,5,17.8,20.5],[79,8,16.3,20],[83,9,16.2,20],[89,11,16.5,20],[93,12,17.2,20.2],
    [101,14,17.5,20],[106,14,17.8,21],[108,13,17.5,20.5]
  ]
  const pos:number[]=[],col:number[]=[],indices:number[]=[],n=32
  const soft=new T.Color(ink),edge=new T.Color(tint),rim=new T.Color(midnight)
  function row(depth:number,centre:number,w:number,r:number,socket=false){
    const j=pos.length/3
    for(let i=0;i<n;i++){
      const a=i*tau/n,x=Math.cos(a),u=Math.sin(a),d=socket?Math.max(Math.abs(x),Math.abs(u)):1
      // A broad, slightly squared neck contains the sliding charge
      // cartridge. Keep the palm centre and the button socket unchanged.
      const q=short&&!socket?Math.pow(Math.abs(x)**2.45+Math.abs(u)**2.45,1/2.45):d
      const middle=short&&!socket?centre*.65+1.1:centre
      const depthRadius=short&&!socket?r+4.25:r
      pos.push(w*x/q,-depth,z+middle+depthRadius*u/q)
      const paint=socket||depth>106?rim:depth<10||depth>101||Math.abs(u)>.53?edge:soft
      col.push(paint.r,paint.g,paint.b)
      const v=j+i,b=j+(i+1)%n
      if(j)indices.push(v-n,b-n,v,b-n,b,v)
    }
  }
  for(const [depth,c,w,r] of outline)row(depth,c,w,r)
  if(short){
    // A real throat behind the removable contact tab.
    row(109,12,16.8,20)
    row(109,4.25,11.8,13.1,true)
    row(9,4.25,11.8,13.1,true)
  }else{
    row(115,16,19,23)
    row(124,18,19,22)
  }
  const g=new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(col,3))
  g.computeVertexNormals()
  kit.put(g,ink,'tread')
  for(const [depth,c,w] of outline){
    if(![25,37,47,60,71,83,93].includes(depth))continue
    for(const side of [-1,1])kit.box([side*(w-.38),-depth,z+(short?c*.65+1.1:c)],[1.72,2.2,16],.82,ocean,'satin',[.22,0,0])
  }
}

export function shortInsert(tint:number,flash:number){
  const {box,patch,put,build}=parts()
  // The flat tab remains below the throat including on the return click.
  box([0,-66,67.25],[22,99,25],2.8,ocean)
  box([0,-23,67.25],[23,14,26],3,tint)
  box([0,-104.5,67.25],[23,14,26],2,midnight)
  box([0,-112.39,76],[39,6.1,51],2.8,midnight)
  box([0,-115.35,76],[44,6.6,56],2.8,ink)
  box([0,-113.93,77],[44,2.5,55],1.2,ember,'gloss')
  box([0,-115.8,97],[43,6.2,15],3.05,apricot,'gloss')
  for(const s of [-1,1]){
    const x=s*11.15
    patch([[x,-33,58.8],[x,-33,75.7],[x,-94,75.7],[x,-94,58.8]],[s,0,0],midnight)
    for(let i=0;i<6;i++){
      const y=-38-i*9.2,u=s*11.3
      patch([[u,y,61],[u,y,73.5],[u,y-5.3,73.5],[u,y-5.3,61]],[s,0,0],i<2?flash:turquoise)
    }
    const side=s<0?[-22.7,-18.6]:[18.6,22.7]
    put(shell([[50,-113],[102,-113],[97,-118],[54,-117]],side[0],side[1],1.82),apricot,'gloss')
  }
  for(let i=0;i<6;i++)box([0,-41-i*9.2,79.5],[17,3.5,1.7],.74,tint)
  for(let i=-2;i<=2;i++)box([0,-115.24,68+i*5],[29,.45,2],.21,flash,'gloss')
  const insert=build()
  insert.name='Insert'
  return insert
}
