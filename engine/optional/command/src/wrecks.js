// Original burnt-out hulls. The simulation owns all visibility and lifetime data.
// Only models, shared mesh pools and short-lived particle vertices live here.
import * as T from 'three';
import {seenBy} from './visibility.js';

const CAP=40,MAX_CLOSE=8,MAX_BURN=12,SCRAP=2;
const clamp=v=>Math.min(1,Math.max(0,v));
const halfWidth=[.99,1.55,0,1.25],length=[2.09,3.01,0,2.68];
const deck=[1.34,1.33,0,1.52],exhaust=[-1.31,-1.97,0,-1.73];
const liveWidth=[1.09,1.65,0,1.4],liveLength=[2.22,3.22,0,2.93];
const formation=[[0,0],[-.95,-1.45],[.95,-2.35],[-.24,-3.5]];
const SETTLE=.38;
const filtered=state=>!('sight' in state)&&!('wreckId' in state)&&Array.isArray(state.commandLog)
  &&!state.commandLog.some(Array.isArray);

// Wreck ids are not unit ids. A raw simulation must always have a sight bit.
// Both offline play and network clients normally consume logic.perspective,
// which removes undiscovered hulls, THEN strips the bits and simulation fields.
export function knownWreck(state,team,w){
  if(!w||(team!==0&&team!==1)||(w.t!==0&&w.t!==1)||w.hidden)return false;
  if(w.t===team)return true;
  if(w.seen!==undefined)return Number.isInteger(w.seen)&&!!(w.seen&(1<<team));
  return filtered(state);
}

// Separating axes in metres, with +Z forward. A circular exclusion zone
// also clears undamaged rows parked parallel to the road.
function overlaps(a,x,z,c,s,w,l){
  const dx=x-a.x,dz=z-a.z;
  const u=Math.abs(c*a.c+s*a.s),v=Math.abs(s*a.c-c*a.s);
  return Math.abs(dx*a.c-dz*a.s)<=a.w+u*w+v*l&&
    Math.abs(dx*a.s+dz*a.c)<=a.l+v*w+u*l&&
    Math.abs(dx*c-dz*s)<=w+u*a.w+v*a.l&&
    Math.abs(dx*s+dz*c)<=l+v*a.w+u*a.l;
}
function touches(a,x,z,c,s,w,l){
  return overlaps(a,x,z,c,s,w,l)||a.barrel&&overlaps(a.barrel,x,z,c,s,w,l);
}

// 2 = touching now, 1 = the swept footprint reaches it during the short
// settling animation. Never interpolate through an occupied hull on a seek.
function contact(a,x,z,yaw,w,l,speed){
  const travel=Number.isFinite(speed)?Math.min(5,Math.max(-5,speed*SETTLE)):0;
  const r=4.6+w+l+Math.abs(travel);
  if(!(Math.abs(x-a.x)<r&&Math.abs(z-a.z)<r))return 0;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  if(touches(a,x,z,c,s,w,l))return 2;
  const d=travel*.5;
  return d&&touches(a,x+s*d,z+c*d,c,s,w,l+Math.abs(d))?1:0;
}

function occupation(a,units){
  let hit=0;
  for(const u of units){
    if(u.k!==2){
      hit=Math.max(hit,contact(a,u.x,u.z,u.yaw,liveWidth[u.k],liveLength[u.k],u.v));
    }else if(u.foot){
      // The squad centre can be on the other side of the road from its
      // survivors. Match crowd.js' interpolation by persistent member id.
      const f=u.foot,p=u.priorFoot,t=u.footTime;
      for(let i=0,j=0;i+6<f.length;i+=7){
        if(f[i+5]<=0)continue;
        let x=f[i+1],z=f[i+2];
        if(p&&t>=0&&t<1){
          while(j<p.length&&p[j]<f[i])j+=7;
          if(p[j]===f[i]&&Math.abs(p[j+1]-x)+Math.abs(p[j+2]-z)<500){
            x=p[j+1]*(1-t)+x*t;z=p[j+2]*(1-t)+z*t;
          }
        }
        if(Math.abs(x*.01-a.x)>8||Math.abs(z*.01-a.z)>8)continue;
        hit=Math.max(hit,contact(a,x*.01,z*.01,f[i+3]*.01,.39,f[i+6]&1024?1.14:.39,f[i+4]*.1));
        if(hit===2)return hit;
      }
    }else if(u.men){
      for(const m of u.men)if(m.hp>0){
        hit=Math.max(hit,contact(a,m.x,m.z,m.yaw,.39,m.pose===2?1.14:.39,m.speed));
        if(hit===2)return hit;
      }
    }else if(u.people==null){
      const c=Math.cos(u.yaw),s=Math.sin(u.yaw);
      for(const [dx,dz] of formation)
        hit=Math.max(hit,contact(a,u.x+c*dx+s*dz,u.z+c*dz-s*dx,u.yaw,.39,.39,u.v));
    }
    if(hit===2)break;
  }
  return hit;
}

// Loft chamfered plates and broken pipe sections straight into one buffer.
// Colours are baked per facet and darken towards the underside. There is no
// separate wheel, vent, loose plate or turret draw call.
function shell(k,close){
  const tank=k===1,scout=k===0,W=halfWidth[k],L=length[k],H=deck[k];
  const vertices=[],colors=[],color=new T.Color();
  const rubber=0x242222,iron=0x353536,ash=0x54514c,lip=0x70695e,soot=0x211f1e,scale=0x403b38,rust=0x754631;
  let seed=3619+k*7;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  function tri(a,b,c,hex){
    color.setHex(hex);
    const light=.86+.21*random();
    for(const p of [a,b,c]){
      vertices.push(p[0],p[1],p[2]);
      const v=light*(.68+.32*Math.min(1,p[1]));
      colors.push(color.r*v,color.g*v,color.b*v);
    }
  }
  function bridge(a,b,paint,cap=paint){
    const n=a.length;
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      tri(a[i],a[j],b[j],paint);tri(a[i],b[j],b[i],paint);
      if(i>0&&i+1<n){
        tri(a[0],a[j],a[i],paint);tri(b[0],b[i],b[j],cap);
      }
    }
  }
  function plate(x,y,z,w,h,l,paint,bevel=0,taper=1,drift=0,yaw=0,lean=0,top=paint){
    const cs=Math.cos(yaw),sn=Math.sin(yaw);
    function level(up){
      const f=up?taper:1,u=w*.5*f,v=l*.5*f,c=bevel*f;
      const pts=c?[[-u+c,v],[u-c,v],[u,v-c],[u,-v+c],[u-c,-v],[-u+c,-v],[-u,-v+c],[-u,v-c]]
        :[[-u,v],[u,v],[u,-v],[-u,-v]];
      return pts.map(([a,b])=>[x+a*cs+b*sn,y+(up?h:0)+lean*b,z+b*cs-a*sn+(up?drift:0)]);
    }
    bridge(level(0),level(1),paint,top);
  }
  function tube(a,b,r,paint,sides=7,end=r,cap=paint){
    const axis=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const U=new T.Vector3(0,1,0).cross(axis).normalize();
    const V=new T.Vector3().crossVectors(axis,U);
    function rim(p,r){
      return Array.from({length:sides},(_,i)=>{
        const q=i*Math.PI*2/sides,co=Math.cos(q)*r,si=Math.sin(q)*r;
        return [p[0]+U.x*co+V.x*si,p[1]+U.y*co+V.y*si,p[2]+U.z*co+V.z*si];
      });
    }
    bridge(rim(a,r),rim(b,end),paint,cap);
  }
  function finish(){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();geo.computeBoundingSphere();
    return geo;
  }
  if(k===SCRAP){
    // One shared patch of split plates and track links, normalized to the
    // original footprint. Height stays below the ankle on level ground.
    for(let j=0;j<18;j++){
      const a=j*2.4,r=.32+random()*.64;
      plate(Math.cos(a)*r,0,Math.sin(a)*r,.046+random()*.14,.009+random()*.026,
        .037+random()*.13,j%5===0?rust:j%3?iron:ash,0,.85,0,a+random(),.106);
    }
    return finish();
  }
  plate(0,.16,0,W*1.56,.65,L*1.83,rubber,.23,1.09);
  plate(0,.7,0,W*1.94,H-.7,L*2,scale,.38,.82,-.16,0,0,iron);
  for(const sign of [-1,1]){
    const rimX=(W-.23)*sign;
    if(tank){
      plate(rimX,.035,0,.56,.15,L*1.7,rubber,.065);
      plate(rimX,.65,0,.56,.22,L*1.83,iron);
      if(!close)plate(rimX,.18,0,.51,.48,L*1.73,soot);
    }
    const n=tank?7:scout?2:4;
    if(!tank||close)for(let i=0;i<n;i++){
      const z=(i/(n-1)-.5)*L*(tank?1.57:1.28);
      const collapsed=i===(tank?4:0)&&sign===1;
      const r=(tank?.36:.43)*(collapsed?.72:1);
      const x=W*sign;
      tube([x-sign*.49,r,z],[x,r,z],r,rubber,close?11:6,r*.99,iron);
      if(close){
        tube([x,r,z],[x+.038*sign,r,z],r*.69,ash,9,r*.67,collapsed?soot:scale);
        if(!collapsed)tube([x+.039*sign,r,z],[x+sign*.102,r,z],r*.26,lip,6,r*.21,iron);
      }
    }
    if(!close)continue;
    if(tank){
      for(let i=0;i<23;i++)plate(rimX,.038,(i-11)*.218,.59,.116,.071,scale);
      // A split skirt exposes the near bogies and heat-damaged return track.
      for(let i=-3;i<=3;i++){
        if(sign===1&&i===1||sign===-1&&i===-2)continue;
        const loose=sign===1&&i===0;
        plate((W+.066)*sign,loose?.43:.65,i*.778,.13,.46,.735,i===-2?rust:ash,0,1,0,
          loose?-.29:0,(random()-.5)*(loose?.79:.16),lip);
      }
    }
    const x=(W-.07)*sign;
    for(let i=0;i<3;i++)plate(x,H-.31,(i-1)*L*.53,.25,.125,L*.49,i===0?iron:ash,0,1,0,0,i===0?-.14:.025);
    tube([x*.83,H-.02,-L*.83],[x*.93,H+.04,L*.4],.034,lip,5);
    // Partly dislodged side armour and bent handholds.
    plate(x*.91,H-.22,.78,.19,.31,.87,scale,0,1,-.08,sign*.12,-.19);
    plate(x*.86,H-.025,-L*.67,.28,.13,.64,rust,.03,.88);
  }
  if(tank){
    plate(.067,H-.025,.13,2.37,.61,2.84,scale,.49,.75,-.14,.25,-.043,soot);
    plate(-.18,H+.52,.017,1.71,.126,1.97,ash,.29,.9,0,.25,-.052,iron);
    // Lowered barrel, displaced mantlet and a dark bore.
    tube([.18,1.78,.81],[.52,1.54,1.95],.22,ash,close?10:6,.16);
    tube([.49,1.56,1.85],[1.12,.93,4.08],.111,iron,close?10:5,.086);
    tube([1.04,1.01,3.81],[1.14,.91,4.16],.137,ash,close?10:5,.135,soot);
    if(close){
      plate(-.52,1.94,.18,.76,.12,.74,soot,.22);
      plate(-.58,2.18,-.28,.72,.06,.42,scale,.13,1,0,.19,1.12,lip);
      plate(.41,1.89,.21,.45,.26,.72,iron,.09,.85,0,.22);
      for(let i=0;i<6;i++){
        const sign=i%2===0?-1:1;
        plate(sign*.94,1.5,(i%3-1)*.62,.34,.36,.57,i===2?rust:ash,.06,.87,0,sign*.24,.2*(random()-.5));
      }
      for(let i=0;i<4;i++)plate(-.52+i*.327,1.41,-1.24,.29,.35,.34,scale,.02,.84,0,.25,-.09,ash);
    }
  }else{
    plate(0,H-.018,.31,W*1.54,.59,L*1.27,scale,.21,.77,-.18,0,.023,ash);
    plate(.04,H+.18,L*.62,W*1.18,.23,.124,soot,0,.83,-.064);
    plate(.12,H+.52,-.12,scout?.79:1.18,scout?.29:.37,.97,iron,.18,.82,-.15,-.38,-.12,soot);
    tube([.11,H+.69,.11],[-.41,H+.42,scout?1.33:2.14],scout?.049:.092,ash,6);
    if(close){
      for(let i=-1;i<=1;i++)if(i!==0){
        plate(.766*W*i,H+.077,.35,.079,.295,.84,iron,0,.82);
        plate(.41*i,H+.57,.52,.47,.082,.49,soot,.12);
        tube([.82*W*i,H-.25,-L*.48],[.71*W*i,H+.48,-L*.34],.037,lip,5);
      }
      plate(-.44,H+.84,.29,.44,.05,.345,scale,.08,.99,0,-.11,-1.04);
    }
  }
  // The fire and smoke emerge from this exposed engine bay.
  const bay=exhaust[k],w=W*1.04;
  plate(0,H-.01,bay,w,.076,.79,soot,.065);
  if(close){
    for(let j=-3;j<=3;j++)if(j!==1)
      plate(0,H+.071,bay+j*.104,w*.96,.04,.065,j===-1?rust:ash,0,1,0,j===0?.083:0,.13);
    for(let j=0;j<12;j++){
      const a=random()*6.283;
      plate(Math.cos(a)*(W+.43),.014,Math.sin(a)*(L+.14),.09+random()*.23,.023+random()*.061,
        .095+random()*.4,j%2?scale:iron,0,.77,0,a,.075);
    }
  }
  return finish();
}

function closer(a,b){return a.rank-b.rank}
export function makeWrecks(scene,P,{sprite,mist,light,rand}){
  const pools=Array(8).fill(null);
  const records=Array.from({length:CAP},()=>({})),visible=[];
  const sites=new Map(),known=[],units=[];
  let seat,room,lastTime=-1,stamp=0;
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,metalness:.23});
  const pose=new T.Object3D(),tint=new T.Color(),vent=new T.Vector3();
  const stats={visible:0,close:0,burning:0,smoking:0,batches:0,debris:0,settling:0};
  let closed=false;
  function pool(k,detail){
    const key=k+(detail?4:0);
    if(!pools[key]){
      const mesh=new T.InstancedMesh(shell(k,detail),mat,detail?MAX_CLOSE:CAP);
      mesh.name=k===SCRAP?'Field / wreck debris':'Field / wreck '+k+(detail?' close':' distant');
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.visible=false;mesh.count=0;mesh.frustumCulled=false;
      mesh.receiveShadow=detail;
      pools[key]=mesh;scene.add(mesh);
    }
    return pools[key];
  }
  // Warm the instanced, vertex-coloured vehicle debris program before the
  // first casualty is visible. Count stays zero until a real wreck arrives.
  pool(1,false).setColorAt(0,tint);
  function combustion(w,age,distant){
    const k=w.k,seed=w.id*761,amp=k===1?1:k===3?.87:.7;
    const heat=clamp((18*amp-age)/(12*amp))*clamp(age*4);
    const smoke=clamp((51*amp-age)/(32*amp))*clamp(age*2.1);
    if(!smoke)return;
    stats.smoking++;
    vent.set(-.14,deck[k]+.12,exhaust[k]).applyMatrix4(pose.matrix);
    const {x,y,z}=vent;
    // Smoke segments are laid down oldest first, drifting downwind as they rise.
    const n=distant?5:12;
    for(let j=n-1;j>=0;j--){
      const interval=4.6/n,step=Math.floor(age/interval)-j;
      if(step<0)continue;
      const life=age-step*interval,f=life/4.6,seed2=seed+step*19;
      const alpha=smoke*(distant?1:.78)*(1-f)**1.42*clamp(life*4.2);
      const width=(.61+3.45*f)*(.87+.33*rand(seed2+1))*amp;
      const shiftX=life*(.26+.57*f)+.49*Math.sin(life*1.37+seed)*f;
      const shiftZ=.59*Math.sin(life*1.56+seed2)*f+.18*life;
      const height=(1.78+.41*heat)*amp*life;
      const grey=.053+.24*f+.09*(1-smoke)+rand(seed2+2)*.041;
      sprite(mist,x+shiftX,y+height,z+shiftZ,width,1.22,
        .73*rand(seed2+3)-life*.33,seed2%3,grey,grey*.98,grey*.93,alpha);
    }
    if(!heat)return;
    stats.burning++;
    const flicker=.83+.17*Math.sin(seed+age*18.6)*Math.cos(age*6.4);
    sprite(light,x,y+.18,z,amp*1.76,.82,0,6,1.9,.39,.038,heat*flicker);
    for(let j=0;j<(distant?2:7);j++){
      const key=seed+31*j;
      const q=(age*(1.23+rand(key))+rand(key+1))%1;
      const flow=Math.sin(q*Math.PI),width=amp*(.31+.23*rand(key+3))*(.53+heat*.55);
      const dx=(rand(key+4)-.5)*.87*amp,dz=(rand(key+5)-.5)*.62;
      const rise=q*(.62+1.15*rand(key+6))*amp*(.47+.53*heat);
      const hotspot=vent.set(dx,deck[k]+.135,exhaust[k]+dz).applyMatrix4(pose.matrix);
      const px=hotspot.x+q*(.21+Math.sin(age*7+key)*.13);
      const pz=hotspot.z+q*.17*Math.cos(age*5.9+key);
      sprite(light,px,hotspot.y+rise,pz,width,1.42+.7*q,-.17+.18*Math.sin(key+age*5),4+(key&1),
        2.42,.74*(1-q*.65),.19,heat*flow*(1-q*.47));
      if(!distant)sprite(light,hotspot.x,hotspot.y,hotspot.z,width*.86,.56,.06,6,
        2.35,.84,.062,heat*flicker);
    }
    if(!distant&&heat>.18)for(let j=0;j<5;j++){
      const q=(age*(.62+.23*rand(seed+j))+j*.211)%1;
      sprite(light,x+q*(.65+.48*Math.sin(age*1.83+j)),y+q*3.4*amp,z+q*Math.sin(j*7.2+q),
        .039,2.34,-.44+.23*Math.cos(seed+j+age*4),6,3.5,.86,.09,clamp(1-q)*heat);
    }
  }
  function reset(){
    for(const mesh of pools)if(mesh){mesh.count=0;mesh.visible=false}
    stats.visible=stats.close=stats.smoking=stats.burning=stats.batches=stats.debris=stats.settling=0;
    visible.length=known.length=units.length=0;
  }
  function draw(game,time,low,eye,back){
    reset();
    const s=game.s;
    if(closed||game.lab||!s.wrecks?.length){sites.clear();return}
    if(seat!==game.team||room!==game.room?.code||time<lastTime)sites.clear();
    seat=game.team;room=game.room?.code;lastTime=time;stamp++;
    const cap=low?20:CAP;
    // State belongs to this observer and follows wreck ids across network
    // snapshots, changes in draw budget and camera cuts. Never write to s.
    let changed=false;
    for(const w of s.wrecks){
      if(!knownWreck(s,game.team,w)||!Number.isInteger(w.id)||w.id<0||
        (w.k!==0&&w.k!==1&&w.k!==3)||!Number.isFinite(w.x)||!Number.isFinite(w.z)||
        !Number.isFinite(w.yaw)||!Number.isFinite(w.at)||w.at>time)continue;
      let a=sites.get(w.id);
      if(!a||a.at!==w.at||a.x!==w.x||a.z!==w.z||a.yaw!==w.yaw||a.k!==w.k||a.t!==w.t){
        a={id:w.id,t:w.t,k:w.k,at:w.at,x:w.x,z:w.z,yaw:w.yaw,c:Math.cos(w.yaw),s:Math.sin(w.yaw),
          w:halfWidth[w.k]+.14,l:length[w.k]+.15,start:Infinity,merged:false};
        // The bent barrel extends beyond the tank's front plate at chest
        // height. Protect its narrow outline without widening the tank.
        if(w.k===1)a.barrel={x:w.x+3.55*a.s+.965*a.c,z:w.z+3.55*a.c-.965*a.s,
          c:Math.cos(w.yaw+.28),s:Math.sin(w.yaw+.28),w:.2,l:.8};
        sites.set(w.id,a);changed=true;
      }
      a.y=w.y;a.stamp=stamp;known.push(a);
    }
    if(known.length!==sites.size)for(const [id,a] of sites)if(a.stamp!==stamp)sites.delete(id);
    if(!known.length)return;
    // Both lists are filtered before intersections. Unknown actors cannot
    // leave a trail of flattened hulls or displace anything in the pool.
    const disclosed=s.sight||filtered(s);
    for(const u of s.u||[])if(u&&!u.hidden&&!u.dead&&!u.out&&(u.hp==null||u.hp>0)&&
      (u.t===seat||disclosed&&seenBy(s,seat,u.i))&&Number.isFinite(u.x)&&Number.isFinite(u.z))units.push(u);
    if(changed)for(const a of known)for(const b of known){
      const p=b.barrel;
      if((b.at>a.at||b.at===a.at&&b.id>a.id)&&Math.abs(a.x-b.x)<9&&Math.abs(a.z-b.z)<9&&
        (touches(a,b.x,b.z,b.c,b.s,b.w,b.l)||p&&touches(a,p.x,p.z,p.c,p.s,p.w,p.l))){
        // The newest loss owns the silhouette. Coalesce cold marks at the
        // same impact site but keep both sources while either is burning.
        a.start=-Infinity;
        if((a.x-b.x)**2+(a.z-b.z)**2<1.44)a.merged=true;
      }
    }
    for(const w of known){
      const age=time-w.at;
      if(w.merged&&age>=51)continue;
      if(time-w.start<SETTLE){
        const hit=occupation(w,units);
        if(hit===2)w.start=-Infinity;
        else if(hit===1)w.start=Math.min(w.start,time);
      }
      const q=clamp((time-w.start)/SETTLE);
      const y=Number.isFinite(w.y)?w.y:P.height(w.x,w.z);
      const dx=eye.x-w.x,dy=eye.y-y,dz=eye.z-w.z,d2=dx*dx+dy*dy+dz*dz;
      if(!Number.isFinite(d2)||d2>(low?36864:59536)||dx*back.x+dy*back.y+dz*back.z< -6)continue;
      const rank=d2+Math.min(50,age)*6+(q===1&&age>=51?625:0);
      let slot;
      if(visible.length<cap){
        slot=records[visible.length];visible.push(slot);
      }else{
        let last=visible[0];
        for(const entry of visible)if(entry.rank>last.rank)last=entry;
        if(rank>=last.rank)continue;
        slot=last;
      }
      slot.w=w;slot.y=y;slot.age=age;slot.d2=d2;slot.rank=rank;slot.sink=q*q*(3-2*q);
    }
    visible.sort(closer);
    // Keep the original six draw-call ceiling even when all three classes
    // need both LODs and the common scrap pool is in use.
    let mask=0,close=0,lastKind=-1;
    for(const rec of visible){
      const kind=rec.sink===1?SCRAP:rec.w.k;
      rec.detail=kind!==SCRAP&&rec.d2<(low?676:2916)&&close<(low?3:MAX_CLOSE);
      const bit=1<<(kind+(rec.detail?4:0));
      if(rec.detail){close++;if(!(mask&bit))lastKind=kind}
      mask|=bit;
    }
    const demote=mask===0xbf?lastKind:-1;
    for(const rec of visible){
      const {w,y,age,d2,sink}=rec,{k,x,z,yaw,c:cs,s:sn}=w;
      const detailed=rec.detail&&k!==demote,debris=sink===1;
      const mesh=pool(debris?SCRAP:k,detailed),index=mesh.count++;
      const l=length[k]*.73;
      const along=Math.max(-.28,Math.min(.28,(P.height(x+sn*l,z+cs*l)-P.height(x-sn*l,z-cs*l))/(2*l)));
      const cross=Math.max(-.22,Math.min(.22,(P.height(x+cs,z-sn)-P.height(x-cs,z+sn))*.5));
      pose.position.set(x,y+.028,z);
      pose.rotation.set(-Math.atan(along),yaw,Math.atan(cross),'YXZ');
      if(debris)pose.scale.set(halfWidth[k],1,length[k]);
      else pose.scale.set(1,1-.96*sink,1);
      pose.updateMatrix();
      mesh.setMatrixAt(index,pose.matrix);
      const burn=(.88+.23*rand(w.id*11))*(debris?1:1-.69*sink);
      mesh.setColorAt(index,tint.setRGB(burn,burn*.988,burn*.956));
      stats.visible++;if(detailed)stats.close++;
      if(debris)stats.debris++;else if(sink>0)stats.settling++;
      if(d2<7700){
        const radius=halfWidth[k]*(1.79-.46*sink),size=length[k]*(1.59-.44*sink);
        mist.quad(x,y+.049,z,cs*radius,cross*radius,-sn*radius,
          -sn*size,-along*size,-cs*size,debris?w.id%3:6,.013,.011,.011,.86);
      }
      if(stats.smoking<(low?5:MAX_BURN)&&age<51&&d2<42025){
        if(debris){pose.scale.set(1,.04,1);pose.updateMatrix()}
        combustion(w,age,low||d2>5776);
      }
      rec.w=null;
    }
    for(const mesh of pools)if(mesh?.count){
      mesh.visible=true;mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
      stats.batches++;
    }
  }
  function dispose(){
    if(closed)return;
    closed=true;reset();sites.clear();
    for(const mesh of pools)if(mesh){
      mesh.removeFromParent();mesh.geometry.dispose();mesh.dispose();
    }
    pools.fill(null);mat.dispose();
  }
  return {draw,reset,dispose,stats};
}
