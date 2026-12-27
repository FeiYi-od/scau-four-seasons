// SPDX-License-Identifier: MIT
// Original equipment in metres. Each rigid assembly is one vertex-coloured
// submission. No external fonts, images, imported models or texture fetches.
import * as T from 'three'
import {badmintonCourt} from '../systems/badminton'
import {racketGripRadius} from '../systems/racket'
import type {Vec} from '../content/schema'

// A rolled floor must clear the raised painted lines on the host court.
export const matTop=.021

class Parts{
  private positions:number[]=[]
  private normals:number[]=[]
  private colors:number[]=[]
  private faces:number[]=[]
  readonly accents:[number,number][]=[]
  add(g:T.BufferGeometry,color:number|'accent'){
    const shade=new T.Color(color==='accent'?0:color),pos=g.attributes.position,normal=g.attributes.normal
    const offset=this.positions.length/3
    if(color==='accent')this.accents.push([offset,offset+pos.count])
    // Preserve the primitive's index, including duplicate vertices at hard
    // edges. No need to upload every corner as a new vertex.
    for(let i=0;i<pos.count;i++){
      this.positions.push(pos.getX(i),pos.getY(i),pos.getZ(i))
      this.normals.push(normal.getX(i),normal.getY(i),normal.getZ(i))
      this.colors.push(shade.r,shade.g,shade.b)
    }
    const index=g.index
    for(let i=0,n=index?.count??pos.count;i<n;i++)this.faces.push(offset+(index?index.getX(i):i))
    g.dispose()
  }
  box(p:Vec,size:Vec,color:number){
    this.add(new T.BoxGeometry(...size).translate(...p),color)
  }
  rod(a:Vec,b:Vec,r:number,color:number|'accent',n=8,tip=r){
    const start=new T.Vector3(...a),end=new T.Vector3(...b)
    const midpoint=end.clone().lerp(start,.5)
    const g=new T.CylinderGeometry(tip,r,start.distanceTo(end),n)
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize())
    this.add(g.applyQuaternion(q).translate(midpoint.x,midpoint.y,midpoint.z),color)
  }
  geometry(){
    const g=new T.BufferGeometry()
    for(const [key,a] of [['position',this.positions],['normal',this.normals],['color',this.colors]] as const)
      g.setAttribute(key,new T.Float32BufferAttribute(a,3))
    g.setIndex(this.faces)
    return g
  }
  build(name:string,roughness=.65){
    return equipmentMesh(this.geometry(),name,roughness)
  }
}

function equipmentMesh(g:T.BufferGeometry,name:string,roughness:number){
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness}))
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

function racketPattern(compact:boolean){
  const kit=new Parts(),graphite=0x172337,lime=0xd4f162,grip=0x12344c,accent='accent'
  // The origin lies inside the hand, local Y towards the crown.
  kit.rod([0,-.075,0],[0,.094,0],racketGripRadius,grip,10,.012)
  for(let j=0;j<13;j++){
    const y=-.069+j*.0125
    kit.rod([0,y,0],[0,y+.0024,0],.0143,0x467481)
  }
  kit.rod([0,-.084,0],[0,-.074,0],.016,lime,10)
  kit.rod([0,.083,0],[0,.115,0],.014,accent,10,.004)
  kit.rod([0,.114,0],[0,.336,0],.0044,graphite)
  kit.rod([0,.158,0],[0,.237,0],.0047,accent)
  const head=.476,rx=.104,ry=.133,n=compact?40:64
  kit.rod([0,.318,0],[0,.346,0],.006,accent,8,.008)
  const ring=(t:number):Vec=>[rx*Math.cos(t),head+ry*Math.sin(t),0]
  for(let i=0;i<n;i++){
    const t=i/n
    const color=t>.18&&t<.32?lime:t>.53&&t<.7||t>.8&&t<.97?accent:graphite
    kit.rod(ring(t*Math.PI*2),ring((i+1)/n*Math.PI*2),.0056,color,6)
  }
  const count=compact?7:10
  for(let i=-count;i<=count;i++){
    const u=i/(count+.6),k=Math.sqrt(1-u*u),tint=i%4===0?0xcee5bf:0xe6ece2
    kit.rod([rx*u,head-ry*k,0],[rx*u,head+ry*k,0],.0007,tint,3)
    kit.rod([-rx*k,head+ry*u,0],[rx*k,head+ry*u,0],.0007,tint,3)
  }
  return {geometry:kit.geometry(),accents:kit.accents}
}

// Only two cuts exist. The world prop, the coach and the visitors can
// pick arbitrary colours without rebuilding the hoop, strings and grip
// or keeping a separate cached pattern for each colour.
const patterns=new Map<boolean,ReturnType<typeof racketPattern>>()
export function racket(accent:number,compact:boolean){
  let pattern=patterns.get(compact)
  if(!pattern){pattern=racketPattern(compact);patterns.set(compact,pattern)}
  const g=pattern.geometry.clone(),color=g.getAttribute('color'),ink=new T.Color(accent)
  for(const [start,end] of pattern.accents){
    for(let i=start;i<end;i++)color.setXYZ(i,ink.r,ink.g,ink.b)
  }
  return equipmentMesh(g,'singles-racket',.37)
}

export function shuttlecock(){
  const kit=new Parts()
  kit.add(new T.SphereGeometry(.013,12,8).scale(1,1.12,1),0xfff6d5)
  kit.rod([0,.001,0],[0,.011,0],.0132,0x07444f,14)
  kit.rod([0,.007,0],[0,.009,0],.0134,0xdff54e,14)
  for(let i=0;i<16;i++){
    const t=i*Math.PI/8,x=Math.cos(t),z=Math.sin(t)
    kit.rod([x*.009,.01,z*.009],[x*.033,.073,z*.033],.00075,0xedf0cb,4)
    const leaf=new T.SphereGeometry(1,6,4).scale(.007,.024,.0012)
      .rotateY(-.27).rotateX(.34).translate(0,.054,.026).rotateY(Math.PI*.5-t)
    kit.add(leaf,i%2?0xfffff7:0xe8efee)
  }
  for(const h of [.021,.029]){
    kit.add(new T.TorusGeometry(.013+(h-.021)*.38,.00085,4,20).rotateX(Math.PI/2).translate(0,h,0),0xfcffd8)
  }
  const obj=kit.build('shuttlecock',.79)
  obj.material.emissive.set(0x767859)
  return obj
}

export function posts(){
  const kit=new Parts(),dark=0x102b45,blue=0x227f97,white=0xf2efe2
  for(const s of [-1,1]){
    const z=3.05*s
    kit.box([0,.09,z+s*.249],[.405,.138,.61],dark)
    kit.box([0,.176,z+s*.25],[.376,.036,.57],blue)
    kit.box([0,.203,z+s*.3],[.324,.02,.43],dark)
    kit.rod([0,.16,z],[0,badmintonCourt.post,z],.035,blue,12)
    for(const level of [.207,.762,1.458,1.526])kit.rod([0,level,z],[0,level+.024,z],.04,white)
    kit.rod([0,.186,z+s*.44],[0,.56,z],.024,dark)
    kit.rod([0,1.488,z+s*.015],[0,1.212,z+s*.088],.0045,0x202020)
    kit.rod([-.054,1.233,z+s*.064],[.054,1.233,z+s*.064],.033,dark)
    for(const k of [-1,1]){
      kit.rod([k*.16,.068,z+s*.51],[k*.207,.068,z+s*.51],.065,0x18202a,10)
      kit.rod([k*.205,.068,z+s*.51],[k*.21,.068,z+s*.51],.036,0xd5dacd,10)
    }
  }
  return kit.build('singles-net-posts')
}

export function net(){
  const g=new T.PlaneGeometry(6.1,.76,48,8)
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    uniforms:{disturbance:{value:new T.Vector3(0,0,0)}},
    vertexShader:`
      varying vec2 netUv;
      uniform vec3 disturbance;
      void main(){
        netUv=uv;
        float z=position.x;
        float y=position.y+.38+.764+.026*z*z/9.3025;
        float d=length(vec2(z-disturbance.x,y-disturbance.y));
        float wave=disturbance.z*max(0.,1.-abs(z)/3.05)*(1.-uv.y)*exp(-1.72*d);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(wave,y,z,1.);
      }`,
    fragmentShader:`
      varying vec2 netUv;
      void main(){
        vec2 st=netUv*vec2(337.,42.);
        vec2 width=max(fwidth(st),vec2(.0001));
        vec2 dist=abs(fract(st-.5)-.5);
        vec2 strands=1.-smoothstep(vec2(.032)-width*.5,vec2(.032)+width*.5,dist);
        float lod=smoothstep(.31,1.2,max(width.x,width.y));
        float alpha=mix(max(strands.x,strands.y),.129,lod);
        float band=max(step(.944,netUv.y),1.-step(.012,netUv.y));
        band=max(band,step(.494,abs(netUv.x-.5)));
        vec3 color=mix(vec3(.004,.011,.015),vec3(.904,.926,.872),band);
        gl_FragColor=vec4(color,mix(alpha,.98,band));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const obj=new T.Mesh(g,material)
  obj.name='singles-net'
  obj.frustumCulled=false
  obj.renderOrder=2
  return obj
}

export function mat(){
  const w=16.55,d=7.5
  const material=new T.MeshStandardMaterial({roughness:.83,metalness:0,color:0x167765})
  if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas')
    canvas.width=1536;canvas.height=704
    const c=canvas.getContext('2d')!
    c.scale(canvas.width/w,canvas.height/d);c.translate(w*.5,d*.5)
    c.fillStyle='#105354';c.fillRect(-w/2,-d/2,w,d)
    c.fillStyle='#197762';c.fillRect(-6.7,-2.59,13.4,5.18)
    for(let i=-3;i<4;i++){
      c.fillStyle=i%2?'#ffffff05':'#041a2207'
      c.fillRect(-w/2,i*1.1-.55,w,1.1)
      c.fillStyle='#08272031'
      c.fillRect(-w/2,i*1.1-.55,w,.009)
    }
    c.strokeStyle='#edf7e9';c.lineWidth=.04;c.strokeRect(-6.68,-2.57,13.36,5.14)
    c.beginPath()
    for(const sign of [-1,1]){
      c.moveTo(sign*1.98,-2.59);c.lineTo(sign*1.98,2.59)
      c.moveTo(sign*1.98,0);c.lineTo(sign*6.7,0)
    }
    c.stroke()
    c.strokeStyle='#81c6be';c.lineWidth=.015;c.strokeRect(-w/2+.05,-d/2+.05,w-.1,d-.1)
    for(const side of [-1,1]){
      c.save()
      c.translate(side*7.42,0)
      c.rotate(side*Math.PI/2)
      c.scale(.01,.01)
      c.fillStyle='#c0e5d7';c.font='bold 25px sans-serif';c.textAlign='center'
      c.fillText('W U S H A N',0,8)
      c.restore()
    }
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
    material.map=map;material.color.set(0xffffff)
  }
  const mesh=new T.Mesh(new T.PlaneGeometry(w,d),material)
  mesh.name='singles-mat';mesh.receiveShadow=true;mesh.rotation.x=-Math.PI/2;mesh.position.y=matTop
  return mesh
}


/** The same grip centre is used at rest and at the mouth. */
export function sportsBottle(){
  const kit=new Parts()
  const ring=(a:number,b:number,r:number,c:number,tip=r)=>kit.rod([0,a,0],[0,b,0],r,c,16,tip)
  ring(-.107,-.092,.03,0x0c3f47,.036)
  ring(-.092,.061,.036,0x33c1b2)
  ring(-.049,.014,.0368,0x176470)
  ring(.014,.023,.037,0xf6eebe)
  ring(.061,.094,.036,0x33c1b2,.021)
  ring(.094,.115,.023,0xffc254)
  ring(.115,.134,.012,0xe9eadf)
  return kit.build('court-bottle',.29)
}
