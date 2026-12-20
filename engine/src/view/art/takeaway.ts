// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Vec} from '../../content/schema'
import {print,takeawayPrint,type Panel} from './takeawayPrint'

// Millimetres relative to the box centre. The bag and lidded tray lie
// inside the solid volume. Only the two flexible handles rise above it.
const nominal:Vec=[196,184,140]
type Vertex=[p:Vec,u:number,v:number,shade?:number]
function sheet(){
  const xyz:number[]=[],uv:number[]=[],tints:number[]=[],indices:number[]=[]
  function grid<A,B>(cols:readonly A[],rows:readonly B[],tile:Panel,ink:string,point:(col:A,row:B)=>Vertex){
    const [x,y,w,h]=print[tile],color=new T.Color(ink),n=cols.length
    rows.forEach((row,j)=>cols.forEach((col,i)=>{
      const [p,u,v,t=1]=point(col,row),k=xyz.length/3
      xyz.push(...p)
      uv.push((x+u*w)/1024,1-(y+v*h)/512)
      tints.push(color.r*t,color.g*t,color.b*t)
      if(i&&j)indices.push(k-n-1,k-n,k,k-n-1,k,k-1)
    }))
  }
  function cap(length:number){
    const first=xyz.length/3-length
    for(let k=1;k<length-2;k++)indices.push(first,first+k,first+k+1)
  }
  function build(size:Vec,name:string,roughness:number,map?:T.Texture){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(tints,3))
    if(map)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(indices);g.computeVertexNormals()
    g.scale(size[0]/nominal[0],size[1]/nominal[1],size[2]/nominal[2])
    const material=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness,map:map??null})
    const mesh=new T.Mesh(g,material)
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=true
    return mesh
  }
  return {grid,build,cap}
}

const white='#ffffff'
const steps=(n:number)=>Array.from({length:n+1},(_,k)=>k/n)
const ends=[-1,1]
function paperBag(size:Vec,trim:string){
  const {grid,build}=sheet()
  // The bottom is doubled back, the top rolled twice over the handle
  // ends. These profiles continue around each corner of the paper.
  const lip=[
    [-92,-1.4,.74],[-90,.1,.99],[-88,.1,.93],[-87,-.45,.74],[-86,0,1],
    [-60,0,1],[3,0,1],[44,0,1],[48,-.3,.91],[49,.65,.78],
    [50,.87,.98],[57,.87,1],[58.3,.35,1.03],[58.5,-.9,.96],[56,-1.9,.76],[43,-2,.63]]
  const across=[-1,-.98,-.84,-.65,-.55,-.38,0,.38,.55,.65,.84,.98,1]
  for(const side of ends){
    grid(across,lip,'face',white,(t,[y,r,lit])=>{
      const warp=(1-t*t)*Math.sin(2.9*t+side)*Math.min(1,(y+92)/140)
      const z=65+r+warp*.73+Math.min(1,(y+92)/23)*(1-t*t)*.6
      return [[(97+r)*t*side,y+warp*.46,z*side],.5+.5*t,1-(y+92)/151,lit]
    })
    // A triangular gusset opens out above the glued base. Split along
    // the crease to keep a sharp ridge in both light and silhouette.
    for(const half of ends)grid([0,.08,.45,.82,.97,1],lip,'gusset',white,(u,[y,r,lit])=>{
      const t=half*u,fold=Math.max(0,(y+60)/119),d=(1-u)*(1-u)
      const inset=d*(1.1+fold*7.1)
      return [[(97+r-inset)*side,y,(65+r)*t],.5-.5*t*side,1-(y+92)/151,
        lit*(1-.29*d*(half===side?1:.32))]
    })
    // A flat woven tape with rounded edges and a darker selvedge.
    const cord=new T.CatmullRomCurve3([
      [-53,49,63.3],[-53,91,61],[-52,126,44],[-45,148,31],[-29,157,22],
      [6,158,21],[35,155,23],[49,141,34],[53,115,51],[53,89,61],[53,49,63.3]
    ].map(([x,y,z])=>new T.Vector3(x,y-(side<0?2:0),z*side)))
    const frames=steps(40).map(t=>{
      const p=cord.getPointAt(t),axis=cord.getTangentAt(t)
      const a=new T.Vector3(axis.y,-axis.x,0).normalize()
      return {p,a,b:new T.Vector3().crossVectors(axis,a)}
    })
    const edge=[[-4.8,0,.59],[-4.35,.85,.79],[-3.65,1,1.22],[3.65,1,1.22],[4.35,.85,.79],
      [4.8,0,.59],[4.35,-.85,.79],[3.65,-1,1],[-3.65,-1,1],[-4.35,-.85,.79],[-4.8,0,.59]]
    grid(edge,frames,'blank',trim,([u,v,t],{p,a,b})=>{
      const q=p.clone().addScaledVector(a,u).addScaledVector(b,v)
      return [q.toArray(),.5,.5,t]
    })
  }
  grid(ends,ends,'paper','#c3aa81',(x,z)=>[[95.6*x,-92,63.6*z],(x+1)/2,(z+1)/2])
  // A curved thermal ticket, pinned just below the folded rim. The
  // counterfoil curls forward at its perforated lower edge.
  const slip=[[0,68.2],[.18,67.3],[.55,67.5],[.86,68.3],[1,69.35]]
  grid([0,.1,.5,.86,1],slip,'ticket',white,(u,[t,z])=>
    [[42+42*u+3*t,54-74*t+2.5*u,z+u*.55],u,t])
  grid(ends,[[50,69],[57.5,69],[59.1,67],[59.1,62.7],[56,62]],'blank','#b73822',
    (x,[y,z])=>[[63+9*x,y,z],.5,.5])
  // The seal crosses from one side of the bag, over the nested lid, to
  // the other side. The two short tails follow the lip rather than float.
  const arc=[[43,67.3,0],[57,67.2,14],[61,66.8,18],[81,61,39],[87,58.5,46],
    [90.6,53,53],[90.8,37,69],[90.8,0,106]]
  const bridge=[...arc.slice(0,-1).map(([y,z,t])=>[y,-z,t]),...arc.slice().reverse().map(([y,z,t])=>[y,z,212-t])]
  grid([-1,-.96,.96,1],bridge,'seal',white,(u,[y,z,t])=>
    [[24*u,y+.34*(1-u*u),z],1-t/212,.5+u*.5,Math.abs(u)===1?.86:1])
  return build(size,'Takeaway.Paper',.91,takeawayPrint())
}

// Thermoformed lid, slightly recessed top, rolled flange, and the shaded
// gap under the gasket. The same closed loop defines each horizontal ring.
function tray(size:Vec,trim:string){
  const {grid,build,cap}=sheet()
  const outline=Array.from({length:29},(_,i)=>{
    const c=Math.floor((i%28)/7),t=(c+i%7/6)*Math.PI/2
    return [c===0||c===3?1:-1,c<2?1:-1,Math.cos(t),Math.sin(t)]
  })
  const rim=(rows:number[][],color:string)=>grid(outline,rows,'blank',color,([sx,sz,u,v],[x,z,r,y,shade])=>
    [[sx*(x-r)+u*r,y,sz*(z-r)+v*r],.5,.5,shade])
  rim([[80,50,12,7,.32],[83,54,13,59,.65],[84,55,13,70,.92],[87,57,14,71,.85],
    [87.8,58,14,73,1],[87,57,14,74,1]],'#fff2d2')
  rim([[86,56,13,73,.57],[88,58,14,74.3,.86],[88,58,14,76,1],[87,57,14,77,.9]],trim)
  rim([[87,57,14,76,.66],[88.4,58.3,14,76.9,.96],[88.4,58.3,14,78,1],
    [87,57,14,79,1],[84,54,13,79,.82],[83,53,13,84,.85],[81,51,13,87,1],
    [78.5,48.5,13,88.5,1],[75,45,12,88,1],[74,44,12,86,.88],
    [73,43,12,85.3,.83],[70,40,11,85.3,.97],[68,38,11,87.7,1],
    [65,35,10,88.7,1],[55,29,9,88.7,1]],'#f0f2df')
  cap(outline.length)
  return build(size,'Takeaway.Tray',.33)
}

export function takeaway(size:Vec,color='#236658'){
  const root=new T.Group()
  root.add(paperBag(size,color),tray(size,color))
  return root
}
