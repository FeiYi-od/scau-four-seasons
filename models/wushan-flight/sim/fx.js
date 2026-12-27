// SPDX-License-Identifier: MIT
// Local, non-interactive game effects. All distances are artistic scene units.
// Nothing in this module queries the terrain, the pointer or an external target.
import * as T from 'three'

const V=T.Vector3, TAU=2*Math.PI
const sat=x=>Math.min(1,Math.max(0,x))
const ease=(a,b,t)=>a+(b-a)*(1-Math.exp(-t))
const rand=()=>Math.random()*2-1

function shader(vertex,fragment,uniforms={},extra={}){
  const mat=new T.ShaderMaterial({
    uniforms,vertexShader:'#include <common>\n#include <logdepthbuf_pars_vertex>\n'+vertex,
    fragmentShader:'#include <logdepthbuf_pars_fragment>\n'+fragment,
    transparent:true,depthTest:true,depthWrite:false,toneMapped:false,
    side:T.DoubleSide,blending:T.NormalBlending,...extra
  })
  mat.forceSinglePass=true
  return mat
}
const clip=`
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  #include <logdepthbuf_vertex>
`
const shade=`
  #include <logdepthbuf_fragment>
`
const turbulence=`
float hash(vec2 p){
  vec3 s=fract(vec3(p.xyx)*vec3(.1231,.11369,.13787));
  s+=dot(s,s.yzx+19.19);
  return fract((s.x+s.y)*s.z);
}
float noise2(vec2 p){
  vec2 a=floor(p),b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(mix(hash(a),hash(a+vec2(1.,0.)),b.x),
             mix(hash(a+vec2(0.,1.)),hash(a+1.),b.x),b.y);
}`

// The thermal layer reads a small, fixed-size patch already rendered by Three.
// No second scene draw, CPU readback, screen capture, or postprocessing chain.
function exhaust(root,camera){
  const group=new T.Group()
  group.name='FX • turbine plume';group.position.set(-7.082,1.963,0);root.add(group)
  const u={clock:{value:0},power:{value:0},lengthen:{value:1}}
  const draw=(name,g,m,order)=>{
    const o=new T.Mesh(g,m)
    o.name=name;o.frustumCulled=false;o.renderOrder=order;group.add(o)
    return o
  }
  // Low-cost proxy for the heat shimmer only. The flame is volumetric.
  function sleeve(n,steps){
    const pos=[],uv=[],idx=[]
    for(let i=0;i<=steps;i++){
      for(let k=0;k<=n;k++){
        const a=k*TAU/n
        pos.push(-i/steps,Math.cos(a),Math.sin(a))
        uv.push(i/steps,k/n)
        if(i&&k){
          const b=i*(n+1)+k
          idx.push(b-n-2,b-n-1,b,b-n-2,b,b-1)
        }
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(idx)
    return g
  }
  // The GLB liner terminates at x=-7.082, radius .407, inside 18 petals.
  // Recess the hot grate to let the open metal rim occlude it at grazing angles.
  const throat=draw('FX • burner ring',new T.CircleGeometry(.402,72),shader(`
    varying vec2 v;
    void main(){
      v=uv*2.-1.;
      vec3 p=position;
      ${clip}
    }`,`
    varying vec2 v;
    uniform float clock,power;
    void main(){
      ${shade}
      float r=length(v),a=atan(v.y,v.x);
      float spokes=.87+.13*cos(18.*a+.33*sin(23.*r-clock*15.));
      float rings=exp(-680.*pow(abs(r-.728),2.))+.7*exp(-480.*pow(abs(r-.421),2.));
      float light=spokes*(1.-smoothstep(.74,1.,r))*(.68+.32*rings);
      vec3 col=mix(vec3(.94,.27,.09),vec3(1.,.96,.81),light);
      gl_FragColor=vec4(col,power*(.82+.17*light));
    }`,u),60)
  throat.rotation.y=-Math.PI*.5;throat.position.x=.094

  // Trace only the pixels inside a small volume attached to the engine.
  // Enter through the nearest face, stop at the first exit. Integrating the
  // gas instead of stacking transparent shells avoids circular seams from aft.
  const box=new T.BoxGeometry(1,2,2).translate(-.5,0,0)
  draw('FX • exhaust volume',box,shader(`
    uniform float lengthen;
    varying vec3 entry,ray;
    void main(){
      vec3 p=position*vec3(lengthen,.82,.82);
      entry=p;
      // Rig scale is uniform. Do the view-to-local transform camera relative
      // so long flights don't cause the flame to jitter against the fuselage.
      ray=(vec4((modelViewMatrix*vec4(p,1.)).xyz,0.)*modelViewMatrix).xyz;
      ${clip}
    }`,`
    uniform float power,clock,lengthen;
    varying vec3 entry,ray;
    ${turbulence}
    void main(){
      ${shade}
      vec3 dir=normalize(ray);
      vec3 edge=mix(vec3(-lengthen,-.82,-.82),vec3(0.,.82,.82),step(vec3(0.),dir));
      vec3 span=abs(entry-edge)/max(abs(dir),vec3(.00001));
      float len=min(min(span.x,span.y),span.z);
      if(len<.0001)discard;
      const int samples=20;
      float stepLen=len/float(samples);
      vec3 gas=vec3(0.);
      float depth=0.;
      // Sub-pixel phase offsets break up visible sample bands in axial views.
      float jitter=.5+.41*(hash(floor(gl_FragCoord.xy))-.5);
      float pulse=.983+.011*sin(clock*41.)+.006*cos(clock*17.);
      for(int i=0;i<samples;i++){
        vec3 p=entry+stepLen*dir*(float(i)+jitter);
        float x=clamp(-p.x/lengthen,0.,1.);
        float t=x*16.-clock*11.;
        vec2 q=p.yz;
        float noise=noise2(vec2(t+q.y*2.,q.x*7.+clock*.27))-.5;
        float fine=noise2(vec2(q.y*13.-clock*.42,t*1.9+q.x*7.))-.5;
        float eddy=(noise+.55*fine)*x;
        q+=x*x*vec2(.049*sin(11.*x-clock*12.),.042*cos(16.*x-clock*9.));
        float radius=length(q);
        float phase=4.06*x+.6*x*x+.06*eddy+.012*sin(clock*17.-x*6.);
        float diamond=abs(fract(phase+.5)*2.-1.);
        float waist=1.-diamond;
        // Undisturbed at the lip. Downstream the shock cells shorten and
        // their boundaries break up, while diffuse gases broaden and cool.
        float shell=.399*(1.-.27*x+.124*diamond+.48*eddy);
        float r=radius/max(.13,shell);
        float tip=1.-smoothstep(.47,1.,x+.23*eddy);
        float strands=noise2(vec2(17.*r+t*.17,t*.33+q.y*13.))-.5;
        float sheath=exp(-2.95*r*r)*(1.03+.6*noise+.28*fine+.39*strands);
        float wall=.155+.57*waist+.14*eddy;
        float fold=exp(-98.*(r-wall)*(r-wall))*(1.-x);
        float cell=1.-smoothstep(.0,.20+wall,r);
        float knots=exp(-10.*diamond*diamond);
        float edgeGlow=exp(-27.*(r-.87)*(r-.87))*(1.-x);
        float skirt=exp(-1.64*r*r);
        float heat=tip*(sheath+cell*(.47+knots)+.65*fold+.27*edgeGlow+.115*skirt);
        float orange=clamp(.84*exp(-x*7.)+.44*smoothstep(.46,.88,x)+.11*noise,0.,1.);
        vec3 color=mix(vec3(.51,.48,1.),vec3(1.,.48,.205),orange);
        color=mix(color,vec3(.94,.51,.39),smoothstep(.3,1.,r)*.66);
        vec3 peak=mix(vec3(.85,.91,1.),vec3(1.,.91,.68),exp(-x*3.4));
        color=mix(color,peak,clamp(.34*sheath+.59*cell+.32*knots+.5*fold-.12*x,0.,1.));
        float density=heat*stepLen*power*2.07;
        gas+=color*density;
        depth+=density;
      }
      // Preserve distinct cells in side views, limit saturation in chase view.
      vec3 col=gas/max(.0001,depth);
      float rear=smoothstep(.85,1.,abs(dir.x));
      col+=vec3(.27,.218,.076)*rear*smoothstep(.66,3.4,depth);
      float alpha=1.-exp(-depth*pulse);
      gl_FragColor=vec4(col,alpha);
    }`,u,{side:T.FrontSide}),62)

  // A small camera-facing scattering halo softens the transition from the hot
  // bore to the shaded petals without changing the aircraft's materials.
  const glow=draw('FX • nozzle bloom',new T.PlaneGeometry(1.98,1.98),shader(`
    varying vec2 v;varying float aft;
    void main(){
      v=uv*2.-1.;
      vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);
      aft=dot(normalize(modelViewMatrix[0].xyz),normalize(c.xyz));
      gl_Position=projectionMatrix*(c+vec4(position.xy,0.,0.));
      #include <logdepthbuf_vertex>
    }`,`
    varying vec2 v;varying float aft;
    uniform float power;
    void main(){
      ${shade}
      float r2=dot(v,v);
      float a=exp(-4.3*r2)*(1.-smoothstep(.57,1.,r2));
      gl_FragColor=vec4(vec3(1.,.48,.25),.34*power*a*smoothstep(-.25,.87,aft));
    }`,u,{blending:T.AdditiveBlending}),63)
  glow.position.x=-.21

  const dim=320,rect=new T.Vector2(),resolution=new T.Vector2(),ndc=new V()
  const grab=new T.FramebufferTexture(dim,dim)
  grab.magFilter=grab.minFilter=T.LinearFilter
  const uniforms={...u,region:{value:rect},screen:{value:grab},strength:{value:0}}
  const heat=draw('FX • local refraction',sleeve(16,12),shader(`
    uniform float lengthen;
    varying float axial,face;
    void main(){
      axial=uv.x;
      vec3 p=vec3(position.x*lengthen*1.76,position.yz*(.425+.62*uv.x));
      face=abs(dot(normalize(normalMatrix*vec3(0.,position.yz)),
        normalize((modelViewMatrix*vec4(p,1.)).xyz)));
      ${clip}
    }`,`
    varying float axial,face;
    uniform float clock,power,strength;
    uniform vec2 region;
    uniform sampler2D screen;
    ${turbulence}
    void main(){
      ${shade}
      vec2 uv=(gl_FragCoord.xy-region)/320.;
      vec2 border=min(uv,1.-uv);
      float cut=smoothstep(.005,.078,min(border.x,border.y))*strength;
      if(cut<.001)discard;
      vec2 w=gl_FragCoord.xy*.048+vec2(clock*.96,clock*-3.5);
      vec2 d=vec2(noise2(w),noise2(w.yx*1.23+13.))-.5;
      d+=.47*(vec2(noise2(w*2.7),noise2(w.yx*3.1))-.5);
      float a=power*cut*smoothstep(.025,.23,axial)*(1.-smoothstep(.55,1.,axial))
             *smoothstep(.01,.51,face);
      vec3 sampleColor=texture2D(screen,uv+d*(.022*a)).rgb;
      gl_FragColor=vec4(sampleColor,.78*a);
    }`,uniforms,{side:T.FrontSide}),59)
  const focus=new V()
  heat.onBeforeRender=(renderer,scene,cam)=>{
    uniforms.strength.value=0
    if(cam!==camera||!renderer.isWebGLRenderer||renderer.getRenderTarget()!==null)return
    renderer.getDrawingBufferSize(resolution)
    if(Math.min(resolution.x,resolution.y)<dim)return
    focus.set(-u.lengthen.value*.76,0,0).applyMatrix4(group.matrixWorld)
    ndc.copy(focus).project(cam)
    if(ndc.z< -1||ndc.z>1||Math.abs(ndc.x)>1.26||Math.abs(ndc.y)>1.26)return
    rect.set(Math.round(.5*(ndc.x+1)*resolution.x-dim/2),
             Math.round(.5*(ndc.y+1)*resolution.y-dim/2))
    rect.x=Math.max(0,Math.min(resolution.x-dim,rect.x))
    rect.y=Math.max(0,Math.min(resolution.y-dim,rect.y))
    renderer.copyFramebufferToTexture(grab,rect)
    uniforms.strength.value=1
  }
  let burn=0
  return (dt,time,enabled,throttle,inside,reset)=>{
    burn=reset?0:ease(burn,enabled?1:0,(enabled?15:8)*dt)
    group.visible=burn>.012&&!inside
    if(!group.visible)return
    u.clock.value=time
    u.power.value=burn
    u.lengthen.value=burn*(3.89+1.57*throttle+.061*Math.cos(22*time)+.037*Math.sin(48*time))
    heat.visible=burn>.38
  }
}

// Small intermittent light and pale smoke over the F-16's left strake.
// A small world-space pool keeps the old streaks behind as the aircraft banks.
function cannonEffect(scene,camera){
  const slots=44,capacity=slots*3+4
  const g=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(capacity*12),3).setUsage(T.DynamicDrawUsage)
  const data=new T.BufferAttribute(new Float32Array(capacity*16),4).setUsage(T.DynamicDrawUsage)
  const indices=[]
  for(let i=0;i<capacity;i++){
    const k=i*4;indices.push(k,k+1,k+2,k,k+2,k+3)
  }
  g.setIndex(indices);g.setAttribute('position',pos);g.setAttribute('fx',data)
  const obj=new T.Mesh(g,shader(`
    attribute vec4 fx;varying vec4 v;
    void main(){
      v=fx;vec3 p=position;
      ${clip}
    }`,`
    varying vec4 v;
    uniform float timer;
    ${turbulence}
    void main(){
      ${shade}
      float x=v.x,y=abs(v.y),a=v.z,mode=v.w;
      vec3 col;
      if(mode<.5){
        // Taper both ends of the visual streak. A hot white point leads a
        // longer copper trail and a transparent edge, even from the cockpit.
        float head=smoothstep(.0,.87,x)*(1.-smoothstep(.92,1.,x));
        float center=exp(-28.*y*y);
        float bright=head*center;
        col=mix(vec3(1.,.29,.048),vec3(1.,1.,.91),smoothstep(.04,.64,bright));
        a*=(.39*exp(-4.*y*y)+.87*center)*sqrt(head);
      }else if(mode>=3.&&mode<4.){
        // The blast follows the port's axis. Keep the flare rooted while
        // rolling the turbulent front forwards between successive pulses.
        float seed=mode-3.;
        float grain=noise2(vec2(x*7.-timer*20.,v.y*2.2+seed*33.));
        float fine=noise2(vec2(x*13.-timer*33.,v.y*8.+seed*14.));
        float wave=.20+.34*sin(3.14159*pow(x,.78));
        float shape=y/max(.06,wave*(.64+.59*grain+.32*fine));
        float light=exp(-2.7*shape*shape);
        float edge=1.-smoothstep(.35,.95,x+.27*(grain-.5)+.19*(fine-.5));
        float heat=light*edge*(.67+.42*fine+.31*grain);
        col=mix(vec3(1.,.385,.06),vec3(1.,.97,.79),smoothstep(.0,.79,heat));
        a*=smoothstep(.0,.05,x)*smoothstep(.0,.51,heat);
      }else{
        vec2 uv=vec2(x*2.-1.,v.y);
        float r=length(uv);
        if(r>1.)discard;
        if(mode<1.5){
          float phi=atan(uv.y,uv.x)+7.*(mode-1.);
          float lobes=pow(abs(cos(phi*3.+.36+.29*sin(phi*5.))),8.)*(.71+.27*sin(phi*7.));
          float flame=(1.-r)*(1.6*exp(-r*4.3)+.41*lobes);
          a*=smoothstep(.0,.61,flame);
          col=mix(vec3(1.,.42,.05),vec3(1.,1.,.84),smoothstep(.0,.89,flame));
        }else if(mode<3.){
          col=vec3(1.,.63,.24);a*=exp(-4.6*r*r)*(1.-r);
        }else{
          vec2 p=uv*1.69+vec2(mode*29.41,mode*15.93-.75*timer);
          float w=noise2(p)*.54+noise2(p*2.2+timer*.36)*.28
              +noise2(p*5.6)*.13+noise2(p*10.3)*.05;
          float opacity=1.-smoothstep(.09,1.,r+.62*(.5-w));
          col=mix(vec3(.395,.42,.46),vec3(.949,.953,.951),w);
          a*=opacity*(.47+.71*w);
        }
      }
      gl_FragColor=vec4(col,a);
    }`,{timer:{value:0}}))
  obj.name='FX • F16 port smoke';obj.renderOrder=71;obj.frustumCulled=false
  obj.visible=false;scene.add(obj)
  let count=0,cursor=0
  const particles=Array.from({length:slots},()=>({a:new V(),d:new V(),age:2,life:0,tag:-1,seed:0,rate:0}))
  const axis=new V(),up=new V(),across=new V(),cam=new V(),right=new V(),vertical=new V()
  const head=new V(),tail=new V(),width=new V(),delta=new V(),offset=new V()
  const q=new T.Quaternion()
  // A single stream for visual feedback, never connected to hit testing.
  function quad(start,end,half,a,mode){
    const k=count*4
    pos.setXYZ(k,start.x-half.x,start.y-half.y,start.z-half.z)
    pos.setXYZ(k+1,end.x-half.x,end.y-half.y,end.z-half.z)
    pos.setXYZ(k+2,end.x+half.x,end.y+half.y,end.z+half.z)
    pos.setXYZ(k+3,start.x+half.x,start.y+half.y,start.z+half.z)
    data.setXYZW(k,0,-1,a,mode);data.setXYZW(k+1,1,-1,a,mode)
    data.setXYZW(k+2,1,1,a,mode);data.setXYZW(k+3,0,1,a,mode)
    count++
  }
  function glare(c,r,a,mode){
    tail.copy(c).addScaledVector(right,-r)
    offset.copy(c).addScaledVector(right,r)
    width.copy(vertical).multiplyScalar(r)
    quad(tail,offset,width,a,mode)
  }
  function clear(){
    for(const p of particles)p.life=0
    nextPuff=nextFlash=clock=0
    tracerAt=99;wasHeld=false;obj.visible=false
  }
  // Positions belong to this model's local +X forward, +Y up, +Z right frame.
  // Smoke advects locally across the port shoulder. Streaks detach in world
  // space. There are no physical projectiles, collision queries or sight data.
  // Match the lip center in F16_PortFairing, clear of its slanted bevel.
  const mount=new V(1.675,2.322,-.809),origin=new V()
  let nextPuff=0,nextFlash=0,clock=0,tracerAt=99,wasHeld=false
  function frame(dt,rig,s){
    if(!s.trigger&&!obj.visible&&!wasHeld)return
    const model=rig.children?.[0]||rig
    const speed=Math.max(0,s.speed||0)
    camera.getWorldQuaternion(q)
    right.set(1,0,0).applyQuaternion(q);vertical.set(0,1,0).applyQuaternion(q)
    camera.getWorldPosition(cam)
    model.getWorldQuaternion(q)
    axis.set(1,0,0).applyQuaternion(q);up.set(0,1,0).applyQuaternion(q)
    across.set(0,0,1).applyQuaternion(q)
    origin.copy(mount).applyMatrix4(model.matrixWorld)
    function particle(type,life){
      const p=particles[cursor++%slots]
      p.age=0;p.life=life;p.tag=type;p.seed=Math.random()
      p.a.copy(origin);p.d.copy(axis);p.rate=speed
      return p
    }
    if(!s.paused){
      for(const p of particles)p.age+=dt
      clock+=dt
      const justPressed=s.trigger&&!wasHeld
      if(justPressed){
        nextPuff=0;nextFlash=0
        tracerAt=.012+Math.random()*.017
      }
      wasHeld=!!s.trigger
      if(wasHeld){
        // Retain fractional spawn time on slow frames. Otherwise the separate
        // puffs leave gaps at high speed or bunch up at the muzzle on stalls.
        if(!justPressed){nextPuff-=dt;nextFlash-=dt}
        tracerAt-=dt
        while(nextPuff<=0){
          particle(3,.39+.129*Math.random()).age=-nextPuff
          nextPuff+=.015+Math.random()*.008
        }
        if(nextFlash<=0){
          particle(1,.055+Math.random()*.017)
          nextFlash=Math.max(.056,nextFlash+.073+.037*Math.random())
        }
        if(tracerAt<=0){
          const p=particle(0,.292+.038*Math.random())
          p.d.addScaledVector(up,.0025*rand()).addScaledVector(across,.003*rand())
          tracerAt+=.096+.047*Math.random()
        }
      }
    }
    obj.material.uniforms.timer.value=clock
    count=0
    // Smoke is soft, dappled and grey, with a little more lift as it fades.
    for(const p of particles){
      if(p.tag!==3||p.age>=p.life)continue
      const frac=p.age/p.life,t=p.age
      const shift=p.seed-.5
      const flow=sat(p.rate/210),arclen=t*(3.75+17.1*flow)
      head.copy(origin).addScaledVector(axis,.208-arclen)
        .addScaledVector(up,.076+(1.38+shift*.97-.76*flow)*t+.22*frac*frac)
        .addScaledVector(across,-.063-t*(1.56+shift*.96))
      const size=.268+Math.sqrt(frac)*(.65+.27*p.seed)+frac*.51
      const alpha=(s.inside?.12:.31+.21*flow)*Math.pow(1-frac,1.39)
      glare(head,size,alpha,4+p.seed)
    }
    for(const p of particles){
      if(!p.life||p.age>=p.life||p.tag===3)continue
      const t=p.age,fade=1-t/p.life
      if(p.tag===1){
        const intensity=Math.min(1,fade*1.62)
        head.copy(origin).addScaledVector(axis,.132).addScaledVector(up,.022)
          .addScaledVector(across,-.021)
        glare(head,.616+p.seed*.203,.52*fade,2)
        glare(head,.248+p.seed*.158,.94*intensity,1+.46*p.seed)
        tail.copy(origin).addScaledVector(axis,-.021)
        head.copy(origin).addScaledVector(axis,(.73+.43*p.seed)*(.76+.24*fade))
        width.crossVectors(axis,delta.subVectors(head,cam))
        if(width.lengthSq()<1e-6)width.copy(right)
        width.normalize().multiplyScalar(.236+.066*p.seed)
        quad(tail,head,width,.98*intensity,3+.98*p.seed)
        continue
      }
      const visualOffset=p.rate*t
      const reach=t*253
      head.copy(p.a).addScaledVector(p.d,visualOffset+reach+3.65)
      // Start beyond the luminous gas so the streak can't draw through it.
      tail.copy(p.a).addScaledVector(p.d,visualOffset+Math.max(.96,reach-.95))
      delta.subVectors(head,cam)
      width.crossVectors(p.d,delta)
      if(width.lengthSq()<1e-6)width.copy(right)
      width.normalize().multiplyScalar(Math.max(s.inside?.021:.026,delta.length()*(s.inside?.0048:.0041)))
      const opacity=.99*sat(fade*2.6)
      quad(tail,head,width,opacity,.0)
      glare(head,Math.max(.076,delta.length()*.0056),opacity*.86,2)
    }
    obj.visible=count>0
    if(obj.visible){
      pos.needsUpdate=data.needsUpdate=true
      g.setDrawRange(0,count*6)
    }
  }
  return {clear,frame}
}

// Locally generated effects, with no downloads or music. The audio engine is
// created only by a user's sound-button gesture. Short buffers are precomputed
// so there is no JS work at the audio sample rate during flight.
function soundscape(embedded){
  let ctx,output,filter,bus,limiter,loops,buffers
  let wanted=false,allowed=false,active=false,muting=0,lastMix=-12
  let landing=false,brake=false,gear=0,gearDir=0,lastKind=null,internal=false,boost=false
  let landingAt=-2,gearAt=-2,initial=true,crashed=false
  const clips=new Set()
  const set=(p,value,t=.065)=>p.setTargetAtTime(value,ctx.currentTime,t)
  function buffer(duration,render,channels=1){
    const sr=24000
    const clip=ctx.createBuffer(channels,Math.ceil(sr*duration),sr)
    for(let c=0;c<channels;c++){
      const data=clip.getChannelData(c)
      render(data,sr,c)
    }
    return clip
  }
  function air(duration,channels){
    // Two decorrelated channels, moderated bass, a soft low-end cutoff.
    return buffer(duration,(out,sr)=>{
      let slow=0,rough=0,pink=0
      for(let j=0;j<out.length;j++){
        const n=rand()
        slow+=.012*(n-slow)
        rough+=.132*(n-rough)
        pink+=.45*(n-pink)
        out[j]=.63*(rough-slow)+.27*pink+.1*n
      }
    },channels)
  }
  function rotor(heavy){
    // Blade-passage pressure with a small asymmetric rebound, and noise whose
    // width and level follow each pressure pulse. Both curves join at the seam.
    const beats=heavy?28:50,len=2.5
    return buffer(len,(out,sr)=>{
      let deep=0,mid=0
      for(let j=0;j<out.length;j++){
        const t=j/sr,n=rand()
        deep+=.035*(n-deep);mid+=.172*(n-mid)
        const beat=beats*t/len+.027*Math.sin(TAU*t/len*3)
        const frac=beat-Math.floor(beat)
        const weight=heavy?(.84+.16*Math.cos(Math.PI*Math.floor(beat))):(.90+.10*Math.cos(TAU*Math.floor(beat)/5))
        const p=frac-.24
        const knock=Math.exp(-p*p*(heavy?116:62))
        const rebound=Math.exp(-(p-.31)*(p-.31)*160.)
        const thump=Math.sin(p*TAU*(heavy?5.35:3.32))*knock
        const turbulence=(deep*1.7+mid*.7+n*.058)*(.28+knock+rebound*.58)
        out[j]=Math.tanh(weight*(.78*thump+turbulence+.19*rebound*Math.sin(frac*TAU*7)))
      }
    })
  }
  function transient(id){
    const duration={burst:.51,latch:.242,land:.58,skid:.48,ignition:.68}[id]
    return buffer(duration,(out,sr)=>{
      let deep=0,broad=0,high=0,phase=0,chorus=0
      for(let j=0;j<out.length;j++){
        const t=j/sr,n=rand()
        deep+=.032*(n-deep);broad+=.173*(n-broad);high+=.464*(n-high)
        let sample=0
        if(id==='burst'){
          // A damped, textured buzz. This is a mixed impulse envelope,
          // independent of display cadence and not a model of a weapon.
          const spin=1-Math.exp(-t*69)
          phase+=(.0032+.00025*Math.sin(47*t)+n*.00022)*spin
          const cycle=phase-Math.floor(phase)
          const push=Math.exp(-cycle*5.3)
          chorus+=TAU/sr*(93+28*push+5.5*deep)
          const bed=(1.76*deep+.73*broad+.11*n)*(.5+push)
          const crack=(1.69*(high-deep)+.66*n)*push
          const decay=Math.exp(-Math.max(0,t-.34)*24.)
          const body=.378*Math.sin(chorus)*(.26+push)+.12*Math.sin(phase*TAU)
          sample=(bed+crack+body)*spin*decay
            +(.92*n+.73*broad)*Math.exp(-t*106)
            +(.77*deep+.26*broad)*Math.exp(-Math.abs(t-.378)*20)
        }else if(id==='latch'){
          sample=(.64*broad+.34*n)*(Math.exp(-t*91)+.87*Math.exp(-Math.abs(t-.067)*144))
            +.48*Math.sin(t*TAU*132)*Math.exp(-t*19)
            +.12*Math.sin(t*TAU*876)*Math.exp(-t*34)
        }else if(id==='land'){
          phase+=TAU/sr*(43+56*Math.exp(-t*25))
          sample=(.7*Math.sin(phase)+deep*2.29)*Math.exp(-t*10)
            +(.37*high+1.15*broad)*(Math.exp(-t*31)+.57*Math.exp(-Math.abs(t-.118)*31))
        }else if(id==='skid'){
          phase+=TAU/sr*(524+582*Math.exp(-t*3.9)+65*broad)
          chorus+=TAU/sr*(1132+128*Math.sin(t*24))
          sample=(.45*high+.12*Math.sin(phase)+.085*Math.sin(chorus))
            *Math.exp(-t*6.5)*Math.min(1,t*56)
        }else{
          sample=(deep*2.6+broad*.67+.092*high)*Math.min(1,t*23)*Math.exp(-5*t)
        }
        out[j]=Math.tanh(sample)*Math.min(1,j/9,(out.length-j-1)/60)
      }
    })
  }
  // Separate dry and wet one-shots. Bass is coherent in both channels, while
  // the rattles or aerated spray have a wider, decorrelated stereo tail.
  function impact(wet){
    return buffer(wet?1.9:1.58,(out,sr,ch)=>{
      let bass=0,mid=0,bright=0,phase=0,bubble=0
      for(let j=0;j<out.length;j++){
        const t=j/sr,n=rand()
        bass+=.022*(n-bass);mid+=.106*(n-mid);bright+=.37*(n-bright)
        phase+=TAU/sr*(wet?38+58*Math.exp(-t*18):43+89*Math.exp(-t*27))
        const knock=.72*Math.sin(phase)*Math.exp(-t*(wet?9:6))
        const rumble=5.8*bass*Math.exp(-t*(wet?3.5:3.9))
        let sample=knock+rumble
        if(wet){
          const surge=(1-Math.exp(-t*26))*Math.exp(-t*3.2)
          const spray=(1-Math.exp(-t*7))*Math.exp(-t*2.9)
          bubble+=TAU/sr*(174+115*Math.sin(31*t+ch)+36*mid)
          sample+=(2.1*mid+.48*bright+.14*Math.sin(bubble))*surge
            +(.42*n+.56*bright)*spray*(.9+.19*Math.sin(17*t+ch))
            +(.86*mid+.35*bright)*Math.exp(-t*24)
        }else{
          const fracture=Math.exp(-t*37)+.74*Math.exp(-Math.abs(t-.088)*49)
            +.46*Math.exp(-Math.abs(t-.252-ch*.015)*32)
          const shell=(.35*Math.sin(TAU*132*t)+.22*Math.sin(TAU*307.7*t))*Math.exp(-t*8)
          const rattle=(.13*Math.sin(TAU*(797+ch*2)*t)+.06*Math.sin(TAU*2057.4*t))
          sample+=shell+(1.53*mid+.73*bright+.51*n)*fracture
            +rattle*(fracture+Math.exp(-t*4.8))+.61*mid*Math.exp(-t*3.6)
        }
        out[j]=Math.tanh(sample)*Math.min(1,j/16,(out.length-1-j)/480)
      }
    },2)
  }
  function layer(source,type,frequency,Q){
    const band=ctx.createBiquadFilter()
    band.type=type;band.frequency.value=frequency;band.Q.value=Q
    const amp=ctx.createGain();amp.gain.value=0
    source.connect(band);band.connect(amp);amp.connect(filter)
    if(source.buffer){
      source.loop=true;source.start(0,Math.random()*source.buffer.duration)
    }else source.start()
    return (v,rate,f,t=.112)=>{
      set(amp.gain,v,t)
      if(rate!=null)set(source.playbackRate||source.frequency,rate,t*1.33)
      if(f!=null)set(band.frequency,f,t)
    }
  }
  function setup(){
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
    if(!Audio)return false
    ctx=new Audio({latencyHint:'interactive'})
    output=ctx.createGain();output.gain.value=0
    limiter=ctx.createDynamicsCompressor()
    limiter.threshold.value=-15;limiter.ratio.value=4.5;limiter.knee.value=11
    limiter.attack.value=.004;limiter.release.value=.19
    filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=9500;filter.Q.value=.32
    bus=ctx.createGain();bus.gain.value=1
    filter.connect(bus);bus.connect(limiter);limiter.connect(output);output.connect(ctx.destination)
    const noise=air(3.31,2),mono=air(2.69,1)
    const from=(b)=>{const p=ctx.createBufferSource();p.buffer=b;return p}
    const tone=()=>{const p=ctx.createOscillator();p.type='sine';return p}
    loops={
      air:layer(from(noise),'bandpass',1050,.72),
      gust:layer(from(noise),'lowpass',325,.37),
      rumble:layer(from(noise),'lowpass',190,.55),
      jet:layer(from(noise),'lowpass',1220,.57),
      hiss:layer(from(mono),'bandpass',2490,1.32),
      intake:layer(from(mono),'bandpass',775,4.1),
      turbine:layer(tone(),'lowpass',4600,.22),
      shaft:layer(tone(),'lowpass',2200,.37),
      u:layer(from(rotor(true)),'lowpass',1250,.34),
      z:layer(from(rotor(false)),'lowpass',1450,.33),
      servo:layer(from(mono),'bandpass',519,3),
      roll:layer(from(mono),'lowpass',261,.87),
      scrub:layer(from(noise),'bandpass',1100,.95)
    }
    buffers={}
    for(const key of ['latch','land','skid','ignition'])buffers[key]=transient(key)
    buffers.crash=impact(false);buffers.splash=impact(true)
    return true
  }
  function once(which,level,rate=1,route=filter){
    if(!active||!wanted||!ctx||ctx.state!=='running'||clips.size>=16)return
    const source=ctx.createBufferSource(),g=ctx.createGain()
    source.buffer=buffers[which];source.playbackRate.value=rate
    g.gain.value=level
    source.connect(g)
    g.connect(route)
    source.onended=()=>{clips.delete(source);source.disconnect();g.disconnect()}
    clips.add(source);source.start()
  }
  // A short licensed clip can be embedded before unpacking the aircraft.
  // Make a local copy at startup so deleting the app's asset table is safe.
  let recorded=null,fallback=null,voice=null
  // Keep the transient on first press. Blend two steady portions so the
  // internal loop joins continuously even when the render thread stalls.
  function sustain(b,from,to,cross){
    const sr=b.sampleRate,first=Math.round(from*sr),last=Math.round(to*sr)
    const n=Math.min(first,Math.floor((last-first)*.4),Math.round(cross*sr))
    for(let c=0;c<b.numberOfChannels;c++){
      const x=b.getChannelData(c)
      for(let i=0;i<n;i++){
        const angle=Math.PI*.5*i/n
        x[last-n+i]=x[last-n+i]*Math.cos(angle)+x[first-n+i]*Math.sin(angle)
      }
    }
    return {b,start:first/sr,end:last/sr}
  }
  function prepareBurst(){
    if(!fallback)fallback=sustain(transient('burst'),.14,.339,.044)
    if(!embedded)return
    const encoded=embedded;embedded=null
    try{
      const raw=encoded.includes(',')?encoded.slice(encoded.indexOf(',')+1):encoded
      const data=Uint8Array.fromBase64?Uint8Array.fromBase64(raw):Uint8Array.from(atob(raw),ch=>ch.charCodeAt(0))
      ctx.decodeAudioData(data.buffer).then(b=>{
        if(b.duration>.13)recorded=sustain(b,b.duration*.29,b.duration*.902,.056)
      }).catch(()=>{})
    }catch{/* The locally synthesized burst is always available. */}
  }
  function releaseBurst(){
    if(!voice)return
    const {src,amp}=voice,t=ctx.currentTime
    voice=null
    amp.gain.cancelScheduledValues(t)
    amp.gain.setTargetAtTime(0,t,.016)
    src.stop(t+.095)
  }
  function burst(pressed,cabin){
    if(!pressed){releaseBurst();return}
    if(!voice&&ctx.state==='running'){
      const src=ctx.createBufferSource(),amp=ctx.createGain()
      const pan=ctx.createStereoPanner?.()
      const sample=recorded||fallback
      src.buffer=sample.b;src.loop=true;src.loopStart=sample.start;src.loopEnd=sample.end
      src.playbackRate.value=1+.011*rand()
      src.connect(amp);amp.gain.value=0
      if(pan){pan.pan.value=cabin?-.28:-.15;amp.connect(pan);pan.connect(filter)}
      else amp.connect(filter)
      src.onended=()=>{src.disconnect();amp.disconnect();pan?.disconnect()}
      src.start()
      voice={src,amp,pan,cabin:null,level:recorded?.94:.764}
    }
    if(voice&&voice.cabin!==cabin){
      if(voice.pan)set(voice.pan.pan,cabin?-.28:-.15,.072)
      set(voice.amp.gain,voice.level*(cabin?.91:1),voice.cabin===null?.003:.053)
      voice.cabin=cabin
    }
  }
  function gate(open){
    if(!ctx||active===open)return
    active=open;initial=true;lastMix=-12
    output.gain.cancelScheduledValues(ctx.currentTime)
    set(output.gain,open?.67:0,open?.048:.013)
    if(!open){
      releaseBurst()
      for(const c of clips){try{c.stop(ctx.currentTime+.047)}catch{}}
    }
  }
  function enable(on){
    wanted=!!on
    clearTimeout(muting)
    try{
      if(wanted){
        if(!ctx&&!setup()){wanted=false;return false}
        if(ctx.state!=='running')ctx.resume().catch(()=>{})
        gate(allowed&&!globalThis.document?.hidden)
      }else if(ctx){
        gate(false)
        muting=setTimeout(()=>{if(!wanted&&ctx?.state==='running')ctx.suspend().catch(()=>{})},100)
      }
    }catch{wanted=false;gate(false)}
    return wanted
  }
  function update(kind,s,reset){
    const hit=!!s.crashed&&!crashed
    crashed=!!s.crashed
    allowed=!!(s.flight||crashed)&&!s.paused
    gate(wanted&&allowed&&!globalThis.document?.hidden)
    if(!active)return
    const t=ctx.currentTime,swap=reset||lastKind!==kind
    if(crashed){
      if(hit||initial){
        initial=false
        releaseBurst()
        set(bus.gain,0,.012)
        if(hit){
          for(const c of clips){try{c.stop(t+.018)}catch{}}
          const force=sat(Math.sqrt(Math.max(0,s.impactSpeed??s.speed??0)/170))
          // Bypass the fading engine bus, keep the master limiter and mute.
          once(s.crashWater?'splash':'crash',.59+.65*force,1.075-.18*force,limiter)
        }
      }
      return
    }
    const jet=kind==='f',huey=kind==='u',flyingGear=sat(s.gear??1),ground=!!s.grounded
    const v=Math.max(0,s.speed||0),power=sat(s.throttle??.44),braking=ground&&!!s.braking
    const heated=jet&&!!s.afterburner
    if(initial||swap){
      initial=false;gearDir=0;gear=flyingGear;landing=ground;boost=heated;brake=braking
      lastKind=kind;lastMix=-12;gearAt=-2
      releaseBurst()
      if(jet)prepareBurst()
      if(swap)for(const c of clips){try{c.stop(t+.012)}catch{}}
    }
    const cabin=!!s.inside
    if(jet){
      burst(!!s.trigger,cabin)
      const dir=Math.sign(flyingGear-gear)
      if(dir!==0&&Math.abs(flyingGear-gear)>.00001){
        if(dir!==gearDir)once('latch',.38,dir>0?.89:1.13)
        gearDir=dir;gearAt=t
      }
      if(gearDir!==0&&((gearDir===1&&flyingGear>=.999)||(gearDir===-1&&flyingGear<=.001)||t-gearAt>.293)){
        once('latch',.68,gearDir>0?.79:.98);gearDir=0
      }
      gear=flyingGear
      if(!boost&&heated)once('ignition',.87)
      boost=heated
    }
    if(ground&&!landing&&t-landingAt>.59){
      once('land',huey?.534:.704,huey?.81:1)
      if(!huey&&v>4)once('skid',.32+sat(v/59)*.23,.704+sat(v/90)*.52)
      landingAt=t
    }
    if(!brake&&braking&&v>8&&!huey&&t-landingAt>.25)once('skid',.294,.79+rand()*.055)
    landing=ground;brake=braking
    if(t-lastMix<.039&&internal===cabin)return
    lastMix=t;internal=cabin
    const velocity=sat(v/(jet?185:65)),rotation=.874+.156*power+.035*velocity
    const wind=Math.pow(velocity,1.29),underway=sat(v/(jet?58:27))
    const surface=ground?Math.sqrt(underway):0
    const outside=cabin?.643:1,load=.38+.62*power
    const boostAmt=heated?1:0
    const rush=wind*(1+.053*Math.sin(t*2.1)+.04*Math.sin(t*3.77))
    set(filter.frequency,cabin?(jet?2450:1990):9280,.105)
    set(bus.gain,cabin?.78:1,.097)
    loops.air((.052+.37*rush)*outside,.78+velocity*.38,602+1290*velocity)
    loops.gust((.012+.418*rush)*(1-.16*sat((s.altitude||0)/900)),.94+.17*velocity,118+263*velocity)
    loops.rumble((jet?.66:.265)*load+.36*boostAmt,.68+.3*power,91+165*power+71*boostAmt)
    loops.jet(jet?.124+.365*power+.28*boostAmt:.122*load,.74+.38*power,450+1040*power+1380*boostAmt)
    loops.hiss((jet?.16:.073)*load+.094*boostAmt,.694+.359*power,1810+2110*power)
    loops.intake((jet?.19:.084)*load,.806+.259*power,(jet?348:496)+(jet?703:408)*power)
    loops.turbine((jet?.018:.011)*load,(jet?486:598)+(jet?915:523)*power+3.31*Math.sin(t*3.22))
    loops.shaft((jet?.035:.016)*load,(jet?87:116)+(huey?37:71)*power+1.39*Math.sin(t*6.21))
    loops.u(huey?.394+.23*power:0,rotation,870+533*power)
    loops.z(kind==='z'?.365+.19*power:0,rotation,1011+619*power)
    loops.servo(jet&&gearDir?.285:0,.86+gear*.26,451+gear*159,.04)
    loops.roll(surface*(huey?.303:.47),.634+.537*underway,109+142*underway,.069)
    loops.scrub(surface*(braking?.54:.098)*(huey?.43:1),.71+.39*underway,693+1032*underway,.057)
  }
  function visibility(){
    if(globalThis.document?.hidden)gate(false)
    else if(wanted&&allowed){
      if(ctx?.state==='suspended')ctx.resume().catch(()=>{})
      gate(true)
    }
  }
  globalThis.document?.addEventListener('visibilitychange',visibility)
  return {update,enable}
}

export function createFX(scene,camera){
  const plume=new T.Group();plume.name='FX • jet';scene.add(plume)
  const exhaustFrame=exhaust(plume,camera)
  const audio=soundscape(globalThis.window?.assets?.gun)
  let cannon=null
  let clock=0,prior=null,lastKind='',lastFlight=false
  const previous=new V(),current=new V()
  function update(dt,aircraft,kind,state){
    const rig=aircraft?.rig,flight=!!(rig&&state.flight&&!state.crashed&&rig.visible!==false)
    const step=state.paused?0:Math.max(0,Math.min(.12,dt||0))
    if(rig)rig.getWorldPosition(current)
    const reset=rig!==prior||kind!==lastKind||lastFlight!==flight||current.distanceToSquared(previous)>220*220
    prior=rig;lastKind=kind;lastFlight=flight;previous.copy(current)
    if(reset||!flight)cannon?.clear()
    audio.update(kind,flight||state.crashed?state:{flight:false},reset)
    plume.visible=flight&&kind==='f'&&!state.inside
    if(!flight){
      exhaustFrame(0,clock,false,0,false,true)
      return
    }
    clock=(clock+step)%4096
    if(kind==='f'){
      if(plume.visible){
        const model=rig.children[0]||rig
        model.getWorldPosition(plume.position)
        model.getWorldQuaternion(plume.quaternion)
        model.getWorldScale(plume.scale)
      }
      exhaustFrame(step,clock,!!state.afterburner,sat(state.throttle??1),!!state.inside,reset&&!state.afterburner)
      if(state.trigger&&!state.paused&&!cannon)cannon=cannonEffect(scene,camera)
      cannon?.frame(step,rig,state)
    }else if(reset)exhaustFrame(0,clock,false,0,false,true)
  }
  return {update,sound:audio.enable}
}
