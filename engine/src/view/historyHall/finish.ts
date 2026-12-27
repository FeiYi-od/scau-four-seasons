// SPDX-License-Identifier: GPL-3.0-only
// The profiles, swatches and distances below correspond to landmarks.roof,
// historic24.roof and retake26/facade26.courses. Never use an RGB match to
// shade another building. The signed source pass assigns one code per slope.
import {covers,east,south,firstSlope,westWall,hallPane,hallInside,hallLight,hallTransom,transomInk,origin} from './profile'

const array=(values:number[])=>values.map(x=>x.toFixed(6)).join(',')
// Wall colour distribution and pigment values of the twelve kiln lots.
const clay=[0x8c482e,0xa55332,0xae5934,0x995335,0xba6a40,0xa95d3b,
  0x8d5641,0xa5502e,0xaf6643,0x733f30,0xb77a56,0x915b46]
const weights=[6,12,15,9,7,14,8,12,7,2,3,5]
const rgb=(c:number)=>[c>>16,c>>8&255,c&255]
const total=weights.reduce((a,b)=>a+b)
const average=[0,1,2].map(k=>clay.reduce((s,c,i)=>s+rgb(c)[k]*weights[i],0)/total)

export const hallFinish=/*glsl*/`
const vec2 hallE=vec2(${array([east,south])});
const vec2 hallN=vec2(hallE.y,-hallE.x);
vec2 hallPlan(vec3 p){
  vec2 q=p.xz-vec2(${array([origin[0],origin[2]])});
  return vec2(dot(q,hallE),dot(q,hallN));
}
vec3 hallRoof(float code,vec3 p,inout vec3 tint){
  int side=int(code)-${firstSlope};
  int cover=side/4;
  // xy centre, half span and half depth. Gable setbacks are baked into
  // the common hip edges, not inferred from the rendered triangle normal.
  const vec4 profiles[6]=vec4[6](
    ${covers.map(([x,y,,w,d])=>'vec4('+array([x,y,w*.5,d*.5])+')').join(',\n    ')});
  const float rises[6]=float[6](${array(covers.map(([,,,,,e,r])=>r-e))});
  const vec2 axes[4]=vec2[4](vec2(1.,0.),vec2(0.,1.),vec2(-1.,0.),vec2(0.,-1.));
  vec4 spec=profiles[cover];
  vec2 a=axes[(side+int(cover==1||cover==2))%4],b=vec2(-a.y,a.x);
  vec2 local=hallPlan(p)-spec.xy;
  float u=dot(local,a),v=dot(local,b);
  float width=side%2==0?spec.z:spec.w;
  float offset=v+(side%2==0?spec.w:spec.z);
  float t=clamp(offset/spec.w,0.,1.);
  float lengthCorner=.38*spec.w;
  float tip=clamp(1.-(width-abs(u))/lengthCorner,0.,1.);
  float curl=(spec.w>7.?.68:.384)*pow(tip,1.1);
  float du=2.1*sign(u)*curl*max(0.,1.-3.25*t)/lengthCorner;
  float dv=(rises[cover]*(.42+1.16*t)-(t<1./3.25?3.25*curl*tip:0.))/spec.w;

  // The transverse half roll rises 78 mm over the 244 mm module. Filter
  // the undulation before sampling the joints so spans below a pixel tend
  // to a stable mean without shimmering between neighbouring lod bands.
  float pitch=2.*width/floor(2.*width/.244+.5);
  float course=(u+width)/pitch;
  float row=length(vec2(offset,rises[cover]*t*(.42+.58*t)))/.428;
  vec2 footprint=max(vec2(.001),fwidth(vec2(course,row)));
  float resolved=1.-smoothstep(.12,.68,footprint.x);
  float wave=6.2831853*course;
  du+=.078*3.141593/pitch*sin(wave)*resolved;
  vec2 slope=a*du+b*dv;
  vec2 gradient=slope.x*hallE+slope.y*hallN;
  vec3 normal=normalize(vec3(-gradient.x,1.,-gradient.y));
  float lap=abs(fract(row+.5)-.5);
  float edge=1.-smoothstep(.0,.041+footprint.y*.5,lap);
  edge*=min(1.,.05/footprint.y)*(1.-smoothstep(.24,.72,footprint.y));
  // R24 firing variation. The dark rim pigment belongs at a lap, not
  // across an entire decimated triangle.
  float lot=seed(vec2(floor(course),code));
  vec3 glaze=lot<.25?vec3(41.,85.,72.):lot>.86?vec3(62.,100.,73.):tint*255.;
  tint=mix(tint,glaze/255.,resolved*.65);
  tint*=1.-resolved*(.066*cos(wave)+.06);
  tint=mix(tint,vec3(32.,76.,59.)/255.,.54*edge*resolved);
  // Use the orientation of the shared slope. The normal of an individual
  // roll can turn away from the eye without exposing the underside.
  return gl_FrontFacing?normal:-normal;
}
// When the independent clear panes and ironwork leave the detail band,
// retain the real widths, window divisions and woven shade on the one
// opaque backing. Fold marks and wires below one pixel are filtered.
vec3 hallWindow(vec2 uv,vec3 data){
  int info=int(data.b*255.+.5);
  int grid=info%4;
  const vec2 divisions[4]=vec2[4](vec2(7.,6.),vec2(6.,4.),vec2(4.,5.),vec2(5.,5.));
  const vec2 dimensions[4]=vec2[4](vec2(2.45,2.37),vec2(2.36,2.34),vec2(2.15,2.59),vec2(2.04,2.41));
  vec2 size=dimensions[grid];
  if(info>=4)size.y=2.064;
  vec2 footprint=max(vec2(.0001),fwidth(uv));
  vec2 extents=vec2(uv.x,1.-uv.x);
  vec2 covered=1.-smoothstep(data.rg-.5*footprint.x,data.rg+.5*footprint.x,extents);
  covered*=step(vec2(.001),data.rg);
  float curtain=clamp(covered.x+covered.y,0.,1.);
  curtain*=smoothstep(.0,.11,uv.y*size.y)*smoothstep(.0,.057,(1.-uv.y)*size.y);
  vec3 cloth=info>=4?vec3(119.,127.,115.):vec3(163.,155.,137.);
  vec3 body=mix(vec3(60.,83.,89.),cloth,curtain);
  vec2 cells=uv*divisions[grid],px=footprint*size;
  vec2 mm=abs(fract(cells+.5)-.5)*size/divisions[grid];
  vec2 width=vec2(.033,.032);
  vec2 coverage=clamp((.5*(width+px)-mm)/px,vec2(0.),min(vec2(1.),width/px));
  coverage=mix(coverage,width*divisions[grid]/size,smoothstep(vec2(.35),vec2(1.),footprint*divisions[grid]));
  float steel=1.-(1.-coverage.x)*(1.-coverage.y);
  return mix(body,vec3(48.,54.,52.),steel)/255.;
}
// Original historic24.glass tint ratios (linear) for clear, aged and
// dark. Convert the source ratio to sRGB before campus lighting. Each
// tilted pane carries the intersection with its two real curtain runs.
vec3 hallCell(vec2 uv,vec3 data){
  int info=int(data.b*255.+.5);
  int family=info/16;
  const vec2 sizes[5]=vec2[5](vec2(2.45/7.,2.37/6.),vec2(2.36/6.,2.34/4.),
    vec2(2.15/4.,2.59/5.),vec2(2.04/5.,2.41/5.),vec2(2.45/7.,2.064/6.));
  vec2 size=sizes[family],px=max(fwidth(uv),vec2(.0001));
  vec2 edges=vec2(uv.x,1.-uv.x);
  vec2 runs=1.-smoothstep(data.rg-.5*px.x,data.rg+.5*px.x,edges);
  runs*=step(vec2(.001),data.rg);
  float cover=clamp(runs.x+runs.y,0.,1.);
  float halfPixel=.5*px.y*size.y;
  if((info&4)!=0)cover*=smoothstep(.11-halfPixel,.11+halfPixel,uv.y*size.y);
  if((info&8)!=0)cover*=smoothstep(.057-halfPixel,.057+halfPixel,(1.-uv.y)*size.y);
  vec3 cloth=family==4?vec3(119.,127.,115.):vec3(163.,155.,137.);
  vec3 clearGlass=vec3(.78,.82,.81);
  vec3 glass=info%4==2?vec3(.58,.61,.58):info%4==1?vec3(.63,.71,.68):clearGlass;
  vec3 backing=mix(vec3(82.,105.,110.),cloth,cover);
  return (backing/255.+.055)*pow(glass/clearGlass,vec3(1./2.4))-.055;
}
vec3 hallMasonry(vec3 p,vec3 substrate){
  vec2 uv=vec2(hallPlan(p).x,p.y-${origin[1]})-vec2(-9.88,1.229);
  vec2 px=max(vec2(.0001),fwidth(uv));
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(19.76,7.586))))return substrate;
  // From the 77-84 mm beds and 214-244 mm stretchers. The odd courses
  // start with a half brick. Subpixel relief becomes its average coverage.
  vec2 grid=uv/vec2(.228,.0805);
  grid.x+=.5*mod(floor(grid.y),2.);
  vec2 edge=(.5-abs(fract(grid)-.5))*vec2(.228,.0805);
  float resolve=1.-smoothstep(.018,.072,max(px.x,px.y));
  vec2 bevel=(1.-smoothstep(vec2(0.),vec2(.006)+.5*px,edge))*min(vec2(1.),.006/px);
  float grout=mix(.103,max(bevel.x,bevel.y),resolve);
  float draw=seed(floor(grid))*${total}.;
  vec3 clay=${weights.map((_,i)=>(i===weights.length-1?'':'draw<'+weights.slice(0,i+1).reduce((a,b)=>a+b)+'.?')+'vec3('+array(rgb(clay[i]))+')').join(':\n    ')};
  vec3 body=mix(vec3(${array(average)}),clay,resolve);
  return mix(body,vec3(130.,113.,97.),grout)/255.;
}
`

export const hallCeramic=`((kind>=${firstSlope}.&&kind<${westWall}.)||kind==${hallPane}.||kind==${hallInside}.||kind==${hallLight}.||kind==${hallTransom}.)`

export const hallNormal=/*glsl*/`
    if(k>=${firstSlope}.&&k<${westWall}.){
      n=hallRoof(k,point,tint);
      k=2.;
    }else if(k==${westWall}.){
      tint=hallMasonry(point,tint);
      k=0.;
    }else if(k==${hallPane}.){
      tint=hallWindow(panel.xy,tint);
      k=6.;
    }else if(k==${hallLight}.){
      tint=hallCell(panel.xy,tint);
      k=6.;
    }else if(k==${hallTransom}.){
      // Both WSP triangles reflect the one plane of the original R26
      // pane. Preserve the six authored inks and the inside orientation.
      const vec3 inks[6]=vec3[6](${transomInk.map(c=>'vec3('+array(rgb(c))+')').join(',')});
      vec2 grade=(tint.rg*255.-128.)*.00005/vec2(.326,.286);
      vec2 plan=hallE*grade.x-hallN;
      vec3 normal=normalize(vec3(plan.x,grade.y,plan.y));
      n=dot(normal,n)<0.?-normal:normal;
      tint=inks[int(tint.b*255.+.5)]/255.;
      k=6.;
    }else if(k==${hallInside}.){
      // The reverse side of a closed liner faces the room. Seen from
      // outdoors it would otherwise compete with the front at 150 m.
      if(!gl_FrontFacing)discard;
      k=6.;
    }
`
