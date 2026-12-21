// SPDX-License-Identifier: MIT
import {CanvasTexture,SRGBColorSpace} from 'three'

// One print run shared by all orders. Each lid owns half the packing slip
// seam. The carrier webbing and vent strings are separate from the print.
export const board={
  front:[8,8,584,342],end:[608,8,403,342],
  far:[8,366,584,202],near:[8,568,584,202],
  paper:[612,373,386,302],edge:[612,700,369,54]
} as const
let carton:CanvasTexture|undefined
export function parcelPrint(){
  if(carton||typeof document==='undefined')return carton
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const p=canvas.getContext('2d')!
  const ink='#174c3f',gold='#d09b42',charcoal='#38352b',white='#fff7df'
  let seed=428
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const rect=(x:number,y:number,w:number,h:number,color:string)=>{
    p.fillStyle=color;p.fillRect(x,y,w,h)
  }
  const title=(label:string,x:number,y:number,size:number,color:string,weight=600)=>{
    p.font=weight+' '+size+'px "PingFang SC","Microsoft Yahei",sans-serif'
    p.textBaseline='middle';p.fillStyle=color;p.fillText(label,x,y)
  }
  const path=(d:string,ink:string,stroke=0)=>{
    const outline=new Path2D(d)
    if(stroke){p.lineWidth=stroke;p.strokeStyle=ink;p.stroke(outline)}
    else{p.fillStyle=ink;p.fill(outline)}
  }
  const disc=(x:number,y:number,r:number,color:string)=>{
    p.beginPath();p.fillStyle=color;p.arc(x,y,r,0,2*Math.PI);p.fill()
  }
  function sprout(x:number,y:number,r:number){
    p.save();p.translate(x,y);p.scale(r/40,r/40)
    disc(0,0,40,ink)
    path('M-23 10 L-13 22 L0 6 L13 22 L23 10',white,5)
    path('M-2 0 Q-21 -1 -23 -18 Q-5 -17 -2 0',white)
    path('M1 2 Q1 -22 22 -24 Q20 -5 1 2',white)
    p.restore()
  }
  function barcode(x:number,y:number,h:number){
    for(let i=0;i<37;i++){
      const w=1+Math.floor(noise()*3)
      rect(x,y,w,h,charcoal);x+=w+1+Math.floor(noise()*2)
    }
  }
  function web(x:number,h:number){
    rect(x-21,0,42,h,'#57381966')
    rect(x-18,0,36,h,ink)
    for(const d of [-14,13]){
      rect(x+d,0,1.8,h,'#b4b798')
      for(let y=1;y<h;y+=7)rect(x+d*.74,y,1.4,4,'#cadeae88')
    }
    for(let y=1;y<h;y+=3)rect(x-17,y,34,1,'#0b2c2173')
  }
  function panel(x:number,y:number,w:number,h:number,art:()=>void){
    p.save();p.translate(x,y)
    p.beginPath();p.rect(0,0,w,h);p.clip()
    art()
    const light=p.createLinearGradient(0,0,0,h)
    for(const [t,v] of [[0,.26],[.012,.07],[.09,0],[.57,0],[.93,.045],[1,.32]])
      light.addColorStop(t,'rgba(84,47,18,'+v+')')
    p.fillStyle=light;p.fillRect(0,0,w,h)
    p.restore()
  }
  p.lineJoin=p.lineCap='round'
  rect(0,0,1024,1024,'#c79a64')
  for(let i=0;i<1000;i+=5)rect(i,0,1.8,800,'#80502810')
  panel(...board.front,()=>{
    rect(0,0,584,14,'#ae804b')
    rect(0,298,584,31,ink);rect(0,290,584,4,ink)
    sprout(163,161,43)
    title('五山超市',222,150,51,ink,800)
    title('W U S H A N    M A R K E T',226,194,15,ink,700)
    rect(275,0,44,53,'#a87841')
    for(const x of [65,519])web(x,342)
  })
  panel(...board.end,()=>{
    rect(0,298,403,31,ink);rect(0,290,403,4,ink)
    const handle='M155 56 H248 A15 15 0 0 1 248 86 H155 A15 15 0 0 1 155 56'
    path(handle,'#ecd6a6',5);path(handle,'#503923')
    path('M154 64 H248 Q257 64 260 73 H143 Q145 66 154 64','#32281f')
    for(const x of [58,172,286]){
      p.strokeStyle=ink;p.lineWidth=3;p.strokeRect(x,158,63,63)
    }
    for(const x of [79,99]){
      p.save();p.translate(x,0)
      path('M-7 181 L0 172 L7 181 M0 173 V206',ink,4);p.restore()
    }
    path('M182 189 Q203 161 225 189 Z M203 189 V204 Q202 213 196 205',ink,3)
    path('M302 179 Q317 164 333 179 L317 187 Z M317 187 V208 M303 180 V201 L317 208 L331 201 V180',ink,3)
    title('向 上',70,244,16,ink);title('防 潮',185,244,16,ink);title('轻 放',299,244,16,ink)
  })
  panel(8,366,584,404,()=>{
    rect(0,177,584,50,'#b78045');rect(0,199,584,6,'#5d3f2c')
    for(const x of [65,519])web(x,404)
    p.save();p.translate(152,34);p.rotate(-.039)
    rect(0,0,298,128,'#a97d47');rect(-2,-2,298,128,white)
    rect(0,0,67,125,ink)
    title('校内',11,35,21,white,800);title('配送',11,64,21,white,800)
    rect(13,90,39,5,gold)
    title('五山超市',81,22,18,charcoal)
    title('WS · 04',207,22,19,ink,800)
    rect(80,38,204,2,charcoal)
    barcode(85,51,45);title('G Z   /   W 5    0 0 0 4',85,110,13,charcoal)
    p.restore()
    sprout(186,303,36)
    title('五山超市',239,301,43,ink,800)
  })
  rect(614,700,378,54,'#91653c')
  for(let i=614;i<990;i+=6)rect(i,701,2,52,'#e8ba75')
  // Scattered fibres and flecks, filtered once by the texture mip chain.
  for(let i=0;i<24700;i++)rect(noise()*1024,noise()*780,noise()*3+.7,noise()*1.2+.6,noise()>.5?'#57371e1a':'#fff9d622')
  carton=new CanvasTexture(canvas)
  carton.colorSpace=SRGBColorSpace;carton.anisotropy=4
  return carton
}
