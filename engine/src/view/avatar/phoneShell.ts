// SPDX-License-Identifier: MIT
import * as T from 'three'
import {drawWallpaper} from '../deviceArt'
import {Tailor} from './geometry'

/** One vertex-coloured draw. Dimensions in millimetres, +Z faces the reader.
 * A real bevel on both ends of the frame catches light on the way out. */
function shell(){
  const m=new Tailor()
  function plate(x:number,y:number,z:number,w:number,h:number,d:number,r:number,color:number,a=.2){
    const point=(p:T.Vector3,i:number,t:number)=>{
      const n=Math.round(t*12/Math.PI)%24
      const theta=(Math.floor(n/6)+(n%6)/5)*Math.PI/2
      const span=r-(i===0||i===3?a:0)
      p.set((x+(n<12?1:-1)*(w/2-r)+Math.sin(theta)*span)*.001,
        (y+(n<6||n>=18?1:-1)*(h/2-r)+Math.cos(theta)*span)*.001,p.y*.001)
    }
    m.loft([[z-d/2,1,1],[z-d/2+a,1,1],[z+d/2-a,1,1],[z+d/2,1,1]],color,24,1,point)
  }
  plate(0,0,-.2,73.6,152,8.9,10.3,0x687f7c,1.25)
  plate(0,0,-4.56,71.3,149.6,.68,9.3,0x21453f)
  plate(0,0,4.24,71.7,150,.96,9.3,0x0a1518)
  plate(0,0,4.84,67.8,145.1,.49,7.8,0x101b20,.13)
  // The lenses face away from the screen. Raised rims protect the glass.
  plate(-22.8,52.2,-5.58,20.2,39.2,1.88,9.8,0x112626,.68)
  for(const y of [43.1,61.3]){
    plate(-22.8,y,-6.62,16.4,16.4,1.68,8.2,0x728788,.37)
    plate(-22.8,y,-7.31,14.4,14.4,.82,7.2,0x030b0f)
    plate(-22.8,y,-7.73,8.1,8.1,.29,4.05,0x1e333f,.12)
    plate(-20.8,y+1.65,-7.89,1.65,1.65,.2,.825,0xa2c8cc,.05)
  }
  plate(-6,61.3,-5.09,6.3,6.3,.62,3.15,0xe9ddc4)
  plate(-6,52,-5.08,1.75,1.75,.61,.875,0x0e1b18)
  for(const s of [-1,1])plate(s*36.85,s<0?28:18,0,1.69,s<0?27:16,3.27,.8,0x3d534d,.46)
  plate(0,-75.93,0,10,.53,3.46,.21,0x152322,.11)
  return m.build()
}

/** Each active handset owns a single surface. The UI can draw an image
 * only when a page or its content changes, independent of animation. */
function wallpaper(){
  if(typeof document==='undefined')return null
  const c=document.createElement('canvas')
  c.width=224;c.height=480
  const p=c.getContext('2d')!
  drawWallpaper(c)
  function circle(x:number,y:number,r:number,color:string){
    p.fillStyle=color;p.beginPath();p.arc(x,y,r,0,Math.PI*2);p.fill()
  }
  p.fillStyle='#fef8ec';p.textAlign='center'
  p.font='600 22px system-ui,sans-serif';p.fillText('五 山',112,98)
  // Tiny aperture, battery, reception and a home indicator.
  circle(112,12,4,'#101b20')
  p.fillStyle='#133735'
  for(let i=0;i<4;i++)p.fillRect(18+i*4,18-i*2,2.4,3+i*2)
  p.fillRect(185,12,16,7);p.fillRect(202,14,1,3)
  p.fillStyle='#e5f8f0';p.fillRect(81,464,62,3.5)
  p.strokeStyle='#f6f3df';p.lineWidth=2.5
  p.beginPath();p.moveTo(104,423);p.lineTo(112,416);p.lineTo(120,423);p.stroke()
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=2
  return map
}

export function phoneShell(){
  const g=shell(),map=wallpaper()
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.43})
  const reveal=new T.Vector4(0,1,0,1),power={value:0}
  material.customProgramCacheKey=()=>'handset-housing'
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{wakeMap:{value:map},wakePower:power,aperture:{value:reveal}})
    s.vertexShader='varying vec3 device;\n'+s.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n device=position;')
    s.fragmentShader=`
      varying vec3 device;
      uniform vec4 aperture;
      uniform float wakePower;
      uniform sampler2D wakeMap;
    `+s.fragmentShader.replace('#include <opaque_fragment>',`
      if(dot(aperture,vec4(device,1.))<0.)discard;
      if(device.z>.00476){
        vec2 uv=device.xy/vec2(.0678,.1451)+.5;
        float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        vec3 reflected=vec3(.092,.143,.179)*(.09+edge*edge);
        outgoingLight+=texture2D(wakeMap,uv).rgb*wakePower*(1.-.54*edge)+reflected;
      }
      #include <opaque_fragment>`)
  }
  const mesh=new T.Mesh(g,material)
  mesh.name='handset'
  mesh.receiveShadow=true
  const display={
    get revision(){return map?.version??0},
    paint(draw:(canvas:HTMLCanvasElement)=>void){
      if(!map)return
      draw(map.image as HTMLCanvasElement)
      map.needsUpdate=true
    },
    snapshot(){return (map?.image as HTMLCanvasElement|undefined)?.toDataURL()}
  }
  return {mesh,power,reveal,display,dispose(){g.dispose();material.dispose();map?.dispose()}}
}
