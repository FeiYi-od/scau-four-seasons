// SPDX-License-Identifier: MIT
import * as T from 'three'
import {random} from '../grounds/shape'

// The centre of each rib starts one texel inside its opaque stem.
export const leafBase=(frame:number)=>frame===4?479:frame===5||frame===6?486:456

/** Single channel masks packed in linear space. Red stores leaf luminance,
 * green identifies petals, blue identifies twigs. A flower spray can grow
 * green again in summer without a second texture or mesh. */
export function twigs(compact:boolean){
  const side=compact?256:384
  const c=document.createElement('canvas'),p=c.getContext('2d')!
  c.width=4*side;c.height=2*side
  const rng=random(716912),tau=Math.PI*2
  const ink=(l:number,f=0,b=0)=>'rgb('+Math.round(255*l)+','+Math.round(255*f)+','+Math.round(255*b)+')'
  const stroke=(x:number,y:number,u:number,v:number,w:number,l:number,b=0)=>{
    p.lineWidth=w;p.strokeStyle=ink(l,0,b)
    p.beginPath();p.moveTo(x,y);p.lineTo(u,v);p.stroke()
  }
  const leaf=(x:number,y:number,a:number,r:number,w:number,l:number)=>{
    if(x<18||x>494||y<20||y>490)return
    const u=Math.cos(a),v=Math.sin(a)
    p.beginPath();p.moveTo(x,y)
    p.quadraticCurveTo(x+u*r*.36+v*w,y+v*r*.36-u*w,x+u*r,y+v*r)
    p.quadraticCurveTo(x+u*r*.47-v*w,y+v*r*.47+u*w,x,y)
    p.fillStyle=ink(l);p.fill()
    if(r>13){
      stroke(x,y,x+u*r*.79,y+v*r*.79,.85,l*1.19)
      p.fillStyle=ink(l*.75)
      p.beginPath();p.moveTo(x,y)
      p.quadraticCurveTo(x+u*r*.47-v*w,y+v*r*.47+u*w,x+u*r,y+v*r)
      p.fill()
    }
  }
  function blossom(x:number,y:number,r:number,l:number){
    const t=tau*rng(),w=.46+.31*rng(),h=.49+.51*rng()
    for(let j=0;j<5;j++){
      const a=t+j*1.257
      p.beginPath()
      p.ellipse(x+Math.cos(a)*r*.47,y+Math.sin(a)*r*.47*h,r*.61*w,r*.43*h,a,0,tau)
      p.fillStyle=ink(l*(.81+.21*rng()),.94);p.fill()
    }
    p.beginPath();p.arc(x,y,r*.22,0,tau);p.fillStyle=ink(l*.46,.74);p.fill()
  }
  p.scale(side/512,side/512)
  p.lineCap='round'
  for(let frame=0;frame<8;frame++){
    const base=leafBase(frame)+1
    p.save()
    p.translate((frame%4)*512,(frame>>2)*512)
    p.beginPath();p.rect(5,5,502,502);p.clip()
    if(frame===4){
      // Feathery deciduous cypress. Paired pinnae taper to a free tip.
      for(let k=0;k<5;k++){
        const u=57+k*89+34*rng(),v=33+Math.abs(k-2.1)*57+41*rng(),bend=(rng()-.5)*68
        const stem=(t:number)=>[256+(u-256)*t+bend*t*(1-t),base+(v-base)*t]
        for(let i=1;i<25;i++){
          const [x,y]=stem(i/25),[px,py]=stem((i-1)/25)
          stroke(px,py,x,y,5-i*.135,.36,.73)
          for(const sign of [-1,1]){
            const len=(.31+.69*rng())*(1-i*.028)*98
            const end=x+sign*len,top=y-len*(.24+.45*rng())
            stroke(x,y,end,top,1.8,.57)
            for(let j=0;j<7;j++){
              const q=j/7
              leaf(x+(end-x)*q,y+(top-y)*q,(sign>0?0:Math.PI)+(j%2?.43:-.78),
                9+19*rng(),2.2+1.8*rng(),.55+.33*rng()+i*.003)
            }
          }
        }
      }
    }else if(frame===5||frame===6){
      // A pinnate palm leaf, modelled as a bent strip in the canopy.
      for(let j=0;j<58;j++){
        const q=j/57,v=483-447*q,r=49+182*Math.pow(Math.sin(Math.PI*(.06+q*.94)),.72)
        for(const side of [-1,1]){
          const len=r*(.78+rng()*.22)
          const tilt=-.22-.51*q+(rng()-.5)*.27,a=side>0?tilt:Math.PI-tilt
          leaf(256,v,a,len,4+8*rng(),.4+rng()*.52)
          if(frame===6&&j%3===0)leaf(256,v,a+.12,len*.87,6,.78)
        }
      }
      stroke(256,base,256,26,5,.74,.26)
    }else{
      const flowering=frame===2||frame===3,far=frame===3||frame===7
      // Taper each terminal spray into asymmetric islands. Let light
      // reach the floor through the spaces between two neighbouring forks.
      const shoots=far?8:frame===1?5:6
      const forkX=frame%2?272:240
      stroke(256,base,forkX,381,5.4,.34,.94)
      for(const sign of [-1,1]){
        stroke(forkX,381,forkX+sign*51,337,3.74,.39,.91)
        stroke(forkX,381,forkX+sign*5,293,2.94,.41,.88)
      }
      for(let j=0;j<shoots;j++){
        const a=j*2.4+frame*1.7+.59*rng(),r=Math.sqrt(j/(shoots-1))
        const x=249+147*Math.cos(a)*r,y=198+130*Math.sin(a)*r+36*(rng()-.5)
        const side=x<forkX?-1:1,centre=Math.abs(x-forkX)<78
        const startX=forkX+side*(centre?5:51),startY=centre?293:337
        const mx=.44*startX+.56*x+(rng()-.5)*57,my=.48*startY+.52*y+14
        stroke(startX,startY,mx,my,3.12,.34,.89)
        stroke(mx,my,x,y,1.98,.451,.71)
        const flowers=flowering&&rng()>(far?.19:.14)
        const sun=.71-.19*(y-220)/155+(rng()-.5)*.23
        const fingers=far?6:4
        for(let k=0;k<fingers;k++){
          const t=k*2.4+2.4*j+.64*rng(),reach=22+51*rng()
          const u=x+Math.cos(t)*reach,v=y+Math.sin(t)*reach
          stroke(x,y,u,v,1.64,.474,.63)
          const tint=sun*(.73+.44*rng())
          const bunch=flowers&&rng()>.16
          for(let m=0;m<(far?31:23);m++){
            const direction=m*2.4+.61*rng()
            const dl=(far?48:59)*Math.sqrt(rng())
            const px=u+Math.cos(direction)*dl,py=v+Math.sin(direction)*dl+(m%4===0?rng()*49:0)
            const l=tint*(.63+.58*rng())
            if(m%4===0)stroke(u,v,px,py,1.33,l*.72,.45)
            if(bunch&&m>5&&m%6!==1)blossom(px,py,4.6+(far?8:10)*rng(),l*1.17)
            else leaf(px,py,direction+.91*(rng()-.59),9+(far?18:24)*rng(),5+(far?8:12)*rng(),l)
          }
        }
      }
    }
    p.restore()
  }
  const texture=new T.CanvasTexture(c)
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.anisotropy=2
  // The fragment shader recovers the three masks after mip filtering.
  texture.premultiplyAlpha=true
  texture.name='Canopy · leaves, petals and twigs'
  return texture
}
