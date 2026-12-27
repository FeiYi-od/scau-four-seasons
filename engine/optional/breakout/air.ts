// SPDX-License-Identifier: MIT
import type {Group,BufferGeometry,Material,BufferAttribute,Vector3} from 'three'
import type {ExtraHost} from './types'
import type {Vec} from '../../src/content/schema'
import type {Descent} from './flight'
import {expandAsset} from './compressed'
import {suspension,extractor} from './bridle'

type Graphics=ExtraHost['gfx']
type Grips={left:Vector3,right:Vector3,leftShoulder:Vector3,rightShoulder:Vector3}
type WingMotion=Pick<Descent,'inflation'|'bank'|'surge'|'snatch'|'flare'|'touch'>
function ease(t:number){return t<=0?0:t>=1?1:t*t*(3-2*t)}
declare const __OUTING_PLANE__:Record<string,string>
// Only release our own geometry. Rendered campus items and equipment share
// geometry, textures and programs with the campus view.
export class FieldArt{
  private owned=new Set<{dispose():void}>()
  private palette=new Map<number,Material>()
  private disposed=false
  private unit
  private ball
  constructor(readonly T:Graphics){
    this.unit=this.keep(new T.BoxGeometry())
    this.ball=this.keep(new T.SphereGeometry(1,20,12))
  }
  keep<T extends {dispose():void}>(resource:T){if(this.disposed)resource.dispose();else this.owned.add(resource);return resource}
  tint(color:number){
    if(!this.palette.has(color))this.palette.set(color,this.keep(new this.T.MeshStandardMaterial({color,roughness:.85,metalness:.025})))
    return this.palette.get(color)!
  }
  part(parent:Group,shape:BufferGeometry,color:number,p:Vec,size:Vec){
    const m=new this.T.Mesh(shape,this.tint(color))
    m.position.fromArray(p);m.scale.fromArray(size);parent.add(m)
    return m
  }
  block(parent:Group,color:number,p:Vec,size:Vec){return this.part(parent,this.unit,color,p,size)}
  ellipse(parent:Group,color:number,p:Vec,size:Vec){return this.part(parent,this.ball,color,p,size)}
  plane(){
    const {T}=this,root=new T.Group(),props:Group[]=[]
    const assets=__OUTING_PLANE__
    const grain=this.keep(T.materialMap(assets['metal_plate_02_rough.webp'],4))
    const normal=this.keep(T.materialMap(assets['metal_plate_02_nor_gl.webp'],4))
    const patina=this.keep(T.materialMap(assets['metal_plate_02.webp'],7))
    const finishes:Record<string,number>={ivory:0xede8d7,paint:0x28514a,rubber:0x1c2325,accent:0xc6682e,metal:0x93928c,light:0xf7de92,glass:0x214458}
    void expandAsset(assets['commuter.glb.gz']).then(T.decodeCarryModel).then(scene=>{
      scene.updateMatrixWorld(true)
      scene.traverse(part=>{
        if(part.name.startsWith('propeller')&&part.children.length)props.push(part as Group)
        if(!(part instanceof T.Mesh))return
        const src=part.material,name=src.name
        const painted=['paint','ivory','accent'].includes(name)
        const blade=name==='rubber'&&!!part.parent?.name.startsWith('propeller')
        this.keep(part.geometry)
        T.textileUV(part,.77)
        this.keep(part.geometry)
        this.keep(src)
        const material=this.keep(new T.MeshStandardMaterial({
          color:finishes[name]??0xdcdad1,metalness:name==='metal'?.64:painted?.22:.05,
          normalMap:painted?normal:null,roughnessMap:painted?grain:null,metalnessMap:painted?patina:null,
          roughness:name==='rubber'?.92:name==='glass'?.16:.77,
          transparent:blade,opacity:blade?.26:1,depthWrite:!blade
        }))
        if(name==='light')material.emissive.setHex(0x824d18)
        material.normalScale.set(.22,.22)
        // Use metre coordinates from the unscaled GLB for insignia, access
        // panels and leading edges. Keep the original propeller pivots.
        if(painted||name==='glass'){
          const coord=part.geometry.getAttribute('position')
          const values=new Float32Array(coord.count*3),vertex=new T.Vector3()
          for(let i=0;i<coord.count;i++){
            vertex.fromBufferAttribute(coord,i).applyMatrix4(part.matrixWorld)
            values.set(vertex.toArray(),i*3)
          }
          part.geometry.setAttribute('aircraftCoord',new T.Float32BufferAttribute(values,3))
          material.customProgramCacheKey=()=>'commuter-'+name
          material.onBeforeCompile=shader=>{
            shader.vertexShader='attribute vec3 aircraftCoord; varying vec3 wing;\n'+shader.vertexShader
              .replace('#include <begin_vertex>','#include <begin_vertex>\nwing=aircraftCoord;')
            shader.fragmentShader='varying vec3 wing;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
              #include <color_fragment>
              vec3 ivory=vec3(.83,.817,.722),gold=vec3(.94,.43,.106),jade=vec3(.021,.117,.106);
              float x=abs(wing.x),y=wing.y,z=wing.z;
              // Open the aft starboard hatch through the actual fuselage
              // and remove the glazing from the converted last window.
              if(wing.x<-.1&&wing.x>-.84){
                vec2 hatch=abs(vec2(z+1.51,y-1.377))-vec2(.47,.382);
                float edge=length(max(hatch,0.))+min(max(hatch.x,hatch.y),0.)-.064;
                if(edge<0.||(${name==='glass'?'true':'false'}&&z<-.69))discard;
                if(edge<.055)diffuseColor.rgb=edge<.026?jade:gold;
              }
              // Wing-tip visibility bands and removable inspection panels.
              if(${name==='paint'?'true':'false'}){
                if(x>1.12&&z>-.52){
                  if(x>5.55)diffuseColor.rgb=gold;
                  else if(x>5.22||(x>4.99&&x<5.06))diffuseColor.rgb=ivory;
                  float seam=min(abs(z+.14),abs(fract(x*.82+.5)-.5));
                  diffuseColor.rgb*=mix(.48,1.,smoothstep(.002,.012,seam));
                  if(z>1.64-x*.154)diffuseColor.rgb=mix(diffuseColor.rgb,ivory,.21);
                }
                if(z<-3.36&&y>2.21){
                  if(y>3.04)diffuseColor.rgb=gold;
                  if(y>2.83&&y<2.98)diffuseColor.rgb=ivory;
                }
              }
              if(${name==='ivory'?'true':'false'}){
                if(x<1.02){
                  float band=abs(y-1.328+.047*z);
                  if(band<.088)diffuseColor.rgb=jade;
                  if(band>.105&&band<.143)diffuseColor.rgb=gold;
                  float seam=abs(fract(z*1.34+.24)-.5);
                  diffuseColor.rgb*=mix(.82,1.,smoothstep(.0,.009,seam));
                  if(z>4.17)diffuseColor.rgb=jade;
                }
                if(x>1.15&&z>2.72)diffuseColor.rgb=mix(jade,ivory,.07);
              }
              if(${name==='glass'?'true':'false'})diffuseColor.rgb+=vec3(.06,.13,.2)*smoothstep(1.6,2.32,y);
            `)
          }
        }
        if(name==='paint'||name==='ivory')material.emissive.setHex(name==='paint'?0x0c211e:0x37342d)
        part.material=material
        part.castShadow=part.receiveShadow=true
      })
      if(this.disposed)return
      scene.position.y=-1.31
      root.add(scene)
      // Recessed cabin, sill and nonslip step, in the GLB's metre frame.
      const cabin=new T.Group()
      cabin.position.copy(scene.position);root.add(cabin)
      this.block(cabin,0x14252b,[0,1.373,-1.51],[.026,1.02,1.13])
      // Bridge the flat cabin liner to the taper between the two fuselage
      // frames. With flat side panels one could see the opposite wheel.
      const walls:number[]=[]
      const liner=(y:number,z:number):Vec=>{
        const r=(z+2.25)/1.8,s=(y-1.35)/(.58+.2*r)
        return [-Math.sqrt(1-s*s)*(.5+.25*r),y,z]
      }
      const strip=(a:Vec,b:Vec)=>{
        const c:Vec=[0,b[1],b[2]],d:Vec=[0,a[1],a[2]]
        walls.push(...a,...b,...c,...a,...c,...d)
      }
      for(let n=0;n<16;n++){
        for(const z of [-2.04,-.98])strip(liner(.925+n*.056,z),liner(.925+(n+1)*.056,z))
        strip(liner(1.82,-2.04+n*.06625),liner(1.82,-2.04+(n+1)*.06625))
      }
      const shell=this.keep(new T.BufferGeometry())
      shell.setAttribute('position',new T.Float32BufferAttribute(walls,3))
      shell.computeVertexNormals()
      cabin.add(new T.Mesh(shell,this.keep(new T.MeshStandardMaterial({color:0x253735,side:T.DoubleSide}))))
      this.block(cabin,0x223239,[-.37,.914,-1.51],[.81,.048,1.055])
      this.block(cabin,0xe6a444,[-.779,.916,-1.51],[.036,.063,1.056])
      this.block(cabin,0x5e9483,[-.023,1.74,-1.51],[.022,.057,.72])
      this.block(cabin,0xe0ad52,[-.28,1.394,-1.03],[.038,.61,.04])
      // A short swept trail behind each of the three physical blades. Both
      // engines reuse the same geometry, material, and small in-memory map.
      const dial=document.createElement('canvas')
      dial.width=dial.height=192
      const ctx=dial.getContext('2d')!
      ctx.translate(96,96)
      for(let i=0;i<3;i++){
        for(let k=0;k<24;k++){
          ctx.globalAlpha=(24-k)/106
          const a=k*.031
          ctx.beginPath();ctx.arc(0,0,53,a,a+.033)
          ctx.strokeStyle='#142630';ctx.lineWidth=75;ctx.stroke()
          ctx.beginPath();ctx.arc(0,0,91,a,a+.035)
          ctx.strokeStyle='#fff1bf';ctx.lineWidth=5;ctx.stroke()
        }
        ctx.rotate(Math.PI*2/3)
      }
      const trail=this.keep(new T.CanvasTexture(dial))
      trail.colorSpace=T.SRGBColorSpace
      const blur=this.keep(new T.MeshBasicMaterial({map:trail,transparent:true,side:T.DoubleSide,depthWrite:false}))
      blur.forceSinglePass=true
      const disk=this.keep(new T.PlaneGeometry(2.13,2.13))
      for(const hub of props)hub.add(new T.Mesh(disk,blur))
    })
    return {root,props}
  }
  // Straps are anchored in the same chest space as the removable pack.
  harness(parent:Group){
    const {T}=this
    const strap=this.keep(new T.MeshStandardMaterial({color:0x243336,roughness:.91,normalMap:T.fabricMaps().canvas}))
    const tab=this.keep(new T.RoundedBoxGeometry(.066,.081,.029,2,.008))
    for(const side of [-1,1]){
      const path=new T.CatmullRomCurve3([
        new T.Vector3(side*.133,1.03,.208),new T.Vector3(side*.143,1.30,.16),
        new T.Vector3(side*.179,1.401,.059),new T.Vector3(side*.168,1.401,-.064),
        new T.Vector3(side*.124,1.26,-.161),new T.Vector3(side*.132,1.065,-.145),
        new T.Vector3(side*.194,.964,-.071),new T.Vector3(side*.184,.964,.116),
        new T.Vector3(side*.132,1.048,.214)
      ])
      const band=this.keep(new T.TubeGeometry(path,36,.012,8))
      const xyz=band.getAttribute('position')
      for(let i=0;i<xyz.count;i++){
        const p=path.getPointAt(Math.floor(i/9)/36)
        const x=xyz.getX(i)
        xyz.setX(i,x+(x-p.x)*1.65)
      }
      band.computeVertexNormals()
      parent.add(new T.Mesh(band,strap))
      this.part(parent,tab,0xdf7537,[side*.172,1.37,.115],[1,1,1]).rotation.x=-.61
      this.part(parent,tab,0xacb6ac,[side*.127,1.19,-.166],[1,.7,1])
    }
    this.block(parent,0x283634,[0,1.217,-.16],[.26,.041,.029])
    this.part(parent,tab,0xe69c3c,[.018,1.217,-.18],[.91,.72,1])
  }
  // Draw the print in flat cutting-pattern coordinates, before sewing
  // the cells together. The colours then travel with the cloth as it folds.
  private silk(primary:number,hero:boolean){
    const {T}=this,c=document.createElement('canvas')
    c.width=hero?1152:576;c.height=hero?448:224
    const paint=c.getContext('2d')!
    paint.scale(c.width/1152,c.height/448)
    const ink=hero?'#10304a':'#123739',gold='#ffb940',cream='#fff3d5'
    const base=paint.createLinearGradient(0,0,0,448)
    base.addColorStop(0,hero?'#ffbd46':'#368575')
    base.addColorStop(.4,hero?'#ff8127':'#4d9886')
    if(hero)base.addColorStop(.82,'#ee5024')
    base.addColorStop(1,'#'+primary.toString(16).padStart(6,'0'))
    paint.fillStyle=base;paint.fillRect(0,0,1152,448)
    for(const side of [-1,1]){
      paint.save()
      paint.translate(576,0);paint.scale(side,1)
      function chevron(x:number,colour:string){
        paint.fillStyle=colour
        paint.beginPath();paint.moveTo(x,-1);paint.bezierCurveTo(x-22,156,x-113,341,x-280,449)
        paint.lineTo(577,449);paint.lineTo(577,-1);paint.closePath();paint.fill()
      }
      if(hero){
        chevron(381,'#a83525');chevron(395,cream);chevron(462,ink)
        chevron(482,'#ffad36');chevron(496,ink)
        // Light on a banked wing comes from different directions on the
        // two half-spans. Angle the outer trim into the curved tip.
        paint.fillStyle=cream
        paint.fill(new Path2D('M529 0H547Q521 217 418 314Q498 199 529 0Z'))
      }else{
        chevron(428,cream);chevron(480,ink);chevron(493,gold);chevron(503,ink)
      }
      // Contrasting sections of the wing tips aid roll judgement from below.
      paint.beginPath();paint.moveTo(513,449);paint.lineTo(577,247);paint.lineTo(577,449)
      paint.fillStyle=hero&&side<0?'#ff6c2c':gold;paint.fill()
      paint.restore()
    }
    // The central panel carries a small, original five-ridge flight mark.
    paint.save()
    paint.translate(0,hero?44:62)
    paint.fillStyle=cream
    paint.beginPath()
    for(const [x,y] of [[-136,253],[-87,206],[-73,220],[-49,184],[-35,202],[0,143],[35,202],
      [49,184],[73,220],[87,206],[136,253],[78,232],[55,244],[0,200],[-55,244],[-78,232]]){
      paint.lineTo(576+x,y)
    }
    paint.closePath();paint.fill()
    paint.beginPath();paint.moveTo(524,269);paint.lineTo(576,227);paint.lineTo(628,269)
    paint.lineTo(576,252);paint.closePath();paint.fill()
    paint.restore()
    if(hero){
      // Small reinforcement fans are printed at each brake-line tab.
      for(let rib=0;rib<=9;rib++){
        const x=128*rib
        paint.fillStyle='#15223244'
        paint.beginPath();paint.moveTo(x-4,448);paint.lineTo(x-23,389);paint.lineTo(x,408)
        paint.lineTo(x+23,389);paint.lineTo(x+4,448);paint.closePath();paint.fill()
        paint.fillStyle='#fcf1cebf';paint.fillRect(x-4,432,8,16)
      }
      paint.fillStyle=ink;paint.fillRect(0,440,1152,8)
      paint.fillStyle='#fff2cd';paint.fillRect(0,7,1152,7)
    }
    // Narrow rib tape, double-stitched across the nose and trailing hem.
    for(let i=0;i<=9;i++){
      const x=i*128
      const rib=paint.createLinearGradient(x-24,0,x+24,0)
      rib.addColorStop(0,'#141a2000');rib.addColorStop(.5,'#141a2038');rib.addColorStop(1,'#141a2000')
      paint.fillStyle=rib;paint.fillRect(x-24,0,48,448)
      paint.fillStyle='#fff5de74';paint.fillRect(x-1,0,2,448)
    }
    for(const y of hero?[5,14,432,437]:[5,11,373,379,436,442]){
      paint.fillStyle='#17282c4e';paint.fillRect(0,y,1152,2)
      paint.fillStyle='#ffffee77';paint.fillRect(0,y+2,1152,1)
    }
    const map=this.keep(new T.CanvasTexture(c))
    map.colorSpace=T.SRGBColorSpace;map.flipY=false;map.anisotropy=4
    const cloth=T.fabricMaps()
    const fabric=this.keep(new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.91,transparent:hero,
      normalMap:cloth.ripstop,normalScale:new T.Vector2(.44,.44),roughnessMap:cloth.grain,vertexColors:true}))
    fabric.forceSinglePass=true
    return fabric
  }
  private wings=new WeakMap<Group,(state:WingMotion,time:number,grips?:Grips)=>void>()
  inflate(wing:Group,state:WingMotion,time:number,grips?:Grips){this.wings.get(wing)?.(state,time,grips)}
  // Maintain an indexed mesh with shared normals within each cell and a
  // crisp seam at each rib. The distant replicas share a cheaper, static rig.
  wing(primary:number,hero=false){
    const {T}=this,root=new T.Group(),fabric=this.silk(primary,hero)
    const across=hero?8:4,along=hero?20:8
    const rows=(across+1)*9,stride=(along+1)*2,count=rows*stride
    const geometry=this.keep(new T.BufferGeometry())
    const position=new T.BufferAttribute(new Float32Array(count*3),3)
    const pigment:number[]=[],uv:number[]=[],indices:number[]=[]
    const columns=Array.from({length:rows},(_,i)=>{
      const n=i%(across+1),s=(Math.floor(i/(across+1))+n/across)/9
      const x=s*2-1,tip=Math.abs(x),puff=Math.sin(Math.PI*n/across)
      for(let j=0;j<=along;j++)for(let face=0;face<2;face++){
        const v=j/along,o=i*stride+2*j+face
        uv.push(s,v)
        const shade=(face?.8:.95)+.05*puff-(face?.36:.11)*Math.exp(-v*16)
        pigment.push(shade,shade,shade)
        if(j===along)continue
        if(n<across){
          const r=o+stride
          if(!face)indices.push(o,o+2,r+2,o,r+2,r)
          else indices.push(o,r,r+2,o,r+2,o+2)
        }
        if(!face&&(!n||i===rows-1))indices.push(o,o+1,o+2,o+1,o+3,o+2)
      }
      // A crease is continuous across adjacent ribs. Pack a little
      // excess cloth toward the outside edge before inflation.
      return {x,tip,puff,fold:Math.sin(x*14.14)*.13,arch:Math.sqrt(1-.81*x*x),chord:3.18-.56*x*x}
    })
    const stations=Array.from({length:along+1},(_,j)=>{
      const v=j/along
      // Blunt, open nose and tapered trailing edge. The upper and lower
      // skins meet at the tail, including when the brake lines are pulled.
      return {v,depth:Math.sqrt(.026+v)*(1-v)*1.19,camber:Math.sin(v*Math.PI)*.101,
        wrinkle:Math.sin(v*28)*.009,brake:Math.pow(v,5)}
    })
    geometry.setIndex(indices)
    geometry.setAttribute('position',position)
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setAttribute('color',new T.Float32BufferAttribute(pigment,3))
    const wing=new T.Mesh(geometry,fabric)
    wing.frustumCulled=!hero
    root.add(wing)
    const rig=this.rigging(root,position,(rib,v)=>{
      const i=rib===9?rows-1:rib*(across+1)
      return i*stride+2*Math.round(along*v)+1
    },hero)
    const deform=(state:WingMotion,time:number,grips?:Grips)=>{
      const {inflation:f,bank,surge,snatch,flare,touch}=state
      const collapse=ease(touch),tension=.53*ease(f/.19)+.47*ease((f-.09)/.59)
      const spread=.18*ease(f/.22)+.82*ease(f/.92)
      // The bridle pays out first. Air enters the centre cells, travels to
      // the tips and tensions the fabric, followed by a short damped surge.
      const rise=.08+.92*tension
      const roll=-.228*bank*spread+.027*Math.sin(time*1.54)*spread
      const pitch=.36*(1-tension)+spread*(.092*surge+.071*snatch-.083*flare)+1.36*collapse
      const cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll)
      const fade=1-ease((touch-.19)/.61)
      wing.castShadow=hero&&fade>.9
      wing.visible=fade>0
      fabric.opacity=fade
      for(let i=0;i<rows;i++){
        const {x,tip,arch,puff,chord,fold}=columns[i]
        const fill=ease((f-.015-.35*tip)/.58)*(1-collapse*.91)
        const pull=spread*(.23*flare+.32*Math.max(0,bank*x))*(.55+.45*tip)
        const flutter=Math.sin(time*4.8+x*7.7)*(.022+.079*(1-fill))
        const span=x*(.106+spread*3.77)*(1+.028*snatch-.22*collapse)
        const flex=hero?Math.sin(5.6*time+x*4.1)*.016*spread:0
        const y0=rise*(4.47+.16*snatch-.83*collapse)-
          tension*((1-arch)*2.52+tip*(1-fill)*.53)+flutter*spread
        const width=chord*(.049+.12*tension+.83*fill)
        for(let j=0;j<=along;j++){
          const {v,depth,camber,brake,wrinkle}=stations[j]
          const height=depth*(.138+.862*fill)*(1-.13*tip)
          const z=(v-.45)*width+spread*(.49*x*x-.16)+.25*(1-tension)+puff*(.025*(1-v)+.048*(1-fill))+(1-fill)*fold
          const y=y0+fill*(camber-.095*v+wrinkle*puff)-pull*brake+
            (1-fill)*tension*(.38-v)*.62+puff*(1-fill)*flutter+
            brake*(flex+puff*(.022+.44*pull))+fold*(1-fill)*.4
          for(let face=0;face<2;face++){
            const h=y+(face?-puff*.19:.88+puff*.26)*height
            const rotated=h*cp-z*sp
            const worldY=1.376+rotated*cr+span*sr
            position.setXYZ(i*stride+2*j+face,span*cr-rotated*sr,
              touch?Math.max(.05,worldY):worldY,.07+h*sp+z*cp+collapse*.81)
          }
        }
      }
      position.needsUpdate=true
      geometry.computeVertexNormals()
      rig(fade,grips,f,collapse,time)
    }
    deform({inflation:1,bank:0,surge:0,snatch:0,flare:0,touch:0},0)
    if(hero)this.wings.set(root,deform)
    return root
  }
  // Two cascades per riser, plus separate steering lines to the palms.
  // Read the final rib positions after every deformation, so the lines
  // remain attached when the outside wing rises or the tail is braked.
  // Short webbing toggles with a stitched grip and a load loop. Attach
  // the control line to the end of that loop rather than to bare fingers.
  private toggles(){
    const {T}=this,grip=this.keep(new T.RoundedBoxGeometry(.116,.026,.029,3,.011))
    const band=this.keep(new T.RoundedBoxGeometry(.012,.029,.032,2,.009))
    const cord=this.keep(new T.TubeGeometry(new T.CatmullRomCurve3([
      new T.Vector3(.044,.003,.002),new T.Vector3(.069,.012,.004),
      new T.Vector3(.082,.042,.004),new T.Vector3(.063,.053,.004),new T.Vector3(.049,.012,.003)
    ]),18,.0046,7))
    const tape=this.keep(new T.MeshStandardMaterial({color:0x233135,roughness:.84,normalMap:T.fabricMaps().canvas}))
    return (parent:Group,side:number)=>{
      const group=new T.Group()
      group.add(new T.Mesh(grip,tape))
      for(const s of [-1,1])this.part(group,band,0xf8a837,[s*.046,0,0],[1,1,1])
      this.part(group,cord,0xffb134,[0,0,0],[-side,1,1])
      parent.add(group)
      return group
    }
  }
  private rigging(root:Group,surface:BufferAttribute,at:(rib:number,v:number)=>number,hero:boolean){
    const {T}=this
    const geometry=this.keep(new T.BufferGeometry())
    const tape=hero?suspension(this,root):undefined,pilot=hero?extractor(this,root):undefined
    const center=new T.Vector3()
    const points=new T.BufferAttribute(new Float32Array(hero?0:64*6),3)
    const colours=new T.BufferAttribute(new Float32Array(hero?0:64*6),3)
    geometry.setAttribute('position',points)
    geometry.setAttribute('color',colours)
    const material=this.keep(new T.LineBasicMaterial({transparent:true,depthWrite:false,vertexColors:true}))
    const lines=new T.LineSegments(geometry,material)
    lines.frustumCulled=!hero
    if(!hero)root.add(lines)
    const toggle=hero?this.toggles():undefined
    const sides=[-1,1].map(side=>{
      const shoulder=new T.Vector3(side*.18,1.376,.07),palm=new T.Vector3(side*.44,1.69,-.13)
      const riser=hero?this.block(root,0x233032,[0,0,0],[.036,.036,1]):undefined
      const handle=toggle?.(root,side)
      return {side,shoulder,palm,riser,handle}
    })
    const read=(out:Vector3,side:number,i:number,v:number)=>out.fromBufferAttribute(surface,at(side<0?4-i:5+i,v))
    const base=new T.Vector3(),fork=new T.Vector3(),one=new T.Vector3(),two=new T.Vector3()
    const lift=new T.Vector3(),brake=new T.Vector3(),loop=new T.Vector3()
    const forward=new T.Vector3(0,0,1)
    const groups=[[0,1],[2,3,4]]
    const row=hero?[.12,.47,.78]:[.18,.78]
    let cursor=0,slack=0
    const line=(a:Vector3,b:Vector3,control=false,load=false)=>{
      if(tape){
        tape.line(a,b,control?'brake':load?'load':'cord',slack*(load?.45:control?1:.63))
        return
      }
      points.setXYZ(cursor,a.x,a.y,a.z);points.setXYZ(cursor+1,b.x,b.y,b.z)
      for(let k=0;k<2;k++)colours.setXYZ(cursor++,.013,.032,.038)
    }
    return (fade:number,grips:Grips|undefined,fill:number,collapse:number,time:number)=>{
      cursor=0
      slack=(.18*(1-ease(fill/.46))+.38*collapse)*(.91+.09*Math.sin(17*time))
      if(tape&&pilot){
        // Midpoint of the central top cell, taken from the current fold.
        const top=at(4,.35)-1
        center.fromBufferAttribute(surface,top)
        one.fromBufferAttribute(surface,at(5,.35)-1)
        center.lerp(one,.5)
        const pin=pilot(center,ease(fill/.033),ease((fill-.115)/.32),time)
        if(pin)tape.line(center,pin,'pilot',.08*(1-ease(fill/.14)))
      }
      for(const {side,shoulder,palm,riser,handle} of sides){
        const anchor=(side<0?grips?.leftShoulder:grips?.rightShoulder)??shoulder
        const grip=(side<0?grips?.left:grips?.right)??palm
        read(lift,side,2,.4)
        base.copy(anchor).lerp(lift,.138)
        if(riser&&handle){
          riser.position.copy(anchor).lerp(base,.5)
          riser.quaternion.setFromUnitVectors(forward,lift.subVectors(base,anchor).normalize())
          riser.scale.z=base.distanceTo(anchor)
          handle.position.copy(grip);handle.position.y+=.019
          handle.rotation.z=side*.25
          loop.set(-.082*side,.042,.004).applyQuaternion(handle.quaternion).add(handle.position)
          riser.visible=handle.visible=fade>.48
        }else line(anchor,base)
        for(const v of row)for(const ribs of groups){
          read(one,side,ribs[0],v);read(two,side,ribs[ribs.length-1],v)
          fork.copy(one).lerp(two,.5).lerp(base,.42)
          line(base,fork,false,true)
          for(const rib of ribs)line(fork,read(one,side,rib,v))
        }
        if(hero){
          read(brake,side,3,1).lerp(loop,.48)
          line(loop,brake,true)
          for(let i=1;i<5;i++)line(brake,read(one,side,i,1),true)
        }
      }
      if(tape)tape.end(fade*.88)
      else{
        geometry.setDrawRange(0,cursor)
        points.needsUpdate=true;colours.needsUpdate=true
        material.opacity=fade*.56
      }
    }
  }
  beacon(code:string){
    const {T}=this,root=new T.Group()
    const line=this.keep(new T.MeshBasicMaterial({color:0x6cffbc,side:T.DoubleSide,transparent:true,opacity:.95,depthWrite:false}))
    const halo=new T.Mesh(this.keep(new T.RingGeometry(2.61,2.8,64)),line)
    halo.rotation.x=-Math.PI/2;halo.position.y=.065
    const beam=this.keep(new T.MeshBasicMaterial({color:0x6cfecb,side:T.DoubleSide,transparent:true,opacity:.1,depthWrite:false}))
    const fence=new T.Mesh(this.keep(new T.CylinderGeometry(2.69,2.69,1.37,48,1,true)),beam)
    fence.position.y=.71
    const canvas=document.createElement('canvas');canvas.width=canvas.height=128
    const c=canvas.getContext('2d')!
    c.beginPath();c.roundRect(9,9,110,110,30);c.fillStyle='#132e32';c.fill()
    c.strokeStyle='#7dffd0';c.lineWidth=7;c.stroke()
    c.textAlign='center';c.textBaseline='middle';c.fillStyle='#eeffdd';c.font='900 80px Arial';c.fillText(code,64,69)
    const map=this.keep(new T.CanvasTexture(canvas));map.colorSpace=T.SRGBColorSpace
    const marker=new T.Sprite(this.keep(new T.SpriteMaterial({map,transparent:true,depthWrite:false})))
    root.add(halo,fence,marker)
    return {root,marker,beam,line}
  }
  dispose(){this.disposed=true;for(const obj of this.owned)obj.dispose();this.owned.clear()}
}
