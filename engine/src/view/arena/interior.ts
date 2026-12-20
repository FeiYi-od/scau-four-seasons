// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {arenaField} from './field'
type Field=ReturnType<typeof arenaField>

// The same source may be viewed from outside through the entrance. All
// gradients are attached to architecture, not the camera or a volume toggle.
const finishes=/* glsl */`
varying vec3 insidePoint;
uniform sampler2D mineral,hallField;
uniform vec4 hallUV,fixtureRow;
uniform float section,metalTrim;
float cut(float x,float size){
  float px=max(.0001,.6*fwidth(x));
  float d=.5-abs(fract(x)-.5);
  return (1.-smoothstep(size-px,size+px,d))*min(1.,size/px);
}
vec3 returnLight(vec3 base,vec3 diffuse,vec3 n){
  vec3 p=insidePoint,v=normalize(cameraPosition-p);
  vec2 uv=abs(n.y)>.78?p.xz:vec2(abs(n.z)>.6?p.x:p.z,p.y);
  vec3 noise=mix(texture2D(mineral,uv*.144).rgb,texture2D(mineral,uv*.71).rgb,.64)-.5;
  float rim=pow(1.-clamp(dot(v,n),0.,1.),3.);
  float horizontal=step(.8,abs(n.y));
  float nearFloor=smoothstep(.07,.47,p.y);
  vec4 light=texture2D(hallField,(p.xz-hallUV.xy)*hallUV.zw);
  float indirect=mix(.85,1.,nearFloor);
  vec3 steel=vec3(.66,.78,.88);
  vec3 lamp=vec3(1.,.89,.72);
  if(section<.5){
    // Downlights are a regular row recovered from the original ceiling.
    vec3 rel=p-fixtureRow.xyz;
    rel.x-=fixtureRow.w*floor(rel.x/fixtureRow.w+.5);
    float spot=length(rel.xz);
    float led=1./(1.+spot*spot*3.7+rel.y*rel.y*5.);
    float upright=1.-horizontal;
    float canopy=smoothstep(3.48,4.76,p.y)*(1.-smoothstep(5.27,6.32,p.y))*horizontal;
    float falloff=exp(-1.6*max(.0,abs(rel.z)-2.6));
    float beam=(.56+.44*exp(-2.5*rel.x*rel.x))*falloff*smoothstep(.3,2.1,-rel.y);
    float soffit=mix(1.,.73,smoothstep(2.78,3.84,p.y)*upright);
    vec3 bounce=diffuse*lamp*(.16+.37*light.a+.39*beam);
    vec3 value=(base*.68+bounce)*indirect;
    value+=(.004+.011*beam+.047*rim*metalTrim)*steel;
    value*=1.+.074*noise.g+.049*noise.b;
    float plate=max(cut(uv.x/1.35,.0035),cut((uv.y-.1)/1.15,.003));
    // Keep the discreet joint and skirting on the unbroken rear wall.
    if(abs(p.z-528.27)<.06&&upright>.5){
      value*=1.-.33*plate;
      value*=.75+.25*smoothstep(0.,.27,abs(p.y-.105));
      float sill=1.-smoothstep(.098,.104,p.y-.1);
      value=mix(value,vec3(.036,.045,.057),sill*.85);
      value+=lamp*(.021*beam+.083*exp(-2.1*abs(p.x-146.5)-1.74*abs(p.y-2.78)));
    }
    // Perforated metal soffit, with warm spill at each real aperture.
    if(horizontal>.5&&metalTrim>.5){
      float strip=cut((uv.y-fixtureRow.z+.027)/.067,.082);
      float panel=max(cut((uv.x-fixtureRow.x)/fixtureRow.w+.5,.006),cut((uv.y-fixtureRow.z)/1.2+.5,.006));
      vec3 slats=(value*1.23+vec3(.016,.020,.024))*(1.-.31*panel)*(1.-.40*strip);
      value=mix(value,slats+lamp*(led*.127+.07*pow(led,6.)),canopy);
    }
    // Light on the jambs continues down the bank of lockers.
    return value*soffit*(1.-.12*smoothstep(.44,.85,diffuse.r));
  }
  if(section<1.5){
    // The canopy is screened by the trusses. Distinct pools of indirect
    // light reveal their depth even on the side opposite the sun.
    float high=smoothstep(13.,17.,p.y);
    float grid=light.r*.77+light.g*.33;
    vec3 value=.645*base+diffuse*(.29+.42*grid);
    value+=steel*(.004+.013*high*grid+.031*rim*metalTrim);
    float seam=max(cut(p.x/2.,.003),cut(p.z/1.26,.004));
    value*=1.-.27*seam*horizontal*high;
    return value*(1.+.059*noise.b);
  }
  if(section<2.5){
    float tier=smoothstep(.25,3.6,p.y);
    float coverage=.77+.19*light.r+.1*tier;
    vec3 value=base*.56+diffuse*coverage*.51;
    value+=steel*(.006+.014*light.r+.052*metalTrim*rim);
    value*=1.+.138*noise.r+.055*noise.b;
    // Non-slip grooves follow each stair tread. They fade before becoming
    // sub-pixel and never darken lettering or the aisle guides.
    if(n.y>.91&&diffuse.g>.17&&metalTrim<.5&&p.y<3.65){
      float along=abs(p.z-547.9)>8.?p.z:p.x;
      value*=1.-.28*cut(along/.052,.082);
    }
    return value;
  }
  // Cabinets, wood benches and movable doors share their local key.
  vec3 value=.62*base+diffuse*lamp*(.32+.52*light.a);
  if(section>3.5&&metalTrim<.5){
    vec3 fibres=texture2D(mineral,p.xz*vec2(.019,.49)).rgb-.5;
    value*=1.+.19*fibres.r+.14*fibres.b;
  }
  return (value+steel*(.006+.05*rim))*indirect*(1.+.065*noise.r);
}
`

/** One depth-tested sprite per actual emitter. No scene-wide bloom pass,
 * light objects, shadow maps or animated budget proportional to seat count. */
function lensSpill(root:T.Object3D,field:Field){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(field.fixtures,3))
  const height={value:0}
  const m=new T.ShaderMaterial({
    uniforms:{screenHeight:height},depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float screenHeight;
      varying float overhead;
      void main(){
        overhead=step(10.,position.y);
        vec3 point=position-vec3(0.,.036,0.);
        vec4 view=modelViewMatrix*vec4(point,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(screenHeight*projectionMatrix[1][1]*mix(.39,1.76,overhead)/max(.2,-view.z),1.,154.);
      }`,
    fragmentShader:`
      varying float overhead;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        float t=clamp(1.-length(uv),0.,1.);
        vec3 tint=mix(vec3(1.,.84,.67),vec3(.74,.86,1.),overhead);
        gl_FragColor=vec4(tint,.32*t*t*t*t+.059*t*t);
        #include <colorspace_fragment>
      }`})
  const lights=new T.Points(g,m),size=new T.Vector2()
  lights.name='instance-light.glare'
  lights.onBeforeRender=r=>{height.value=r.getRenderTarget()?.height??r.getDrawingBufferSize(size).y}
  root.add(lights)
  return lights
}

export function interiorFinish(root:T.Object3D,field:Field,noise:T.Texture,software:boolean){
  if(software)return
  const common={...field.uniforms,mineral:{value:noise},fixtureRow:{value:field.row}}
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return
    const region=o.parent?.name||'',key=o.material.name
    if(!['gym-led','gym-wall','gym-metal','gym-sign','gym-warm'].includes(key))return
    const place=region==='foyer'?0:region==='bowl'?1:region==='stands'?2:
      region.startsWith('instance-bench')?4:/^(instance-locker|instance-door|north-)/.test(region)?3:-1
    if(place<0)return
    const m=o.material=o.material.clone()
    if(key==='gym-sign'){m.emissiveIntensity=2.4;return}
    if(key==='gym-led'||key==='gym-warm'){m.emissiveIntensity=2.85;return}
    const trim=key==='gym-metal'
    m.customProgramCacheKey=()=>'hall-lining'
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,common,{section:{value:place},metalTrim:{value:+trim}})
      s.vertexShader='varying vec3 insidePoint;\n'+s.vertexShader.replace('#include <project_vertex>',`
        vec4 stageVertex=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          stageVertex=instanceMatrix*stageVertex;
        #endif
        insidePoint=(modelMatrix*stageVertex).xyz;
        #include <project_vertex>`)
      s.fragmentShader=finishes+s.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight=returnLight(outgoingLight,diffuseColor.rgb,normalize((vec4(normal,0.)*viewMatrix).xyz));
        #include <opaque_fragment>`)
    }
  })
  if(field.fixtures.length)return lensSpill(root,field)
}
