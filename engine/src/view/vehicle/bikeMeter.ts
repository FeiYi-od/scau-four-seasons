// SPDX-License-Identifier: MIT
import type * as T from 'three'

// Local millimetres, right and towards the rider. The display is drawn
// in the two existing triangles of the glass. It inherits steering, depth
// testing and occlusion by hands without another mesh, texture or draw.
const glyphs=`
  float wsDigit(vec2 p,int number,float aa){
    const int segments[13]=int[13](63,6,91,79,102,109,125,7,127,111,118,56,115);
    int mask=segments[clamp(number,0,12)];
    p.x+=p.y*.055;
    int horizontal=abs(p.y)<6.7?6:(p.y<0.?0:3);
    int vertical=p.y<0.?(p.x<0.?5:1):(p.x<0.?4:2);
    vec2 q=abs(p);
    float h=abs(q.y-(horizontal==6?0.:13.4)),v=abs(q.x-7.4);
    float line=99.;
    if((mask&(1<<horizontal))!=0)line=max(h-1.86,q.x+h-7.48);
    if((mask&(1<<vertical))!=0)line=min(line,max(v-1.86,abs(q.y-6.7)+v-6.69));
    return 1.-smoothstep(-aa,aa,line);
  }
  float wsStroke(vec2 p,vec2 start,vec2 end){
    vec2 u=end-start;
    return length(p-start-u*clamp(dot(p-start,u)/dot(u,u),0.,1.));
  }
  uniform vec2 wsSerial;
  float wsStamp(vec2 mm,float pitch,float pixel){
    int letter=int(wsSerial.x);
    int n=int(wsSerial.y);
    vec2 q=mm/pitch;
    int slot=int(floor(q.x+.5));
    int last=letter==0?1:2;
    if(abs(slot)>last||abs(q.y)>.75)return 0.;
    int i=last-slot;
    int digit=i==4?letter:(n/(i==3?1000:i==2?100:i==1?10:1))%10;
    float px=pixel/pitch,aa=clamp(px*13.,.18,2.);
    vec2 p=vec2(q.x-float(slot),q.y)*24.;
    float ink=wsDigit(p,digit,aa);
    // A printed 1 has a foot and a diagonal. Keep it centred so groups
    // with consecutive ones remain unambiguous from the kerb.
    if(digit==1){
      p.x+=p.y*.055;
      float d=wsStroke(p,vec2(1.,-13.4),vec2(1.,13.4));
      d=min(d,wsStroke(p,vec2(-5.7,-8.1),vec2(1.,-13.4)));
      d=min(d,wsStroke(p,vec2(-5.5,13.4),vec2(7.1,13.4)));
      ink=1.-smoothstep(1.86-aa,1.86+aa,d);
    }
    return ink*(1.-smoothstep(.1,.23,px));
  }
`

type Shader=Parameters<T.Material['onBeforeCompile']>[0]

// A signed pitch selects the inward (-Z) or rear (+Z) face. Only the
// pigment changes; the print is shaded by the actual light and paint.
export function applyTransfer(shader:Shader,point:'vLocal'|'wsBikePoint',face:T.Vector4,serial:T.Vector2){
  shader.uniforms.wsSerial={value:serial}
  shader.uniforms.wsTransfer={value:face}
  shader.fragmentShader='uniform vec4 wsTransfer;\n'+glyphs+shader.fragmentShader
    .replace('#include <color_fragment>',`
      #include <color_fragment>
      if(wsSerial.x>=0.){
        vec3 p=${point}-vec3(0.,wsTransfer.xy);
        float px=707.*length(fwidth(p));
        if(abs(p.z-p.y*wsTransfer.z)<.00046&&abs(p.y)<.031&&abs(p.x)<.079){
          float pitch=wsTransfer.w;
          vec2 mm=vec2(p.x*sign(pitch),-p.y)*1000.;
          vec3 ink=pitch<0.?vec3(.86,.902,.86):vec3(.009,.048,.043);
          diffuseColor.rgb=mix(diffuseColor.rgb,ink,wsStamp(mm,abs(pitch),px));
        }
      }
    `)
}

const meter=glyphs+`
  float wsUnit(vec2 p,float aa){
    float d=wsStroke(p,vec2(-13.,-3.),vec2(-13.,3.));
    d=min(d,wsStroke(p,vec2(-13.,1.),vec2(-10.,-1.)));
    d=min(d,wsStroke(p,vec2(-11.5,0.),vec2(-9.7,3.)));
    d=min(d,wsStroke(p,vec2(-7.,-1.1),vec2(-7.,3.)));
    d=min(d,wsStroke(p,vec2(-7.,-1.),vec2(-1.,-1.)));
    d=min(d,wsStroke(p,vec2(-4.,-1.),vec2(-4.,3.)));
    d=min(d,wsStroke(p,vec2(-1.,-1.),vec2(-1.,3.)));
    d=min(d,wsStroke(p,vec2(1.7,3.5),vec2(4.9,-3.)));
    d=min(d,wsStroke(p,vec2(7.8,-3.),vec2(7.8,3.)));
    d=min(d,wsStroke(p,vec2(7.8,-1.),vec2(12.,-1.)));
    d=min(d,wsStroke(p,vec2(12.,-1.),vec2(12.,3.)));
    return 1.-smoothstep(.68-aa,.68+aa,d);
  }
  vec3 wsReadout(vec3 glass,vec2 p,float pixel,vec2 reading){
    float aa=clamp(pixel*.63,.11,1.4);
    int n=int(reading.x);
    vec2 d=p+vec2(0.,5.);
    float ink=n<10?wsDigit(d,n,aa):max(
      wsDigit(d+vec2(11.7,0.),n/10,aa),wsDigit(d-vec2(11.7,0.),n%10,aa));
    ink=max(ink,wsUnit(p-vec2(0.,17.),aa));
    float border=max(abs(p.x)-27.,abs(p.y)-22.5);
    float face=1.-smoothstep(-aa,aa,border);
    bool lcd=reading.y==0.;
    vec3 base=lcd?vec3(.32,.435,.326):vec3(.003,.008,.012);
    vec3 lit=reading.y==2.?vec3(1.2,.24,.03):vec3(.43,1.14,.96);
    vec3 printColour=lcd?vec3(.002,.009,.008):lit;
    vec3 picture=mix(base,printColour,ink)+glass*(lcd?.066:.038);
    return mix(glass*.24,picture,face*(1.-smoothstep(2.8,5.4,pixel)));
  }
`

export function applyMeter(shader:Shader,plate:T.Vector4,reading:T.Vector2,serial:T.Vector2){
  shader.uniforms.wsPlate={value:plate}
  shader.uniforms.wsReading={value:reading}
  shader.uniforms.wsSerial={value:serial}
  shader.fragmentShader='uniform vec4 wsPlate;\nuniform vec2 wsReading;\n'+meter+shader.fragmentShader
    .replace('#include <opaque_fragment>',`
      if((wsReading.x>=0.||wsSerial.x>=0.)&&abs(wsBikePoint.y-wsPlate.x)<.00001){
        vec2 mm=(wsBikePoint.xz-vec2(0.,wsPlate.y))/wsPlate.zw;
        if(max(abs(mm.x),abs(mm.y))<=.50001){
          mm*=vec2(60.,51.);
          if(wsReading.x>=0.)outgoingLight=wsReadout(outgoingLight,mm,px*1000.,wsReading);
          else outgoingLight*=1.-.97*wsStamp(mm,10.8,px*1000.);
        }
      }
      #include <opaque_fragment>
    `)
}
