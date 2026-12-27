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
      const theta=w===2*r&&h===w?t:(Math.floor(n/6)+(n%6)/5)*Math.PI/2
      const span=r-(i===0||i===3?a:0)
      p.set((x+(n<12?1:-1)*(w/2-r)+Math.sin(theta)*span)*.001,
        (y+(n<6||n>=18?1:-1)*(h/2-r)+Math.cos(theta)*span)*.001,p.y*.001)
    }
    m.loft([[z-d/2,1,1],[z-d/2+a,1,1],[z+d/2-a,1,1],[z+d/2,1,1]],color,24,1,point)
  }
  plate(0,0,-.2,73.6,152,8.9,10.3,0x687f7c,1.25)
  plate(0,0,-4.56,71.3,149.6,.68,9.3,0x35605b)
  plate(0,0,4.24,71.7,150,.96,9.3,0x0a1518)
  plate(0,0,4.84,67.8,145.1,.49,7.8,0x101b20,.13)
  // The lenses face away from the screen. Raised rims protect the glass.
  plate(-22.8,52.2,-5.58,20.2,39.2,1.88,9.8,0x112626,.68)
  for(const y of [43.1,61.3]){
    plate(-22.8,y,-6.62,16.4,16.4,1.68,8.2,0x728788,.37)
    plate(-22.8,y,-7.31,14.4,14.4,.82,7.2,0x030b0f)
    plate(-22.8,y,-7.71,11.9,11.9,.26,5.95,0x2a414a,.08)
    plate(-22.8,y,-7.86,9.7,9.7,.15,4.85,0x0d1729,.04)
    plate(-22.8,y,-7.98,5.4,5.4,.14,2.7,0x122737,.06)
    plate(-21.2,y+1.35,-8.08,1.51,1.51,.13,.755,0x6891a9,.05)
  }
  plate(-6,61.3,-5.09,6.3,6.3,.62,3.15,0xe9ddc4)
  plate(-6,52,-5.08,1.75,1.75,.61,.875,0x0e1b18)
  // Two independent volume keys, sleep key, radio breaks, grille and
  // inset charge socket. All positions share the same millimetre datum.
  for(const [x,y,h] of [[-36.77,35.5,13],[-36.77,19.1,13],[36.77,16,20]])
    plate(x,y,-.21,1.62,h,3.25,.81,0x66817b,.39)
  for(const s of [-1,1])for(const y of [-53,54])
    m.block([s*.03678,y*.001,-.00022],[.00024,.00112,.00642],0x354541,.00007)
  m.block([0,-.076,-.00016],[.011,.0005,.00355],0x0a151a,.00018)
  m.block([0,-.07626,-.00016],[.0075,.00012,.00078],0x738780,.00004)
  for(const side of [-1,1])for(let n=0;n<5;n++){
    const x=side*(.0128+.00259*n)
    m.loft([[-.07616,.0008,.0008,-.00022,x],[-.07593,.00088,.00088,-.00022,x]],0x0e1b18,9)
  }
  plate(0,73.71,4.74,12,.69,.1,.34,0x020609,.035)
  return m.build()
}

/** Each active handset owns a single surface. The UI can draw an image
 * only when a page or its content changes, independent of animation. */
function wallpaper(){
  if(typeof document==='undefined')return null
  const c=document.createElement('canvas')
  c.width=336;c.height=720
  const p=c.getContext('2d')!
  drawWallpaper(c)
  p.scale(1.5,1.5)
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
  p.setTransform(1,0,0,1,0,0)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// The rigid housing never deforms. Many visitors can be in a room without
// ever taking out their phones. Only a visible or painted display needs a
// canvas, and each reader owns its contents, illumination and pocket cut.
let housing:T.BufferGeometry|undefined
let readers=0

export function phoneShell(){
  const g=housing??=shell()
  readers++
  let released=false
  const screen:{value:T.CanvasTexture|null}={value:null}
  const surface=()=>released?null:(screen.value??=wallpaper())
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.43})
  const reveal=new T.Vector4(0,1,0,1),power={value:0}
  material.customProgramCacheKey=()=>'handset-housing'
  material.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{wakeMap:screen,wakePower:power,aperture:{value:reveal}})
    s.vertexShader='varying vec3 device;\n'+s.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n device=position;')
    s.fragmentShader=`
      varying vec3 device;
      uniform vec4 aperture;
      uniform float wakePower;
      uniform sampler2D wakeMap;
    `+s.fragmentShader
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(device.z < -.007||device.z > .00476)roughnessFactor=.185;
        else if(device.z < -.0047)roughnessFactor=.49;
      `)
      .replace('#include <opaque_fragment>',`
      if(dot(aperture,vec4(device,1.))<0.)discard;
      if(device.z<-.0074){
        // Coated optics and an iris beneath the outer protective ring.
        vec2 d=vec2(device.x+.0228,abs(device.y-.0522)-.0091)*1000.;
        float r=length(d);
        vec2 eye=normalize(vViewPosition).xy;
        float glint=pow(max(0.,1.-length(d-vec2(1.45,1.6)-eye*1.8)*.44),3.);
        float bevel=smoothstep(5.75,6.35,r)*(1.-smoothstep(6.55,7.05,r));
        outgoingLight+=vec3(.14,.23,.36)*glint+vec3(.036,.081,.112)*bevel;
      }
      if(device.z<-.00482&&device.z>-.005&&length(device.xy)<.008){
        // Five inlaid petals cut into the rear glass, antialiased in screen space.
        vec2 d=1000.*device.xy;
        float petal=1.65+3.78*pow(.5+.5*cos(5.*atan(d.x,d.y)),.43);
        float aa=clamp(1000.*fwidth(device.x),.25,1.4);
        float shape=(1.-smoothstep(petal-aa,petal+aa,length(d)))*smoothstep(.8,1.5,length(d));
        outgoingLight+=shape*(.044+.15*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.))*vec3(.7,.97,.89);
      }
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
  mesh.onBeforeRender=()=>{surface()}
  const display={
    get revision(){return screen.value?.version??0},
    paint(draw:(canvas:HTMLCanvasElement)=>void){
      const map=surface()
      if(!map)return
      draw(map.image as HTMLCanvasElement)
      map.needsUpdate=true
    },
    snapshot(){return (surface()?.image as HTMLCanvasElement|undefined)?.toDataURL()}
  }
  return {mesh,power,reveal,display,dispose(){
    if(released)return
    released=true
    if(--readers===0){housing=undefined;g.dispose()}
    material.dispose()
    screen.value?.dispose()
    screen.value=null
  }}
}
