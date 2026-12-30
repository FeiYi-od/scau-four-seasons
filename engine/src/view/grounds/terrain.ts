// SPDX-License-Identifier: MIT
import * as T from 'three'
import {garage,holes} from '../../adapters/arenaGarage'
import {streetTone} from '../../content/landscape'
import {rainUniforms,type Precipitation} from '../precipitation'
import {random,type GroundsBox} from './shape'
import {parkwayShader,trailDistance,shoulder} from './parkway'

/** Portal and plaza share the original arena slab. The campus field meets its rim. */
export function heightAt(_x:number,z:number) {
  return z>515.895?.018:.09
}

// Safe inset of the north lawn painted by the arena slab shader. Keep
// both paths, the bike bay, verge markings and the hill road free of tufts.
export function lawnHeight(x:number,z:number){
  if(x<83.22||x>200.78||z<448.2||z>472.41||Math.abs(z-482.1-.0075*(x-97))<9.4)return
  if(Math.abs(x-98.5)<1.63||Math.abs(x-124.02)<1.59)return
  if(Math.abs(x-100.72)<9.28&&Math.abs(z-468.88)<5.89)return
  if(trailDistance(x,z)<shoulder.kerb+.41)return
  return heightAt(x,z)
}

// The imported campus still has an older, flat paving layer 21 cm below
// the plaza. Retire only faces underneath our cut-outs, inside the apron.
// Keep packed offsets and source face IDs stable for picking and streaming.
export function openGarageApron(page:string,chunk:number,part:readonly number[],p:Int16Array){
  const surface=page==='07a9bf810049fc04'&&chunk===7
  const trim=page==='0f6cc49b9b840ae5'&&(chunk===5||chunk===7||chunk===8)
  if(!surface&&!trim)return
  const [count,x,y,z,step,material]=part
  if(material!==0||p.length!==9*count||y!==0||step!==(surface?.001:.0005))return
  const height=surface?-108:-216
  for(let i=0;i<p.length;i+=9){
    if(p[i+1]!==height||p[i+4]!==height||p[i+7]!==height)continue
    const l=x+step*Math.min(p[i],p[i+3],p[i+6]),r=x+step*Math.max(p[i],p[i+3],p[i+6])
    const a=z+step*Math.min(p[i+2],p[i+5],p[i+8]),b=z+step*Math.max(p[i+2],p[i+5],p[i+8])
    if(l<120.422||r>201||a<448||b>515.895)continue
    if(holes.some(h=>a<garage.cover&&b>h.start&&l<h.right&&r>h.left)){
      p.copyWithin(i+3,i,i+3)
      p.copyWithin(i+6,i,i+3)
    }
  }
}

export function terrainGeometry(){
  // Keep a single outdoor surface. Cut out the original raised promenade
  // and covered corridor, then drop below the entire interior floor slab.
  const g=new T.BufferGeometry(),positions:number[]=[],index:number[]=[]
  const levels=[448,449,453,465,480,garage.entry,491,496.644,garage.landing,501.435,505,garage.cover,515.895,515.91,529,542,578]
  const xs=[83,98,116.03,120.422,135,155,...holes.flatMap(h=>[h.left,h.right]),175,201]
  const cols=xs.length
  for(let j=0;j<levels.length;j++){
    const z=levels[j]
    for(let i=0;i<cols;i++){
      const x=xs[i]
      positions.push(x,heightAt(x,z),z)
      const k=j*cols+i
      if(holes.some(h=>z>h.start&&z<=garage.cover&&x>h.left&&x<=h.right))continue
      if(z>496.644&&z<=501.435&&x>83&&x<=120.422)continue
      if(z>501.435&&z<=515.895&&x>116.03&&x<=120.422)continue
      if(i&&j)index.push(k-cols-1,k-1,k,k-cols-1,k,k-cols)
    }
  }
  // The glass entrance is wider than the lobby. Both small side recesses
  // end at an actual transverse wall, 1.67 m beyond the public threshold.
  for(const [a,b] of [[120.422,128.50],[180.498,182.435]]){
    const n=positions.length/3
    positions.push(a,.09,515.895,b,.09,515.895,b,.09,517.574,a,.09,517.574)
    index.push(n,n+3,n+2,n,n+2,n+1)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function noiseMap(){
  const bytes=new Uint8Array(256*256*4)
  const rng=random(94702)
  for(let i=0;i<bytes.length;i++)bytes[i]=rng()*256
  const map=new T.DataTexture(bytes,256,256,T.RGBAFormat)
  map.minFilter=T.LinearMipMapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.needsUpdate=true
  return map
}

/** Baked contact, separate from live soft shadows. This fills the distance
 * outside the player's cascades and the space underneath the concrete gallery. */
function contacts(boxes:GroundsBox[],compact:boolean){
  const c=document.createElement('canvas')
  const unit=compact?6:10
  c.width=152*unit
  c.height=100*unit
  const ctx=c.getContext('2d',{alpha:false})!
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,c.width,c.height)
  ctx.scale(unit,unit)
  ctx.translate(-65,-425)
  const stamp=document.createElement('canvas')
  stamp.width=stamp.height=128
  const brush=stamp.getContext('2d')!
  const gradient=brush.createRadialGradient(64,64,0,64,64,64)
  gradient.addColorStop(0,'rgba(0,0,0,1)')
  gradient.addColorStop(.37,'rgba(0,0,0,.69)')
  gradient.addColorStop(1,'rgba(0,0,0,0)')
  brush.fillStyle=gradient
  brush.fillRect(0,0,128,128)
  function shade(x:number,z:number,w:number,h:number,density:number){
    ctx.globalAlpha=density
    ctx.drawImage(stamp,x-w*.5,z-h*.5,w,h)
  }
  function foot(x:number,z:number,w:number,d:number){
    // Gradual falloff just outside the actual planter or bench footprint.
    ctx.fillStyle='#000'
    for(const [spread,opacity] of [[.30,.078],[.16,.126],[.08,.29],[.03,.54]]){
      ctx.globalAlpha=opacity
      ctx.fillRect(x-w*.5-spread,z-d*.5-spread,w+spread*2,d+spread*2)
    }
  }
  for(const box of boxes){
    const [x,,z]=box.center,[w,,d]=box.size
    if(box.id.startsWith('grove-')){
      // Keep ambient shade centred on the actual crowns. A baked directional
      // shadow pointed to the wrong side once the sun moved.
      shade(x,z,10,9,.235)
      shade(x,z,3.5,3.5,.35)
      shade(x,z,1.24,1.3,.61)
    }else if(box.id.startsWith('bench-')){
      shade(x,z,w*1.65,d*2.35,.44)
      for(const sign of [-1,1])foot(x+sign*(w*.5-.25),z,.19,.54)
    }else if(box.id.startsWith('basin-')){
      foot(x,z,w-.086,d-.086)
    }else if(box.id.startsWith('streetlight-')){
      shade(x,z,1.05,1.33,.73)
    }
  }
  // North gallery and recessed glass colonnade from the displayed GLB.
  // The central bay in the rear row is the open entrance.
  function column(x:number,z:number){
    shade(x,z,4.3,4.2,.43)
    shade(x,z,1.44,1.44,.81)
    shade(x,z,1.05,1.05,.82)
  }
  for(let i=0;i<9;i++)column(132.56+i*7.75,504.47)
  for(let i=0;i<12;i++)if(i!==5)column(108.65+i*7.579,511.165-i*.108)
  for(const [x,z] of [[105.439,514.333],[196.57,506.1],[200.213,503.82],[84.51,513.40],[93.75,508.13]])column(x,z)
  for(let x=106.2;x<196;x+=.56){
    if(Math.abs(x-146.5)<1.83)continue
    const z=511.435-(x-146.5)*.0143
    shade(x,z,1.8,1.3,.55)
    shade(x,z,1.8,4.9,.28)
  }
  for(let x=131;x<201;x+=3)shade(x,511.2,8,18,.42)
  for(let x=120;x<133;x++)shade(x,506.3,3.6,10,.39)
  for(let x=173;x<197;x++)shade(x,499.2,5,10,.30)
  for(let x=81;x<116;x+=3)shade(x,497.16,9,4,.22)
  for(let z=500;z<517;z++) shade(120.35,z,3,4,.35)
  const texture=new T.CanvasTexture(c)
  texture.flipY=false
  texture.anisotropy=2
  return texture
}

// Road centre and turnout follow the R78 ground layer. Markings, surfacing,
// the two bays and raised beds are adaptations for this playable scene.
const shading=/* glsl */`
varying vec2 yard;
uniform sampler2D mineral;
uniform sampler2D shadeField;
${parkwayShader}
float strip(float v,float width,float edge){
  return 1.0-smoothstep(max(0.0,width-edge),width+edge,abs(v));
}
float boxDistance(vec2 q,vec2 span){
  vec2 d=abs(q)-span;
  return max(d.x,d.y);
}
// Exact coverage of a narrow joint under a one-dimensional box filter.
// A grazing view blurs the receding joints before the ones running toward us.
vec2 cutCoverage(vec2 edge,float width,vec2 pixel){
  return clamp(.5+.5*(width-edge)/pixel,vec2(0.),min(vec2(1.),width/pixel));
}
vec3 plaza(vec2 p,out vec3 relief){
  vec2 pixel=clamp(.5*fwidth(p),vec2(.0008),vec2(.64));
  float px=max(pixel.x,pixel.y);
  vec4 speck=texture2D(mineral,p*.32)-.50;
  vec4 grains=texture2D(mineral,p*.067)-.50;
  vec4 patina=texture2D(mineral,p*.005)-.50;
  vec4 cloud=texture2D(mineral,p*.00061)-.50;
  float dust=.218*speck.r+.115*grains.r+.058*patina.r+.08*cloud.r;

  // Cut the running bond at the two existing darker strips. Inset pieces
  // meet the fixed edges of the strips instead of continuing through them.
  vec2 panel=vec2(5.52,3.68),rim=vec2(.119,.070);
  vec2 offset=p+vec2(1.14,.68);
  vec2 block=mod(offset,panel);
  vec2 div=min(block,panel-block)-rim;
  vec2 inside=1.-smoothstep(-pixel,pixel,div);
  float border=max(inside.x,inside.y);
  vec2 dim=(panel-2.*rim)/vec2(6.,8.);
  vec2 tile=(block-rim)/dim;
  tile.x+=.5*mod(floor(tile.y),2.);
  vec2 unit=fract(tile)-.5;
  vec2 gap=(.5-abs(unit))*dim;
  vec2 cut=mix(gap,vec2(.19),inside);
  cut=min(cut,abs(div));
  vec2 seam=cutCoverage(cut,.0043,pixel);
  vec2 lip=cutCoverage(cut,.0118,pixel)-seam;
  vec2 key=floor(tile)+floor(offset/panel)*vec2(9.,10.);
  vec3 lot=textureLod(mineral,(key+.5)/256.,0.).rgb-.5;
  float slab=(1.-smoothstep(.048,.29,px))*(1.-border);
  vec3 stone=mix(vec3(.334,.323,.292),vec3(.398,.40,.392),.54+.61*cloud.g);
  stone+=vec3(.052,.022,-.034)*lot.y*slab;
  stone*=1.-.247*inside.x-.138*inside.y+(.168*lot.x+.038*lot.z)*slab+dust;
  stone*=1.-.60*max(seam.x,seam.y)+.13*max(lip.x,lip.y);
  vec2 bevel=mix(sign(unit),sign(block-panel*.5)*sign(div),step(abs(div),gap));
  vec2 tilt=(bevel*lip*.153+lot.xz*.023*slab)+speck.zw*.086+grains.zw*.034;

  // Signed distance to the actual verge and two paths. Narrow mineral
  // edging, turf fibres and chipped arrises share the existing level slab.
  float crossroad=p.x-67.88-.014*(p.y-480.);
  float street=p.y-482.10-.0075*(p.x-97.);
  float entry=boxDistance(p-vec2(100.72,468.88),vec2(9.05,5.66));
  entry=min(entry,min(abs(p.x-98.5)-1.43,abs(p.x-124.02)-1.38));
  float rightBay=boxDistance(p-vec2(155.35,493.28),vec2(4.07,3.01));
  float path=min(rightBay,min(abs(p.x-118.2)-2.61,abs(p.x-146.5)-3.65));
  float verge=max(boxDistance(p-vec2(150.,493.92),vec2(65.,1.28)),-path);
  float edge=min(verge,max(max(9.11-abs(street),p.y-472.77),-entry));
  float turf=edge+grains.z*.028+speck.y*.062;
  float grass=1.-smoothstep(-px,px,turf);
  float curb=1.-smoothstep(.127-px,.127+px,edge);
  float grout=cutCoverage(vec2(abs(edge-.129)),.006,vec2(px)).x;
  vec3 course=vec3(.40,.383,.339)*(1.+dust+.074*grains.w-.44*grout);
  stone=mix(stone,course,curb)*(1.-.33*grout);
  float trail=trailDistance(p);
  float hillroad=strip(trail,parkAsphalt,px);
  vec3 lawn=mix(vec3(.046,.122,.03),vec3(.168,.267,.065),.49+.81*cloud.r+.43*patina.r);
  lawn*=1.+.31*grains.z+.38*speck.r+.29*patina.g-.17*cloud.g+.17*speck.g;
  lawn*=.78+.22*smoothstep(420.,458.,p.y);
  stone=mix(stone,lawn,grass)*(1.-.41*exp(-abs(turf)*15.)*(1.-smoothstep(.08,.41,px)));

  // Existing carriageway and crossings. Muted tyre tracks, aggregate
  // and the rougher lane paint are filtered by the same footprint.
  float road=max(strip(street,7.25,px),max(hillroad,strip(crossroad,3.26,px)));
  float kerb=max(strip(abs(street)-7.35,.103,px),strip(abs(crossroad)-3.39,.13,px));
  // This forecourt uses a linear PBR material. Share the dry road tone,
  // keeping its original lane markings, aggregate and drainage pattern.
  vec3 asphalt=sRGBTransferEOTF(vec4(${streetTone.map(v=>v.toFixed(7)).join(',')},1.)).rgb*(1.+.31*speck.b+.156*grains.z+.084*patina.b+.12*cloud.w);
  asphalt*=1.-.081*strip(abs(abs(street)-2.56)-.79,.42,.38);
  float side=strip(abs(street)-6.23,1.,px);
  float xroad=1.-smoothstep(4.,5.,abs(crossroad));
  float paint=strip(abs(street)-5.21,.049,px);
  float crossing=max(strip(p.x-109.50,2.,px),strip(p.x-146.50,2.,px));
  float mid=strip(street,.077,px)*(1.-crossing);
  asphalt=mix(asphalt,vec3(.166,.252,.196)*(1.+dust),side*.72*(1.-xroad));
  asphalt=mix(asphalt,vec3(.62,.498,.217),mid*.75*(1.-xroad));
  float zebra=strip(mod(street+.51,1.035)-.515,.27,px)*strip(street,6.03,px);
  paint=max(paint,crossing*zebra);
  float wear=.70+(.29*speck.g+.25*patina.g+.22*grains.r);
  asphalt=mix(asphalt,vec3(.781,.755,.683),paint*wear*(1.-xroad));
  // Carry both stone shoulders past the park into the arena apron.
  // The adjacent road surface is darker and has a centre marking.
  float intoStreet=smoothstep(183.,201.,p.x);
  float collar=strip(trail,parkKerb,px);
  float joint=strip(abs(fract((p.x+.01271*p.y)/.83)-.5),.021,px);
  vec3 borderStone=vec3(.38,.366,.334)*(1.+dust-.19*joint);
  stone=mix(stone,borderStone,collar);
  vec3 macadam=mix(vec3(.077,.080,.086),vec3(.046,.053,.060),intoStreet)*(1.+.275*speck.b+.189*grains.z+dust);
  float stripe=strip(trail,.064,px)*strip(fract((p.x-204.8)/5.8)-.5,.212,px)*smoothstep(186.,202.,p.x);
  asphalt=mix(asphalt,mix(macadam,vec3(.59,.555,.468),stripe*wear),hillroad);
  vec3 ground=mix(stone,asphalt,road);
  ground=mix(ground,vec3(.398,.387,.34)*(1.+dust),kerb*.82*(1.-xroad)*(1.-grass));
  vec2 ocUV=(p-vec2(65.,425.))/vec2(152.,100.);
  float occ=texture2D(shadeField,ocUV).r;
  ground*=mix(vec3(.085,.105,.136),vec3(1.),occ);
  float unpaved=max(road,curb);
  relief=vec3(mix(tilt,speck.zw*.094+grains.zw*.031,unpaved),
    mix(.757+lot.z*.15*slab+.09*grains.y,.908,unpaved));
  return ground;
}
`

export function terrain(root:T.Group,boxes:GroundsBox[],compact:boolean,weather?:Precipitation){
  const mineral=noiseMap()
  const field=contacts(boxes,compact)
  const material=new T.MeshStandardMaterial({roughness:.9,metalness:0})
  material.onBeforeCompile=shader=>{
    shader.uniforms.mineral={value:mineral}
    shader.uniforms.shadeField={value:field}
    shader.vertexShader='varying vec2 yard;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n yard=position.xz;')
    const moisture=weather?`
        // Mineral surfaces darken sooner than the lawn. Low patches
        // gather a more reflective film than the tops of the pavers.
        float isStone=1.-smoothstep(1.15,1.44,diffuseColor.g/max(.001,diffuseColor.r));
        float field=texture2D(mineral,yard*.008).y*.75+texture2D(mineral,yard*.052).r*.25;
        float water=wetGround(yard)*mix(.27,1.,isStone);
        float film=water*(.29+.42*field+.29*smoothstep(.49,.79,field));
        relief.xy*=1.-.69*film;
        roughnessFactor=mix(roughnessFactor,.176,film);
        diffuseColor.rgb*=1.-water*.37;`:''
    shader.fragmentShader=shading+shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n vec3 relief;diffuseColor.rgb*=plaza(yard,relief);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=relief.z;'+moisture)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(normal+mat3(viewMatrix)*vec3(relief.x,0.,relief.y));')
    if(weather){
      Object.assign(shader.uniforms,weather.uniforms)
      shader.fragmentShader=rainUniforms+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        float edge=pow(1.-min(1.,abs(dot(normal,normalize(vViewPosition)))),3.);
        float rings=dropsOnWater(yard)*(1.-smoothstep(4.,13.,length(vViewPosition)));
        outgoingLight=mix(outgoingLight,skyTint,film*(.026+edge*.56+.109*rings));
        #include <opaque_fragment>`)
    }
  }
  const mesh=new T.Mesh(terrainGeometry(),material)
  mesh.name='NQ · landscape'
  mesh.receiveShadow=true
  root.add(mesh)
  return [mineral,field]
}
