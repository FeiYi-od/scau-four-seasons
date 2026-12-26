// SPDX-License-Identifier: MIT
import NAVY_SAMPLE from './sound/report.pcm';
import * as T from 'three';

// Six original offline tiles. Several octaves of warped noise give occluded,
// backlit lobes to the smoke and ragged edges to the incandescent gas.
function atlasTexture(){
  const n=160,w=3*n,h=2*n,rgba=new Uint8Array(w*h*4);
  let seed=6021;
  function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const lattice=Float32Array.from({length:65536},rnd);
  const smooth=x=>x*x*(3-2*x),sat=x=>Math.max(0,Math.min(1,x));
  function noise(x,y){
    const a=Math.floor(x),b=Math.floor(y);
    const u=smooth(x-a),v=smooth(y-b),i=a&255,j=(a+1)&255,s=(b&255)*256,t=((b+1)&255)*256;
    return (1-v)*((1-u)*lattice[s+i]+u*lattice[s+j])+v*((1-u)*lattice[t+i]+u*lattice[t+j]);
  }
  for(let tile=0;tile<6;tile++){
    const off=(tile%3)*n+Math.floor(tile/3)*w*n;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const id=(off+i+w*j)*4;
      const x=(i+.5)*2/n-1,y=(j+.5)*2/n-1,r=Math.sqrt(x*x+y*y);
      let alpha=0,heat=1;
      if(tile===3)alpha=Math.exp(-5.7*r*r)*sat(3-3*r);
      else if(tile===5)alpha=Math.exp(-4*x*x-12*y*y)*sat(7-7*r);
      else{
        const a=x*3.1+tile*19.7,b=y*3.1+tile*13.4;
        const u=a+noise(a+41,b)*.86,v=b+noise(a,b+91)*.86;
        const large=noise(u,v)-.5,mid=noise(v*2.4,3.9-u*2.4)-.5;
        const small=noise(u*6.2,v*6.2)-.5,dust=noise(u*13.8,v*13.8)-.5;
        const swirl=.51*large+.235*mid+.119*small+.051*dust;
        const edge=smooth(sat((.978-r)*4.3));
        if(tile<2){
          const density=sat((.72-r+swirl)*2.54+.21);
          alpha=edge*smooth(density)*(.91+swirl*.24);
          heat=sat(.75+.32*y+.15*x+.62*swirl+.22*mid+.14*small-.14*large);
        }else if(tile===2){
          const q=r+swirl*.89;
          heat=sat(1.23-q*1.42+mid*.26);
          alpha=edge*smooth(sat((.82-q)*3.6));
        }else{
          const rim=Math.abs(r-.72+swirl*.16);
          alpha=edge*Math.exp(-205*rim*rim)*sat(.52+swirl*1.8);
        }
      }
      rgba[id]=Math.round(255*heat);rgba[id+1]=rgba[id+2]=255;rgba[id+3]=Math.round(255*sat(alpha));
    }
  }
  const data=new T.DataTexture(rgba,w,h);
  data.minFilter=T.LinearMipmapLinearFilter;data.magFilter=T.LinearFilter;
  data.generateMipmaps=true;data.needsUpdate=true;
  return data;
}

// All mounts share two bounded batches. Align long flames with the barrel
// as projected by each camera, including the ship's orthographic model view.
function layer(scene,atlas,flash){
  const max=flash?416:576;
  const plane=new T.PlaneGeometry(1,1);
  const geo=new T.InstancedBufferGeometry();
  geo.setIndex(plane.index);
  for(const key of ['position','uv'])geo.setAttribute(key,plane.getAttribute(key));
  const attr=name=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(4*max),4).setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name,a);return a;
  };
  const center=attr('centerSize'),direction=attr('directionSize'),color=attr('tint'),spec=attr('spec');
  const material=new T.ShaderMaterial({
    uniforms:{atlas:{value:atlas}},transparent:true,depthWrite:false,depthTest:true,
    blending:flash?T.AdditiveBlending:T.NormalBlending,
    defines:flash?{FLASH:1}:{},
    vertexShader:`
      attribute vec4 centerSize,directionSize,tint,spec;
      varying vec2 atlasUV;
      varying vec4 shade;
      varying float burn;
      void main(){
        vec4 c=viewMatrix*vec4(centerSize.xyz,1.0);
        vec3 f=mat3(viewMatrix)*directionSize.xyz;
        vec2 along=f.xy+(projectionMatrix[3][3]>.5?vec2(0.):f.z*c.xy/max(-c.z,.1));
        float foreshorten=clamp(length(along),0.,1.);
        vec2 d=foreshorten>.0001?normalize(along):vec2(1.,0.);
        d=mat2(spec.x,spec.y,-spec.y,spec.x)*d;
        float lengthX=mix(centerSize.w,directionSize.w,foreshorten);
        c.xy+=mat2(d,vec2(-d.y,d.x))*(position.xy*vec2(lengthX,centerSize.w));
        atlasUV=(.006+.988*uv+vec2(mod(spec.z,3.),floor(spec.z/3.)))/vec2(3.,2.);
        shade=tint;burn=spec.w;
        shade.a*=smoothstep(.15,1.27,-c.z);
        gl_Position=projectionMatrix*c;
      }`,
    fragmentShader:`
      uniform sampler2D atlas;
      varying vec2 atlasUV;
      varying vec4 shade;
      varying float burn;
      void main(){
        vec4 g=texture2D(atlas,atlasUV);
        float alpha=g.a*shade.a;
        if(alpha<.002)discard;
        #ifdef FLASH
          float t=clamp(g.r*burn,0.,1.);
          vec3 hot=mix(vec3(.48,.045,.003), vec3(1.,.34,.03),smoothstep(.08,.52,t));
          hot=mix(hot,vec3(1.,.97,.69),smoothstep(.43,1.,t));
          gl_FragColor=vec4(hot*shade.rgb,alpha);
        #else
          vec3 cloud=shade.rgb*(.19+1.08*g.r*g.r);
          gl_FragColor=vec4(cloud+burn*vec3(1.,.32,.064)*g.r,alpha);
        #endif
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(geo,material);
  mesh.name=flash?'Muzzle_Flame':'Muzzle_Smoke';
  mesh.frustumCulled=false;mesh.renderOrder=flash?22:21;mesh.visible=false;
  mesh.raycast=()=>{};scene.add(mesh);
  let count=0;
  return {
    draw(p,d,w,l,a,t,r,g,b,opacity,heat){
      if(count>=max||opacity<.004)return;
      center.setXYZW(count,p.x,p.y,p.z,w);
      direction.setXYZW(count,d.x,d.y,d.z,l);
      spec.setXYZW(count,Math.cos(a),Math.sin(a),t,heat);
      color.setXYZW(count,r,g,b,Math.min(opacity,1));count++;
    },
    finish(){
      geo.instanceCount=count;mesh.visible=count>0;
      if(count)for(const a of [center,direction,color,spec]){
        a.clearUpdateRanges();a.addUpdateRange(0,count*4);a.needsUpdate=true;
      }
      count=0;
    }
  };
}

export function effects(scene){
  soundScene=scene;
  const atlas=atlasTexture(),hot=layer(scene,atlas,true),smoke=layer(scene,atlas,false);
  const live=[],up=new T.Vector3(0,1,0),q=new T.Vector3();
  const spill=new T.PointLight(0xffad58,0,10,1.55);
  spill.name='Muzzle_Light';scene.add(spill);
  const random=(a,b)=>a+Math.random()*(b-a);
  function emit(tip,main,zoom,detailed){
    const start=tip.getWorldPosition(new T.Vector3());
    const f=new T.Vector3(-1,0,0).transformDirection(tip.matrixWorld);
    const side=new T.Vector3().crossVectors(f,up).normalize();
    const top=side.clone().cross(f);
    const size=(main?1:.31)*T.MathUtils.clamp((main?13:17)/zoom,1,main?1.51:1.83);
    const lobes=[],count=main?13:detailed?5:2;
    for(let i=0;i<count;i++){
      const a=i*2.4+random(-.56,.56),r=random(.38,1.17);
      const radial=side.clone().multiplyScalar(Math.cos(a)*r).addScaledVector(top,Math.sin(a)*r);
      lobes.push({radial,offset:i<2?.05:random(.2,1),spin:random(-1.2,1.2),
        seed:random(-Math.PI,Math.PI),k:random(.72,1.28)});
    }
    if(live.length>=192)live.shift();
    const born=performance.now();
    live.push({born,main,detailed,size,f,start,cloud:start.clone(),lobes,last:born});
  }
  function tick(now,clear=false){
    if(clear)live.length=0;
    spill.intensity=0;
    const s=scene.userData.voyage;
    for(let i=live.length-1;i>=0;i--){
      const p=live[i],{f,start,cloud,main,detailed,lobes,size:h}=p;
      const age=Math.max(0,(now-p.born)*.001),t=age/(main?3.24:.78);
      if(t>=1){live.splice(i,1);continue}
      const dt=Math.max(0,(now-p.last)*.001);p.last=now;
      // Only detached smoke drifts in the breeze when the ship is underway.
      if(s){
        const k=dt*Math.min(1,age*(main?3.5:7));
        cloud.x+=s.speed*k;cloud.applyAxisAngle(up,-s.turn*k);
      }
      const flash=age/(main?.277:.139),shock=age/(main?.34:.166);
      const push=1-Math.exp(-age*(main?11:19));
      if(flash<1){
        const fade=1-flash,expand=.47+.56*Math.sin(Math.min(1,flash*2.6)*1.57);
        const intensity=fade**.78;
        const delta=h*(main?1.36:.985)*expand;
        q.copy(start).addScaledVector(f,delta);
        hot.draw(q,f,.77*h*expand,delta*2.88,0,2,1,.86,.48,intensity*.88,1.11*fade+.29);
        hot.draw(q,f,3.3*h,5.44*h,0,3,1,.37,.13,.34*fade,1.04);
        hot.draw(q.copy(start).addScaledVector(f,delta*.41-.13*h),f,h*.51,delta*2.24,0,5,1,1,.89,intensity,1.15);
        for(let j=0;j<(main?9:lobes.length);j++){
          const b=lobes[j];
          const dist=(.47+b.offset*1.89)*expand;
          q.copy(start).addScaledVector(f,dist*h).addScaledVector(b.radial,h*(main?.53:.27)*expand);
          hot.draw(q,f,h*b.k*.647*expand,h*b.k*1.31*expand,b.spin*.32,2,1,.57,.24,
            intensity*.52,(.29+fade*.78)*b.k);
          if(main&&j<5){
            q.copy(start).addScaledVector(f,h*dist*1.51).addScaledVector(b.radial,h*expand*.71);
            hot.draw(q,f,.062*h,1.68*h,b.spin*.19,5,1,.82,.61,.77*fade,1);
          }
        }
        const strength=(main?44:detailed?3.8:1.4)*fade*fade;
        if(strength>spill.intensity){spill.distance=main?11:3.85;spill.intensity=strength;spill.position.copy(start).addScaledVector(f,.28*h)}
      }
      if(main&&shock<1){
        const r=(.33+4.07*Math.sqrt(shock))*h;
        smoke.draw(q.copy(start).addScaledVector(f,.43*h),f,r,r,0,4,.93,.88,.80,.41*(1-shock)**2,.044);
      }
      const veil=T.MathUtils.clamp(age*(main?10.24:12),0,1)*(1-t)**1.57;
      const warmth=Math.max(0,1-flash)**1.7;
      for(let j=0;j<lobes.length;j++){
        const b=lobes[j],r=h*(.35+1.04*push+3.5*t)*b.k;
        const drift=(.12+push*(.58+1.5*b.offset)+t*1.01)*h;
        q.copy(cloud).addScaledVector(f,drift).addScaledVector(b.radial,h*(.15+push*.62+t*1.62));
        q.x+=age*.42;q.y+=age*(.36+b.k*.51);q.z+=age*.35;
        const gray=(main?.167:.242)+.43*t+.12*b.offset+.05*b.k;
        smoke.draw(q,f,r,r*(1+(.48-.41*push)),b.seed+b.spin*(.59*push+t*.94),j%2,
          gray,gray*.99,gray*.965,veil*(main?.69:detailed?.34:.23),warmth*.29);
      }
    }
    hot.finish();smoke.finish();
    return live.length>0;
  }
  return {emit,tick};
}

// The main reports blend a public-domain live-fire transient, original bass,
// mechanism transients and diffuse stereo reflections. All output is opt-in.
// Field recording: Austin Rooney / U.S. Navy, Destroyer live fire footage, 2017.
// https://www.dvidshub.net/video/579272/destroyer-live-fire-footage
// 00:05.655 to 00:06.625, mono 24 kHz. The appearance of U.S. Department of
// Defense (DoD) visual information does not imply or constitute DoD endorsement.
// This is a modern sound reference, not a recording of Yukikaze.
function fieldRecording(){
  const bytes=atob(NAVY_SAMPLE);
  const wave=new Float32Array(bytes.length/2);
  for(let i=0;i<wave.length;i++){
    const u=bytes.charCodeAt(i*2)+(bytes.charCodeAt(i*2+1)<<8);
    wave[i]=(u>32767?u-65536:u)/32768;
  }
  return wave;
}
let audio,bus,soundScene;
export function audioOutput(){return {audio,bus}}
const samples=new Map();
function impulse(main){
  const hz=audio.sampleRate;
  const buffer=audio.createBuffer(2,Math.round(hz*(main?2.93:.43)),hz);
  const dry=new Float32Array(buffer.length),field=main?fieldRecording():null;
  let fast=0,low=0,bass=0,air=0,phase=0;
  for(let i=0;i<dry.length;i++){
    const t=i/hz,n=Math.random()*2-1;
    fast+=.33*(n-fast);low+=.094*(fast-low);bass+=.012*(low-bass);air+=.036*(fast-air);
    phase+=2*Math.PI/hz*(main?40+71*Math.exp(-t*15):104+172*Math.exp(-t*58));
    const transient=(n*.54+fast*.78)*Math.exp(-t*(main?52:126));
    const thud=(Math.sin(phase)+.37*Math.sin(1.91*phase+.26))*Math.exp(-t*(main?7.3:32));
    const bark=(fast*.59+low*2.18+bass*6.3)*Math.exp(-t*(main?6.7:34));
    const rumble=(air*1.3+bass*3.7)*Math.exp(-t*(main?2.25:15));
    const lock=Math.max(0,t-(main?.39:.056));
    const clank=lock>0?(fast*.45+Math.sin(lock*3521)*.032)*Math.exp(-lock*(main?22:70)):0;
    let real=0;
    if(field&&t<.97){
      const p=t*24000,index=Math.floor(p);
      const edge=Math.max(0,Math.min(1,(.97-t)/.278,t/.0016));
      real=T.MathUtils.lerp(field[index]||0,field[index+1]||0,p-index)*edge*edge*(3-2*edge);
    }
    const designed=main?transient*.23+thud*.57+bark*.38+rumble*.83+clank:transient+thud*.34+bark+rumble+clank;
    dry[i]=Math.tanh(1.42*real+designed)*Math.min(1,t*2420);
  }
  for(let c=0;c<2;c++){
    const y=buffer.getChannelData(c);
    y.set(dry);
    for(const delay of [.07,.125,.21,.318,.53,.82,1.03]){
      const mix=(main?.108:.072)*Math.exp(-delay*1.35);
      const skip=Math.round(hz*(delay+(.005+.002*delay)*(c?1:-1))*(main?1:.29));
      let previous=0;
      for(let i=skip;i<y.length;i++){previous+=(dry[i-skip]-previous)*.21;y[i]+=previous*mix}
    }
    for(let i=0;i<y.length;i++)y[i]=.81*Math.tanh(y[i]*1.33)*Math.min(1,(y.length-1-i)/(hz*.043));
  }
  return buffer;
}
export function audioOn(on){
  if(!on){if(bus)bus.gain.value=0;return}
  if(!audio){
    audio=new AudioContext();bus=audio.createGain();bus.connect(audio.destination);
    for(const main of [false,true])samples.set(main,impulse(main));
  }
  bus.gain.value=.36;
  if(audio.state==='suspended')audio.resume().catch(()=>{});
}
export function playSound(main,group){
  if(!audio||!bus?.gain.value)return;
  const source=audio.createBufferSource(),gain=audio.createGain();
  source.buffer=samples.get(main);
  source.playbackRate.value=main?1:(group?.954:1)*(.955+Math.random()*.082);
  const inside=!!soundScene?.userData.indoor;
  gain.gain.value=(main?.83:.71)*(inside?.75:1);
  if(inside){
    const filter=audio.createBiquadFilter();filter.type="lowpass";
    filter.frequency.value=main?1170:1780;filter.Q.value=.64;
    source.connect(filter);filter.connect(gain);
  }else source.connect(gain);
  gain.connect(bus);source.start();
}

// Hand-operated fittings and footfalls. Voyage ambience shares the mixer above.
export function shipSounds(){
  let grain;
  function cue(id){
    if(!audio||!bus?.gain.value)return;
    const door=id==='door',seat=id==='sit';
    const now=audio.currentTime;
    if(!grain){
      grain=audio.createBuffer(1,Math.ceil(audio.sampleRate*.39),audio.sampleRate);
      const a=grain.getChannelData(0);
      for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
    }
    function contact(offset,freq,body,level,len){
      const when=now+offset,env=audio.createGain(),noise=audio.createBufferSource(),bp=audio.createBiquadFilter();
      env.gain.setValueAtTime(level,when);env.gain.exponentialRampToValueAtTime(.0001,when+len);
      env.connect(bus);
      bp.type='bandpass';bp.frequency.value=freq;bp.Q.value=.86;
      noise.buffer=grain;noise.connect(bp);bp.connect(env);
      noise.start(when,Math.random()*.022,len);
      const o=audio.createOscillator(),trim=audio.createGain();trim.gain.value=.33;
      o.type='triangle';o.frequency.setValueAtTime(body,when);o.frequency.exponentialRampToValueAtTime(body*.54,when+len);
      o.connect(trim);trim.connect(env);o.start(when);o.stop(when+len);
    }
    if(door){
      contact(0,2890,362,.34,.156);contact(.068,866,154,.39,.232);
      contact(.646,546,92,.45,.318);contact(.668,1670,217,.21,.19);
    }else if(seat){
      contact(0,516,118,.3,.278);contact(.069,1186,211,.124,.182);
    }else{
      contact(0,630+Math.random()*225,98+Math.random()*25,.202,.172);
      contact(.048,966,73,.174,.186);
    }
  }
  return {cue,update(){}};
}
