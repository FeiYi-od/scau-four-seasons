// SPDX-License-Identifier: MIT
// One small, mipmapped print run for the room. Linear-light shading and
// reflections are left to the original host material, including at night.
import * as T from 'three'
import {random} from '../grounds/shape'

type Caption={title:string;caption:string}
type Print=Caption&{plate:number;face:number}
export type Exhibit={sha256:string;node:string;vertices:number;faces:number;
  sign:Caption&{site:string;face:number;source:string};desk:{face:number;source:string};
  seats?:{source:string;tops:number[]};vessels?:{source:string;first:number;faces:number};
  prints:{source:string;panels:Print[]};pots?:{source:string;first:number;faces:number}}
type Ctx=CanvasRenderingContext2D
type Tile=[number,number,number,number]
const tau=Math.PI*2
export const titleArea:Tile=[0,0,512,576],deskArea:Tile=[0,576,512,184]
export const timberArea:Tile=[0,794,512,185]
export const paperArea=(plate:number):Tile=>[512+(plate%2)*256,256*(plate>>1),256,256]

function plateArt(c:Ctx,card:Print){
  const [x,y]=paperArea(card.plate)
  const paper='#efe9d8',ink='#163b3c',gold='#f4c172',chalk='#fff8df'
  const palettes=[
    ['#234947',gold,'#b2c9a6'],['#ab4639','#ffdbbe','#e58867'],['#cedac7',ink,'#477562'],
    ['#e3ab57','#3b3432',paper],['#253e57',gold,'#7cb2ba'],['#bd573e',paper,'#f29e6d']]
  const [ground,a,b]=palettes[card.plate]
  c.save();c.translate(x,y)
  c.fillStyle=paper;c.fillRect(0,0,256,256)
  c.fillStyle=ground;c.fillRect(11,11,234,196)
  c.save()
  c.beginPath();c.rect(11,11,234,196);c.clip()
  const oval=(u:number,v:number,r:number,h:number,rot:number,col:string,stroke=0)=>{
    c.beginPath();c.ellipse(u,v,r,h,rot,0,tau)
    if(stroke){c.strokeStyle=col;c.lineWidth=stroke;c.stroke()}
    else{c.fillStyle=col;c.fill()}
  }
  const curve=(color:string,width:number,...v:[number,number][])=>{
    c.beginPath()
    for(const [u,w] of v)c.lineTo(u,w)
    c.lineWidth=width;c.strokeStyle=color;c.stroke()
  }
  c.lineJoin='round'
  c.translate(128,111)
  if(card.plate===0){
    oval(0,0,84,84,0,'#3a6160')
    oval(36,-42,26,26,0,'#ca6f45')
    c.rotate(.24)
    for(let j=-1;j<=1;j++){
      c.save();c.translate(j*13,8*j*j);c.rotate(j*.51)
      curve(b,2,[0,132],[0,-16],[6,-48],[16,-78])
      for(let i=0;i<12;i++){
        const h=-74+6.4*i,u=.0022*h*h
        const side=(i%2?1:-1)
        curve(b,1,[u,h+4],[u+side*11,h-9])
        oval(u+side*10,h-7,3.2,7.4,side*.51,i%4===0?chalk:a)
      }
      c.restore()
    }
  }else if(card.plate===1){
    oval(-14,0,81,81,0,'#923b38')
    for(let i=0;i<5;i++){
      c.save();c.rotate(i*tau/5-.6)
      c.fillStyle=i===1?chalk:i%2?a:b
      c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-63,-43,-30,-108,0,-77)
      c.bezierCurveTo(35,-111,52,-39,0,0);c.fill()
      for(let j=-3;j<=3;j++)curve('#c2544b',.9,[0,-6],[j*3.1,-27],[j*7,-53])
      c.restore()
    }
    for(let i=0;i<7;i++){
      curve(gold,1.4,[0,5],[8*i-15,20+4*i]);oval(8*i-15,20+4*i,2.2,3,-i*.17,gold)
    }
  }else if(card.plate===2){
    oval(27,-41,47,47,0,'#ecc179')
    c.rotate(.49)
    for(let j=0;j<2;j++)for(let k=-1;k<=1;k+=2){
      c.save();c.scale(k,1);c.fillStyle=j===1?b:a
      c.translate(j*28,34*j);c.rotate(j*.4)
      c.beginPath();c.moveTo(0,43);c.bezierCurveTo(8,20,89,-6,0,-98);c.fill()
      for(let i=1;i<11;i++){
        const h=49-12*i
        curve('#bbcdad',1,[0,h],[46*Math.sin(i*.26),h-34])
      }
      curve(ink,2,[0,100],[0,-98]);c.restore()
    }
  }else if(card.plate===3){
    oval(-13,0,77,77,0,b)
    for(let i=0;i<14;i++)oval(0,0,88,18+i*1.2,i*.182,a,1.9)
    oval(23,-15,14,14,0,'#cd5137')
  }else if(card.plate===4){
    for(let i=0;i<32;i++){
      const t=i/31
      curve(b,1.75,[-112,-82+164*t],[112*t-56,62],[-12+80*t,-88])
      curve(a,1.56,[-84+t*88,86],[-42+112*t,-65],[113,82-t*164])
    }
  }else{
    for(let i=0;i<14;i++){
      c.save()
      c.rotate(i*.09);c.scale(1-i*.057,1-i*.057)
      curve(i%3===0?a:b,3.6,[-83,42],[0,-88],[83,42],[0,82],[-83,42],[0,-6],[83,42])
      c.restore()
    }
  }
  c.restore()
  c.fillStyle=ink;c.textAlign='left'
  c.font='600 15px "PingFang SC","Microsoft YaHei",sans-serif';c.fillText(card.title,17,234)
  c.font='600 9px Arial,sans-serif';c.fillText(card.caption,78,233)
  c.textAlign='right';c.fillText('18  /  0'+(card.plate+1),237,233)
  c.restore()
}
export function press(sheet:Exhibit,compact:boolean){
  const canvas=document.createElement('canvas'),s=compact?.75:1
  canvas.width=canvas.height=1024*s
  const c=canvas.getContext('2d')!
  c.scale(s,s)
  const rng=random(1802)
  c.fillStyle='#173932';c.fillRect(0,0,512,576)
  const metal=c.createLinearGradient(0,205,0,281)
  metal.addColorStop(0,'#ffe9a8');metal.addColorStop(.47,'#d7af70');metal.addColorStop(.65,'#fff2b8');metal.addColorStop(1,'#d2a36a')
  const lettering=(words:string,y:number,step:number,font:string)=>{
    c.textAlign='center';c.textBaseline='middle';c.font=font
    const letters=Array.from(words)
    letters.forEach((ch,i)=>{
      const x=256+(i-(letters.length-1)*.5)*step
      c.save();c.shadowColor='#030d0a';c.shadowOffsetY=3*s;c.shadowBlur=4*s
      c.fillStyle='#735134';c.fillText(ch,x+1,y+1.9)
      c.restore()
      c.fillStyle=metal;c.fillText(ch,x,y)
    })
  }
  lettering(sheet.sign.site,184,14,'500 14px "PingFang SC","Microsoft YaHei",sans-serif')
  lettering(sheet.sign.title,236,55,'600 45px "PingFang SC","Microsoft YaHei",sans-serif')
  lettering(sheet.sign.caption,281,16,'bold 14px Arial,sans-serif')
  c.fillStyle='#c59559';c.fillRect(165,184,42,1.35);c.fillRect(305,184,42,1.35)
  c.fillStyle='#72432a';c.fillRect(0,576,512,184)
  for(let j=0;j<512;j+=16){
    const tone=91+Math.floor(rng()*29)
    c.fillStyle='rgb('+tone+','+Math.round(tone*.57)+','+Math.round(tone*.35)+')'
    c.fillRect(j,576,16,184)
    c.fillStyle='#402c21';c.fillRect(j,576,1.4,184)
    c.fillStyle='#d1916580';c.fillRect(j+2,576,1,184)
  }
  for(let j=0;j<560;j++){
    const u=rng()*512
    c.beginPath();c.moveTo(u,576);c.bezierCurveTo(u+1.3,591,u-rng()*4,682,u,760)
    c.strokeStyle=rng()>.45?'#ffcb861c':'#3e1c1524';c.lineWidth=.6;c.stroke()
  }
  c.fillStyle='#352417';c.fillRect(0,576,512,7)
  c.fillStyle='#caa67a';c.fillRect(0,747,512,2)
  if(sheet.seats){
    c.save()
    const [x,y,w,h]=timberArea
    c.translate(x,y)
    for(let j=0;j<4;j++){
      const l=j*h/4
      c.fillStyle=['#a65f37','#945532','#a76440','#8c5032'][j]
      c.fillRect(0,l,w,h/4)
      for(let i=0;i<66;i++){
        const q=l+rng()*h/4
        c.beginPath();c.moveTo(0,q);c.bezierCurveTo(w*.33,q+7*rng(),w*.72,q-8*rng(),w,q)
        c.strokeStyle=rng()>.49?'#ffdd9d1d':'#43210d28';c.lineWidth=.5+rng()*.72;c.stroke()
      }
      c.fillStyle='#331904';c.fillRect(0,l,w,1.62)
      c.fillStyle='#ecb876';c.fillRect(0,l+1.62,w,.85)
      for(const u of [21,w-21]){
        c.fillStyle='#63361e';c.beginPath();c.arc(u,l+h/8,1.6,0,tau);c.fill()
      }
    }
    c.restore()
  }
  for(const card of sheet.prints.panels)plateArt(c,card)
  const ink=new T.CanvasTexture(canvas)
  ink.colorSpace=T.SRGBColorSpace
  ink.flipY=false;ink.anisotropy=compact?2:4
  ink.name=sheet.node+' / exhibition'
  return ink
}
