// SPDX-License-Identifier: MIT
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Local ship coordinates never leave the origin. Weather, small waves, foam
// and navigation marks share the same world transform, even while turning.
function surfaceDetail(){
  let state=81733;
  const random=()=>((state=(state*1664525+1013904223)>>>0)/4294967296);
  const n=256,dim=n*n,rgba=new Uint8Array(4*dim);
  const sx=new Float32Array(dim),sz=new Float32Array(dim);
  const basis=new Float32Array(n);
  for(let j=0;j<n;j++){
    const t=j*Math.PI*2/n;
    basis[j]=Math.cos(t)+.21*Math.sin(2*t);
  }
  // Tileable slope map. Integer frequencies guarantee matching edges.
  for(let band=0;band<54;band++){
    const phase=random()*n|0;
    const angle=random()*2.76+.18,rate=4+random()**2*42;
    const a=Math.round(Math.cos(angle)*rate),b=Math.round(Math.sin(angle)*rate);
    for(let z=0;z<n;z++)for(let x=0;x<n;x++){
      const f=basis[(phase+x*a+z*b)&255]/rate,i=z*n+x;
      sx[i]+=a*f;sz[i]+=b*f;
    }
  }
  for(let i=0;i<dim;i++){
    rgba[4*i]=T.MathUtils.clamp(128+sx[i]*13,0,255);
    rgba[4*i+1]=T.MathUtils.clamp(128+sz[i]*13,0,255);
    rgba[4*i+2]=random()*256;rgba[4*i+3]=random()*256;
  }
  const t=new T.DataTexture(rgba,n,n);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;
  t.magFilter=T.LinearFilter;t.needsUpdate=true;
  return t;
}

const weather=`
  uniform sampler2D detail;
  uniform float seconds, thrust;
  uniform vec2 positionXZ, headingCS;
  const vec3 sun=vec3(-.688,.531,.494);
  const vec3 horizon=vec3(.4179,.6584,.8879);
  vec2 world(vec2 v){return mat2(headingCS.x,-headingCS.y,headingCS.y,headingCS.x)*v;}
  vec3 direction(vec3 d){vec2 p=world(d.xz);return vec3(p.x,d.y,p.y);}
  float noise1(vec2 p){
    vec2 f=fract(p);p=floor(p)+f*f*(3.-2.*f);
    return texture2D(detail,(p+.5)/256.).b;
  }
  vec3 air(vec3 d){
    float y=max(.0,d.y);
    vec3 sky=mix(horizon,vec3(.135,.335,.632),1.-exp(-y*5.2));
    sky=mix(sky,vec3(.0203,.1413,.4564),smoothstep(.17,1.,y));
    float s=clamp(dot(d,sun),0.,1.);
    return sky+vec3(1.,.874,.692)*(.15*pow(s,9.)+.31*pow(s,67.)+1.55*pow(s,1536.));
  }
`;
const skyShader=weather+`
  varying vec3 ray;
  // Distant layers on the horizon are angular scenery, not physical terrain.
  float ridge(vec2 p){
    return .606*noise1(p)+.242*noise1(p*2.31)+.101*noise1(p*6.21)
         +.032*noise1(p*16.8)+.019*noise1(p*51.);
  }
  void main(){
    vec3 d=normalize(direction(ray));
    float y=max(0.,d.y);
    vec3 col=air(d);
    vec2 uv=(d.xz/(.078+y))*.97+seconds*vec2(-.0045,.0012);
    uv.x*=.74;
    float value=.46*noise1(uv)+.27*noise1(uv*2.4)+.16*noise1(uv*5.2)
               +.071*noise1(uv*11.1)+.039*noise1(uv*24.1);
    float cloud=smoothstep(.432,.652,value)*smoothstep(.012,.241,y);
    vec3 cloudTint=mix(vec3(1.,.9823,.956),vec3(.534,.669,.76),smoothstep(.51,.802,value));
    col=mix(col,cloudTint,cloud*.88);
    if(d.y<.19){
      vec2 p=normalize(d.xz);
      float farH=.277*(ridge(4.35*p+vec2(92.,61.))-.482);
      float low=.163*(ridge(7.1*p+vec2(59.,1.))-.538);
      float mist=1.-smoothstep(-.002,.025,d.y);
      col=mix(col,mix(vec3(.39,.533,.62),vec3(.52,.654,.704),mist),
            (1.-smoothstep(farH-.001,farH+.001,d.y))*smoothstep(.0,.019,farH));
      float woods=ridge(p*53.+vec2(d.y*30.,95.));
      vec3 cape=mix(vec3(.107,.227,.261),vec3(.267,.389,.39),woods);
      col=mix(col,mix(cape,vec3(.37,.51,.571),mist),
            (1.-smoothstep(low-.0007,low+.0007,d.y))*smoothstep(.0,.013,low));
      col=mix(col,vec3(.365,.536,.623),1.-smoothstep(-.009,-.001,d.y));
    }
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// A non-uniform grid concentrates geometry along the hull, then stretches
// to the horizon. It never scrolls under the camera.
function seaGrid(){
  function axis(n,step){
    let a=Array.from({length:n+1},(_,i)=>i*step);
    while(a.at(-1)<27000){
      a.push(a.at(-1)+step);
      step*=1.129;
    }
    return a.slice(1).reverse().map(x=>-x).concat(a);
  }
  const x=axis(104,.63),z=axis(32,.43);
  const vertices=[],index=[];
  for(let j=0;j<z.length;j++)for(let i=0;i<x.length;i++){
    vertices.push(x[i],0,z[j]);
    if(i&&j){
      const n=j*x.length+i,m=n-x.length;
      index.push(m-1,n-1,n,n,m,m-1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setIndex(index);
  return g;
}
const common=weather+`
  varying vec3 point;
  varying vec2 slopes;
  // Approximation of the actual waterline stations from vessel.py.
  float beam(float x){
    float stem=5.26*(1.-pow(clamp((-x-15.)/42.2,.0,1.),2.08));
    float transom=5.26-1.89*pow(clamp((x-11.)/44.,.0,1.),2.14);
    return min(stem,transom)*(1.-smoothstep(55.,58.9,x));
  }
`;

const seaVertex=common+`
  vec3 swell(vec2 w,vec2 k,float a,float omega){
    float q=dot(w,k)+seconds*omega;
    return vec3(a*sin(q),a*cos(q)*k);
  }
  void main(){
    point=position;
    vec2 w=world(point.xz)+positionXZ;
    vec3 total=swell(w,vec2(.133,.217),.117,1.52)
              +swell(w,vec2(-.36,.11),.086,1.87)
              +swell(w,vec2(.256,.628),.062,2.52)
              +swell(w,vec2(.656,-.84),.042,3.12)
              +swell(w,vec2(.077,1.72),.036,3.98);
    float x=point.x,side=abs(point.z)-beam(x),u=x+57.2;
    float drive=smoothstep(.0,11.,thrust);
    float bow=exp(-.68*pow(abs((side-.1*u)/(.54+.021*abs(u))),2.))*exp(-.032*abs(u));
    float edge=exp(-side*side*.93)*smoothstep(-1.,8.,u)*(1.-smoothstep(63.,118.,u));
    #ifdef HONGZE
      total *= .21;
      drive *= .42;
    #endif
    point.y=total.x*(1.-smoothstep(95.,490.,length(point.xz)))
           +drive*(.74*bow*smoothstep(-.42,2.1,u)+.13*edge);
    slopes=total.yz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
  }
`;
const seaFragment=common+`
  #ifdef HONGZE
    uniform sampler2D lakeMask;
    uniform vec4 lakeBounds;
  #endif
  uniform vec3 seaEye;
  uniform sampler2D trail;
  uniform vec2 trailOffset;
  void main(){
    float dist=length(seaEye-point);
    vec3 toEye=(seaEye-point)/dist;
    vec2 w=world(point.xz),p=w+positionXZ;
    #ifdef HONGZE
      vec2 uvLake=(p-lakeBounds.xy)*lakeBounds.zw;
      if(any(lessThan(uvLake,vec2(0.))) || any(greaterThan(uvLake,vec2(1.))) ||
         texture2D(lakeMask,uvLake).a<.5) discard;
    #endif
    vec2 t=seconds*vec2(.23,.77);
    vec2 a=texture2D(detail,(p+t*1.17)/43.).rg-.5;
    vec2 b=texture2D(detail,(p.yx-t*.64)/13.6).gr-.5;
    vec2 c=texture2D(detail,(p+t*.26)/3.7).rg-.5;
    vec2 longSwell=texture2D(detail,(p+t*2.6)/168.).rg-.5;
    vec2 grad=mix(slopes,longSwell*.272,smoothstep(16.,70.,length(point.xz)));
    vec2 slope=(grad+.244*a+.163*b+.087*c)*(1.-.86*smoothstep(83.,575.,dist));
    vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
    vec3 dir=direction(toEye);
    vec3 bounced=reflect(-dir,n);
    float v=clamp(dot(n,dir),0.,1.);
    float fresnel=.029+.698*pow(1.-v,4.7);
    vec3 body=mix(vec3(.013,.083,.091),vec3(.071,.169,.161),
                  smoothstep(-.21,.34,dot(slope,sun.xz)+point.y*.53));
    vec3 color=mix(body,air(bounced)*vec3(.83,.938,.919)*.73,fresnel);
    float light=max(0.,dot(bounced,sun));
    color+=vec3(1.,.866,.692)*(2.7*pow(light,379.)+.242*pow(light,54.));

    vec2 at=(w+trailOffset)/512.;
    float wash=texture2D(trail,at+.5).r*(1.-smoothstep(.439,.499,max(abs(at.x),abs(at.y))));
    float x=point.x,u=x+57.24,offset=abs(point.z)-beam(x);
    float edge=exp(-pow(max(.0,offset)/2.97,2.))*(1.-smoothstep(54.,61.,abs(x)));
    vec2 rp=point.xz-toEye.xz*(3.8/max(.05,toEye.y));
    rp+=6.3*(a+b);
    float shade=smoothstep(-1.2,1.,beam(rp.x)-abs(rp.y))*(1.-smoothstep(55.,59.,abs(rp.x)));
    color*=1.-.36*edge;
    color=mix(color,vec3(.068,.103,.119),shade*.59);
    if((abs(x)<152. && abs(point.z)<65.) || wash>.001){
      float noise=.39*noise1(p*.75-t*.38)+.306*noise1(p*2.9-t*.26)
                 +.185*noise1(p*9.6+t*.24)+.119*noise1(p*26.);
      float ss=abs(thrust);
      float drive=smoothstep(.05,11.,ss);
      float off=offset+(noise-.5)*1.64;
      float trailX=thrust<0.?57.-x:u;
      float h=max(.0,trailX);
      float stem=exp(-.46*pow(abs((off-.1*h)/(.57+.029*h)),2.))*exp(-h*.03);
      float keel=exp(-.62*pow(abs(off/(.58+h*.012)),2.));
      float crest=exp(-.34*pow(abs((off-.23*h)/(.86+.026*h)),2.))*exp(-h*.019);
      float side=(.27+.52*drive)*keel*(1.-smoothstep(92.,118.,h));
      float stripe=smoothstep(-.54,.0,trailX)*smoothstep(-.25,.23,off+.39)*
                   (1.61*stem+.53*crest+.91*side)*sqrt(drive);
      float froth=max(stripe,wash*1.12)+.073*edge;
      float bubbles=clamp(froth*clamp((noise-.251)*3.43,.15,1.74),.0,1.);
      color=mix(color,vec3(.079,.348,.388),smoothstep(.0,.44,froth)*.85);
      float frothDetail=noise1(p*13.6+t*.24)*.52+noise1(p*5.33-t*.22)*.48;
      color=mix(color,vec3(.692,.846,.849)*(.62+.58*frothDetail),smoothstep(.04,1.,bubbles));
    }
    // Vary the large-scale colour and fade by viewing angle at altitude.
    float high=smoothstep(120.,1800.,seaEye.y);
    vec2 eddies=texture2D(detail,p/17000.).rg-.5;
    color+=high*vec3(.05,.108,.145)*(eddies.r+eddies.g);
    float haze=mix(smoothstep(117.,1640.,dist),smoothstep(600.,14300.,dist),high);
    color=mix(color,vec3(.397,.568,.637),haze*.908);
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Stamp the two propeller tracks into a small, earth-aligned wake map.
// Unlike a texture attached to the stern this records turns and coasts to rest.
function washMap(){
  const n=512,buf=new Uint8Array(n*n),points=[];
  const map=new T.DataTexture(buf,n,n,T.RedFormat);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  let last=-1,ox=0,oz=0;
  const offset=new T.Vector2();
  function update({time,x,z,speed,heading}){
    if(time<last || Math.hypot(ox-x,oz-z)>90){points.length=0;last=-1}
    if(last<0||time-last>.082){
      last=time;ox=Math.round(x);oz=Math.round(z);
      const c=Math.cos(heading),s=Math.sin(heading),tx=speed>=0?55:-54;
      const v=Math.min(1,Math.abs(speed)/9);
      if(v>.035)points.push({x:x+c*tx,z:z-s*tx,c,s,v,time});
      while(points.length&&time-points[0].time>21)points.shift();
      buf.fill(0);
      for(const p of points){
        const age=time-p.time;
        const r=3.9+age*1.21,split=1.88+age*.306;
        const force=255*p.v**.64*(1-age/21)**1.7;
        for(const side of [-split,split]){
          const xx=p.x-ox+n/2+side*p.s-.5,zz=p.z-oz+n/2+side*p.c-.5;
          const left=Math.max(0,Math.floor(xx-r)),right=Math.min(n-1,xx+r);
          for(let j=Math.max(0,Math.floor(zz-r));j<=Math.min(n-1,zz+r);j++){
            for(let i=left;i<=right;i++){
              const v=Math.max(0,1-((i-xx)**2+(j-zz)**2)/(r*r));
              const index=j*n+i;
              buf[index]=Math.max(buf[index],force*v*v);
            }
          }
        }
      }
      map.needsUpdate=true;
    }
    offset.set(x-ox,z-oz);
  }
  return {map,offset,update};
}

// Paired waymarks. The simulation is an open sea, so floating markers can
// drift aside if the helmsman takes the ship directly across one of them.
function marks(group){
  const geom=[],color=new T.Color();
  function add(g,col){
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute('uv');
    color.set(col);
    const rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    geom.push(g);
  }
  function disc(top,base,y,h,col){
    add(new T.CylinderGeometry(top,base,h,16).translate(0,y,0),col);
  }
  const cream=0xeee9d5,dark=0x19252d;
  function geometry(red){
    geom.length=0;
    const paint=red?0xe93b21:0x009660;
    disc(.944,.651,-.086,.72,dark);
    disc(.926,.946,.454,.438,paint);
    disc(.926,.926,.531,.111,cream);
    disc(.757,.949,.751,.154,paint);
    disc(.35,.481,1.439,1.235,paint);
    disc(.397,.421,1.388,.241,cream);
    for(let i=0;i<4;i++){
      const a=i*Math.PI*.5;
      add(new T.CylinderGeometry(.034,.047,1.63,6).rotateZ(.199)
        .translate(.499,1.59,0).rotateY(a),cream);
    }
    disc(.438,.5,2.324,.137,paint);
    disc(.186,.172,2.523,.275,cream);
    disc(.183,.166,2.721,.125,dark);
    disc(.031,.031,3.062,.571,dark);
    if(red)disc(.0,.331,3.33,.51,paint);
    else disc(.294,.294,3.349,.432,paint);
    return mergeGeometries(geom);
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.15,roughness:.56});
  const buoys=[-1,1].map((sign)=>{
    const mesh=new T.InstancedMesh(geometry(sign<0),material,35);
    mesh.frustumCulled=false;
    group.add(mesh);
    return mesh;
  });
  const a=new T.Object3D();
  return ({x,z,heading,time})=>{
    const c=Math.cos(heading),s=Math.sin(heading);
    const count=[0,0];
    for(let j=-2;j<=2;j++)for(let i=-3;i<=3;i++){
      const east=(Math.round(x/380)+i)*380-151;
      const north=(Math.round(z/700)+j)*700+13*Math.sin(east*.004);
      for(const b of [0,1]){
        const dx=east-x,dz=north+(2*b-1)*74-z;
        const xx=c*dx-s*dz,zz=s*dx+c*dz,dist=Math.hypot(xx,zz);

        if(dist>=1089)continue;
        const toward=1-T.MathUtils.smoothstep(Math.abs(xx),52,111);
        const side=Math.sign(zz||1)*Math.max(0,10.1-Math.abs(zz));
        a.position.set(xx,.128*Math.sin(time*1.73+east+north),zz+toward*side);
        a.rotation.set(.064*Math.sin(time*1.51+east),-heading,.081*Math.sin(1.86*time+north));
        a.scale.setScalar(1-T.MathUtils.smoothstep(dist,840,1090));
        a.updateMatrix();
        buoys[b].setMatrixAt(count[b]++,a.matrix);
      }
    }
    buoys.forEach((mesh,index)=>{
      mesh.count=count[index];
      mesh.instanceMatrix.needsUpdate=true;
    });
  };
}

// Windblown mist over the bow wave. The launch fans fade with shaft speed.
function spray(uniforms){
  const g=new T.BufferGeometry(),r=new Float32Array(6800*3);
  let seed=2639;
  for(let i=0;i<r.length;i++){
    seed=(seed*1664525+1013904223)>>>0;r[i]=seed/4294967296;
  }
  g.setAttribute('position',new T.BufferAttribute(r,3));
  const p=new T.Points(g,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float seconds,thrust;
      varying float density;
      void main(){
        float strength=smoothstep(2.,16.,thrust);
        float life=fract(position.z+seconds*(1.16+position.y*.624));
        float side=position.x<.5?-1.:1.;
        float origin=fract(position.x*2.);
        float x=1.54+origin*origin*11.+life*thrust*.49;
        float h=.36+strength*(.14+.34*position.y
               +3.76*life*(1.-life)*(.34+position.y*position.y))-.33*life;
        float off=.05+(position.y*.16+.26)*origin+
                    (.39+position.y*.18)*life*strength*5.;
        vec3 q=vec3(-57.2+x,h-.29*origin,side*(x*.235+off));
        vec4 eye=modelViewMatrix*vec4(q,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((66.+57.*position.x)*projectionMatrix[1][1]/-eye.z,1.,44.);
        density=strength*(.109+.23*origin)*sin(life*3.14159);
      }`,
    fragmentShader:`
      varying float density;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        gl_FragColor=vec4(.827,.946,.973,density*(1.-smoothstep(.0,1.,dot(uv,uv))));
        #include <tonemapping_fragment>
    #include <colorspace_fragment>
      }`
  }));
  p.frustumCulled=false;
  return p;
}

export function createVoyage(scene,trial){
  const group=new T.Group();
  group.name='Voyage';
  group.visible=false;
  scene.add(group);
  const wash=washMap();
  const uniforms={
    detail:{value:surfaceDetail()},seaEye:{value:new T.Vector3()},
    trail:{value:wash.map},
    trailOffset:{value:wash.offset},
    positionXZ:{value:new T.Vector2()},
    headingCS:{value:new T.Vector2(1,0)},
    seconds:{value:0},thrust:{value:0}
  };
  if(trial){
    group.add(trial.frame);
    uniforms.lakeMask={value:trial.mask};
    uniforms.lakeBounds={value:trial.bounds};
  }
  const sea=new T.Mesh(seaGrid(),new T.ShaderMaterial({
    defines:trial?{HONGZE:1}:{},
    uniforms,vertexShader:seaVertex,fragmentShader:seaFragment,side:T.DoubleSide
  }));
  const sky=new T.Mesh(new T.SphereGeometry(56000,44,20),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:skyShader
  }));
  // Opaque ship meshes render first, then the distant surfaces, then glazing.
  sky.frustumCulled=false;
  sea.renderOrder=48;sky.renderOrder=49;
  const mist=spray(uniforms);
  group.add(sea,sky,mist);
  const updateMarks=trial?null:marks(group);
  let priorBackground,priorFog;
  function show(on){
    if(group.visible===!!on)return;
    group.visible=!!on;
    if(on){
      priorBackground=scene.background;priorFog=scene.fog;
      scene.background=new T.Color(0xd5e4e7);
      scene.fog=new T.FogExp2(0xadd4f2,trial?.0036:.0016);
    }else{
      scene.background=priorBackground;
      scene.fog=priorFog;
    }
  }
  function update(dt,state,camera){
    if(!group.visible)return;
    const {x,z,heading,speed,time}=state;
    group.rotation.set(state.roll||0,0,state.trim||0);
    group.position.y=state.heave||0;
    group.worldToLocal(sky.position.copy(camera.position));
    uniforms.seaEye.value.copy(sky.position);
    uniforms.positionXZ.value.set(x,z);
    uniforms.headingCS.value.set(Math.cos(heading),Math.sin(heading));
    uniforms.seconds.value=time;
    uniforms.thrust.value=speed;
    mist.visible=speed>2;
    wash.update(state);
    if(trial)trial.update(state);
    else updateMarks(state);
  }
  return {show,update};
}
