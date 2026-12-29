// World-space energy ribbons. All distances are metres. The geometry is reused
// across casts; all variation is a function of the clip clock (also for replays).
export function createBeam(T, scene, rig) {
  const V=T.Vector3, group=new T.Group()
  group.name='Zeperion · light and impact'
  group.visible=false
  scene.add(group)
  const {sin,cos,PI,min,max}=Math
  const tau=2*PI, fract=n=>n-Math.floor(n)
  const clamp=x=>min(1,max(0,x))
  function ramp(a,b,t){ const u=clamp((t-a)/(b-a));return u*u*(3-2*u) }
  const seeds=Array.from({length:176},(_,i)=>Array.from({length:6},(_,j)=>
    fract(sin((i+1)*19.732+(j+1)*63.321)*8283.87)))
  const left=new V(),right=new V(),elbow=new V(),wrist=new V(),forward=new V()
  const start=new V(),axis=new V(),normal=new V(),side=new V(),point=new V(),tmp=new V(),stop=new V()
  const pos=(id,out)=>rig.bones[id].getWorldPosition(out)
  function origin(out=new V()){
    pos('Forearm_R',elbow)
    pos('Carpal02_R',wrist)
    forward.set(0,0,-1).transformDirection(rig.root.matrixWorld)
    return out.copy(elbow).lerp(wrist,.77).addScaledVector(forward,1.1)
  }
  function mesh(geometry,vertexShader,fragmentShader,uniforms,order,add=false){
    const material=new T.ShaderMaterial({
      vertexShader,fragmentShader,uniforms,transparent:true,depthWrite:false,
      side:T.DoubleSide,toneMapped:false,
      blending:add?T.AdditiveBlending:T.NormalBlending
    })
    material.forceSinglePass=true
    const object=new T.Mesh(geometry,material)
    object.frustumCulled=false
    object.renderOrder=order
    group.add(object)
    return object
  }

  // A world-space strip with the broad face in the plane of the forearm.
  // The strip narrows when viewed end-on, avoiding a curtain over the eyes.
  function ribbon(){
    const geo=new T.PlaneGeometry(1,1)
    const uniforms={clock:{value:0},lengthM:{value:0},brightness:{value:0},charging:{value:0},miss:{value:0}}
    const o=mesh(geo,`
      varying vec2 vUv;
      void main(){
        vUv=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,`
      varying vec2 vUv;
      uniform float clock,lengthM,brightness,charging,miss;
      // A broken linear profile changes its branch pattern on twos. Interpolate
      // the profiles rather than flashing the whole arc on and off.
      float jitter(float i){
        return fract(sin(i*52.419+13.77)*1934.78)-.5;
      }
      float fork(float x,float frame){
        float k=floor(x)+17.11*frame;
        return mix(jitter(k),jitter(k+1.),fract(x));
      }
      float arc(float x){
        float u=clock*18.;
        return mix(fork(x,floor(u)),fork(x,floor(u)+1.),smoothstep(.27,.94,fract(u)));
      }
      void main(){
        float x=vUv.x*lengthM;
        float y=(vUv.y-.5)*2.;
        float flow=x-clock*119.;
        float wobble=.007*sin(flow*.91+y*3.)+.003*cos(x*2.7-clock*66.);
        y+=wobble;
        float edge=abs(y);
        // Longitudinal filaments with different speeds produce the luminous
        // striations without texture swimming or a repeating particle image.
        float row=y*14.3+.066*sin(x*.66-clock*14.);
        float lane=floor(row);
        float seed=fract(17.134*sin(3.71*lane));
        float phase=flow*(.145+.075*seed)+seed*117.-clock*seed*13.;
        float pulse=.5+.5*sin(phase);
        float core=1.-smoothstep(.25,.36+.02*sin(phase),edge);
        float ridge=1.-smoothstep(.04,.16+.1*fwidth(row),abs(fract(row)-.5));
        float filament=ridge*(.26+.65*pulse)*(1.-smoothstep(.36,.57,edge));
        float streak=exp(-5700.*pow(abs(edge-.399-.023*sin(flow*.15)),2.));
        float shell=exp(-22.*edge*edge)+.34*exp(-5.*edge*edge);
        vec3 violet=vec3(.134,.022,.75);
        vec3 azure=vec3(.022,.30,.94);
        vec3 light=mix(violet,azure,1.-smoothstep(.29,.66,edge));
        // Lavender fringe, cyan corona and a narrow white-hot centre.
        light=mix(light,vec3(.46,.81,1.),core*(.44+.39*pulse));
        light+=filament*vec3(.42,.31,.14)+streak*vec3(.33,.48,.52);
        light=mix(light,vec3(.92,.98,1.),.94*exp(-135.*edge*edge));
        float alpha=clamp(core*.86+shell*.74+filament+.65*streak,0.,1.);
        if(charging>.5){
          float shape=smoothstep(0.,3.,min(vUv.x,1.-vUv.x)*lengthM);
          float bolt=shape*(.39*arc(x*.81)+.25*arc(x*2.26+17.)+.12*arc(x*6.3));
          float branch=bolt+shape*(.52*arc(x*.44-14.)+.23*arc(x*3.7-6.));
          float d=abs(y-bolt);
          float gap=abs(y-branch);
          float aa=min(.05,fwidth(y)*.47);
          float bar=1.-smoothstep(.011,.041+aa,d);
          float filament2=1.-smoothstep(.004,.022+aa,gap);
          float fringe=exp(-61.*d*d);
          float lilac=exp(-11.*y*y);
          light=mix(vec3(.25,.016,.87),vec3(.68,.162,1.),fringe)+bar*vec3(.65,.79,1.)+filament2*vec3(.47,.47,.94);
          alpha=clamp(.64*lilac+.53*fringe+.28*exp(-48.*gap*gap)+bar+.71*filament2,0.,1.);
        }else{
          // Continuous white threads in the blue-violet fringe, with a
          // width floor for distant silhouettes. Their phase is length based.
          float bend=.007*sin(.093*x-clock*5.);
          float fine=min(min(abs(edge-.287+bend),abs(edge-.349-bend)),
                         min(abs(edge-.438+bend),abs(edge-.502-bend)));
          float thread=1.-smoothstep(.002,.008+min(.016,.60*fwidth(y)),fine);
          light=mix(light,vec3(.78,.92,1.),.86*thread);
          alpha=max(alpha,thread*.88);
          float sine=sin(x*.159-clock*14.);
          float halo=exp(-46.*pow(abs(edge-.48-.065*sine),2.));
          float bolt=.62+.14*sine+.15*arc(x*.64+sign(y)*7.)+.056*arc(x*1.7);
          float spark=1.-smoothstep(.001,.021+min(.019,fwidth(y)),abs(edge-bolt));
          float knot=pow(.5+.5*cos(x*.33-clock*32.),5.);
          light=mix(light,vec3(.49,.22,.94),.44*halo);
          light=mix(light,vec3(.63,.92,1.),.89*spark);
          alpha=max(alpha,max(spark*(.38+.55*knot),halo*(.41+.23*knot)));
        }
        float cap=min(vUv.x,1.-vUv.x)*lengthM;
        float fade=1.-miss*smoothstep(.86,1.,vUv.x);
        gl_FragColor=vec4(light,alpha*brightness*fade*smoothstep(0.,.32,cap));
        #include <colorspace_fragment>
      }`,uniforms,24)
    const p=geo.attributes.position,a=new V(),b=new V(),w=new V()
    p.setUsage(T.DynamicDrawUsage)
    return function draw(from,to,base,tip,t,power,cam,arm,charge=false,miss=false){
      o.visible=power>.002&&from.distanceToSquared(to)>.001
      if(!o.visible)return
      a.subVectors(to,from).normalize()
      b.subVectors(cam.position,from).normalize()
      w.crossVectors(a,b)
      if(w.lengthSq()<.00001)w.copy(arm).projectOnPlane(a)
      if(w.lengthSq()<.00001)w.set(1,0,0).projectOnPlane(a)
      w.normalize()
      if(!charge){
        const face=Math.abs(w.dot(arm))
        w.multiplyScalar(.33+.67*face)
      }
      // PlaneGeometry has corners upper-left, upper-right, lower-left, lower-right.
      for(let j=0;j<4;j++){
        const c=j%2?to:from,d=(j<2?1:-1)*(j%2?tip:base)
        p.setXYZ(j,c.x+w.x*d,c.y+w.y*d,c.z+w.z*d)
      }
      p.needsUpdate=true
      uniforms.lengthM.value=from.distanceTo(to)
      uniforms.clock.value=t
      uniforms.brightness.value=power
      uniforms.charging.value=charge?1:0
      uniforms.miss.value=miss?1:0
    }
  }
  const beam=ribbon(),link=ribbon()

  // Camera-facing glints, drawn as a single dynamic batch. No DOM canvas
  // texture, sprite allocation, or point-size limit on high-DPI screens.
  const geo=new T.BufferGeometry(),index=[]
  function attr(name,n){
    const a=new T.BufferAttribute(new Float32Array(256*4*n),n)
    a.setUsage(T.DynamicDrawUsage);geo.setAttribute(name,a)
    return a
  }
  const positions=attr('position',3),local=attr('local',2),sizes=attr('size',2)
  const styles=attr('style',3),streaks=attr('trail',3)
  for(let i=0;i<256;i++){
    const k=4*i
    index.push(k,k+1,k+2,k+2,k+1,k+3)
    for(let j=0;j<4;j++)local.setXY(k+j,j%2?1:-1,j<2?-1:1)
  }
  geo.setIndex(index)
  const glows=mesh(geo,`
    attribute vec2 local, size;
    attribute vec3 style,trail;
    varying vec2 vUv;
    varying vec3 vStyle;
    void main(){
      vUv=local; vStyle=style;
      vec4 mv=modelViewMatrix*vec4(position,1.);
      vec2 d=local*size;
      if(dot(trail,trail)>.00001){
        vec2 v=(modelViewMatrix*vec4(trail,0.)).xy;
        float m=length(v);
        v/=max(.00001,m);
        if(m>.00001)d=v*(d.x+m*(local.x-1.)*.5)+vec2(-v.y,v.x)*d.y;
      }
      mv.xy+=d;
      gl_Position=projectionMatrix*mv;
    }`,`
    varying vec2 vUv;
    varying vec3 vStyle;
    void main(){
      float d=dot(vUv,vUv);
      if(d>1.)discard;
      vec3 color=mix(vec3(.13,.44,1.),vec3(.62,.14,1.),vStyle.y);
      float bloom=exp(-5.2*d);
      float core=exp(-68.*d);
      float crosslight=exp(-74.*min(abs(vUv.x),abs(vUv.y)))*(1.-sqrt(d));
      float k=vStyle.z;
      float sparkle=mix(core,.74*core+.49*crosslight,clamp(k,0.,1.));
      if(k<-.5){
        float edge=sqrt(d)-.78;
        bloom=.37*exp(-150.*edge*edge);
        sparkle=.56*exp(-5200.*edge*edge);
        color=vec3(.29,.61,1.);
      }
      if(k>1.5&&k<2.5){
        color=vec3(1.,.46,.15);
        sparkle=.8*exp(-6.*d);
      }
      if(k>2.5&&k<3.5){
        color=vec3(.98,.68,.24);
        sparkle=1.42*exp(-23.*d)+.45*crosslight;
      }
      if(k>3.5){
        color=vec3(.015,.30,1.);
        bloom=exp(-2.8*d);
        sparkle=.70*exp(-19.*vUv.y*vUv.y-3.*vUv.x*vUv.x);
      }
      float alpha=clamp(.52*bloom+.135*exp(-13.*d)+sparkle,0.,1.)*vStyle.x;
      gl_FragColor=vec4(mix(color,vec3(.95,1.,1.),min(1.,sparkle+.2*bloom)),alpha);
      #include <colorspace_fragment>
    }`,{},25,true)
  let count=0
  function glow(p,w,h,amount,purple=0,star=0,trail=null){
    if(count>=256||amount<.003)return
    for(let j=0;j<4;j++){
      const i=count*4+j
      positions.setXYZ(i,p.x,p.y,p.z)
      sizes.setXY(i,w,h)
      styles.setXYZ(i,amount,purple,star)
      if(trail)streaks.setXYZ(i,trail.x,trail.y,trail.z)
      else streaks.setXYZ(i,0,0,0)
    }
    count++
  }
  function upload(){
    glows.visible=count>0
    geo.setDrawRange(0,count*6)
    if(count)positions.needsUpdate=sizes.needsUpdate=styles.needsUpdate=streaks.needsUpdate=true
  }

  const center=new V(), across=new V(), along=new V(), carrier=new V()
  // At crossed wrists the source is on the forward wrist, then on the line
  // joining the two hands. The moving rays stay in the actor's local plane.
  function charge(t,first,string){
    const cross=ramp(.20,.293,t)*(1-ramp(.32,.53,t))
    const surge=ramp(.37,.72,t)*(1-ramp(.90,1.17,t))
    const gain=(first?.20:1)*(cross+.98*surge)
    if(gain<.002)return
    const flow=ramp(.31,.52,t)
    pos('Carpal02_L',center).lerp(wrist,.5)
    center.addScaledVector(forward,2.72)
    center.lerp(carrier.copy(left).lerp(right,.5).addScaledVector(forward,.46),flow)
    across.set(1,0,0).transformDirection(rig.root.matrixWorld)
    const radius=(cross*5.6+surge*4.9)*(first?.50:1)
    glow(center,radius,radius,gain,.04,1)
    glow(center,radius*1.4,.45,gain,.18,1)
    glow(center,.41,radius*1.24,gain,.09,1)
    for(let j=0;j<4;j++){
      const theta=PI*(.25+j*.5)
      tmp.copy(across).multiplyScalar(cos(theta)*radius*1.02)
      tmp.y=sin(theta)*radius*1.02
      glow(point.copy(center).add(tmp),.40,.24,gain,.1,4,tmp)
    }
    if(surge<.001)return
    const amount=(first?.17:1)*surge
    // Blue-white radiating strokes. Each ray has an independent speed and
    // envelope; the long, narrow pinpoints are paired with a diffused base.
    for(let i=0;i<31;i++){
      const [a,b,c,d,e,f]=seeds[i+72]
      const angle=(i+.65*a)*tau/31
      const u=fract(e+(t-.4)*(1.71+1.69*c))
      const reach=(6+21*f)*(.31+.76*u)*(.26+.74*string)
      along.copy(across).multiplyScalar(cos(angle))
      along.y=sin(angle)
      along.addScaledVector(forward,.27*(d-.5))
      point.copy(center).addScaledVector(along,reach)
      tmp.copy(along).multiplyScalar(reach*(.75+.42*b))
      const energy=amount*(.47+.43*d)*sin(PI*u)**.62
      glow(point,.38,.85+.35*b,.32*energy,.02,4,tmp)
      glow(point,.21,.139+.29*d,energy,.06,4,tmp)
    }
    for(let i=0;i<79;i++){
      const [a,b,c,d,e,f]=seeds[i+7],angle=tau*a
      const u=fract(b+t*(1.3+.99*f))
      const spread=3+u*(6+c*16)
      point.copy(center).addScaledVector(across,spread*cos(angle))
        .addScaledVector(forward,(e-.4)*3)
      point.y+=spread*sin(angle)*.73
      const h=.13+.38*d
      glow(point,h,h,amount*(.76+.28*cos(59*t+e*tau))*sin(PI*u),.04,i%3===0?1:3)
    }
  }

  function update({time:t=-1,extension=0,dir,end,camera,first=false,hit=true}={}){
    group.visible=!!camera&&t>0&&t<3.36
    if(!group.visible)return
    count=0
    origin(start)
    pos('Mid1_L',left).addScaledVector(forward,.95)
    pos('Mid1_R',right).addScaledVector(forward,.95)
    axis.copy(dir||forward).normalize()
    if(!axis.lengthSq())axis.copy(forward)
    normal.subVectors(wrist,elbow).normalize()
    side.crossVectors(axis,normal)
    if(side.lengthSq()<.001)side.set(1,0,0).projectOnPlane(axis)
    side.normalize()
    const viewGain=first?.48:1
    const buildup=ramp(.09,.36,t)*(1-ramp(1.26,1.46,t))
    const string=ramp(.33,.6,t)*(1-ramp(.96,1.24,t))
    const flash=ramp(1.16,1.42,t)*(1-ramp(1.46,1.72,t))
    const fire=ramp(1.397,1.443,t)*(1-ramp(2.72,2.86,t))
    const burst=ramp(1.34,1.45,t)*(1-ramp(2.8,3.02,t))
    link(left,right,2.07,2.07,t,string*(first?.55:1),camera,normal,true)
    charge(t,first,string)
    if(buildup>.001){
      const gain=buildup*viewGain
      const radius=1.9+1.1*string+.21*sin(39*t)
      glow(left,radius,radius,gain,.43,1)
      glow(right,radius,radius,gain,.20,1)
      glow(left,3.9,.23,gain,.04,1)
      glow(right,3.9,.23,gain,.04,1)
      for(let i=0;i<66;i++){
        const [a,b,c,d,e,f]=seeds[i],q=fract(a+t*(1.63+.8*b))
        const angle=c*tau+t*(1.2+d*2),r=(1-q)**2*(3+6*e)
        point.copy(i&1?left:right)
        point.x+=r*cos(angle);point.y+=r*sin(angle);point.z+=r*(f-.5)*1.3
        const h=.23+.51*d
        glow(point,h,h,gain*sin(q*PI),e,1)
      }
    }
    const length=end?start.distanceTo(end):350
    const reach=length*clamp((t-1.4)/.115)
    if(end)stop.copy(start).lerp(end,clamp((t-1.4)/.115))
    else stop.copy(start).addScaledVector(axis,reach)
    const clock=t+extension
    const force=fire*(.963+.037*sin(42*clock))
    const width=(8.8+.32*cos(clock*56)+1.8*flash)*(first?.43:1)
    const taper=1+.48*ramp(300,1250,reach)
    beam(start,stop,width,width*(first?1.45:1.14)*taper,clock,force*(first?.77:1),camera,normal,false,!hit)
    if(burst+flash>.001){
      const g=viewGain*(burst*.87+flash*.56)
      const radius=(4.8+flash*4.5)*(first?.52:1)
      glow(start,radius,radius,g,.31,1)
      glow(start,first?3:10,.4,g,.10,1)
      for(let j=0;j<4;j++){
        const ring=fract(clock*1.83+j*.25)
        point.copy(start).addScaledVector(axis,Math.min(103,reach)*ring)
        const w=(first?3.2:5.3)*(1+.56*ring)
        glow(point,w,w,force*viewGain*.52*sin(PI*ring),.15,-1)
      }
      for(let j=0;j<8;j++){
        point.copy(start).addScaledVector(normal,(j-3.5)*.83)
        glow(point,1.8,1.8,.54*g,.36)
      }
      for(let i=0;i<56;i++){
        const [a,b,c,d,e,f]=seeds[i+66],q=fract(a+clock*(1.1+1.7*d))
        point.copy(start).addScaledVector(axis,reach*q)
         .addScaledVector(normal,(b-.5)*9+.54*sin(14*clock+q*5+c*tau))
         .addScaledVector(side,(c-.5)*(1.6+q*2.4))
        const h=.21+.53*e
        glow(point,h,h,force*viewGain*.83*sin(PI*q),f,1)
      }
    }
    // Sparks scatter back towards the caster and fall under gravity.
    if(hit&&end&&t>1.515){
      const power=ramp(1.515,1.56,t)*(1-ramp(2.81,3.26,t))
      const instant=1-ramp(1.56,1.87,t)
      point.copy(end).addScaledVector(axis,-.54)
      const radius=9+.7*sin(48*clock)+6*instant
      glow(point,radius,radius,power,.21,1)
      glow(point,radius*1.8,.85,power,.24,1)
      const wave=ramp(1.515,1.97,t)
      const shell=3+18*(1-(1-wave)**2)
      glow(point,shell,shell,.85*power*(1-wave),0,-1)
      for(let i=0;i<98;i++){
        const [a,b,c,d,e,f]=seeds[i],cycle=.34+.37*d
        const age=fract((clock-1.515)/cycle+a)*cycle
        if(age>t-1.515)continue
        const speed=13+b*31,theta=tau*c
        point.copy(end).addScaledVector(axis,-.38-age*(3+15*e))
         .addScaledVector(side,age*cos(theta)*speed)
         .addScaledVector(normal,age*sin(theta)*speed)
        point.y+=age*(4-9*age)
        const h=.44+1.4*f
        const energy=power*(1-(age/cycle)**1.6)
        if(i%3===0)glow(point,h,h,energy,e,1)
        else {
          tmp.copy(axis).multiplyScalar(-3-15*e)
           .addScaledVector(side,cos(theta)*speed)
           .addScaledVector(normal,sin(theta)*speed)
          tmp.y+=4-18*age
          tmp.multiplyScalar(min(.035+.057*f,age))
          glow(point,.2+h*.26,.18+h*.12,energy*1.2,e,i%4===0?2:0,tmp)
        }
      }
    }
    upload()
  }
  function dispose(){
    group.removeFromParent()
    for(const o of group.children){o.geometry.dispose();o.material.dispose()}
    group.clear()
  }
  return {origin,update,dispose}
}
