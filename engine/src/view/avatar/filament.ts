// SPDX-License-Identifier: MIT
import {CanvasTexture,SRGBColorSpace} from 'three'

type P=[number,number]
type Pin=[number,number,number,number] // end point, perpendicular sag, bias
const gold='#ffb542',pale='#ffedc3',aqua='#52c7c3',silver='#c4e6de'
const tau=Math.PI*2

/** A planar thread layout on four pieces of cloth before they are cut
 * and joined. Load-bearing yarns start at a reinforced shoulder or cuff.
 * Crossings are drawn from positions sampled *on* the neighbouring yarns,
 * so asymmetric sag cannot leave their ends floating in empty space. */
export function silkPrint(){
  const sheet=document.createElement('canvas')
  sheet.width=1024;sheet.height=768
  const c=sheet.getContext('2d')!
  c.lineCap='round';c.lineJoin='round'
  function stitch(a:P,b:P,slack:number,bias:number,width:number,dye:string){
    const [x,y]=a,dx=b[0]-x,dy=b[1]-y,k=slack/Math.max(1,Math.hypot(dx,dy))
    const u=x+bias*dx-dy*k,w=y+bias*dy+dx*k
    c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(u,w,...b)
    c.lineWidth=width+1.6;c.strokeStyle='#09121c9c';c.stroke()
    c.lineWidth=width;c.strokeStyle=dye;c.stroke()
    if(width>=4){
      c.beginPath();c.moveTo(x,y-.86);c.quadraticCurveTo(u,w-1,b[0],b[1]-.86)
      c.lineWidth=.93;c.strokeStyle='#fff9dabc';c.stroke()
    }
    return (v:number):P=>{
      const h=1-v
      return [x*h*h+2*u*v*h+b[0]*v*v,y*h*h+2*w*v*h+b[1]*v*v]
    }
  }
  function knot(p:P,r:number,dye:string){
    c.beginPath();c.arc(...p,r,0,tau)
    c.fillStyle=dye;c.fill()
  }
  function span(origin:P,ends:Pin[],rings:number[],clips:number[]){
    const struts=ends.map(([x,y,d,b],i)=>stitch(origin,[x,y],d,b,
      i===0||i===ends.length-1?5.4:i%4===0?3.8:2.2,i===0?gold:i%4===0?pale:i%3===0?silver:aqua))
    for(let i=1;i<struts.length;i++){
      const left=struts[i-1],right=struts[i]
      for(const [j,value] of rings.entries()){
        if(value>clips[i-1])break
        const at=(k:number)=>value*(1+.072*Math.sin(k*1.641+.78))
        const a=left(at(i-1)),b=right(at(i))
        const length=Math.hypot(b[0]-a[0],b[1]-a[1])
        const slack=length*(.264+.09*Math.sin(1.9*i+.46*j))
        const catchLight=(j+i*5)%4===2
        stitch(a,b,slack,.47+.13*Math.cos(1.5*i),catchLight?2.67:1.71,
          catchLight?silver:j%3===0?aqua:'#92c5c5')
        if(catchLight)knot(b,2.51,pale)
      }
    }
    knot(origin,8.8,gold);knot(origin,5.2,'#284854')
  }
  function region(x:number,y:number,w:number,h:number,draw:()=>void){
    c.save();c.translate(x,y);c.beginPath();c.rect(2,2,w-4,h-4);c.clip();draw();c.restore()
  }
  // The breast panel is gathered from one side, leaving the opposite
  // side open. Its suspended cords pass under the fastening tabs.
  region(0,0,512,512,()=>{
    span([146,119],[
      [59,-21,18,.71],[228,-17,17,.55],[448,13,37,.58],[556,136,41,.53],[523,285,38,.66],
      [460,473,77,.61],[216,547,57,.42],[55,513,26,.58],[-59,428,-14,.65],[-19,177,-32,.62]
    ],[.157,.273,.449,.624,.865],[.52,.84,.86,.56,.45,.28,.63,.91,.86])
    stitch([391,-32],[434,211],37,.41,5.3,gold)
    stitch([434,211],[247,555],49,.53,3.3,aqua)
  })
  // The back furls over the wearer's left shoulder. Its outer threads
  // disappear beneath the opposite side seam at different heights.
  region(512,0,512,512,()=>{
    span([349,135],[
      [488,24,7,.5],[553,169,17,.34],[492,394,54,.71],[399,536,15,.48],
      [235,584,32,.53],[44,536,32,.52],[-10,352,54,.36],[-35,235,37,.56],
      [-14,78,24,.39],[114,-15,29,.43],[255,-65,14,.5],[404,-54,6,.56]
    ],[.16,.25,.379,.546,.742,.943],[.76,.75,.75,.56,.76,.97,.84,.97,.96,.77,.57])
    stitch([-22,389],[206,-18],-44,.44,5.1,gold)
    stitch([438,544],[444,75],-42,.54,4.8,gold)
  })
  for(let i=0;i<2;i++)region(i*512,512,512,256,()=>{
    const y=i?157:87
    span([199,y],[
      [-25,59,27,.48],[79,15,9,.46],[285,6,-19,.29],[478,24,21,.54],
      [526,141,35,.62],[504,232,12,.41],[238,263,-15,.59],[-45,204,21,.69]
    ],[.21,.368,.54,.75,.9],[.46,.55,.76,.92,.91,.78,.54])
    stitch([10,202],[518,133],-25,.49,4.7,gold)
  })
  const texture=new CanvasTexture(sheet)
  texture.flipY=false;texture.colorSpace=SRGBColorSpace;texture.anisotropy=4
  return texture
}
