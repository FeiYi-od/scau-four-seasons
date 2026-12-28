// Wushan exercise • two transparent batches, with no per-particle scene nodes.
// Spatial units are metres. All ages follow the simulation, including pause and fast forward.
import * as T from 'three';
import {makeWrecks} from './wrecks.js';
import {seenBy} from './visibility.js';

const sat=x=>Math.max(0,Math.min(1,x));
const smooth=t=>t*t*(3-2*t);
function rand(n){
  n=Math.imul(n^(n>>>16),0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j),n=i+j*997;
  return (rand(n)*(1-u)+rand(n+1)*u)*(1-v)+(rand(n+997)*(1-u)+rand(n+998)*u)*v;
}

// Three variants of rolled dust, a petal, two flame tongues, a halo, a tapered motion streak.
// The directional shading follows the noise ridges, keeping the curls legible up close.
function atlas(){
  const N=128,bytes=new Uint8Array(N*N*8*4);
  for(let tile=0;tile<8;tile++)for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const x=(i+.5)*2/N-1,y=(j+.5)*2/N-1,d=x*x+y*y;
    const off=4*((tile&3)*N+i+((tile>>2)*N+j)*4*N);
    let a=0,r=1,g=1,b=1;
    if(tile===7){
      a=Math.pow(1-y*y,6)*smooth(sat((x+1)*.66))*smooth(sat((1-x)*5));
    }else if(tile===6){
      a=Math.pow(sat(1-Math.sqrt(d)),2.85);
    }else if(tile===3){
      const curl=y+.2*x*x,edge=.72-.21*x;
      const shape=x*x*1.21+curl*curl/(edge*edge);
      a=smooth(sat((1-shape)*12));
      r=g=b=sat(.8+.23*y-.11*x+.13*Math.exp(-44*curl*curl));
    }else if(d<1){
      const u=2.55*x+tile*37.5+5,v=2.55*y+10;
      const p=u+noise(u,v)*.88,q=v+noise(v,u)*.88;
      const coarse=noise(p,q);
      const f=coarse*.47+noise(p*2.08,q*2.08)*.28+noise(p*4,q*4)*.15+
              noise(p*9,q*9)*.07+noise(p*19,q*19)*.03;
      const edge=smooth(sat((1-d)*3.5)),body=sat(1-d*1.47+(f-.54)*2.5);
      a=edge*body*(.43+.73*f);
      if(tile<=3){
        const relief=coarse-noise(p-.11,q+.16);
        r=g=b=sat(.45+.32*f+.18*y+relief*1.25);
      }else{
        const hot=sat(.5+f*1.5-d*1.1);
        r=1;g=.06+hot*hot*.56;b=hot**5*.23;
        a=edge*sat(body*1.35-.07)*(.6+.45*f);
      }
    }
    bytes[off]=255*r;bytes[off+1]=255*g;bytes[off+2]=255*b;bytes[off+3]=255*sat(a);
  }
  const t=new T.DataTexture(bytes,4*N,2*N,T.RGBAFormat);
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;t.name='Field / vapour atlas';
  return t;
}

function batch(scene,map,cap,hot){
  const geo=new T.BufferGeometry(),index=new Uint16Array(cap*6);
  for(let i=0;i<cap;i++){const k=i*4;index.set([k,k+1,k+2,k,k+2,k+3],6*i)}
  geo.setIndex(new T.BufferAttribute(index,1));
  function buffer(name,n){
    const a=new T.BufferAttribute(new Float32Array(cap*4*n),n).setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name,a);return a;
  }
  const pos=buffer('position',3),uv=buffer('uv',2),col=buffer('color',4);
  const mat=new T.MeshBasicMaterial({map,vertexColors:true,transparent:true,depthWrite:false,
    fog:false,toneMapped:false,blending:hot?T.AdditiveBlending:T.NormalBlending});
  const mesh=new T.Mesh(geo,mat);
  mesh.name=hot?'Field / firing':'Field / dust';mesh.renderOrder=hot?32:31;
  mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
  let n=0;
  function quad(x,y,z,ax,ay,az,bx,by,bz,tile,r,g,b,alpha){
    if(n===cap||alpha<.003)return;
    const i=n++*4,t=(tile&3)*.25,v=(tile>>2)*.5;
    pos.setXYZ(i,x-ax-bx,y-ay-by,z-az-bz);
    pos.setXYZ(i+1,x+ax-bx,y+ay-by,z+az-bz);
    pos.setXYZ(i+2,x+ax+bx,y+ay+by,z+az+bz);
    pos.setXYZ(i+3,x-ax+bx,y-ay+by,z-az+bz);
    uv.setXY(i,t+.002,v+.004);uv.setXY(i+1,t+.248,v+.004);
    uv.setXY(i+2,t+.248,v+.496);uv.setXY(i+3,t+.002,v+.496);
    for(let j=i;j<i+4;j++)col.setXYZW(j,r,g,b,alpha);
  }
  function finish(){
    mesh.visible=n>0;
    geo.setDrawRange(0,n*6);
    if(n)for(const a of [pos,uv,col]){
      a.clearUpdateRanges();a.addUpdateRange(0,n*4*a.itemSize);a.needsUpdate=true;
    }
    n=0;
  }
  function dispose(){
    mesh.removeFromParent();geo.dispose();mat.dispose();
  }
  return {quad,finish,dispose};
}

const muzzleOffset=[.96,4.4,.84,2.0],power=[.43,1,.32,.74];
const rear=[1.58,2.73,0,2.25],rim=[.94,1.39,0,1.11];
export function makeFX(view,P){
  const map=atlas(),mist=batch(view.scene,map,640,false),light=batch(view.scene,map,640,true);
  const wrecks=new URLSearchParams(globalThis.location?.search||'').get('wrecks')==='0'
    ?null:makeWrecks(view.scene,P,{sprite,mist,light,rand});
  const eye=new T.Vector3(),back=new T.Vector3(),side=new T.Vector3(),up=new T.Vector3();
  const Y=new T.Vector3(0,1,0);
  function sprite(batch,x,y,z,size,aspect,spin,tile,r,g,b,a){
    // Fade before the camera can enter a cloud or a flash.
    const d=(eye.x-x)*back.x+(eye.y-y)*back.y+(eye.z-z)*back.z;
    a*=sat((d-.7)/Math.max(1.5,size*4.6));
    if(a<.003||d>256)return;
    const c=size*Math.cos(spin),s=size*Math.sin(spin);
    batch.quad(x,y,z,c*side.x+s*up.x,c*side.y+s*up.y,c*side.z+s*up.z,
      aspect*(c*up.x-s*side.x),aspect*(c*up.y-s*side.y),aspect*(c*up.z-s*side.z),
      tile,r,g,b,a);
  }
  function streak(x,y,z,dx,dy,dz,width,r,g,b,a){
    let cx=back.y*dz-back.z*dy,cy=back.z*dx-back.x*dz,cz=back.x*dy-back.y*dx;
    const f=width/Math.max(.0001,Math.sqrt(cx*cx+cy*cy+cz*cz));
    light.quad(x-.5*dx,y-.5*dy,z-.5*dz,.5*dx,.5*dy,.5*dz,f*cx,f*cy,f*cz,7,r,g,b,a);
  }
  let low=false,now=0,prev=-1,previousLab=null,previousTeam=-1,previousCount=0;
  // Emit from real past wheel positions so dust lingers behind turns rather than swinging with the unit.
  const tracks=[];
  function clearTrack(tr){
    if(!tr||tr.last<0)return;
    tr.index=0;tr.last=-5;
    for(const p of tr.puffs)p.t=-5;
  }
  function wheels(u){
    const k=u.k,limit=low?1100:4800;
    const groundDist=(eye.x-u.x)**2+(eye.z-u.z)**2;
    if(groundDist>limit)return;
    const d2=groundDist+(eye.y-P.height(u.x,u.z))**2;
    if(d2>limit)return;
    const tr=tracks[u.i]??={index:0,last:-5,puffs:Array.from({length:12},()=>({t:-5}))};
    if(tr.last>=0&&(now-tr.last>1||(u.x-tr.x)**2+(u.z-tr.z)**2>49))clearTrack(tr);
    const fade=sat((1-d2/(low?1100:4800))*1.6);
    if(u.v>1.25&&now-tr.last>(low?.16:.087)){
      const p=tr.puffs[tr.index++%tr.puffs.length];
      const sn=Math.sin(u.yaw),cs=Math.cos(u.yaw);
      tr.last=p.t=now;tr.x=u.x;tr.z=u.z;p.dx=cs;p.dz=-sn;p.x=u.x-sn*rear[k];p.z=u.z-cs*rear[k];
      p.y=P.height(p.x,p.z);p.a=sat((u.v-1)/6)*(.75+.25*rand(tr.index));p.id=tr.index+u.i*127;
    }
    for(const p of tr.puffs){
      const t=now-p.t;if(t<0||t>=1)continue;
      const f=(1-t)**1.65*fade*p.a;
      const s=.25+t*.64;
      for(let j=-1;j<=1;j+=2){
        const n=p.id*7+j,spread=j*(rim[k]+t*(.09+rand(n)*.49));
        sprite(mist,p.x+spread*p.dx+t*.26,p.y+.105+t*.36,p.z+spread*p.dz,
          s*(1+rand(n)*.4),.63,rand(n+1)-.5,n%3,.74,.63,.47,(k===1?.28:.17)*f);
      }
      if(k===1&&!low&&p.id%2===0){
        sprite(mist,p.x-p.dx*.73+t*.45,p.y+.86+t*.53,p.z-p.dz*.73,
          .27+t*.59,.87,t*.43,p.id%3,.17,.174,.185,f*.18);
      }
    }
  }

  // Reuse the near crown transforms and species codes. No second vegetation
  // database, no independent simulation clock, and no petals on bare streets.
  function petals(){
    const groups=view.landscape?.woods?.model;
    if(!groups||low||view.sky?.season!=='spring')return;
    let count=0;
    for(let slot=0;slot<Math.min(5,groups.length);slot++){
      const {wood}=groups[slot];
      const m=wood.instanceMatrix.array,traits=wood.instanceColor.array;
      for(let i=0;i<wood.count;i++){
        const code=traits[i*3];if(code!==3&&code!==6&&code!==7)continue;
        const base=i*16,x=m[base+12],y=m[base+13],z=m[base+14];
        const fade=sat((324-eye.distanceToSquared(point.set(x,y+2,z)))/164);
        if(!fade)continue;
        const crown=Math.hypot(m[base],m[base+2])*4;
        for(let j=0;j<4;j++){
          const key=(traits[i*3+1]*1000000|0)+j*11;
          const cycle=now*(.124+.056*rand(key))+rand(key+1);
          const t=cycle%1,id=key+Math.floor(cycle)*143;
          const spin=now*(1.9+1.8*rand(id+2))+id;
          const px=x+crown*(rand(id+4)-.5)*1.55+2.3*t+.58*Math.sin(spin*.79);
          const py=y+m[base+5]*6.4*(1-t)+.06*Math.cos(spin);
          const pz=z+crown*(rand(id+3)-.5)*1.74+.7*t+.31*Math.cos(spin*.68);
          if((eye.x-px)**2+(eye.y-py)**2+(eye.z-pz)**2<2.25)continue;
          sprite(mist,px,py,pz,.028+.012*rand(id+5),.25+.61*Math.abs(Math.cos(spin)),
            spin*.67,3,1.12,code===3?.48:code===6?.72:.98,code===6?.15:.77,
            fade*sat(Math.min(t,1-t)*7)*.94);
          if(++count>=52)return;
        }
      }
    }
  }
  const point=new T.Vector3();
  function firing(p){
    const a=p.a,b=p.b,k=p.from&3,amp=power[k];
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],dist=Math.hypot(dx,dy,dz);
    if(dist<.1)return;
    const t=Math.max(0,now-p.t),d=p.duration,arc=p.arc||0;
    const q=t/d,m=Math.min(.8,muzzleOffset[k]/dist);
    if(t<.86){
      const x=a[0]+dx*m,y=a[1]+dy*m+4*arc*m*(1-m),z=a[2]+dz*m;
      const flash=sat(1-t/.135);
      if(flash>0){
        sprite(light,x,y,z,amp*1.82,1,.5,6,1.7,.75,.2,.81*flash);
        sprite(light,x,y,z,amp*.61,1,p.n,4+(p.n&1),2.9,2.1,1.2,flash);
      }
      const f=1-t/.86;
      for(let i=0;i<(low?2:4);i++){
        const id=p.n*17+i*3,flank=(i%2?1:-1)*t*amp*1.9,spread=Math.min(.34,1.6*t)*amp*(rand(id)+.32);
        sprite(mist,x+spread*dx/dist+flank*dz/dist,y+t*(.31+rand(id+1)*.74),
          z+spread*dz/dist-flank*dx/dist,amp*(.31+t*1.36),.82,id*.84+t,i%3,
          .53,.495,.453,.55*f*f*(.5+.5*amp));
      }
    }
    if(q>=1||q<m)return;
    const delta=Math.min(q-m,(1.5+amp*2.8)/dist);
    const x=a[0]+dx*q,y=a[1]+dy*q+4*arc*q*(1-q),z=a[2]+dz*q;
    const depth=(eye.x-x)*back.x+(eye.y-y)*back.y+(eye.z-z)*back.z;
    if(depth<.8)return;
    const w=Math.max(.024*amp+.014,depth*.0012),cuts=low?1:3;
    for(let i=0;i<cuts;i++){
      const hi=q-delta*i/cuts,lo=hi-delta/cuts;
      streak(a[0]+dx*hi,a[1]+dy*hi+4*arc*hi*(1-hi),a[2]+dz*hi,
        dx*(hi-lo),(hi-lo)*(dy+4*arc*(1-hi-lo)),dz*(hi-lo),w,2.1,1.29,.48,.99-.21*i);
    }
    sprite(light,x,y,z,6.7*w,1,0,6,2.8,1.34,.26,.85);
  }

  // Retain completed, previously visible impacts for a short cosmetic afterglow.
  // Never predict an endpoint from a shot that vanished into fog of war.
  const hits=Array.from({length:96},()=>({t:-20}));
  let nextHit=0;
  function impact(p){
    const h=hits[nextHit++%hits.length];
    h.n=p.n;h.t=p.t+p.duration;h.heavy=!!p.blast;h.wall=!!p.blocked;h.from=p.from;h.to=p.to;
    h.amp=p.raid?6.8:h.heavy?(h.wall?1.78:2.05):power[p.from&3];
    const dx=p.a[0]-p.b[0],dy=p.a[1]-p.b[1],dz=p.a[2]-p.b[2];
    const d=Math.max(.01,Math.hypot(dx,dy,dz));
    h.dx=p.normal?.[0]??dx/d;h.dy=p.normal?.[1]??dy/d;h.dz=p.normal?.[2]??dz/d;
    const offset=h.wall?.13:h.heavy?0:[1.1,1.68,.21,1.44][p.to&3];
    h.x=p.b[0]+h.dx*offset;h.y=p.b[1]+h.dy*offset;h.z=p.b[2]+h.dz*offset;
    h.ground=P.height(h.x,h.z);
    h.life=h.heavy?(h.wall?2.65:3.6):.81+h.amp*.81;
  }
  function burst(h){
    const t=now-h.t;
    if(t<0||t>=h.life)return;
    const {x,y,z,amp,wall,heavy}=h;
    const depth=(eye.x-x)*back.x+(eye.y-y)*back.y+(eye.z-z)*back.z;
    if(depth<-.5||depth>240)return;
    const simple=low||depth>95;
    const f=t/h.life,id=h.n*119,flash=sat(1-t/(heavy?.4:.2));
    if(flash>0){
      sprite(light,x,y,z,amp*2.7,1,0,6,2.2,1.06,.32,.8*flash);
      sprite(light,x,y,z,amp*(.55+t*2),1,id,6,4.2,3.5,2.1,flash);
    }
    const glow=sat(1-t/(heavy?(wall?.48:1.06):.25));
    for(let j=0;j<(simple?3:heavy?10:6);j++){
      const n=id+j*11,theta=rand(n)*6.283,rx=Math.cos(theta),rz=Math.sin(theta);
      const roll=rand(n+2)*2+t*(rand(n+3)-.5);
      const width=amp*(.36+1.9*f+.56*Math.sqrt(f))*(.73+rand(n+4)*.45);
      const radius=amp*(.16+.66*Math.sqrt(f))*(.34+rand(n+5));
      const push=amp*(.08+.42*Math.sqrt(f));
      const cx=x+rx*radius+h.dx*push+t*.45;
      const cy=y+(.35+rand(n+6))*t*(heavy&&!wall?1.53:.86)+h.dy*push;
      const cz=z+rz*radius+h.dz*push;
      const a=(1-f)**1.55*(heavy?.92:.71);
      if(wall){
        sprite(mist,cx,cy,cz,width*1.48,.9,roll,n%3,.51,.45,.392,a);
      }else{
        const shade=.081+f*.159+rand(n+7)*.056;
        sprite(mist,cx,cy,cz,width*1.28,1.08,roll,n%3,shade,shade*.965,shade*.96,a);
      }
      if(glow>0&&j<5){
        sprite(light,cx,cy-t*.25,cz,width*(.75+glow*.63),1.14,roll,
          4+(n&1),2.17,1.26,.85,glow*glow);
      }
    }
    if(t>.97)return;
    // A brief anisotropic shower thrown back into the open half-space.
    for(let j=0;j<(simple?7:heavy?27:15);j++){
      const n=id+j*13,age=t/(.15+rand(n)*.48+(heavy?.26:0));
      if(age>=1)continue;
      const theta=rand(n+1)*6.283,energy=(1.3+rand(n+2)*5.7)*Math.sqrt(amp);
      let vx=Math.sin(theta),vy=rand(n+3)*1.75-.44,vz=Math.cos(theta);
      const along=Math.min(0,vx*h.dx+vy*h.dy+vz*h.dz)-.27;
      vx=(vx-along*h.dx)*energy;vy=(vy-along*h.dy)*energy;vz=(vz-along*h.dz)*energy;
      const span=t*(1-.29*t),px=x+vx*span,py=y+vy*span-6.8*t*t,pz=z+vz*span;
      if(py<h.ground+.04)continue;
      const length=.012+rand(n+4)*.029;
      streak(px,py,pz,vx*length,(vy-13.6*t)*length,vz*length,
        Math.max(.015,depth*.00065),2,.45+.61*(1-age),.136,1-age);
    }
  }

  let disposed=false;
  function drawEffects(rig,game,dt,changed=false){
    if(disposed)return;
    const {s,lab}=game,pose=view.witness;
    if(pose){
      eye.fromArray(pose.eye);back.fromArray(pose.target).sub(eye).normalize().negate();
      side.crossVectors(Y,back).normalize();up.crossVectors(back,side);
    }else{
      const cam=view.camera;eye.copy(cam.position);
      back.set(0,0,1).applyQuaternion(cam.quaternion);
      side.set(1,0,0).applyQuaternion(cam.quaternion);up.crossVectors(back,side);
    }
    const reset=changed||s.time<prev||s.time-prev>1.5||previousLab!==lab||previousTeam!==game.team||previousCount!==s.u.length;
    if(reset){
      for(const tr of tracks)clearTrack(tr);
      nextHit=0;
      for(const h of hits){h.t=-20;h.n=undefined}
    }
    previousTeam=game.team;previousLab=lab;previousCount=s.u.length;prev=s.time;
    low=game.quality==='low'||(view.software&&game.quality!=='high');
    // Follow simulation steps by at most one tick, never running ahead of authoritative time.
    now=game.paused||reset||s.time-now>.18?s.time:Math.min(s.time,now+dt*(game.rate||1));
    const disclosed=u=>lab||!s.sight||u.t===game.team||seenBy(s,game.team,u.i);
    for(const u of s.u){
      if(!u||u.k===2)continue;
      if(u.dead||u.hidden||u.out||!disclosed(u)||lab&&u.i!==1&&u.i!==5){
        clearTrack(tracks[u.i]);continue;
      }
      wheels(u);
    }
    // Authorized shots can finish after a kill. Do not restore a contact
    // from a stale enemy trajectory once the observer loses line of sight.
    const known=i=>i===-1||s.u[i]&&!s.u[i].hidden&&disclosed(s.u[i])&&(!lab||i===1||i===5);
    for(const p of s.fx){
      if(!p.a||!p.b||!(p.duration>0)||p.t>now||!known(p.from)||(!known(p.to)&&!p.blast))continue;
      firing(p);
      if(p.done&&!hits.some(h=>h.n===p.n&&h.t===p.t+p.duration))impact(p);
    }
    for(const h of s.bursts||[]){
      if(now<h.at)continue;
      const [x,z]=h.low,lowPoint=[x,P.height(x,z)+1.64,z],high=h.high;
      const a=h.aa?lowPoint:high,b=h.aa?high:lowPoint;
      for(let i=0;i<3;i++){
        const t=h.at+i*.082;
        if(now>=t)firing({a,b,from:3,n:h.n*4+i,t,duration:.29})
      }
      const q=(now-h.at-.29)/.35;
      if(q>=0&&q<1)sprite(light,...b,1.2+q*2,1,h.n,6,2,1,.32,1-q)
    }
    for(const a of s.raids||[])if(a.done&&now-a.until<3.6&&!hits.some(h=>h.n===a.n&&Math.abs(h.t-a.until)<.001)){
      const [x,y,z]=a.end;
      impact({n:a.n,t:a.until,duration:0,a:[x,y+1,z],b:a.end,from:-1,to:-1,blast:true,raid:true})
    }
    for(const h of hits)if(h.n!==undefined){
      if(!known(h.from)||(!known(h.to)&&!h.heavy)||now-h.t>=h.life)h.n=undefined;
      else burst(h);
    }
    for(const m of s.smokes||[]){
      if(m.until<=now)continue;
      const age=now-m.at,left=m.until-now;
      if(age<0)continue;
      const depth=(eye.x-m.x)*back.x+(eye.y-m.y)*back.y+(eye.z-m.z)*back.z;
      if(depth<-m.r||depth>420)continue;
      const grow=sat(age/1.25),fade=sat(left/2.2),alpha=grow*fade*0.74;
      const count=low||depth>160?5:11;
      for(let j=0;j<count;j++){
        const n=m.id*31+j*17,ang=rand(n)*6.283+age*(0.06+rand(n+1)*0.08);
        const rad=m.r*(0.15+0.55*rand(n+2))*grow;
        const cx=m.x+Math.cos(ang)*rad,cz=m.z+Math.sin(ang)*rad;
        const cy=P.height(cx,cz)+1.3+(rand(n+3)*3.2+age*0.18)*grow;
        const size=(4.5+rand(n+4)*4.8)*(0.55+0.55*grow);
        const shade=0.72+rand(n+5)*0.16;
        sprite(mist,cx,cy,cz,size,0.92,ang*0.4,n%3,shade,shade*0.99,shade*0.97,alpha);
      }
    }
    wrecks?.draw(game,now,low,eye,back);
    petals();mist.finish();light.finish();
  }
  drawEffects.wreckStats=wrecks?.stats;
  drawEffects.dispose=()=>{
    if(disposed)return;
    disposed=true;tracks.length=0;hits.length=0;
    wrecks?.dispose();mist.dispose();light.dispose();map.dispose();
  };
  return drawEffects;
}


