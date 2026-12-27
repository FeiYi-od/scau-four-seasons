// SPDX-License-Identifier: MIT
import {hallPane,hallInside,hallLight,hallTransom} from './historyHall/profile'
// In this WSP every L0 #b1bab7 rectangle backs a pane. Identically
// painted mullions live in L1/L2 in front of that glass. Corner values
// 1..3 are unused by glass (the lowest non-zero pane seed starts at 4).
export const layeredCampus='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2'
export const windowBacking=1

// Five window finishes from src/campus/{master,design}.py. They can
// survive as opaque ink on original buildings even when the newer
// generation has separate pane (6) and transparent sheet (70) materials.
const windowInk=(c:number)=>c===0x33525a||c===0x465d64||c===0x708886||c===0x273638||c===0x85807a

const same=(p:Int16Array,a:number,b:number)=>p[a]===p[b]&&p[a+1]===p[b+1]&&p[a+2]===p[b+2]
const sameInk=(p:Uint8Array,a:number,b:number)=>p[a]===p[b]&&p[a+1]===p[b+1]&&p[a+2]===p[b+2]&&p[a+3]===p[b+3]

/** The two authored triangles of a pane share a diagonal,
 * even in different chunks. Recover both axes from authored ABC/ACD
 * faces. Exclude inclined panes and thin strips. Do not modify the face
 * number, position, ink or collision data that inspection tools read. */
export function paneCorners(p:Int16Array,ink:Uint8Array,x:number,y:number,z:number,step:number,band?:number){
  let corners:Uint8Array|undefined
  for(let i=0,a=0;i<p.length;i+=9,a+=12){
    const k=ink[a+3]
    const tilted=k===hallLight||k===hallTransom
    let plate=false
    if(k===0){
      const id=ink[a]*65536+ink[a+1]*256+ink[a+2]
      plate=band===0&&id===0xb1bab7
      if(!plate&&!windowInk(id))continue
    }else if(k!==6&&k!==70&&k!==hallPane&&k!==hallInside&&!tilted)continue
    // A wall on a hillside can shear in height without tilting out of
    // plumb. Use the vertical jamb length instead of the triangle extent.
    // R24 and R26 historic panes lean up to 6 mm, plus the signed
    // two-millimetre corner grid. Keep the stricter test on other walls.
    const plumb=tilted ? .010/step:1
    let lower=-1,upper=-1,other=-1
    for(let j=0;j<3;j++){
      const u=i+3*j,v=i+3*((j+1)%3)
      if(Math.abs(p[u]-p[v])>plumb||Math.abs(p[u+2]-p[v+2])>plumb)continue
      const up=p[u+1]<p[v+1]
      lower=up?u:v;upper=up?v:u;other=i+3*((j+2)%3)
      break
    }
    if(lower<0)continue
    const y0=p[lower+1],y1=p[upper+1],h=(y1-y0)*step
    if(h<(k===0?.44:.17)||h>(k===0?4.6:12))continue
    // The downhill end of a shear can be lower than the midpoint
    // of the opposite jamb. In an exported pane quad the triangles
    // are ABC, ACD. Their shared diagonal is therefore AC even when
    // the roof line on one end slopes below the other sill.
    const level=p[other+1]
    let top=2*level>y0+y1
    if(other!==i+6&&level!==y1&&level!==y0){
      // Some sheets start on a jamb instead of a sill. A fan with an
      // intermediate vertex on a jamb is not a quad. Keep the source
      // finish for the whole fan instead of darkening a single triangle.
      const after=other===i&&i>=9&&same(p,i,i-9)&&same(p,i+3,i-3)&&sameInk(ink,a,a-12)
      if(after&&i+9<p.length&&same(p,i,i+9)&&same(p,i+6,i+12)&&sameInk(ink,a,a+12)){
        corners?.fill(0,i/3-3,i/3)
        i+=9;a+=12
        continue
      }
      top=(other===i&&!after?i+3:i+6)===upper
    }
    const x0=Math.min(p[i],p[i+3],p[i+6]),x1=Math.max(p[i],p[i+3],p[i+6])
    const z0=Math.min(p[i+2],p[i+5],p[i+8]),z1=Math.max(p[i+2],p[i+5],p[i+8])
    const dx=x1-x0,dz=z1-z0,w=step*Math.sqrt(dx*dx+dz*dz)
    if(w<(k===0?.34:.14)||w>(k===0?6.4:14))continue
    if(plate){
      // Skip retired sheets and stay inside the measured L0 backing
      // dimensions, including rounding at the WSP chunk boundaries.
      if(w<1.25||w>4.98||h<1.89||h>3.46)continue
      corners??=new Uint8Array(p.length/3)
      corners.fill(windowBacking,i/3,i/3+3)
      continue
    }
    // Six high bits for a stable local bay and storey. Two low bits for
    // position, laid out along the dominant horizontal axis and height.
    // Two halves of a tilted cell have different bounding boxes. Use
    // their one common AC diagonal for the reflected sky variation.
    const ac=other===i?i+6:i+3
    const cx=Math.floor((x+(tilted?p[i]+p[ac]:x0+x1)*step*.5)/4.9)
    const cz=Math.floor((z+(tilted?p[i+2]+p[ac+2]:z0+z1)*step*.5)/4.9)
    const cy=Math.floor((y+(p[other+1]+(top?y0:y1))*step*.5)/3.5)
    const seed=Math.imul(cx,0x1f123bb5)^Math.imul(cz,0x42724e13)^Math.imul(cy,0x19497df1)
    const tag=4*(1+(seed>>>0)%63)
    corners??=new Uint8Array(p.length/3)
    for(let j=i;j<i+9;j+=3){
      const side=dx>=dz?2*p[j]>x0+x1:2*p[j+2]>z0+z1
      corners[j/3]=tag+(side?1:0)+(j===upper||j===other&&top?2:0)
    }
  }
  return corners
}

export const windowSky=/*glsl*/`
uniform vec3 reflectedTop,reflectedCloud,reflectedSun;
uniform sampler2D reflectedNoise;
uniform float reflectedTime,reflectedMist;
vec3 angularSky(vec3 r,float cloud){
  // A filtered view of the actual drifting cloud deck. Keep the same
  // angular projection, density boundary, time and low sun as atmosphere.
  float h=max(.0,r.y);
  vec3 light=mix(skyTint,reflectedTop,1.-exp(-3.95*h));
  vec3 wind=vec3(.000462,-.000187,.000081)*reflectedTime;
  vec2 uv=r.xz/max(.047,h+.035)*vec2(.145,.187)+wind.xy+vec2(.173,.61);
  float layer=textureLod(reflectedNoise,uv,1.28).r;
  float detail=textureLod(reflectedNoise,uv*2.36+.387+wind.zy,1.84).r;
  float boundary=.526-.251*cloud;
  float body=smoothstep(boundary-.04,boundary+.103,mix(layer,detail,.22));
  float cover=body*smoothstep(.013,.132,h);
  light=mix(light,reflectedCloud*(.77+.31*detail),cover*.89);
  light=mix(light,skyTint,reflectedMist*.69);
  float sky=smoothstep(-.16,.15,r.y);
  vec3 ground=skyTint*vec3(.128,.135,.099);
  return mix(ground,light,sky);
}
// A canopy can screen the low sky reaching a sheet of glass. Consult
// actual crown cover and ground elevation, fading out at the field edge.
float overhead(vec3 q){
  vec3 p=q-treeCentre;
  float reach=1.-smoothstep(55.,75.,max(abs(p.x),abs(p.z)));
  vec4 crown=textureLod(treeShade,.5+p.xz/160.,0.);
  float h=p.y-(crown.a*255.-128.)*.25;
  return crown.r*reach*smoothstep(.9,4.,h)*(1.-smoothstep(7.,11.,h));
}
`

export const glazing=windowSky+'varying vec3 panel;\n'

export const pane=/*glsl*/`
      float framed=step(.5,panel.z);
      vec2 dist=min(panel.xy,1.-panel.xy);
      vec2 px=max(fwidth(panel.xy),vec2(.001));
      float frame=min(dist.x,dist.y);
      float resolved=framed*(1.-smoothstep(.093,.51,max(px.x,px.y)));
      float shadow=1.-smoothstep(.0,.042,frame);
      float lintel=smoothstep(.84,1.,panel.y);
      float side=smoothstep(.24,.48,abs(panel.x-.5));
      float variation=panel.z/63.;
      // Slight bow in the image on one sheet. It returns to zero at its
      // perimeter, so adjoining pieces share the same reflection plane.
      vec3 normal=normalize(n+resolved*smoothstep(.0,.12,frame)*.018*
        (vec3(n.z,0.,-n.x)*(panel.x-.5)+vec3(0.,panel.y-.5,0.)));
      vec3 reflected=reflect(-eye,normal);
      float sunDot=max(0.,dot(reflected,reflectedSun));
      float fresnel=.065+.84*pow(facing,4.32);

      float depth=1.-resolved*(.28*shadow+.14*lintel+.037*side);
      vec3 skyLight=angularSky(reflected,cloud);
      float skyWeight=.18+.82*bounce;
      float detail=1.-smoothstep(47.,136.,d);
      if(d<62.){
        float crowns=max(overhead(point+reflected*9.),overhead(point+reflected*18.));
        skyLight*=1.-vec3(.81,.72,.79)*crowns*(1.-smoothstep(34.,62.,d));
      }
      float exposure=day*(1.-cloud)*(1.-reflectedMist)*smoothstep(-.03,.06,reflectedSun.y);
      vec3 shine=lightColor*exposure*sky*direct*(pow(sunDot,48.)*.13+pow(sunDot,310.)*.63);
      float film=(fresnel+.041)*skyWeight*mix(.63,1.,detail)*(.81+.37*variation);
      specular+=depth*(skyLight*film+shine);
      if(k==70.)alpha=.115+.51*fresnel;
      else{
        // A shallow recess behind the original mullions. Project the view
        // ray a short way into the opening. Never draw a layer through a
        // transparent pane: its room is already part of the scene.
        vec3 axis=vec3(n.z,0.,-n.x);
        if((abs(axis.x)>abs(axis.z)?axis.x:axis.z)<0.)axis=-axis;
        vec2 inner=panel.xy-vec2(dot(axis,eye),eye.y)*.124/max(.423,1.-facing);
        float throat=smoothstep(.024,.081,min(inner.x,1.-inner.x));
        throat*=smoothstep(.036,.14,min(inner.y,1.-inner.y));
        float linenTone=smoothstep(-.022,.018,tint.r-tint.g);
        float closed=smoothstep(.62,.76,variation)*.34+.6*linenTone;
        float pleat=sin((inner.x-variation)*76.)*(1.-smoothstep(.012,.04,px.x));
        float veil=smoothstep(.41-.29*closed,.507-.31*closed,abs(inner.x-.5));
        // R24 supplies its own cloth. R26 has one bare backboard,
        // not a separate curtain behind each 326 x 286 mm pane.
        float sourceKind=floor(paint.a*255.+.5);
        if(sourceKind==${hallLight}.||sourceKind==${hallPane}.||sourceKind==${hallTransom}.)veil=0.;
        veil*=throat*(.59+.15*pleat*resolved)*(.46+.54*linenTone);
        float dark=1.-.34*resolved*(1.-throat);
        float lit=(1.-day)*smoothstep(.67,.78,variation)*framed;
        vec3 linen=mix(vec3(.039,.048,.055),vec3(.126,.11,.081),closed);
        float shade=fract(variation*18.37);
        float downlight=.78+.19*smoothstep(.15,.92,inner.y)+.29*veil;
        vec3 lampColor=mix(vec3(.396,.176,.078),vec3(.313,.241,.173),shade);
        specular+=lampColor*lit*depth*dark*(.415+.39*shade)*downlight;
        specular+=linen*day*veil*resolved*depth;
        tint*=vec3(.747,.855,.91)*depth*dark;
        sun*=.37+.23*variation;
      }
`
