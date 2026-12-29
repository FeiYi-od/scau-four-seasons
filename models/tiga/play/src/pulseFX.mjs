// Local -Z follows each emitted pulse. Three reusable shells also cover the
// overlap of the right / left / right volley. No per-frame geometry creation.
import {moves} from './skillList.mjs'
const types=['flash','cutter','freeze','dart','cyclone','burst']
export function pulseFX(T,mesh){
 const right=new T.Vector3(),up=new T.Vector3(),back=new T.Vector3(),basis=new T.Matrix4()
 const shells=Array.from({length:3},()=>mesh(new T.PlaneGeometry(1,1,92,54),`
   uniform float mode,clock,reach,travel;
   varying vec2 st;
   void main(){
     st=uv;
     float a=uv.x*6.2831853,s=uv.y;
     float span=reach*travel;
     vec3 p;
     if(mode<.5){
       // A bow-shaped flash spreads through a seventy-degree sector.
       float u=(uv.x-.5)*1.228;
       float cone=span*(1.-.13*(2.*s-1.)*(2.*s-1.));
       p=vec3(sin(u)*cone,(s-.5)*.41*cone,-cos(u)*cone);
     }else if(mode<1.5){
       float r=(.28+.72*s)*(1.+.092*sin(a*12.+clock*68.));
       p=vec3(8.5*r*cos(a),.96*r*sin(a*2.+clock*18.),7.*r*sin(a)-span);
       p.y+=p.x*.22;
     }else{
       float start=0.,radius=1.;
       if(mode<2.5){
         radius=(1.45+2.65*s)+.32*sin(s*32.+clock*47.+a*9.);
       }else if(mode<3.5){
         start=max(0.,span-21.);
         radius=.28+1.75*pow(s,1.4)*sqrt(max(0.,1.-pow(s,16.)));
       }else if(mode<4.5){
         start=max(0.,span-33.);
         radius=3.75+3.1*s+1.15*cos(clock*29.+s*5.);
       }else{
         radius=(2.4+4.65*s)*(1.+.13*cos(a*3.+s*24.-clock*36.));
       }
       p=vec3(radius*cos(a),radius*sin(a),-mix(start,span,s));
     }
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,`
   varying vec2 st;
   uniform float mode,clock,gain;
   void main(){
     float a=st.x*6.2831853,s=st.y,alpha=0.,core=0.;
     vec3 tint=vec3(1.);
     if(mode<.5){
       float ripple=cos((s-.5)*38.+1.1*sin(a*7.-clock*38.));
       float edge=smoothstep(.0,.14,min(st.x,1.-st.x));
       core=exp(-160.*(s-.5)*(s-.5));
       tint=mix(vec3(1.,.36,.035),vec3(1.,.96,.51),.5+.5*ripple);
       alpha=(.18+.52*core+.16*ripple)*edge*sin(s*3.14159);
     }else if(mode<1.5){
       float blades=.5+.5*sin(a*12.+clock*68.+s*6.);
       core=exp(-100.*(s-.74)*(s-.74));
       tint=mix(vec3(.27,.04,.96),vec3(.05,.77,1.),blades);
       alpha=smoothstep(.0,.73,s)*(.76+.24*blades)+core;
     }else if(mode<2.5){
       float vein=sin(12.*a+5.*s+sin(24.*s-clock*24.)*2.);
       core=pow(abs(vein),16.);
       tint=mix(vec3(.017,.27,.66),vec3(.08,.91,1.),.5+.5*vein);
       alpha=(.32+.53*core)*smoothstep(.0,.07,s);
     }else if(mode<3.5){
       core=smoothstep(.68,.99,s);
       tint=mix(vec3(.19,.025,1.),vec3(.025,.61,1.),s);
       alpha=pow(s,.65);
     }else{
       bool vortex=mode<4.5;
       float thread=.5+.5*cos((vortex?2.:3.)*a+(vortex?24.:-29.)*s+clock*43.);
       core=pow(thread,16.);
       tint=vortex?mix(vec3(.34,.014,.92),vec3(.17,.9,.95),thread):
                   mix(vec3(.96,.07,.004),vec3(1.,.79,.065),thread);
       alpha=.11+.84*pow(thread,3.);
     }
     vec3 color=mix(tint,vec3(.92,.98,1.),.83*core);
     gl_FragColor=vec4(color,min(1.,alpha)*gain);
     #include <colorspace_fragment>
   }`,{mode:{value:0},reach:{value:0},travel:{value:0},clock:{value:0},gain:{value:0}},false,25))
 function hide(){for(const m of shells)m.visible=false}
 function draw(kind,t,shots,first){
   let i=0
   for(const shot of shots){
     if(!shot.main)continue
     const m=shells[i++],u=m.material.uniforms
     const flash=kind==='flash'
     const progress=(t-shot.at)/(flash?moves.flash.travel:shot.travel)
     const fade=flash?.24:kind==='freeze'?2.7:kind==='burst'?.65:.24
     if(progress<=0||progress>=1+fade)continue
     m.visible=true;m.position.copy(shot.from)
     back.copy(shot.ray).negate()
     right.set(back.z,0,-back.x)
     if(right.lengthSq()<.00001)right.set(1,0,0)
     right.normalize();up.crossVectors(back,right)
     m.quaternion.setFromRotationMatrix(basis.makeBasis(right,up,back))
     u.mode.value=types.indexOf(kind)
     u.clock.value=t;u.reach.value=flash?moves.flash.reach:shot.length
     u.travel.value=Math.min(progress,1)
     u.gain.value=(first?.71:1)*Math.min(1,(1+fade-progress)/fade)
   }
 }
 return {hide,draw}
}
