// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {TreeRoot} from '../forest'
import {leafEdge} from '../botany/coverage'
import {groveRoot} from '../botany/forms'
import {glassGarden} from './groveLight'
import {lawnHeight} from './terrain'
import {color,random,Shape,type GroundsBox,type XYZ} from './shape'

const TAU=2*Math.PI
type Rand=()=>number

/** The four small branch silhouettes are generated once. They are then
 * attached to actual 3D forks, including outward, upward and drooping sprays. */
export function brushMap(compact:boolean){
  const rng=random(33505),side=compact?192:288
  const c=document.createElement('canvas')
  c.width=c.height=side*2
  const p=c.getContext('2d')!
  p.scale(side/512,side/512)
  const colors=['#89916f','#a8ae85','#c2c997','#d1d6b2','#e3e4bf','#f3f0ce','#fffcdf']
  for(let tile=0;tile<4;tile++){
    p.save()
    p.translate((tile%2)*512,Math.floor(tile/2)*512)
    const shoots=tile===3?19:30
    for(let shoot=0;shoot<shoots;shoot++){
      const phi=shoot*2.4+.45*rng()
      const radius=.85*Math.sqrt(rng())+.09
      const x=251+Math.sin(phi)*188*radius,y=233+Math.cos(phi)*170*radius
      const midX=x*.55+116+25*(rng()-.5),midY=215+y*.44
      p.strokeStyle='rgba(98,83,60,.81)'
      p.lineWidth=1.45+1.4*rng()
      p.beginPath();p.moveTo(256,428);p.quadraticCurveTo(midX,midY,x,y);p.stroke()
      const lighting=(1-y/512)*.49+.38*rng()+.083
      for(let j=0;j<48;j++){
        const t=j/48
        const range=(18+29*Math.sqrt(t))*(.66+.56*rng())
        const a=phi+j*2.39+.38*rng()
        const lx=x+Math.cos(a)*range,ly=y+Math.sin(a)*range+(j%3===0?rng()*78:0)
        if(lx<26||lx>486||ly<32||ly>478)continue
        const l=(6.8+10*rng())*(tile===2?1.28:.97)
        const w=(.23+.36*rng())*l
        const tint=lighting+.46*(rng()-.46)-t*.17
        p.fillStyle=colors[Math.max(0,Math.min(colors.length-1,Math.floor(tint*8)))]
        p.beginPath();p.ellipse(lx,ly,l,w,a+.66*Math.sin(phi),0,TAU);p.fill()
      }
    }
    p.restore()
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.minFilter=T.LinearMipMapLinearFilter
  map.anisotropy=2
  return map
}

const leafTints=[0xaac468,0x779557,0xa2b768,0x88ab65,0x9bb765,0x699765,0x91b367,0x81a865,0x729665]
const wash=(base:T.Color,gain:number)=>base.clone().multiplyScalar(gain)

/** Different sunward and shaded sprays give the impression of transmission
 * without adding many blended surfaces to the transparent pass. */
export function tuft(batch:Shape,rng:Rand,o:XYZ,width:number,height:number,tint:T.Color,n:number){
  const theta=rng()*TAU
  for(let j=0;j<n;j++){
    const a=theta+j*2.4
    const g=width*(.063+.137*rng()),dy=height*(.25*rng()-.08)
    const u=o[0]+g*Math.sin(a),v=o[2]+g*Math.cos(a)
    batch.frond([u,o[1]+dy,v],width*(.94+.2*rng()),height*(.96+.28*rng()),a,
      (rng()-.27)*1.81,wash(tint,.82+.34*rng()),(rng()*4)|0)
  }
}

/** Low lanceolate leaves grouped under the managed trees. Opposite pairs
 * share an emergence point, with arch and tip length changing by leaf. */
function groundcover(root:T.Group,trees:TreeRoot[],compact:boolean){
  const rng=random(521901),batch=new Shape()
  for(const [x,,z] of trees){
    if(z>490)continue
    const phase=rng()*TAU
    for(let i=0;i<(compact?6:10);i++){
      const a=phase+i*2.4,r=.54+.92*rng()
      const u=x+Math.cos(a)*r,v=z+Math.sin(a)*r,h=lawnHeight(u,v)
      if(h===undefined)continue
      const tone=rng()<.7?0x597b37:0x748f42,outer=.75+rng()*.49
      for(let j=0;j<(compact?5:8);j++){
        const angle=j*2.4+a,s=Math.sin(angle),c=Math.cos(angle)
        const length=(.14+.21*rng())*outer,rise=(.08+.17*rng())*outer,w=.018+.019*rng()
        const brightness=.78+.35*rng()
        for(const t of [0,.37,.71,1]){
          const k=batch.count,width=w*(.04+Math.sin(Math.PI*t))
          const y=h-.014+rise*t*(2.-1.47*t)
          for(const sign of [-1,1])batch.point(u+length*c*t-width*s*sign,y+.009*sign,v+length*s*t+width*c*sign,
            tone,brightness*(.57+.61*t))
          if(t>0)batch.quad(k-2,k-1,k+1,k)
        }
      }
    }
  }
  if(!batch.count)return
  const mesh=new T.Mesh(batch.geometry(),new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}))
  mesh.receiveShadow=true
  mesh.name='NQ · lawn edge'
  root.add(mesh)
}

export function trees(root:T.Group,boxes:GroundsBox[],compact:boolean){
  const rng=random(817951)
  const roots:TreeRoot[]=[]
  const undergrowth=new Shape()
  for(const {id,center:[x,y,z],size:[,height]} of boxes){
    if(!id.startsWith('grove-'))continue
    const planted=groveRoot(Number(id.slice(6)),y,height)
    const r=(z>490?3.73:4.69)+.68*(rng()-.5)
    const h=(z>490?9.9:11.8)+2.7*(rng()-.5)
    roots.push([x,planted.y,z,r,h,planted.code])
    if(z>490){
      for(let k=0;k<15;k++){
        const t=k/15*TAU
        const u=x+Math.sin(t)*.62,v=z+Math.cos(t)*.54
        tuft(undergrowth,rng,[u,.573,v],.59,.43,color(leafTints[k%3]),2)
      }
    }
  }
  // Shrubs back the perimeter rails. Keep both crossings and pavement clear.
  for(let i=0;i<164;i++){
    const x=82+i*.745,z=447.85+.38*(rng()-.5)
    if(x>117.6&&x<130.4)continue
    tuft(undergrowth,rng,[x,.68,z],1.59,1.65,wash(color(0x84a95d),.61+.39*rng()),2)
  }
  for(const x of [82.87,201.35])for(let i=0;i<68;i++){
    const z=449+i*.70
    if(z>471&&z<491)continue
    tuft(undergrowth,rng,[x,.62,z],1.88,1.65,wash(color(0x86a752),.70+.35*rng()),2)
  }
  groundcover(root,roots,compact)
  const map=brushMap(compact)
  glassGarden(root,roots,map,compact)
  const breeze={value:0}
  const leafMaterial=new T.MeshBasicMaterial({map,alphaTest:.34,alphaToCoverage:!compact,vertexColors:true,side:T.DoubleSide})
  // A single clock uniform. Neither the mesh data nor instance buffers are rebuilt.
  leafMaterial.onBeforeCompile=program=>{
    program.uniforms.breeze=breeze
    program.fragmentShader=program.fragmentShader.replace('#include <alphatest_fragment>',leafEdge)
    program.vertexShader='uniform float breeze;\n'+program.vertexShader
      .replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb*=.58+.43*smoothstep(.59,1.08,position.y);')
      .replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float phase = position.z*.73 + position.x*.48 + .3*position.y;
      float h = clamp(position.y*.15,0.,1.);
      transformed.x += h * (.052*sin(breeze*1.45+phase) + .019*cos(breeze*3.6+position.y*4.));
      transformed.z += h * .033*cos(breeze*1.86+phase*.56);
    `)
  }
  const mesh=new T.Mesh(undergrowth.geometry(true),leafMaterial)
  mesh.name='NQ · shrubs'
  root.add(mesh)
  return {breeze,map,roots,leaves:leafMaterial}
}
