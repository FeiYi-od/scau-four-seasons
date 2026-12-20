// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Vec} from '../../content/schema'

const pi=Math.PI,tau=2*pi
import {parts,type Finish} from './moulding'
import {whirl} from './whirl'
import {alto} from './alto'

// A convex optical coating with a recessed iris. Colour the
// highlights on the surface itself, including the dark inter-element rings.
function coating(){
  const samples=64,bands=[[0,0x080f19],[.28,0x060e16],[.34,0x04080d],[.355,0x273449],
    [.43,0x112132],[.45,0x060b15],[.5,0x26405b],[.72,0x0c2130],[.79,0x060d17],
    [.8,0x214153],[.93,0x0a1521],[.96,0x253040],[1,0x06080d]]
  const positions:number[]=[],colors:number[]=[],index:number[]=[]
  const cyan=new T.Color(0x43cbea),violet=new T.Color(0x784eda)
  bands.forEach(([radius,paint],j)=>{
    for(let i=0;i<samples;i++){
      const a=i*tau/samples,x=radius*Math.cos(a),y=radius*Math.sin(a)
      positions.push(-18+31*x,4+31*y,-96.8+2*radius*radius)
      const sweep=(u:number,v:number)=>Math.exp(-((x-u)**2/.13+(y-v)**2/.16))
      const c=new T.Color(paint).lerp(cyan,.54*sweep(.52,.51)).lerp(violet,.39*sweep(-.48,-.49))
      colors.push(c.r,c.g,c.b)
      if(j){
        const k=samples*j+i,b=samples*j+(i+1)%samples
        index.push(k-samples,b,k)
        if(j>1)index.push(k-samples,b-samples,b)
      }
    }
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(index);g.computeVertexNormals()
  return g
}

function camera(){
  const {box,bead,disc,ring,put,build}=parts()
  const silver=0xd4d7d1,titanium=0x8a9394,black=0x141820,ink=0x222630,leather=0x424249
  const amber=0xfc6126,ivory=0xfff4cd
  // Leather jacket, brushed alloy shoulders and a folded finder hood.
  box([-3,-9,54],[172,90,74],9,black)
  box([-3,-11,53],[175,72,75],7,leather,'leather')
  box([-3,-52,54],[173,12,74],4,silver,'metal')
  box([-3,29,53],[176,20,77],5,silver,'metal')
  box([-3,18.6,53],[174,1.6,76.5],0,titanium,'metal')
  box([-18,38,55],[55,31,78],6,black)
  box([-18,42,54],[52,28,74],6,silver,'metal')
  box([-18,56,59],[27,2.2,26],1,titanium,'metal')
  box([-18,57,59],[18,1,23],.5,black)
  for(const dx of [-5,0,5])disc([-18+dx,57.45,59],1.35,.65,0xd9bb85,'metal','y')
  for(const side of [-1,1]){
    box([-18+side*11,57,59],[4,2,24],.7,silver,'metal')
    ring([side*87,12,63],4.2,1.55,titanium)
    disc([side*85.5,9,64],4,4,silver,'metal','x')
  }
  box([-67,26,14],[31,14,3],1.4,black)
  box([-67,26,12],[25,10,2],.8,ivory,'gloss')
  for(let i=-4;i<=4;i++)box([-67+i*2.5,26,10.8],[.7,9,.7],0,silver,'metal')
  disc([35,26,13],4,5,black)
  bead([35,26,10],[2.3,2.3,1.5],0xd85937)
  // Grip and shutter are centred on the right palm and forefinger sockets.
  box([70,-4,29],[46,104,52],20,leather,'leather')
  box([69,-4,31],[45,103,52],19,ink)
  disc([67,44,25],15,10,silver,'metal','y')
  disc([67,49.2,25],11,2.2,black,'metal','y')
  ring([67,50,25],9.85,.7,titanium,'metal','y')
  for(const y of [25,-43])for(const x of [-85.5,35]){
    disc([x,y,15.2],1.9,2,titanium)
    box([x,y,14.1],[2.8,.42,.4],0,ink,'satin',[0,0,.4])
  }
  for(const x of [-67,48]){
    const r=x<0?16:18
    disc([x,40,66],r+1,3,black,'metal','y')
    disc([x,46,66],r,9,titanium,'metal','y')
    disc([x,51,66],r-1,2,black,'metal','y')
    ring([x,52,66],r-4,.5,silver,'metal','y')
    for(let i=0;i<24;i++){
      const a=i*tau/24
      box([x+r*Math.sin(a),46,66+r*Math.cos(a)],[1.2,7,.9],0,black,'metal',[0,a,0])
      if(i%3===0)box([x+(r-7)*Math.sin(a),52.2,66+(r-7)*Math.cos(a)],
        [1.4,.7,3],0,i===0?amber:silver,'satin',[0,a,0])
    }
  }
  // Lens shoulder, bayonet trim, scalloped focus ring and iris.
  const optic=(z:number,r:number,length:number,c:number,f:Finish='metal')=>disc([-18,4,z],r,length,c,f)
  optic(11,46,14,black)
  optic(2,44,6,titanium)
  optic(-10,41,21,ink)
  optic(-20,42,3,silver)
  optic(-36,42,29,black,'satin')
  optic(-53,41,6,ink)
  optic(-58,39,6,titanium)
  optic(-73,40,26,black)
  optic(-87,41,8,ink)
  optic(-92.5,40,3.5,black)
  for(const z of [-25,-50,-62,-83,-90])ring([-18,4,z],z< -58?39.6:41.6,.8,titanium)
  for(let i=0;i<72;i++){
    const a=tau*i/72,u=Math.sin(a),v=Math.cos(a),tilt:Vec=[0,0,-a]
    box([-18+u*42,4+v*42,-37],[1.6,1.5,20],0,leather,'satin',tilt)
    if(i%2===0)box([-18+u*40,4+v*40,-69],[1.2,.7,i%6===0?6:3],0,i===0?amber:ivory,'satin',tilt)
  }
  ring([-18,4,-94.6],38.2,1.8,black)
  ring([-18,4,-94.8],33.3,2.1,0x1b1e22)
  ring([-18,4,-96.1],35,.8,titanium)
  ring([-18,4,-95.1],30.8,.54,0x36495c)
  put(coating(),0xffffff,'gloss')
  bead([-5,17,-96.34],[4.8,1.94,.17],0x8dd1d3)
  bead([-6,10,-96.67],[1.35,1.35,.16],0xd4fafa)
  bead([-27,-8,-96.5],[1.14,1.14,.13],0x9890f8)
  // Rear viewfinder and hinged LCD with a hardware control dial.
  box([-18,39,90],[48,27,11],5,ink)
  box([-18,39,95],[42,23,2.8],1.3,black)
  box([-18,39,96],[33,16,.9],.4,0x193755,'gloss')
  box([-18,39,96.5],[24,13,.55],.27,0x0d1a2a,'gloss')
  box([-19,42,96.81],[17,2,.2],.1,0x426083,'gloss')
  bead([-12,37,96.8],[2.1,1.3,.13],0x7bbdd4)
  box([-22,-10,92],[117,72,7],3,black)
  box([-22,-10,95],[109,66,2.6],1.2,titanium,'metal')
  box([-22,-10,96],[106,64,1.5],.5,black)
  disc([58,-12,93],17,5,black)
  ring([58,-12,96],13,.85,titanium)
  disc([58,-12,96],7,2,titanium)
  for(let i=0;i<4;i++){
    const a=i*pi/2
    box([58+10*Math.cos(a),-12+10*Math.sin(a),96],[1.4,3.8,.9],0,silver,'metal',[0,0,a])
  }
  for(const x of [47,68])for(const y of [-37,14]){
    disc([x,y,93],6,4,titanium)
    disc([x,y,95.5],4.7,2,x===68&&y===14?amber:black)
  }
  // Film advance mark, hot-shoe contact and recording status light.
  for(let i=0;i<3;i++)box([68,31-i*2.4,91.7],[12-i*2,.88,.7],0,ink)
  disc([39,16,92],1.75,1.3,0x61bbab,'gloss')
  const g=build()
  const shutter=new T.Mesh(new T.CylinderGeometry(8,8.45,5,32).translate(0,-2.5,0),
    new T.MeshStandardMaterial({color:amber,roughness:.26,metalness:.15}))
  shutter.name='Shutter';shutter.position.set(67,54,25);shutter.castShadow=true
  g.add(shutter)
  // A pale filter would tint future photos. Use a replaceable, unlit idle map.
  const idle=new T.DataTexture(new Uint8Array([8,17,23,255,16,27,36,255,23,40,48,255,28,48,56,255]),2,2)
  idle.colorSpace=T.SRGBColorSpace;idle.magFilter=T.LinearFilter;idle.needsUpdate=true
  const lcd=new T.Mesh(new T.PlaneGeometry(102,60),new T.MeshBasicMaterial({map:idle,toneMapped:false}))
  lcd.name='PhotoLCD';lcd.position.set(-22,-10,97)
  g.add(lcd)
  return g
}

export function portableArt(kind:'camera'|'blaster',size:Vec,design?:'alto'|'whirl',color?:string):T.Group{
  const long=kind==='blaster'&&design==='whirl'
  const model=kind==='camera'?camera():long?whirl(color):alto(color)
  const [w,h,d]=kind==='camera'?[186,116,194]:long?[158,278,688]:[108,238,414]
  model.name=kind==='camera'?'Rangefinder':long?'Whirl 08':'Alto 06'
  // Bake the units, including on the separately animated contact faces.
  // A hand socket or a future photo is in the same frame as the rigid body.
  const scale=new T.Vector3(size[0]/w,size[1]/h,size[2]/d)
  model.traverse(child=>{
    child.position.multiply(scale)
    if(child instanceof T.Mesh)child.geometry.scale(scale.x,scale.y,scale.z)
  })
  return model
}
