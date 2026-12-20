// SPDX-License-Identifier: MIT
// Shared surface detail for author-placed props. No geometry outside the
// declared collider, no per-entity texture files, no lookup by map or ID.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type {Vec} from '../../content/schema'

type Rect=[number,number,number,number]
const boards:Rect=[0,0,512,224],rail:Rect=[0,232,512,56]
const label:Rect=[0,298,270,155],slot:Rect=[280,298,232,75]
let wood:T.CanvasTexture|undefined
function finishes(){
  if(wood||typeof document==='undefined')return wood
  const c=document.createElement('canvas')
  c.width=c.height=512
  const p=c.getContext('2d')!
  // Stable fine grain with tangential bands around a few knots. The
  // panel tile is neutral so each author can choose the paint colour.
  let seed=4319
  const noise=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296
  const grain=(tile:Rect,paint:boolean)=>{
    const [x,y,w,h]=tile,a=p.createImageData(w,h)
    for(let v=0;v<h;v++)for(let u=0;u<w;u++){
      const i=(v*w+u)*4
      const k=Math.hypot((u-.65*w)*.32,(v-.38*h))
      const t=v+1.7*Math.sin((u+v*3)*.023)+.8*Math.cos(u*.05+v*.17)+14*Math.exp(-k*k*.003)
      const r=paint?.047:.113
      const n=.91+(noise()-.5)*r+.65*r*Math.sin(t*2.8)+.42*r*Math.sin(t*.44)+.33*r*Math.cos(t*1.17)-
        .34*Math.exp(-k*k*.047)
      a.data[i]=255*n
      a.data[i+1]=(paint?255:205)*n
      a.data[i+2]=(paint?255:145)*n
      a.data[i+3]=255
    }
    p.putImageData(a,x,y)
    p.fillStyle='#fff5ce82'
    p.fillRect(x,y+1,w,2)
    if(paint){
      for(const j of [74,148]){
        p.fillStyle='#120f0cd1';p.fillRect(x,y+j,w,2)
        p.fillStyle='#08080742';p.fillRect(x,y+j-3,w,3)
        p.fillStyle='#fff7e968';p.fillRect(x,y+j+2,w,2)
      }
      const rim=p.createLinearGradient(x,y,x,y+h)
      rim.addColorStop(0,'#080707a8');rim.addColorStop(.115,'#08070700')
      rim.addColorStop(.87,'#08070700');rim.addColorStop(1,'#0807079e')
      p.fillStyle=rim;p.fillRect(x,y,w,h)
    }else{
      for(const u of [22,490])for(const v of [15,41]){
        p.fillStyle='#684022';p.beginPath();p.arc(u,y+v,5.7,0,2*Math.PI);p.fill()
        p.fillStyle='#333c3c';p.beginPath();p.arc(u,y+v,4.7,0,2*Math.PI);p.fill()
        p.fillStyle='#c5bea9';p.fillRect(u-2,y+v-2,4,1.5)
      }
    }
  }
  grain(boards,true);grain(rail,false)
  p.save();p.translate(label[0],label[1])
  p.fillStyle='#fdf6da';p.fillRect(0,0,270,155)
  p.strokeStyle='#182c31';p.lineWidth=2;p.strokeRect(7,7,256,141)
  p.fillStyle='#182c31';p.fillRect(7,7,256,28)
  p.font='bold 20px monospace';p.fillStyle='#fcf7df';p.fillText('CARGO   /   05',18,29)
  p.fillStyle='#182c31'
  for(const x of [36,65]){
    p.beginPath();p.moveTo(x,48);p.lineTo(x-13,68);p.lineTo(x+13,68);p.fill()
    p.fillRect(x-5,68,10,38)
  }
  p.fillRect(21,109,59,5)
  for(let j=99;j<245;){
    const width=noise()*4+1
    p.fillRect(j,50,width,58)
    j+=width+(noise()>.33?3:5)
  }
  p.font='bold 16px monospace';p.fillText('05     041  770  26',24,136)
  p.restore()
  const [x,y,w,h]=slot
  p.fillStyle='#263435';p.fillRect(x,y,w,h)
  p.fillStyle='#52605e';p.fillRect(x,y,w,5)
  p.fillStyle='#111811';p.beginPath();p.roundRect(x+32,y+16,w-64,h-32,20);p.fill()
  for(const u of [16,w-16])for(const v of [16,h-16]){
    p.fillStyle='#b2b4a5';p.beginPath();p.arc(x+u,y+v,4,0,2*Math.PI);p.fill()
  }
  wood=new T.CanvasTexture(c);wood.colorSpace=T.SRGBColorSpace;wood.anisotropy=4
  return wood
}

export function timberCase(dim:Vec,paint:string,roughness=.66){
  const parts:T.BufferGeometry[]=[]
  const [x,y,z]=dim,t=Math.min(.034,.099*Math.min(...dim)),inset=t*.39
  const place=(geo:T.BufferGeometry,at:Vec,tile:Rect,color:string,turn=0)=>{
    const g=geo.index?geo.toNonIndexed():geo
    if(geo!==g)geo.dispose()
    g.clearGroups()
    const uv=g.getAttribute('uv'),a=new Float32Array(uv.count*3),c=new T.Color(color)
    const [u,v,w,h]=tile
    for(let i=0;i<uv.count;i++){
      c.toArray(a,i*3)
      uv.setXY(i,(u+3+(w-6)*uv.getX(i))/512,1-(v+3+(h-6)*(1-uv.getY(i)))/512)
    }
    g.setAttribute('color',new T.BufferAttribute(a,3))
    g.rotateY(turn);g.translate(...at);parts.push(g)
  }
  const box=(size:Vec,at:Vec,tile:Rect,c:string,turn=0)=>
    place(new RoundedBoxGeometry(...size,1,t*.094),at,tile,c,turn)
  const pine='#fff0db'
  box([x-inset*2,y-inset*2,z-inset*2],[0,0,0],boards,paint)
  for(const sign of [-1,1]){
    for(const side of [-1,1]){
      box([x,t,t],[0,sign*(y-t)/2,side*(z-t)/2],rail,pine)
      box([z-2*t,t,t],[side*(x-t)/2,sign*(y-t)/2,0],rail,pine,Math.PI/2)
      box([t,y-2*t,t],[sign*(x-t)/2,0,side*(z-t)/2],boards,'#c88e54')
    }
    const sw=Math.min(z*.45,y*.72),lw=Math.min(x*.395,y*.76)
    place(new T.PlaneGeometry(sw,sw*.323),[sign*(x/2-inset*.9),y*.135,0],slot,'#ffffff',sign*Math.PI/2)
    place(new T.PlaneGeometry(lw,lw*.574),[-sign*x*.076,-y*.045,sign*(z/2-inset*.9)],label,'#ffffff',sign<0?Math.PI:0)
  }
  const geometry=mergeGeometries(parts,false)!
  for(const g of parts)g.dispose()
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness})
  const atlas=finishes()
  if(atlas){mat.map=atlas;mat.bumpMap=atlas;mat.bumpScale=.00024}
  return new T.Mesh(geometry,mat)
}

let dots:T.DataTexture|undefined
function rubberGrain(){
  if(dots)return dots
  const w=256,h=128,data=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4,col=(x+2*(y>>2))%4,row=y%4
    const d=Math.hypot(col-1.5,row-1.5)
    const k=Math.round(226+23*Math.max(0,1.9-d)*.7)
    data[i]=data[i+1]=data[i+2]=k;data[i+3]=255
  }
  dots=new T.DataTexture(data,w,h)
  dots.wrapS=dots.wrapT=T.RepeatWrapping
  dots.repeat.set(2,2)
  dots.generateMipmaps=true;dots.anisotropy=2
  dots.minFilter=T.LinearMipmapLinearFilter;dots.magFilter=T.LinearFilter
  dots.colorSpace=T.SRGBColorSpace;dots.needsUpdate=true
  return dots
}

// Twin moulded bands make the rate and direction of spin readable. The
// rings are made from the existing latitudes; the seam stays inside r.
export function rubberBall(r:number,color:string,roughness:number){
  const w=40,h=32,geo=new T.SphereGeometry(r,w,h)
  const p=geo.getAttribute('position'),norm=geo.getAttribute('normal')
  const a=new Float32Array(p.count*3),paint=new T.Color(color)
  const edge=paint.clone().multiplyScalar(.23),ivory=new T.Color('#fff5d0')
  const profile=[0,.012,.026,.097,.109,.155,.177,.254]
  for(let i=0;i<p.count;i++){
    const row=Math.floor(i/(w+1)),step=Math.abs(row-h/2)
    const u=(i%(w+1))*Math.PI*2/w
    const phi=(row<h/2?1:-1)*(profile[step]??(.254+(Math.PI/2-.254)*(step-7)/9))
    const s=Math.cos(phi),x=-Math.cos(u)*s,y=Math.sin(phi),z=Math.sin(u)*s
    const size=r*(step===0?.988:1)
    p.setXYZ(i,x*size,y*size,z*size)
    norm.setXYZ(i,x,y,z)
    const stripe=step===0||step===1?edge:step===2||step===3||step===5?ivory:paint
    stripe.toArray(a,3*i)
  }
  geo.setAttribute('color',new T.BufferAttribute(a,3))
  const map=rubberGrain()
  return new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,map,bumpMap:map,
    roughness,bumpScale:Math.min(r*.003,.00034)}))
}
