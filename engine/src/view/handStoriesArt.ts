// SPDX-License-Identifier: MIT
import {CanvasTexture,Group,Mesh,MeshStandardMaterial,PlaneGeometry,SRGBColorSpace} from 'three'
import {lakeSketch} from './lakeSketch'
import {Tailor} from './avatar/geometry'
import {phoneShell} from './avatar/phoneShell'

function object(m:Tailor,name:string,roughness=.71){
  const mesh=new Mesh(m.build(),new MeshStandardMaterial({vertexColors:true,roughness}))
  mesh.name='participant:'+name
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

// Printed matter lives on the leaf itself. Binding, cover, paper block,
// tabs, page edges and the tuck at the gutter have their own depth.
function print(parent:Group,w:number,h:number,z:number,draw:(p:CanvasRenderingContext2D)=>void){
  if(typeof document==='undefined')return
  const c=document.createElement('canvas')
  c.width=256;c.height=384
  const p=c.getContext('2d')!
  p.scale(.5,.5);draw(p)
  const map=new CanvasTexture(c)
  map.colorSpace=SRGBColorSpace;map.anisotropy=4
  const leaf=new Mesh(new PlaneGeometry(w,h),new MeshStandardMaterial({map,roughness:.86}))
  leaf.name='participant:print';leaf.receiveShadow=true
  leaf.position.z=z
  if(z<0)leaf.rotation.y=Math.PI
  parent.add(leaf)
}

function page(p:CanvasRenderingContext2D,front:boolean){
  p.fillStyle='#fff6dc';p.fillRect(0,0,512,768)
  p.fillStyle='#1c6663';p.font='bold 29px Georgia'
  p.fillText(front?'08    Distance':'08    Direction',34,62)
  p.fillStyle='#e08644';p.fillRect(35,82,438,4)
  for(let j=0;j<10;j++){
    const y=120+j*60
    p.fillStyle=j===3||j===7?'#f7de89':'#f4ecd6';p.fillRect(34,y-13,122,19)
    p.fillStyle='#334447';p.fillRect(39,y-8,58+(j*23)%46,9)
    p.fillStyle='#7c8683';p.fillRect(183,y-8,124+(j*57)%145,6)
    p.fillRect(183,y+10,96+(j*73)%162,5)
    if(j===4||j===8){p.strokeStyle='#bd6140';p.lineWidth=3;p.beginPath();p.moveTo(16,y);p.lineTo(22,y+8);p.lineTo(32,y-11);p.stroke()}
  }
  p.fillStyle='#438478';p.font='18px Georgia';p.fillText(front?'  87':'  86',235,739)
}

function cover(p:CanvasRenderingContext2D){
  p.fillStyle='#175462';p.fillRect(0,0,512,768)
  p.fillStyle='#f8dfa0';p.fillRect(42,52,65,9)
  p.font='600 20px system-ui';p.fillText('CAMPUS   /   04',42,101)
  p.fillStyle='#fff2d2';p.font='bold 68px system-ui';p.fillText('大学英语',40,205)
  p.font='bold 50px system-ui';p.fillText('词汇手册',42,276)
  p.font='italic 32px Georgia';p.fillText('Vocabulary',43,337)
  p.fillStyle='#e5a157';p.beginPath();p.arc(367,462,85,0,Math.PI*2);p.fill()
  for(let i=0;i<3;i++){
    p.fillStyle=['#6eb6aa','#32868d','#113d51'][i];p.beginPath()
    p.moveTo(0,480+i*78);p.bezierCurveTo(117,546+i*57,331,375+i*94,512,509+i*36)
    p.lineTo(512,768);p.lineTo(0,768);p.fill()
  }
  p.fillStyle='#f7dfad';p.fillRect(42,703,101,4)
}

export const depth=.36,seat=.415
export function stool(){
  const m=new Tailor(),steel=0x314b4a
  for(let i=0;i<4;i++){
    const z=(i-1.5)*depth/4
    m.block([0,seat-.016,z],[.499,.032,.085],[0xab7149,0xbc8454,0xad764c,0xb88051][i],.005)
    for(const s of [-1,1])m.oval([s*.193,seat,z],[.005,.001,.005],0x634633)
  }
  for(const s of [-1,1]){
    const x=.193*s
    m.block([x,seat-.049,0],[.038,.035,.341],steel)
    for(const z of [-.135,.135]){
      m.block([x,.18,z],[.032,.355,.032],steel)
      m.block([x,.009,z],[.037,.018,.037],0x202e32)
    }
    m.block([x,.115,0],[.024,.026,.27],steel)
    m.block([0,.334,.135*s],[.398,.052,.022],0x875034)
  }
  return object(m,'reading-stool',.77)
}

// +Z is the paper face, +Y the top edge. Both grips use the same leaf
// transforms as the paper so the wrists follow the changing opening angle.
export function notebook(sketch:boolean){
  const root=new Group(),leaves:Group[]=[]
  const w=sketch?.263:.133,h=sketch?.335:.193
  for(const side of sketch?[0]:[-1,1]){
    const leaf=new Group(),m=new Tailor()
    root.add(leaf);leaves.push(leaf)
    m.block([0,0,-.006],[w+.005,h+.006,.0036],sketch?0x884627:0x153f51,.0014)
    m.block([0,0,.0006],[w,h,.0103],0xf4e6bf,.0011)
    for(let i=0;i<4;i++){
      const d=-.0034+.00246*i
      m.block([0,-h/2,d],[w-.003,.00058,.00054],0xb9a98a)
      m.block([side*w/2,0,d],[.0005,h-.004,.00062],0xc3b695)
    }
    m.block([0,0,.006],[w-.0006,h-.001,.00075],0xfff5dc,.0002)
    if(sketch){
      for(let i=0;i<13;i++){
        const x=.0145*(i-6)
        m.cord([[x,h/2-.009,.006],[x,h/2-.008,.011],[x,h/2+.004,.009],[x,h/2+.006,-.005],[x,h/2,-.01]],.00145,0x302f2d)
      }
      m.block([.071,0,-.0088],[.009,h+.005,.002],0x4e3330)
      m.block([-.052,.078,-.0085],[.077,.046,.0016],0xe2c699)
      for(let i=0;i<3;i++)m.block([-.056,.086-i*.008,-.0096],[.041+i*.006,.0012,.0008],0x8d633b)
      print(leaf,w-.004,h-.004,.0068,lakeSketch)
    }else{
      m.cord([[-side*(w/2-.004),-h/2,.004],[-side*(w/2-.003),0,.008],[-side*(w/2-.004),h/2,.005]],.003,0xd6c39a)
      if(side>0){
        m.block([.038,h/2-.001,.001],[.025,.025,.001],0xe58142)
        m.block([.067,.048,.003],[.013,.017,.001],0xf3cc68)
        print(leaf,w+.002,h+.003,-.00796,cover)
      }else{
        m.block([-.028,h/2+.004,-.001],[.037,.033,.0007],0xfffadd)
        for(let i=0;i<4;i++)m.block([-.031,h/2+.009+i*.0021,-.0015],[.02-i*.002,.0008,.0004],0x8f8c80)
        m.block([.018,-.054,-.0082],[.048,.021,.0008],0xf2e3bf)
        for(let i=0;i<12;i++)m.block([.002+i*.0029,-.054,-.0088],[.0007+i%3*.0004,.013,.0006],0x293c39)
        m.block([0,.074,-.0081],[w,.005,.0009],0x76b4af)
      }
      print(leaf,w-.002,h-.003,.00655,p=>page(p,side>0))
    }
    leaf.add(object(m,sketch?'sketchpad':'vocabulary'))
  }
  if(!sketch){
    const m=new Tailor()
    m.cord([[0,-h/2,-.005],[0,0,-.005],[0,h/2,-.005]],.006,0x123144)
    m.cord([[.004,-h/2,.006],[.009,-h/2-.013,.003],[.007,-h/2-.027,.003]],.0028,0xc44f31)
    root.add(object(m,'spine'))
  }
  return {root,leaves,w,h}
}

export function pencil(){
  const m=new Tailor()
  m.loft([[0,.0005,.0005],[.005,.00155,.00155],[.017,.0045,.0045]],0xe3be86,6)
  m.loft([[-.0006,.00032,.00032],[.006,.0019,.0019]],0x252521,6)
  m.loft([[.016,.0047,.0047],[.156,.0047,.0047]],0xd68528,6)
  m.loft([[.148,.0049,.0049],[.154,.0049,.0049]],0xdad7cb,8)
  m.loft([[.154,.0048,.0048],[.165,.0048,.0048]],0x26393b,8)
  return object(m,'pencil')
}

export function cell(){
  const phone=phoneShell()
  phone.mesh.name='participant:phone';phone.mesh.castShadow=true
  let last=''
  return {...phone,paint(mode:'map'|'contact'|'photo'){
    if(last===mode)return
    last=mode
    phone.display.paint(c=>{
      const p=c.getContext('2d')!,pin=mode==='map'
      p.fillStyle='#17383e';p.fillRect(0,0,224,480)
      const dot=(x:number,y:number,r:number,c:string)=>{
        p.fillStyle=c;p.beginPath();p.arc(x,y,r,0,Math.PI*2);p.fill()
      }
      if(pin){
        p.fillStyle='#cee6d0';p.fillRect(0,37,224,335)
        p.strokeStyle='#fffbe2';p.lineWidth=14
        for(let j=0;j<5;j++){p.beginPath();p.moveTo(0,44+j*66);p.lineTo(224,156+j*47);p.stroke()}
        for(let j=0;j<3;j++){p.beginPath();p.moveTo(10+j*103,37);p.lineTo(j*85-16,377);p.stroke()}
        p.strokeStyle='#4288bc';p.lineWidth=9;p.beginPath();p.moveTo(54,315);p.lineTo(84,244);p.lineTo(121,254);p.lineTo(137,169);p.stroke()
        dot(137,164,18,'#e05238');dot(137,164,7,'#ffecd6')
      }else if(mode==='photo'){
        p.fillStyle='#b0d5e5';p.fillRect(0,75,224,262)
        p.fillStyle='#b8b29b';p.fillRect(0,265,224,72)
        for(let i=0;i<10;i++)dot(21*i,191+i%3*12,36,'#689070')
        p.fillStyle='#ad6247';p.fillRect(15,185,194,23);p.fillRect(26,194,24,82);p.fillRect(169,194,23,82)
      }else{
        dot(112,143,57,'#6eaaa2');dot(112,128,18,'#e4edda');dot(112,172,25,'#e4edda')
        for(let i=0;i<3;i++)dot(79+33*i,268,6,'#cae8d9')
      }
      if(pin){
        dot(112,414,24,'#eb604d')
        p.fillStyle='#fff8e9';p.fillRect(100,410,24,6)
      }
      p.fillStyle='#fff8e9';p.fillRect(79,464,66,4)
      dot(112,12,5,'#050c10')
    })
  }}
}
